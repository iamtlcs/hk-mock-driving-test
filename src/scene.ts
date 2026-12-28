import { shopLabels } from './storefronts'
import { stencils, stencilRange } from './paint'
import { nativeActor } from './actorModels'
import { directionPanel } from './bluePool'
import { schoolLabel } from './school'
import { unityWeb } from './unityWeb'
import { distanceBudget, caps } from './renderSettings'
import { hawthornLabels, centreCone, centreVehicles } from './hawthorn'
import { stadiumLabels } from './stadium'
import { siteLabels } from './caroline'
import { AdaptiveDetail } from './landmarkRange'
import { type Pose, type Config, type P, vehicle, route } from './world'
import { type Actor, type Frame, actor } from './sim'
import carSurvey from './generated/car.bytes?url'
import vanSurvey from './generated/van.bytes?url'

// Keep only the most recently used survey for replay and graphics recovery.
// Unity copies the bytes into its heap and consumes the label canvas.
let lastSurvey: { van: boolean; bytes: ArrayBuffer } | undefined
async function loadRoute(van: boolean, signal: AbortSignal) {
  let bytes = lastSurvey?.van === van ? lastSurvey.bytes : undefined
  if (!bytes) {
    const response = await fetch(van ? vanSurvey : carSurvey, { signal })
    if (!response.ok) throw Error('Missing street survey')
    bytes = await response.arrayBuffer()
  }
  const length = new DataView(bytes).getUint32(0, true)
  const names = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, length)))
  const survey = new Uint8Array(bytes, 4 + length)
  if (new DataView(bytes, 4 + length).getUint32(0, true) !== 1) throw Error('Unsupported street survey')
  lastSurvey = { van, bytes }
  return { survey, atlas: atlas(van, names) }
}

// Labels and road stencils share one canvas atlas.
function atlas(van: boolean, names: { name: string; zh: string }[]) {
  const texture = document.createElement('canvas')
  texture.width = texture.height = 2048
  const ctx = texture.getContext('2d')!
  const rect = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  rect(0, 0, 2048, 2048, '#fff')
  // Cell zero is split into two strips for the rear and sides of delivery boxes.
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  rect(0, 0, 512, 128, '#ffdd25')
  ctx.fillStyle = '#14533d'
  ctx.font = '900 114px Inter, Arial, sans-serif'
  ctx.fillText('Keeta', 256, 68, 462)
  rect(0, 128, 512, 128, '#e51b75')
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 98px Inter, Arial, sans-serif'
  ctx.fillText('foodpanda', 256, 192, 462)
  ctx.restore()
  // Eight unused cells sit above the shop labels. Resolve the survey
  // names against bilingual route records and share tiles across poles.
  names.forEach(({ name, zh }, index) => {
    const i = index + 1
    ctx.save()
    ctx.translate((i % 4) * 512, Math.floor(i / 4) * 256)
    rect(0, 0, 512, 256, '#faf9ed')
    ctx.strokeStyle = '#181b21'
    ctx.lineWidth = 12
    ctx.strokeRect(11, 11, 490, 234)
    ctx.fillStyle = '#121820'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 88px Arial, sans-serif'
    ctx.fillText(name, 256, 76, 450)
    ctx.font = 'bold 103px HK, sans-serif'
    ctx.fillText(zh, 256, 176, 446)
    ctx.restore()
  })
  const signs = [
    '茶餐廳',
    '香港藥房',
    '便利店',
    '海鮮酒家',
    '雲吞麵',
    '百貨公司',
    '餅家',
    '士多',
    '停 STOP',
    '慢 SLOW',
    '讓',
    '香港島',
    'TAXI',
    '學 L',
    '銅鑼灣',
    '跑馬地',
  ]
  for (let i = 9; i <= 28; i++) {
    ctx.save()
    ctx.translate((i % 4) * 512, Math.floor(i / 4) * 256)
    if (i === 19 || i === 17) {
      const give = i === 19
      rect(0, 0, 512, 256, give ? '#d60922' : '#fff')
      ctx.fillStyle = give ? '#fff' : '#cb1126'
      const ring = give
        ? [
            [0.128, 0.085],
            [0.872, 0.085],
            [0.5, 0.826],
          ]
        : [
            [0.31, 0.04],
            [0.69, 0.04],
            [0.96, 0.31],
            [0.96, 0.69],
            [0.69, 0.96],
            [0.31, 0.96],
            [0.04, 0.69],
            [0.04, 0.31],
          ]
      ctx.beginPath()
      for (const [x, y] of ring) ctx.lineTo(x * 512, y * 256)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = give ? '#111315' : 'white'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.scale(2, 1)
      ctx.font = '900 38px Inter, Arial, sans-serif'
      if (give) {
        ctx.fillText('GIVE', 128, 53, 95)
        ctx.fillText('WAY', 128, 90, 87)
        ctx.font = 'bold 40px HK, sans-serif'
        ctx.fillText('讓', 128, 134)
      } else {
        ctx.font = 'bold 58px Inter, Arial, sans-serif'
        ctx.fillText('STOP', 128, 94, 189)
        ctx.font = 'bold 78px HK, sans-serif'
        ctx.fillText('停', 128, 179)
      }
    } else if (i <= 24) {
      const text = signs[i - 9]
      const bg = [
        '#912d2e',
        '#184f50',
        '#f3b220',
        '#ae312a',
        '#fbdec1',
        '#27727c',
        '#9d3040',
        '#1d4056',
        '#bd2527',
        '#3b424e',
        '#b93030',
        '#265985',
        '#ece8e1',
        '#fff',
        '#145462',
        '#275668',
      ][i - 9]
      rect(0, 0, 512, 256, bg)
      ctx.fillStyle = [11, 13, 21, 22].includes(i) ? '#ab1a14' : '#fff6db'
      ctx.font = 'bold 124px HK, sans-serif'
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      ctx.fillText(text, 256, 130, 484)
    } else if (i < 27) {
      rect(0, 0, 512, 256, i === 25 ? '#efb925' : '#f4f4eb')
    } else {
      rect(0, 0, 512, 256, i === 28 ? '#141919' : '#f4f4eb')
      ctx.fillStyle = i === 28 ? '#ffae31' : '#1b2024'
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      ctx.font = 'bold 103px HK, sans-serif'
      if (i === 28) ctx.fillText('  8X   小西灣', 256, 130, 460)
      else {
        rect(0, 0, 512, 256, '#e9ae1c')
        rect(0, 0, 512, 24, '#bf3026')
        ctx.fillText('巴士站', 256, 87, 450)
        ctx.font = 'bold 84px Arial, sans-serif'
        ctx.fillText('BUS STOP', 256, 189, 450)
      }
    }
    ctx.restore()
  }
  ctx.save()
  ctx.translate(512, 7 * 256)
  rect(0, 0, 512, 256, 'black')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = 'white'
  for (const name of Object.keys(stencils) as (keyof typeof stencils)[]) {
    const { start, width } = stencilRange(name)
    const lines = stencils[name]
    const height = 256 / lines.length
    lines.forEach((text, i) => {
      ctx.font = 'bold ' + Math.floor(height * 0.86) + 'px HK, Arial, sans-serif'
      ctx.fillText(text, (start + width / 2) * 512, (i + 0.5) * height, width * 454)
    })
  }
  ctx.restore()
  shopLabels(ctx, van)
  siteLabels(ctx)
  if (van) stadiumLabels(ctx)
  else {
    hawthornLabels(ctx)
    schoolLabel(ctx)
    directionPanel(ctx)
  }
  // Atlas cell 26, formerly a plain white number plate.
  ctx.save()
  ctx.fillStyle = '#142422'
  ctx.fillRect(1024, 1536, 512, 256)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#ffdf91'
  ctx.font = 'bold 114px HK'
  ctx.fillText('跑馬地', 1280, 1663)
  ctx.font = 'bold 55px Arial'
  ctx.fillText('HAPPY VALLEY', 1280, 1750, 469)
  ctx.restore()
  return texture
}
export type Cameras = {
  front: HTMLCanvasElement
  parking?: HTMLCanvasElement
}
export function createScene(c: Config, screens: Cameras, onFrame = () => {}) {
  const path = route(c)
  const v = vehicle(c)
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const live = unityWeb((signal) => loadRoute(c.van, signal), screens, onFrame)
  const parked = c.van
    ? []
    : [...centreVehicles, centreCone].map((p, i) => {
        const a = actor(p === centreCone ? 'cone' : i === 0 ? 'van' : 'car', p)
        if (i === 1) a.style = 1
        a.lift = p === centreCone ? 0.13 : 0.096
        return a
      })
  const compact = window.matchMedia('(pointer: coarse), (max-width: 640px)')
  const detailLevel = new AdaptiveDetail(compact.matches)
  function inView(a: Actor) {
    const height =
      a.kind === 'tram'
        ? 6
        : a.kind === 'bus'
          ? 4.15
          : a.kind === 'coach'
            ? 3.44
            : a.kind === 'school' || a.kind === 'green'
              ? 2.58
              : 2.3
    return (
      live
        .physics()
        ?.visible(a.x, path.height(a) + height / 2, a.z, Math.hypot(a.l, a.w, height) / 2 + 3) ?? true
    )
  }
  function draw(f: Frame, overhead = false, preview = false, settings: Config = c) {
    const front = screens.front,
      ratio = Math.max(0.8, front.clientWidth / Math.max(front.clientHeight, 1))
    const budget = detailLevel.sample(
      performance.now(),
      !preview && !overhead && !f.yard && !document.hidden,
      compact.matches,
    )
    const cap =
      settings.resolutionCap && caps.includes(settings.resolutionCap)
        ? settings.resolutionCap
        : preview
          ? 1440
          : budget.width
    const count = overhead || preview ? 1 : f.gear === 'R' ? 5 : 4
    const w = Math.round(Math.min(cap, front.clientWidth * devicePixelRatio) / 3) * 3
    if (w < 1) return
    const h = Math.round(w / ratio / 4) * 4
    const cityRange = distanceBudget(settings.renderingDistance, budget).radius
    const pos = f.p,
      ground = (p: P) => (f.yard ? 0 : path.height(p))
    const grade = (p: Pose, span: number) => (f.yard ? 0 : path.grade(p, span))
    const crossGrade = (p: Pose, w: number) => grade({ ...p, a: p.a + Math.PI / 2 }, w)
    // Unity owns the cameras, their mount points and the suspended driver rig.
    const packet = [
      pos.x,
      ground(pos),
      pos.z,
      pos.a,
      grade(pos, v.wheelbase),
      crossGrade(pos, v.width),
      v.length,
      v.width,
      v.eye,
      +c.van,
      +overhead,
      +preview,
      +(f.gear === 'R'),
      f.look,
      f.lookUp ?? 0,
      f.steer,
      f.speed,
      f.rpm,
      f.time,
      +reducedMotion.matches,
      ratio,
      f.zoom ?? 1,
      +f.yard,
      cityRange,
    ]
    // Each actor occupies nine floats. Unity owns pooling and gait selection.
    const send = (a: Actor) => {
      if (Math.abs(a.x - pos.x) > 520 || Math.abs(a.z - pos.z) > 520) return
      const { model, dimensions } = nativeActor(a)
      const human = a.kind === 'walker'
      packet.push(
        model,
        dimensions,
        a.x,
        ground(a) + (a.lift ?? 0),
        a.z,
        human ? 0 : -Math.atan(grade(a, a.l * 0.64)),
        a.a,
        human ? 0 : Math.atan(crossGrade(a, a.w)),
        a.v,
      )
    }
    for (const a of f.actors) send(a)
    if (!f.yard) for (const a of parked) send(a)
    if (overhead) send(actor(c.van ? 'van' : 'car', pos))
    live.push(w, h, count, packet)
  }
  return {
    draw,
    inView,
    physics: live.physics,
    presented: live.ready,
    ready: () => !!live.physics(),
    rendered: live.ready,
    failed: live.failed,
    dispose: live.dispose,
  }
}
