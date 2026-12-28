import { levels, caps } from './renderSettings'
import { streetView } from './streetView'
import { enterDriveDisplay } from './phoneDisplay'
import React, { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/react'
import {
  ArrowRight,
  ChevronRight,
  ChevronDown,
  Volume2,
  VolumeX,
  Globe,
  History,
  Keyboard,
  CarFront,
  MapPin,
  ExternalLink,
  Grid2X2,
  ScanEye,
  GraduationCap,
  ClipboardCheck,
  Compass,
  Check,
  Clock3,
  X,
  Flag,
  Play,
  RotateCcw,
  Gamepad2,
  Info,
  Milestone,
} from 'lucide-react'
import '@fontsource-variable/inter/wght.css'
import { previewEye, lane, vehicle, area, defaults, route, type Config, type Pose } from './world'
import { pedestrianPractice } from './pedestrians'
import { ruleGuide, type Report, type Frame } from './sim'
import { cloud, listDrives, loadFrames, type HistoryEntry } from './cloud'
import { historyLimit } from './replayCodec'
import { PendingDrives, type SaveStatus } from './pendingDrives'
import './style.css'
// React.lazy caches a rejected import. Keep setup and history reachable and
// offer a fresh document so a stale deployment can load its new chunk URLs.
function ScreenUnavailable({ c, exit }: { c: Config; exit?: () => void }) {
  return (
    <div role="alert" className="screenUnavailable">
      <p>
        {c.zh
          ? '未能載入畫面。請檢查網絡連線後重新載入。'
          : 'Could not load this view. Check your connection and reload.'}
      </p>
      <button className="cta" onClick={() => location.reload()}>
        {c.zh ? '重新載入' : 'Reload page'}
      </button>
      {exit && <button onClick={exit}>{c.zh ? '返回' : 'Back'}</button>}
    </div>
  )
}
const Approach = React.lazy(() => import('./Approach').catch(() => ({ default: ScreenUnavailable })))
const DriveScreen = React.lazy(() =>
  import('./DriveScreen').catch(() => ({ default: ScreenUnavailable })),
)
export const clock = (t: number) =>
  Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
function getSaved<T>(name: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(name) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}
function guestHistory(): Report[] {
  const rows = getSaved<unknown>('history', [])
  if (!Array.isArray(rows)) return []
  return rows.filter(
    (row) =>
      Number.isFinite(row?.when) &&
      Number.isFinite(row.time) &&
      Number.isFinite(row.metres) &&
      typeof row.c?.van === 'boolean' &&
      typeof row.c.manual === 'boolean' &&
      modes.includes(row.c.mode) &&
      Array.isArray(row.events) &&
      row.events.every(
        (event: Report['events'][number]) =>
          Number.isFinite(event?.time) &&
          typeof event.text === 'string' &&
          typeof event.street === 'string' &&
          typeof event.grade === 'string' &&
          (event.fix == null || typeof event.fix === 'string'),
      ),
  )
}
// Serialize the read/merge/write and replay eviction across same-origin tabs.
// On older browsers the history read and write still run without an await.
async function withGuestHistory(task: () => Promise<void>) {
  if (navigator.locks) await navigator.locks.request('hodgson-guest-history', task)
  else await task()
}
function save(name: string, v: unknown) {
  try {
    localStorage.setItem(name, JSON.stringify(v))
  } catch {
    return false
  }
  return true
}
async function openReplayDatabase() {
  // Reuse the original store on existing installs so local replays remain playable.
  const legacy = 'drivehk'
  const databases = await indexedDB.databases?.().catch(() => undefined)
  const name = !databases || databases.some((entry) => entry.name === legacy) ? legacy : 'hodgson'
  return new Promise<IDBDatabase>((res, rej) => {
    const req = indexedDB.open(name, 1)
    req.onupgradeneeded = () => req.result.createObjectStore('replays')
    req.onsuccess = () => res(req.result)
    req.onerror = () => rej(req.error)
  })
}
const db = openReplayDatabase().catch(() => null)
async function replayStore(key: number, frames?: Frame[], remove = false) {
  const database = await db
  if (!database) throw new Error('Replay storage unavailable')
  return new Promise<Frame[]>((resolve, reject) => {
    const tx = database.transaction('replays', 'readwrite')
    const obj = tx.objectStore('replays')
    const read = !remove && !frames ? obj.get(key) : undefined
    if (remove) obj.delete(key)
    else if (frames) obj.put(frames, key)
    tx.oncomplete = () => resolve(read?.result || [])
    tx.onabort = () => reject(tx.error)
  })
}
export function RouteMap({ c, p, sample }: { c: Config; p?: Pose; sample?: Pose }) {
  const r = route(c),
    pts = r.segs,
    all = pts.map((k) => [k.x, k.z])
  const xs = pts.map((k) => k.x),
    ys = pts.map((k) => k.z)
  const x = (Math.min(...xs) + Math.max(...xs)) / 2,
    z = (Math.min(...ys) + Math.max(...ys)) / 2
  const w = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 1.22
  const scale = w / 190
  const line = (a: number[][]) => a.map(([x, y]) => [x, -y].join(',')).join(' ')
  return (
    <svg className="map" viewBox={[x - w / 2, -z - w / 2, w, w].join(' ')}>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {r.links.map((l, i) => (
          <polyline key={i} stroke="#799ab9" strokeWidth={3 * scale} points={line(l.points)} />
        ))}
        <polyline stroke="#090e15" strokeWidth={8 * scale} points={line(all)} />
        <polyline stroke="#ffcc39" strokeWidth={4 * scale} points={line(all)} />
      </g>
      {r.legs.map((l, i) => (
        <circle key={i} cx={l.points[0][0]} cy={-l.points[0][1]} r={scale * 3} fill="#fff" />
      ))}
      <circle
        cx={pts[0].x}
        cy={-pts[0].z}
        r={scale * 6}
        fill="#fff"
        stroke="#09539e"
        strokeWidth={scale * 3}
      />
      {sample && (
        <circle
          cx={sample.x}
          cy={-sample.z}
          r={6 * scale}
          stroke="#111923"
          strokeWidth={scale * 2}
          fill="#71e2ce"
        />
      )}
      {p && (
        <path
          transform={
            'translate(' +
            p.x +
            ' ' +
            -p.z +
            ') rotate(' +
            (p.a * 180) / Math.PI +
            ') scale(' +
            scale +
            ')'
          }
          fill="#fff"
          stroke="#12151c"
          strokeWidth="2"
          d="M0 -13 L9 9 0 5 -9 9Z"
        />
      )}
    </svg>
  )
}
export function ElevationMap({
  c,
  position,
  progress,
  children,
  onPractise,
}: {
  onPractise?: (start: number) => void
  c: Config
  position?: Pose
  progress?: number
  children?: React.ReactNode
}) {
  const path = route(c)
  const [selected, selectDistance] = useState<number>()
  const [highlight, setHighlight] = useState<number>()
  const select = (distance?: number) => {
    setHighlight(undefined)
    selectDistance(distance)
  }
  // Preview distance, bilingual label, optional look angle and guided start.
  const locations: [number, string, string, number?, number?][] = c.van
    ? [
        [399, 'Caroline Hill Road → Link Road junction', '加路連山道 → 連道路口', 0, 375],
        [490, 'Left slip · Leighton Road', '左轉支路 · 禮頓道', 0, 484],
        [1560, 'Link Road → Caroline Hill Road', '連道 → 加路連山道', 0, 1544],
        [488, 'Leighton Road · signal fork', '禮頓道 · 燈位分岔口', 0, 484],
        [1567, 'Link Road · works entrance', '連道 · 地盤入口', 0, 1544],
        [175, '88 Caroline Hill Road', '加路連山道88號', 0.65],
        [512, 'Lee Gardens · Hoi Ping Road', '利園 · 開平道'],
        [676, 'Leighton Centre · tram junction', '禮頓中心 · 電車路口', 0.26],
        [1032, 'Wong Nai Chung Road · The Leighton Hill', '黃泥涌道 · 禮頓山', -0.38],
        [623, 'Leighton Road crossing', '禮頓道過路處'],
        [1284, 'St Margaret’s Church', '聖瑪加利大堂', -0.44],
        [1318, 'Broadwood Road hillside', '樂活道斜坡', 0.18],
        [1195, 'Uphill left · Broadwood Road', '上斜左轉 · 樂活道', 0, 1166],
        [1380, 'Broadwood Road → Link Road', '樂活道 → 連道', 0, 1350],
        [1939, 'Hong Kong Stadium', '香港大球場'],
        [2023, 'Stadium Path · road end', '大球場徑 · 路盡頭', 0, 1995],
      ]
    : [
        [6, 'Hawthorn Road', '荷塘道'],
        [255, 'Tight left · Blue Pool Road', '急左彎 · 藍塘道', 0, 224],
        [1642, 'Return right · Holly Road', '回程右轉 · 冬青道', 0, 1610],
        [1771, 'Uphill left · Hawthorn Road', '上斜左轉 · 荷塘道', 0, 1758],
        [1841, '15 Hawthorn Road · test centre', '荷塘道15號 · 駕駛考試中心', -0.17, 1808],
        [1866, 'Test centre · training yard', '駕駛考試中心 · 練習場', 0, 1808],
        [1860, 'Shan Kwong Road entrance', '山光道入口', 0.02, 1808],
        [298, 'Blue Pool Road · Moulin Court', '藍塘道 · 玫林別墅'],
        [838, 'Friendship Court shops', '友誼大廈商舖', -0.5],
        [1385, 'Sing Woo Road · Le Cachet', '成和道 · 嘉逸軒'],
        [1683, 'Holly Court', '冬青道 · 冬青閣'],
        [458, 'Blue Pool Road · The Hampton', '藍塘道 · The Hampton', 0.55],
        [1082, 'Sing Woo Road shops', '成和道商舖', -0.41],
        [1687, 'Holly Road arcade', '冬青道騎樓', 0.36],
        [933, 'Blue Pool Road crossing', '藍塘道過路處'],
      ]
  const drill = pedestrianPractice(c.van)
  locations.push([
    drill.crossing,
    'Pedestrian hazard · ' + (c.van ? 'Caroline Hill Road' : 'Blue Pool Road'),
    '行人危險預判 · ' + (c.van ? '加路連山道' : '藍塘道'),
    0,
    drill.start,
  ])
  for (const control of path.controls) {
    if (control.kind !== 'give' || control.line) continue
    const leg = path.legs.findLastIndex((l) => l.s <= control.s)
    locations.push([
      Math.round(control.s - 11),
      'Give Way · ' + path.name(leg, false),
      '讓路 · ' + path.name(leg, true),
    ])
  }
  locations.sort((a, b) => a[0] - b[0])
  const landmark = locations.find((l) => l[0] === highlight)
  const practiseFrom = landmark?.[4]
  const [pinned, pin] = useState(false)
  const [preview, showPreview] = useState(false)
  const [streetOpen, showStreet] = useState(false)
  const profile = React.useMemo(() => {
    const count = Math.ceil(path.length / 4)
    const samples = Array.from({ length: count + 1 }, (_, i) =>
      path.height(path.at((i / count) * path.length, lane)),
    )
    const ceiling = Math.ceil(Math.max(...samples) / 10) * 10
    const line = samples.map((y, i) => [(i / count) * 500, 65 - (60 * y) / ceiling].join(',')).join(' ')
    return { line, ceiling }
  }, [path])
  const d = Math.min(path.length, selected ?? progress ?? 0)
  const p = path.laneAt(d),
    h = path.height(p)
  const grade = 100 * path.grade(p, vehicle(c).wheelbase)
  const leg = path.legs.findLastIndex((l) => l.s <= d)
  const title = c.zh ? '路線海拔' : 'Route elevation'
  const reference = previewEye(c.van, highlight)
  const sample =
    reference ??
    (selected === undefined && position ? position : { ...p, a: p.a + (landmark?.[3] ?? 0) })
  const { external, embed } = streetView(sample, import.meta.env.VITE_GOOGLE_MAPS_EMBED_KEY)
  const viewTitle = c.zh ? 'Google 街景' : 'Google Street View'
  const boxDistances = path.controls.filter((c) => c.box).map((c) => Math.max(0, Math.round(c.s - 12)))
  const crossingDistances = path.crossings
    .filter((c) => c.kind <= 31)
    .map((c) => Math.max(0, Math.round(c.s - 13)))
  const jump = () => {
    select(boxDistances.find((x) => x > d + 1) ?? boxDistances[0])
    pin(true)
  }
  const label = path.name(leg, c.zh) + ' · ' + Math.round(d) + ' m'
  const detail =
    h.toFixed(1) +
    ' m  ·  ' +
    (grade >= 0.05 ? '+' : '') +
    (Math.abs(grade) < 0.05 ? 0 : grade).toFixed(1) +
    '%'
  const link = (
    <a href={external} target="_blank" rel="noopener noreferrer">
      <ExternalLink size={14} />
      {viewTitle}
    </a>
  )
  if (streetOpen && embed)
    return (
      <section className="streetPanel">
        <div className="referenceTools">
          <button onClick={() => showStreet(false)}>{c.zh ? '返回路線' : 'Back to route'}</button>
          {link}
        </div>
        <iframe
          title={viewTitle}
          src={embed}
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
        <small>
          {c.zh ? '附近街景可能與所選路段不同。' : 'The nearest panorama may be on a different street.'}
        </small>
      </section>
    )
  return (
    <>
      {preview ? (
        <React.Suspense fallback={<div className="approach" />}>
          <Approach c={c} distance={d} landmark={highlight} look={landmark?.[3]} />
        </React.Suspense>
      ) : (
        <div className={children ? 'preview' : 'driveMap'}>
          <RouteMap c={c} p={position} sample={selected !== undefined || !position ? p : undefined} />
          {children}
        </div>
      )}
      <section className="profile">
        <div>
          <b>{title}</b>
          {children ? (
            <select
              className="streetStops"
              aria-label={c.zh ? '沿途地標' : 'Street landmarks'}
              value={highlight ?? ''}
              onChange={(event) => {
                const s = Number(event.currentTarget.value)
                setHighlight(s)
                selectDistance(s)
                pin(true)
                showPreview(true)
              }}
            >
              <option disabled value="">
                {c.zh ? '查看沿途地標' : 'Street landmarks'}
              </option>
              {locations.map(([s, en, zh]) => (
                <option key={s} value={s}>
                  {c.zh ? zh : en}
                </option>
              ))}
            </select>
          ) : (
            <span>{c.zh ? '模擬坡度' : 'Simulated grade'}</span>
          )}
        </div>
        <div className="terrainChart">
          <svg viewBox="0 0 500 68" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 5H500 M0 35H500 M0 65H500" stroke="#ffffff20" strokeDasharray="4 4" />
            <polygon points={'0,65 ' + profile.line + ' 500,65'} fill="#71e2ce20" />
            <polyline
              points={profile.line}
              stroke="#71e2ce"
              strokeWidth="2"
              fill="none"
              vectorEffect="non-scaling-stroke"
            />
            <path d={'M' + (500 * d) / path.length + ' 0V68'} stroke="#fff" strokeWidth="1.5" />
          </svg>
          <i
            style={{
              left: (100 * d) / path.length + '%',
              top: ((65 - (60 * h) / profile.ceiling) / 68) * 100 + '%',
            }}
          />
          <input
            type="range"
            min={0}
            max={Math.round(path.length)}
            step={1}
            value={d}
            aria-label={title}
            aria-valuetext={label + ' · ' + detail}
            onPointerDown={() => pin(true)}
            onChange={(event) => {
              pin(true)
              select(event.currentTarget.valueAsNumber)
            }}
            onPointerMove={(event) => {
              if (!pinned && event.pointerType === 'mouse') {
                const box = event.currentTarget.getBoundingClientRect()
                select(
                  Math.round(
                    path.length * Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)),
                  ),
                )
              }
            }}
          />
        </div>
        <div>
          <span>{label}</span>
          <strong>{detail}</strong>
        </div>
        <div className="referenceTools">
          {boxDistances.length > 0 && (
            <button onClick={jump}>
              <Grid2X2 size={14} />
              {c.zh ? '下一個黃格' : 'Next yellow box'}
            </button>
          )}
          {children && crossingDistances.length > 0 && (
            <button
              type="button"
              onClick={() => {
                select(crossingDistances.find((x) => x > d + 1) ?? crossingDistances[0])
                pin(true)
                showPreview(true)
              }}
            >
              {c.zh ? '下一個過路處' : 'Next crossing'}
            </button>
          )}
          {children && (
            <button type="button" onClick={() => showPreview(!preview)}>
              {preview ? (c.zh ? '路線圖' : 'Route map') : c.zh ? '駕駛視角' : 'Driver view'}
            </button>
          )}
          {position && selected !== undefined && (
            <button
              onClick={() => {
                select(undefined)
                pin(false)
              }}
            >
              {c.zh ? '回到車輛' : 'My car'}
            </button>
          )}
          {embed ? (
            <button onClick={() => showStreet(true)}>
              <ScanEye size={14} />
              {viewTitle}
            </button>
          ) : (
            link
          )}
        </div>
        {onPractise && practiseFrom !== undefined && (
          <button
            type="button"
            className="turnPractice secondary"
            onClick={() => onPractise(practiseFrom)}
          >
            {practiseFrom === drill.start
              ? c.zh
                ? '練習留意橫過馬路的行人 · 引導模式'
                : 'Practise spotting pedestrians · Guided'
              : !c.van && practiseFrom === 1808
                ? c.zh
                  ? '練習返回考試中心 · 引導模式'
                  : 'Practise the finish · Guided'
                : c.zh
                  ? '練習此彎位 · 引導模式'
                  : 'Practise this turn · Guided'}{' '}
            <ArrowRight size={16} />
          </button>
        )}
      </section>
    </>
  )
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <article>
        <header>
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </article>
    </dialog>
  )
}
const bindings = [
  ['W ↑ / S ↓', 'Accelerate / brake', '油門 / 腳掣'],
  ['A ← / D →', 'Steer left / right', '左轉 / 右轉'],
  ['Space', 'Toggle handbrake', '手掣'],
  ['Z / C / V', 'Signal left / right / cancel', '左燈 / 右燈 / 取消'],
  ['Q / E / X', 'Left / right / rear mirror', '左 / 右 / 中鏡'],
  ['Shift + Q / E', 'Shoulder check', '望左 / 右盲點'],
  ['PgUp / PgDn', 'Look up / down', '抬頭 / 低頭'],
  ['Shift', 'Clutch (hold to disengage)', '極力子（按住分離）'],
  ['B + W', 'Hold the bite point with gentle throttle', '半聯動並輕踩油門'],
  ['1 – 6 / N / R', 'Manual gear / neutral / reverse', '手波 / 空波 / 後波'],
  ['1 / N / R / P', 'Auto drive / neutral / reverse / park', '自動波前進 / 空波 / 後波 / 泊車'],
  ['I', 'Restart engine after a stall', '死火後重新啟動'],
  ['F / H', 'Flash headlights / hazards', '閃高燈 / 危險警告燈'],
  ['G', 'Overhead / cockpit', '俯視 / 駕駛座'],
  ['M / Esc', 'Map / pause', '地圖 / 暫停'],
]
type SettingsProps = { c: Config; change: (patch: Partial<Config>) => void }

export function RenderSettings({ c, change }: SettingsProps) {
  const { zh } = c
  return (
    <section className="renderSettings">
      {(['renderingDistance', 'resolutionCap'] as const).map((key) => {
        const distance = key === 'renderingDistance'
        const options = distance ? levels.map((level) => level.radius) : caps
        return (
          <label className="axis" key={key}>
            {distance ? (zh ? '渲染距離' : 'Rendering distance') : zh ? '解像度上限' : 'Resolution cap'}
            <select value={c[key] ?? 0} onChange={(e) => change({ [key]: Number(e.target.value) })}>
              <option value={0}>{zh ? '自動' : 'Auto'}</option>
              {options.map((value) => (
                <option key={value} value={value}>
                  {value} {distance ? 'm' : 'px'}
                </option>
              ))}
            </select>
          </label>
        )
      })}
      <p>
        {zh
          ? '自動模式會根據畫面流暢度調整建築物的顯示距離及畫面寬度上限。'
          : 'Auto adjusts building distance and maximum render width to match your frame rate.'}
      </p>
    </section>
  )
}

export function Controls({ c, change }: SettingsProps) {
  const { zh } = c
  const [pad, setPad] = useState(false)
  return (
    <>
      <p className="touchHelp">
        {zh
          ? '左手在轉向條上左右滑動，越近兩端轉得越急，放手回正。右手按油門或腳掣，向上滑加力，向下滑減力，放手鬆開。兩手可同時操作。'
          : 'Slide along the steering bar with your left thumb. The ends turn more sharply. Release to straighten. Hold Gas or Brake with your right thumb and slide up for more pressure or down for less. Release to lift your foot.'}
      </p>
      <RenderSettings c={c} change={change} />
      <p>
        {zh
          ? '在擋風玻璃上拖曳可環顧四周。向上拖曳可看近處的交通燈，放手回正。標準控制器可用右搖桿。'
          : 'Drag across the windscreen to look around. Drag up to see a nearby traffic light. Release to centre. On a gamepad, use the right stick.'}
      </p>
      <div className="tabs">
        <button className={!pad ? 'chosen' : ''} onClick={() => setPad(false)}>
          <Keyboard />
          {zh ? '鍵盤' : 'Keyboard'}
        </button>
        <button className={pad ? 'chosen' : ''} onClick={() => setPad(true)}>
          <Gamepad2 />
          {zh ? '控制器' : 'Controller'}
        </button>
      </div>
      {!pad ? (
        <>
          <div className="keygrid">
            {bindings.map(([key, en, tc]) => (
              <div key={key}>
                <kbd>{key}</kbd>
                <span>{zh ? tc : en}</span>
              </div>
            ))}
          </div>
          <p>
            {zh
              ? '手波以一波及踩下極力子開始。按住 B 及 W 緩慢起步，放開 B 接合極力子。開啟輔助時，可直接按數字鍵轉波。關閉輔助或模擬路試時，轉波及停車前按住 Shift。'
              : 'Manuals start in first with the clutch down. Hold B + W for a gentle start, then release B. With clutch assist, press a number to shift. Without it, hold Shift to change gear and before stopping. Mock tests always use manual clutch control.'}
          </p>
        </>
      ) : (
        <PadSettings zh={zh} />
      )}
    </>
  )
}
type Mapping = Record<string, { axis: number; min: number; max: number }>
export const readMap = () => getSaved<Mapping>('axes', {})
function PadSettings({ zh }: { zh: boolean }) {
  const [m, setM] = useState(readMap),
    [pad, setPad] = useState<Gamepad | null>(null)
  useEffect(() => {
    const i = setInterval(() => setPad(navigator.getGamepads?.().find((x) => x?.connected) ?? null), 120)
    return () => clearInterval(i)
  }, [])
  return (
    <>
      <p>
        {zh
          ? '標準控制器用左搖桿轉向，RT 油門，LT 腳掣，LB 極力子，A / B 轉波。設定極力子踏板軸後，踏板會直接控制極力子。'
          : 'Standard pad uses left stick to steer, RT for throttle, LT for brake, LB for clutch and A / B to shift. For a wheel, assign axes and record both endpoints. A mapped clutch pedal takes over from the keyboard assist.'}
      </p>
      <p>
        {pad?.id ??
          (zh ? '請連接控制器及按鍵' : 'Connect a controller and press a button to detect it.')}
      </p>
      {['steer', 'throttle', 'brake', 'clutch'].map((k, i) => {
        const a = m[k] ?? { axis: -1, min: -1, max: 1 }
        const val = pad?.axes[a.axis] ?? 0
        const update = (v: Partial<typeof a>) => {
          const b = { ...m, [k]: { ...a, ...v } }
          setM(b)
          save('axes', b)
        }
        return (
          <div className="axis" key={k}>
            <strong>{zh ? ['轉向', '油門', '腳掣', '極力子'][i] : k}</strong>
            <select value={a.axis} onChange={(e) => update({ axis: +e.target.value })}>
              <option value="-1">{zh ? '預設' : 'Default'}</option>
              {pad?.axes.map((x, j) => (
                <option value={j} key={j}>
                  {j} · {x.toFixed(2)}
                </option>
              ))}
            </select>
            <button disabled={a.axis < 0} onClick={() => update({ min: val })}>
              {zh ? (i ? '放開' : '最左') : i ? 'Rest' : 'Left'} {a.min.toFixed(1)}
            </button>
            <button disabled={a.axis < 0} onClick={() => update({ max: val })}>
              {zh ? (i ? '踩盡' : '最右') : i ? 'Full' : 'Right'} {a.max.toFixed(1)}
            </button>
          </div>
        )
      })}
    </>
  )
}
const modes = ['free', 'guided', 'mock'] as const
const modeText = [
  ['Free practice', 'Guided practice', 'Mock test'],
  ['自由練習', '指導練習', '模擬路試'],
]
function Gear({ manual }: { manual: boolean }) {
  return manual ? (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M5 6V18 M12 6V18 M19 6V12H5" />
      {[
        [5, 5],
        [12, 5],
        [19, 5],
        [5, 19],
        [12, 19],
      ].map(([x, y]) => (
        <circle key={x + y * 10} cx={x} cy={y} r="1.6" fill="currentColor" />
      ))}
    </svg>
  ) : (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 8a9 9 0 1 1 0 8M1 7l3 2 3-3M9 16l3-8 3 8m-5-3h4" />
    </svg>
  )
}
function Status({ r, zh }: { r: Report; zh: boolean }) {
  const t = r.failed
    ? ['Failed', '未通過']
    : !r.done
      ? ['Incomplete', '未完成']
      : r.assisted
        ? ['Assisted', '輔助完成']
        : r.c.mode === 'mock'
          ? ['Passed', '合格']
          : ['Completed', '已完成']
  return <b className={r.failed ? 'red' : ''}>{t[+zh]}</b>
}
// This is a fixed content cutoff. Change it only when updating the source
// data and rule references. Rebuilding or opening the app does not refresh them.
const contentCutoff = '2026-12-21'
function PracticeDisclaimer({ zh }: { zh: boolean }) {
  const date = new Date(contentCutoff).toLocaleDateString(zh ? 'zh-HK' : 'en-GB', {
    dateStyle: 'long',
    timeZone: 'UTC',
  })
  return (
    <div className="practiceDisclaimer">
      <strong>
        <Info aria-hidden="true" />
        {zh ? '只供熟習路線及駕駛操作' : 'For familiarisation only'}
      </strong>
      <p>
        {zh
          ? '學神 Hodgson 是非官方模擬器，只供熟習香港路試路線及駕駛操作，不能取代合資格駕駛教師的專業指導。'
          : 'Hodgson is an unofficial simulator for practising Hong Kong driving test routes and manoeuvres. It cannot replace professional driving lessons.'}
      </p>
      <p>
        {zh
          ? '模擬器示範的技巧可能與駕駛教師所教的不同，模擬評分準則亦可能與考牌主任在實際路試中採用的準則有別。模擬成績不能預測或保證你會合格。'
          : 'The techniques shown may differ from those your driving instructor teaches. Our scoring criteria may differ from those your examiner applies. A simulated score cannot predict or guarantee a pass.'}
      </p>
      <p>
        {zh ? '本版本只採用截至 ' : 'We used road data and rules available to us on '}
        <time dateTime={contentCutoff}>{date}</time>
        {zh
          ? ' 可取得的道路資料及規則。路況及考試要求可能已更改。請依照運輸署最新指引，並在路試時遵從考牌主任的指示。'
          : '. Road conditions and test requirements may have changed. Follow current Transport Department guidance and your examiner’s instructions during the test.'}
      </p>
      <p>
        {zh
          ? '在法律許可的範圍內，我們對你的路試結果及因依賴學神 Hodgson 而引致的任何損失或損害概不負責。'
          : 'To the extent permitted by law, we accept no responsibility for your test result or for any loss or damage caused by relying on Hodgson.'}
      </p>
    </div>
  )
}
const readingSeconds = 3
function GraphicsNotice({ zh }: { zh: boolean }) {
  return (
    <p>
      {zh
        ? '駕駛需要 WebGL 2。建議開啟瀏覽器的硬件加速，讓駕駛和重播更流暢。'
        : 'Driving requires WebGL 2. Enable browser hardware acceleration for smoother driving and replays.'}
    </p>
  )
}

function RetentionNotice({ zh, signedIn }: { zh: boolean; signedIn: boolean }) {
  if (signedIn)
    return (
      <>
        <p>
          <strong>{zh ? '雲端紀錄' : 'Cloud history'}</strong>
          {zh
            ? '由行程成功儲存到雲端起計。報告和重播分開計算。'
            : ' Each timer starts when the drive is saved to the cloud. Reports and replays have separate limits.'}
        </p>
        <p>
          {zh
            ? '每份報告最多保留 15 日。已有 10 份時，再儲存新行程就會刪除最舊的一份。'
            : 'Each report lasts up to 15 days. If you already have 10 reports, saving a new drive removes the oldest report.'}
        </p>
        <p>
          {zh
            ? '每段重播最多保留 7 日。已有 3 段時，再儲存新行程就會刪除最舊的一段，報告仍可查看。'
            : 'Each replay lasts up to 7 days. If you already have 3 replays, saving a new drive removes the oldest replay. Its report stays available until it reaches its own limit.'}
        </p>
        <p>
          <strong>{zh ? '上傳未完成' : 'Pending uploads'}</strong>
          {zh
            ? '如行程已暫存在本機，請在行程開始後 7 日內，於同一裝置及瀏覽器登入原有帳戶，繼續上傳。'
            : ' If a local copy was saved, return within 7 days of starting the drive. Use the same device, browser and account to resume the upload.'}
        </p>
      </>
    )
  return (
    <p>
      <strong>{zh ? '訪客紀錄' : 'Guest history'}</strong>
      {zh
        ? '只在本機保留最近 10 份報告及重播，不設期限。清除網站資料會刪除紀錄，登入後亦不會上傳。'
        : ' keeps the latest 10 reports and replays on this device with no time limit. Clearing site data removes them. Signing in leaves them on this device.'}
    </p>
  )
}

function VideoNotice({ zh }: { zh: boolean }) {
  return (
    <p>
      {zh
        ? '想保留影片？請在重播到期或被取代前開啟「重播」，按「錄影」，再按「停止並儲存」。'
        : 'To keep a video, open Replay, choose Record clip, then Stop & save before the replay expires or is replaced.'}
    </p>
  )
}

function DisclaimerCheck({
  retry,
  zh,
  signedIn,
  onConfirm,
}: {
  zh: boolean
  signedIn: boolean
  retry: boolean
  onConfirm: () => void
}) {
  const [seconds, setSeconds] = useState(retry ? 0 : readingSeconds)
  const [checked, setChecked] = useState(false)
  useEffect(() => {
    if (!seconds) return
    // Count only time spent with the notice visible.
    let timer: number
    function schedule() {
      window.clearTimeout(timer)
      if (!document.hidden) timer = window.setTimeout(() => setSeconds(seconds - 1), 1000)
    }
    schedule()
    document.addEventListener('visibilitychange', schedule)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [seconds])
  return (
    <>
      <GraphicsNotice zh={zh} />
      <RetentionNotice zh={zh} signedIn={signedIn} />
      <PracticeDisclaimer zh={zh} />
      <label className="noticeCheck">
        <input
          type="checkbox"
          disabled={seconds > 0}
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
        />
        {zh ? '我已閱讀並明白以上免責聲明。' : 'I have read and understood this disclaimer.'}
      </label>
      <button className="cta full" disabled={seconds > 0 || !checked} onClick={onConfirm}>
        {seconds > 0 ? (
          <>
            <Clock3 aria-hidden="true" />
            {zh ? `${seconds} 秒後可勾選方格` : `Checkbox unlocks in ${seconds}s`}
          </>
        ) : (
          <>
            {zh ? '開始駕駛' : 'Start driving'}
            <ArrowRight aria-hidden="true" />
          </>
        )}
      </button>
    </>
  )
}
function App() {
  const [c, setC] = useState(() => ({
    ...defaults,
    manual: false,
    traffic: 'low' as const,
    zh: /^zh-(?:HK|TW|Hant)(?:-|$)/i.test(navigator.language),
    ...getSaved<Partial<Config>>('prefs', {}),
  }))
  const { zh, manual, van, sound } = c,
    T = (a: string, b: string) => (zh ? b : a),
    v = vehicle(c),
    r = route(c),
    place = area(van)
  const [modal, open] = useState(
      cloud && new URLSearchParams(location.search).has('code') ? 'history' : '',
    ),
    [driving, setDriving] = useState(false),
    [report, setReport] = useState<Report>(),
    [replay, setReplay] = useState<number>()
  const [localDrives, setHistory] = useState(() => guestHistory().slice(0, historyLimit))
  useEffect(() => {
    const sync = () => setHistory(guestHistory().slice(0, historyLimit))
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'history' || e.key === null) sync()
    }
    window.addEventListener('storage', onStorage)
    if (guestHistory().length > historyLimit)
      void withGuestHistory(async () => {
        const previous = guestHistory()
        if (previous.length > historyLimit && save('history', previous.slice(0, historyLimit))) {
          sync()
          for (const item of previous.slice(historyLimit))
            await replayStore(item.when, undefined, true).catch(() => {})
        }
      }).catch(sync)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
  const [filter, setFilter] = useState(''),
    [warning, setWarning] = useState('')
  const [account, setAccount] = useState<{ id: string; email?: string }>()
  const owner = useRef<string | undefined>(undefined)
  const driveOwner = useRef<string | undefined>(undefined)
  const [remote, setRemote] = useState<HistoryEntry[]>([])
  const queue = useRef<PendingDrives | undefined>(undefined)
  const [uploads, setUploads] = useState<SaveStatus[]>([])
  const pending = uploads.filter((job) => job.state !== 'saved')
  const saving = pending.some((job) => job.state === 'saving')
  const [guestSave, setGuestSave] = useState<{ when: number; state: 'saving' | 'local' | 'failed' }>()
  useEffect(() => {
    if (guestSave?.state !== 'saving') return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [guestSave])
  const [loading, setLoading] = useState(false)
  const [cloudError, setCloudError] = useState(false)
  const history: HistoryEntry[] = account ? remote : localDrives
  const expiryDate = (date: string) =>
    new Date(date).toLocaleString(zh ? 'zh-HK' : 'en-HK', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  const reportOnly = (h: HistoryEntry) =>
    !!account && (!h.replayUntil || Date.parse(h.replayUntil) <= Date.now())
  useEffect(() => {
    if (!cloud) return
    const { data } = cloud.auth.onAuthStateChange((_event, session) => {
      const user = session?.user
      if (owner.current !== user?.id) {
        queue.current?.stop()
        queue.current = undefined
        setUploads([])
        setGuestSave(undefined)
        owner.current = user?.id
        if (user) {
          queue.current = new PendingDrives(user.id, setUploads)
          void queue.current.start()
        }
        setAccount(user)
        setRemote([])
        setReport(undefined)
        setReplay(undefined)
        setCloudError(false)
        open((current) => (current === 'report' ? 'history' : current))
      }
    })
    return () => {
      queue.current?.stop()
      data.subscription.unsubscribe()
    }
  }, [])
  useEffect(() => {
    if (!account || modal !== 'history' || saving) return
    let active = true
    setLoading(true)
    setCloudError(false)
    listDrives(account.id)
      .then((rows) => {
        if (active) setRemote(rows)
      })
      .catch(() => {
        if (active) setCloudError(true)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [account, modal, saving])
  async function signInOut() {
    if (!cloud) return
    if (
      account &&
      pending.some((job) => !job.backedUp) &&
      !window.confirm(
        T(
          'An unsaved drive has no backup. Signing out will lose it. Sign out anyway?',
          '有行程尚未儲存且沒有備份，登出後將會遺失。仍要登出嗎？',
        ),
      )
    )
      return
    setCloudError(false)
    try {
      const { error } = account
        ? await cloud.auth.signOut({ scope: 'local' })
        : await cloud.auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo: location.origin + '/' },
          })
      if (error) throw error
    } catch {
      setCloudError(true)
    }
  }
  function uploadNotice(job: SaveStatus) {
    const messages = {
      paused: T(
        'Sync paused. Resume here or reopen the app to sync automatically.',
        '已暫停同步。可在此繼續，或重新開啟網站自動同步。',
      ),
      saving: T('Saving drive…', '儲存行程中…'),
      saved: T('Saved to cloud', '已儲存至雲端'),
      offline: T(
        'Waiting for connection. Upload resumes when online.',
        '等待網絡連線，連線後會自動上傳。',
      ),
      retrying: T('Upload interrupted. Retrying automatically…', '上傳中斷，正在自動重試…'),
      failed: T('Cloud save not confirmed. Please retry.', '未能確認雲端儲存，請重試。'),
      auth: T(
        'Sign back in with the same account to finish saving.',
        '請用同一帳戶重新登入以完成儲存。',
      ),
      rejected: T(
        'This recording could not be uploaded. Save a video from Replay before leaving.',
        '未能上傳此重播。離開前請從重播儲存影片。',
      ),
    }
    const stopped = job.state !== 'saved' && job.state !== 'saving'
    const canDefer = job.backedUp && ['offline', 'retrying', 'failed'].includes(job.state)
    const deadline = expiryDate(new Date(job.when + 7 * 86400000).toISOString())
    return (
      <div
        className="saveNotice"
        data-risk={stopped ? (job.backedUp ? 'backed-up' : 'unsaved') : undefined}
        key={job.when}
      >
        <div role="status">
          {stopped && (
            <strong>
              {job.backedUp
                ? T('Drive backed up on this device', '行程已暫存於此裝置')
                : T('Drive not saved. Keep this tab open.', '行程尚未儲存，請勿離開。')}
            </strong>
          )}
          {messages[job.state]}
          {stopped && (
            <small>
              {job.backedUp
                ? T(
                    `You can leave this page. Return to this account in the same browser on this device before ${deadline}. Clearing site data removes the backup.`,
                    `你可以安心離開此頁面。請於 ${deadline} 前使用同一裝置及瀏覽器登入此帳戶。清除網站資料會刪除備份。`,
                  )
                : T(
                    'Closing or refreshing may lose this drive. Check your connection and free up storage before retrying.',
                    '離開或重新整理頁面可能會令此行程遺失。請檢查網絡連線或騰出儲存空間，再重試。',
                  )}
            </small>
          )}
        </div>
        {stopped && (
          <>
            {job.state !== 'rejected' && (
              <button onClick={() => void queue.current?.retry(job.when)}>
                {job.state === 'paused'
                  ? T('Resume sync', '繼續同步')
                  : job.backedUp
                    ? T('Retry now', '立即重試')
                    : T('Retry save', '重新儲存')}
              </button>
            )}
            {canDefer && (
              <button onClick={() => queue.current?.defer(job.when)}>
                {T('Sync later', '稍後同步')}
              </button>
            )}
            <button
              onClick={() => {
                if (
                  window.confirm(
                    T(
                      'Discard this pending save? It may be your only copy.',
                      '放棄此待儲存行程？這可能是唯一的副本。',
                    ),
                  )
                )
                  void queue.current
                    ?.discard(job.when)
                    .catch(() => setWarning(T('Could not remove backup.', '未能移除備份。')))
              }}
            >
              {T('Discard pending save', '放棄待儲存行程')}
            </button>
          </>
        )}
      </div>
    )
  }
  function change(x: Partial<Config>) {
    const b = { ...c, ...x }
    setC(b)
    save('prefs', b)
  }
  useEffect(() => {
    document.documentElement.lang = zh ? 'zh-HK' : 'en'
  }, [zh])
  const titles: Record<string, string> = {
    history: T('Drive history', '駕駛紀錄'),
    controls: T('Controls', '操作指南'),
    route: T('Route preview', '路線預覽'),
    report: T('Drive report', '駕駛報告'),
    info: T('About Hodgson', '關於學神 Hodgson'),
  }
  const [practiceStart, setPracticeStart] = useState<number>()
  const [pendingStart, setPendingStart] = useState<{ distance?: number; retry?: Config }>()
  const start = (distance?: number) => setPendingStart({ distance })
  const displaySettings = { renderingDistance: c.renderingDistance, resolutionCap: c.resolutionCap }
  const leaveDisplay = useRef<(() => void) | undefined>(undefined)
  useEffect(() => {
    if (driving) return () => leaveDisplay.current?.()
  }, [driving])
  const acknowledged = useRef(false)
  const confirmStart = () => {
    if (!pendingStart) return
    acknowledged.current = true
    if (pendingStart.retry) change({ ...pendingStart.retry, sound, zh, ...displaySettings })
    setPracticeStart(pendingStart.distance)
    setPendingStart(undefined)
    open('')
    setWarning('')
    setReplay(undefined)
    driveOwner.current = owner.current
    leaveDisplay.current = enterDriveDisplay()
    setDriving(true)
  }
  function finish(data: Report) {
    setDriving(false)
    setReport(data)
    open('report')
    if (driveOwner.current !== owner.current) {
      setWarning(T('Account changed. This drive was not saved.', '帳戶已更改，未能儲存行程。'))
      return
    }
    if (driveOwner.current) {
      void queue.current?.enqueue(data)
      return
    }
    void saveGuest(data)
  }
  async function saveGuest(data: Report) {
    setGuestSave({ when: data.when, state: 'saving' })
    let complete = false
    try {
      await withGuestHistory(async () => {
        const others = guestHistory().filter((h) => h.when !== data.when)
        const all = [{ ...data, frames: [] }, ...others]
        const updated = all.slice(0, historyLimit)
        const stored = save('history', updated)
        setHistory(updated)
        if (!stored) return
        // A failed replay write must not strand the evicted replay on retry.
        for (const item of all.slice(historyLimit))
          await replayStore(item.when, undefined, true).catch(() => {})
        await replayStore(data.when, data.frames)
        complete = true
      })
    } catch {
      // The current report remains playable even if local storage is unavailable.
    }
    setGuestSave((last) =>
      last?.when === data.when ? { when: data.when, state: complete ? 'local' : 'failed' } : last,
    )
  }
  if (driving || replay !== undefined)
    return (
      <React.Suspense fallback={<div className="loading">{T('Loading streets…', '載入街道中…')}</div>}>
        <DriveScreen
          c={
            replay !== undefined
              ? { ...report!.c, zh, sound, ...displaySettings }
              : practiceStart !== undefined
                ? { ...c, mode: 'guided', yard: false }
                : c
          }
          practiceStart={replay === undefined ? practiceStart : undefined}
          finish={finish}
          exit={() => {
            setDriving(false)
            setReplay(undefined)
          }}
          replay={replay === undefined ? undefined : { frames: report!.frames, at: replay }}
          change={change}
        />
      </React.Suspense>
    )
  const desc = T('Class ', '類別 ') + v.licence
  const loc = place[+zh],
    road = place[2 + +zh],
    km = (r.length / 1000).toFixed(2) + ' km'
  return (
    <main className="home">
      <div className="hero">
        <header className="nav wrap">
          <div className="brand">
            <img src={import.meta.env.BASE_URL + 'learner.svg'} alt="學" />神<span>Hodgson</span>
          </div>
          <nav>
            <button className="active" aria-current="page" onClick={() => open('')}>
              <CarFront />
              {T('Simulator', '模擬駕駛')}
            </button>
            <button onClick={() => open('history')}>
              <History />
              {T('History', '紀錄')}
              {pending.length > 0 && <span> ({pending.length})</span>}
            </button>
            <button onClick={() => open('controls')}>
              <Keyboard />
              {T('Controls', '操作')}
            </button>
          </nav>
          <div className="options">
            <button
              className="icon"
              aria-label={sound ? 'Mute' : 'Unmute'}
              onClick={() => change({ sound: !sound })}
            >
              {sound ? <Volume2 /> : <VolumeX />}
            </button>
            <i />
            <button onClick={() => change({ zh: !zh })}>
              <Globe />
              {zh ? 'EN' : '繁中'}
            </button>
          </div>
        </header>
        <div className="heroText wrap">
          <div className="heroRoute" aria-hidden="true">
            <RouteMap c={c} />
          </div>
          <div className="eyebrow">
            <i />
            {zh ? 'HONG KONG DRIVING TEST' : '香港模擬駕駛考試'}
          </div>
          <h1 className={zh ? 'traditional' : ''}>
            {T('Hong Kong', '香港模擬')}
            <br />
            {T('Driving Test', '駕駛考試')}
          </h1>
          <button className="heroLink" onClick={() => open('route')}>
            <MapPin />
            {loc} <span>/</span> {road}
            <ChevronRight />
          </button>
        </div>
      </div>
      <section className="setup wrap">
        <div>
          <h3>
            <em>01</em>
            {T('Vehicle class', '車輛類別')}
          </h3>
          <div className="vehicleCards">
            {[false, true].map((b, i) => {
              const model = vehicle({ ...c, van: b })
              return (
                <button key={i} aria-pressed={b === van} onClick={() => change({ van: b })}>
                  <small>
                    {T('Class ', '類別 ')}
                    {i + 1}
                  </small>
                  <b>{i ? T('Light goods', '輕型貨車') : T('Private car', '私家車')}</b>
                  <img src={import.meta.env.BASE_URL + model.asset + '.webp'} alt={model.model} />
                  {van === b && (
                    <span className="tick">
                      <Check strokeWidth={3} />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
        <div>
          <h3>
            <em>02</em>
            {T('Transmission', '波箱')}
          </h3>
          <div className="trans gridOptions">
            {[true, false].map((m, i) => (
              <button key={i} onClick={() => change({ manual: m })} aria-pressed={manual === m}>
                <Gear manual={m} />
                {m ? T('Manual', '棍波') : T('Automatic', '自動波')}
                <i />
              </button>
            ))}
          </div>
        </div>
        <div>
          <h3>
            <em>03</em>
            {T('Driving mode', '駕駛模式')}
          </h3>
          <div className="mode gridOptions">
            {modes.map((m, i) => {
              const Icon = [Compass, GraduationCap, ClipboardCheck][i]
              return (
                <button
                  key={m}
                  aria-pressed={m === c.mode}
                  onClick={() => change({ mode: m, yard: m === 'mock' })}
                >
                  <Icon />
                  {modeText[+zh][i]}
                  <i />
                </button>
              )
            })}
          </div>
        </div>
        <section className="trafficChoice" aria-labelledby="trafficLabel">
          <h3 id="trafficLabel">
            <em>04</em>
            {T('Traffic', '車流量')}
          </h3>
          <div role="group" aria-labelledby="trafficLabel">
            {(['low', 'medium', 'high'] as const).map((level, i) => (
              <button
                type="button"
                key={level}
                aria-pressed={(c.traffic ?? 'medium') === level}
                onClick={() => change({ traffic: level })}
              >
                <span aria-hidden="true">
                  {[1, 2, 3].map((n) => (
                    <i key={n} className={n <= i + 1 ? 'active' : ''} />
                  ))}
                </span>
                {zh ? ['低', '中', '高'][i] : ['Low', 'Medium', 'High'][i]}
              </button>
            ))}
          </div>
          <small>
            {T('Varies moving traffic and roadside parking.', '調整行駛中的車輛及路旁停泊車輛的數量。')}
          </small>
        </section>
        {manual && (
          <div className="manualHelp">
            {c.mode === 'mock' ? (
              <strong>
                <span className="keyboardHelp">
                  {T('Mock test · Hold Shift to shift and stop', '模擬路試 · 轉波及停車時按住 Shift')}
                </span>
                <span className="touchHelp">
                  {T('Hold Clutch to shift and stop', '轉波及停車時按住極力子')}
                </span>
              </strong>
            ) : (
              <label>
                <input
                  type="checkbox"
                  checked={!!c.clutchAssist}
                  onChange={(e) => change({ clutchAssist: e.target.checked })}
                />
                {T('Clutch assist', '極力子輔助')}
              </label>
            )}
            <span className="touchHelp">
              {T('Hold Bite and Gas for a gentle start.', '按住半聯動和油門緩慢起步。')}
            </span>
            <span className="keyboardHelp">
              {T(
                'Hold B + W for a gentle start. A controller with analogue triggers may make speed easier to control.',
                '按住 B + W 緩慢起步。使用有類比扳機的控制器或會較易控制車速。',
              )}
            </span>
            <button onClick={() => open('controls')}>
              <Gamepad2 />
              {T('Controls', '操作指南')}
            </button>
          </div>
        )}
        <footer>
          <div className="summary">
            <button
              className="mapBtn"
              aria-label={titles.route}
              onClick={() => open('route')}
              title={titles.route}
            >
              <RouteMap c={c} />
            </button>
            <div>
              <b>
                {v.model} <span>·</span> {desc}
              </b>
              <button onClick={() => open('route')}>
                {c.yard ? T('Practice yard + ', '練習場 + ') : ''}
                {loc} {T('practice route', '模擬路線')} <span>•</span> {km} <ChevronDown />
              </button>
            </div>
          </div>
          <button className="yardBtn" onClick={() => open('route')}>
            <Flag />
            {T('Route & parking', '路線及泊位')}
          </button>
          <button className="info icon" aria-label="About" onClick={() => open('info')}>
            <Info />
          </button>
          <button className="cta" onClick={() => start()}>
            {T('Start driving', '開始駕駛')}
            <ArrowRight />
          </button>
        </footer>
      </section>
      {modal && (
        <Modal title={titles[modal]} close={() => open('')}>
          {modal === 'controls' && <Controls c={c} change={change} />}
          {modal === 'route' && (
            <>
              <ElevationMap c={c} key={String(c.van)} onPractise={start}>
                <div>
                  <small>{T('Practice reconstruction', '練習用重建路線')}</small>
                  <h2>{loc}</h2>
                  <p>
                    {road} · {km}
                  </p>
                  <button className="secondary" onClick={() => change({ van: !van })}>
                    {T('Switch to', '切換至')} {area(!van)[+zh]} <ChevronRight />
                  </button>
                </div>
              </ElevationMap>
              <p>{r.legs.map((l) => (zh ? l.zh : l.name)).join(' → ')}</p>
              <label className="yard">
                <input
                  type="checkbox"
                  checked={c.yard}
                  onChange={(e) => change({ yard: e.target.checked })}
                />
                {van
                  ? T('So Kon Po · three-point turn and left L-parking', '掃桿埔 · 三手軚及左 L 位')
                  : T('Happy Valley · three-point turn and S-parking', '跑馬地 · 三手軚及 S 位')}
              </label>
              <p>
                {T(
                  'Practice layouts are approximate. The examiner may vary the route.',
                  '練習場佈局為模擬估算，考官可按實際情況更改路線。',
                )}
              </p>
              <button className="cta full" onClick={() => open('')}>
                {T('Confirm route', '確認路線')}
                <Check />
              </button>
            </>
          )}
          {modal === 'history' && (
            <>
              {!account && <RetentionNotice zh={zh} signedIn={false} />}
              {cloud && (
                <>
                  <RetentionNotice zh={zh} signedIn />
                  <VideoNotice zh={zh} />
                  <div className="account">
                    <p>
                      {account
                        ? account.email
                        : T(
                            'Google shares your email and basic profile (name and photo) with Supabase Auth. Hodgson displays your email and uses your account ID to sync drives. We request no Gmail, Drive or contacts access.',
                            'Google 會向 Supabase Auth 提供電郵及基本個人資料（姓名和相片）。學神會顯示電郵，並以帳戶識別碼同步行程，不會要求讀取 Gmail、雲端硬碟或通訊錄。',
                          )}
                    </p>
                    <button disabled={saving} onClick={signInOut}>
                      {account ? T('Sign out', '登出') : T('Sign in with Google', '使用 Google 登入')}
                    </button>
                  </div>
                </>
              )}
              {pending.map((job) => (
                <div key={job.when}>
                  <strong>{new Date(job.when).toLocaleString()}</strong>
                  {uploadNotice(job)}
                  {job.state !== 'saving' && (
                    <button
                      className="secondary"
                      onClick={async () => {
                        const current = queue.current
                        try {
                          const copy = await current?.openReport(job.when)
                          if (copy && current === queue.current) {
                            setReport(copy)
                            setWarning('')
                            open('report')
                          }
                        } catch {
                          setCloudError(true)
                        }
                      }}
                    >
                      {T('View pending report', '查看待儲存報告')}
                    </button>
                  )}
                </div>
              ))}
              {cloudError && (
                <p role="alert">
                  {T('Could not connect. Reopen history to retry.', '連線失敗，請重新開啟紀錄再試。')}
                </p>
              )}
              {account && (saving || loading) && (
                <p role="status">{T('Syncing drives…', '同步行程中…')}</p>
              )}
              <div className="tabs">
                {['', '1', '1A', '2', '2A'].map((k) => (
                  <button key={k} className={filter === k ? 'chosen' : ''} onClick={() => setFilter(k)}>
                    {k || T('All', '全部')}
                  </button>
                ))}
              </div>
              {!(account && (saving || loading || cloudError)) &&
                history.filter((h) => !filter || vehicle(h.c).licence === filter).length === 0 && (
                  <div className="empty">
                    <History size={38} />
                    <h2>{T('No drives yet', '尚未有駕駛紀錄')}</h2>
                    <p>
                      {account
                        ? T('Your latest 10 drives will appear here.', '這裡會顯示最近 10 次行程。')
                        : T(
                            'End a drive to save your report on this device.',
                            '結束行程後，駕駛報告會儲存在本機。',
                          )}
                    </p>
                  </div>
                )}
              {history
                .filter((h) => !filter || vehicle(h.c).licence === filter)
                .map((h) => (
                  <button
                    key={h.when}
                    className="hist"
                    onClick={async () => {
                      setWarning('')
                      setCloudError(false)
                      if (reportOnly(h)) {
                        setWarning(
                          T(
                            'Report only. This replay is no longer saved.',
                            '只保留報告，重播已不再儲存。',
                          ),
                        )
                        setReport({ ...h, frames: [] })
                        open('report')
                        return
                      }
                      let frames: Frame[] = []
                      try {
                        frames =
                          (account ? await loadFrames(account.id, h.when) : await replayStore(h.when)) ||
                          []
                      } catch {
                        setWarning(T('Replay unavailable.', '未能載入重播。'))
                      }
                      if (owner.current !== account?.id) return
                      setReport({ ...h, frames })
                      open('report')
                    }}
                  >
                    <span>
                      {vehicle(h.c).licence} · {area(h.c.van)[+zh]}
                      <small>
                        {new Date(h.when).toLocaleString()} · {clock(h.time)}
                      </small>
                      {account && h.reportUntil && (
                        <small>
                          {reportOnly(h)
                            ? T('Report only', '只保留報告')
                            : T('Replay expires by ', '重播最遲至 ') + expiryDate(h.replayUntil!)}
                          {' · '}
                          {T('Report expires by ', '報告最遲至 ')}
                          {expiryDate(h.reportUntil)}
                        </small>
                      )}
                    </span>
                    <Status r={h} zh={zh} />
                    <ChevronRight />
                  </button>
                ))}
            </>
          )}
          {modal === 'report' && report && (
            <>
              <div className="stats">
                <Status r={report} zh={zh} />
                <div>
                  <Clock3 />
                  {clock(report.time)}
                </div>
                <div>
                  <Milestone />
                  {(report.metres / 1000).toFixed(2)} km
                </div>
              </div>
              <p>
                {area(report.c.van)[+zh]} · {vehicle(report.c).model} · {vehicle(report.c).licence} ·{' '}
                {modeText[+zh][modes.indexOf(report.c.mode)]}
              </p>
              {warning && <p>{warning}</p>}
              {uploads.filter((job) => job.when === report.when).map(uploadNotice)}
              {!account && guestSave?.when === report.when && (
                <div className="saveNotice" role="status">
                  {guestSave.state === 'local' ? (
                    T('Saved on this device', '已儲存至本機')
                  ) : guestSave.state === 'saving' ? (
                    T('Saving drive…', '儲存行程中…')
                  ) : (
                    <>
                      {T(
                        'Local save incomplete. Keep this tab open. Free up storage and retry before leaving.',
                        '本機儲存未完成，請勿離開或重新整理。請騰出儲存空間並重試。',
                      )}
                      <button onClick={() => void saveGuest(report)}>
                        {T('Retry save', '重試儲存')}
                      </button>
                    </>
                  )}
                </div>
              )}
              {report.events.length === 0 && (
                <p>{T('No assessment events recorded.', '沒有評核項目。')}</p>
              )}
              {report.events.map((e, i) => (
                <button
                  className={'finding ' + e.grade}
                  key={i}
                  disabled={!report.frames.length}
                  onClick={() => setReplay(Math.max(0, e.time - 4))}
                >
                  <time>{clock(e.time)}</time>
                  <div>
                    <small>
                      {e.street} ·{' '}
                      {zh
                        ? { good: '正確', minor: '輕微', serious: '嚴重', note: '提示' }[e.grade]
                        : e.grade}
                    </small>
                    <b>{e.text}</b>
                    {e.fix && <p>{e.fix}</p>}
                  </div>
                  {!!report.frames.length && <Play />}
                </button>
              ))}
              <p>
                <a href={ruleGuide} target="_blank">
                  {T('Assessment guide', '評核指引')} ↗
                </a>{' '}
                · {T('Practice estimate only', '只供練習參考')}
              </p>
              {!!report.frames.length && <VideoNotice zh={zh} />}
              <div className="tabs">
                {!!report.frames.length && (
                  <button className="chosen" onClick={() => setReplay(0)}>
                    <Play />
                    {T('Replay', '重播')}
                  </button>
                )}
                <button onClick={() => open('history')}>
                  <History />
                  {T('History', '紀錄')}
                </button>
                <button onClick={() => setPendingStart({ retry: report.c })}>
                  <RotateCcw />
                  {T('Retry', '再試')}
                </button>
              </div>
            </>
          )}
          {modal === 'info' && (
            <>
              <h2>學神 Hodgson</h2>
              <PracticeDisclaimer zh={zh} />
              <GraphicsNotice zh={zh} />
              <p>
                {T(
                  'Street layouts are simplified. Route instructions, signal timings and vehicle dimensions are estimates.',
                  '街道布局經過簡化，路線指示、交通燈時間及車輛尺寸均為估算。',
                )}
              </p>
              <p>
                © HKSAR Government · Lands Department ·{' '}
                <a
                  target="_blank"
                  href="https://portal.csdi.gov.hk/geoportal/?datasetId=landsd_rcd_1637211194312_35158&lang=en"
                >
                  CSDI building data
                </a>{' '}
                /{' '}
                <a
                  href="https://data.gov.hk/en-data/dataset/hk-landsd-openmap-3d-visualisation-map-individualised-models"
                  target="_blank"
                  rel="noreferrer"
                >
                  DATA.GOV.HK · Open3Dhk
                </a>
              </p>
              <p>
                © HKSAR Government · Transport Department ·{' '}
                <a
                  href="https://data.gov.hk/en-data/dataset/hk-td-tis_15-road-network-v2"
                  target="_blank"
                >
                  Road Network
                </a>{' '}
                /{' '}
                <a
                  href="https://data.gov.hk/en-data/dataset/hk-td-tis_16-traffic-aids-drawings-v2"
                  target="_blank"
                >
                  Traffic Aids Drawings
                </a>
              </p>
              <p>
                © HKSAR Government ·{' '}
                <a href="https://data.gov.hk/en-data/dataset/hk-cedd-csu-lidar" target="_blank">
                  CEDD LiDAR 2020
                </a>
                {' / '}
                <a
                  href="https://data.gov.hk/en-data/dataset/hk-cedd-csu-cedd-man-made-slopes"
                  target="_blank"
                  rel="noreferrer"
                >
                  CEDD registered slopes
                </a>
                {' / '}
                <a
                  href="https://data.gov.hk/en-data/dataset/hk-landsd-openmap-5m-grid-dtm"
                  target="_blank"
                >
                  Lands Department DTM
                </a>
                {' / '}
                <a
                  target="_blank"
                  rel="noreferrer"
                  href="https://data.gov.hk/en-data/dataset/hk-afcd-afcdlist-habitatmap"
                >
                  AFCD habitat map
                </a>
              </p>
              <p>
                <a href="https://www.driving.com.hk/exam-routes-hongkong" target="_blank">
                  德安駕駛學校 · {T('Route references', '路線參考')}
                </a>{' '}
                ·{' '}
                <a href={ruleGuide} target="_blank">
                  {T('Driving test guide', '考試指引')}
                </a>
              </p>
            </>
          )}
        </Modal>
      )}
      {pendingStart && (
        <Modal title={T('Before you drive', '開始駕駛前')} close={() => setPendingStart(undefined)}>
          <DisclaimerCheck
            retry={!!pendingStart.retry && acknowledged.current}
            zh={zh}
            signedIn={!!account}
            onConfirm={confirmStart}
          />
        </Modal>
      )}
    </main>
  )
}
// Local production previews do not serve Vercel's telemetry endpoints.
const localPreview = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
createRoot(document.getElementById('root')!).render(
  <>
    <App />
    {!localPreview && <Analytics />}
    {!localPreview && <SpeedInsights />}
  </>,
)
