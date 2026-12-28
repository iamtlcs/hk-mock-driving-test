import { DrivingMap } from './DrivingMap'
import { TouchInput, type TouchAxis } from './touchInput'
import { portraitPhone } from './phoneDisplay'
import { HeadTurn } from './headTurn'
import { recordVideo } from './replayVideo'
import React, { useEffect, useRef, useState } from 'react'
import {
  Download,
  Pause,
  Play,
  Volume2,
  VolumeX,
  Keyboard,
  Map as MapIcon,
  RotateCcw,
  Flag,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  Camera,
  CarFront,
  AlertTriangle,
  ChevronsLeft,
  ChevronsRight,
  X,
} from 'lucide-react'
import { physicsInterval, replayFrame, replayIndex } from './trafficMotion'
import { Session, type View, type Frame, type Report } from './sim'
import { type Config, clamp, vehicle, area, yardLayout } from './world'
import { createScene } from './scene'
import { RenderSettings, Controls, Modal, ElevationMap, readMap, clock } from './main'

import './drive.css'

function YardMap({ s }: { s: Session }) {
  const { half, end, depth, opening, z, turnStart } = yardLayout(s.c.van)
  const v = s.drive.v,
    p = s.pose
  const active = '#297867'
  const { stage, stop } = s.exercise
  const path = s.plan.paths[stage]
  const target = stop && stage !== 6 && stage !== 4 ? path[0] : path.at(-1)!
  const straight = stage === 0 || stage === 4
  const distance = Math.abs(p.z - target.z)
  const stageLabel = stage < 4 ? stage + 1 + '/4' : stage - 3 + '/3'
  const track = path.map((k) => k.z + ',' + k.x).join(' ')
  return (
    <div className="mini yardMap">
      <svg
        width="100%"
        viewBox="-18 -8 36 22"
        role="img"
        aria-label={s.tr('Practice yard layout', '練習場平面圖')}
      >
        <rect
          x={-end}
          y={-half}
          width={end * 2}
          height={half * 2}
          fill="#303a45"
          stroke="#a4adb9"
          strokeWidth=".22"
        />
        <rect
          x={turnStart}
          y={-half}
          width={end - turnStart}
          height={half * 2}
          fill={s.yardStep === 0 ? active : 'none'}
        />
        <path
          d={`M${turnStart} ${-half}v${2 * half}`}
          stroke="white"
          strokeWidth=".2"
          strokeDasharray="1 .75"
        />
        <rect
          x={z - opening / 2}
          y={half}
          width={opening}
          height={depth}
          fill={s.yardStep ? active : '#303a45'}
          stroke="white"
          strokeWidth=".22"
        />
        {s.c.van && (
          <rect x={z - opening / 2} y={half + depth - 1} width={opening} height="1" fill="#ffc448" />
        )}
        <polyline
          points={track}
          fill="none"
          stroke="#ffce45"
          strokeWidth=".42"
          strokeDasharray={stage === 2 || stage >= 5 ? '1 .45' : undefined}
        />
        <circle cx={target.z} cy={target.x} r=".86" fill="#ffce45" stroke="#261b09" strokeWidth=".24" />
        {s.actors.map((a, i) => (
          <circle key={i} cx={a.z} cy={a.x} r=".32" fill="#ff9256" />
        ))}
        <g transform={`translate(${p.z} ${p.x}) rotate(${(p.a * 180) / Math.PI})`}>
          <rect
            x={-v.length / 2}
            y={-v.width / 2}
            width={v.length}
            height={v.width}
            rx=".35"
            fill="#ff453a"
            stroke="white"
            strokeWidth=".2"
          />
          <path d="M0 -.64L1.45 0 0 .64Z" fill="white" />
        </g>
      </svg>
      <small>
        {stageLabel} ·{' '}
        {straight
          ? s.tr(stage === 0 ? 'Turn in ' : 'Stop in ', stage === 0 ? '轉彎前 ' : '停車前 ') +
            distance.toFixed(1) +
            ' m'
          : stop
            ? s.tr('Stop', '停車')
            : stage === 2 || stage >= 5
              ? s.tr('Reverse', '倒後')
              : s.tr('Forward', '向前')}
      </small>
    </div>
  )
}

function AudioFX() {
  const ctx = new AudioContext(),
    osc = ctx.createOscillator(),
    gain = ctx.createGain(),
    filter = ctx.createBiquadFilter()
  gain.gain.value = 0
  filter.frequency.value = 190
  osc.type = 'sawtooth'
  osc.connect(filter).connect(gain).connect(ctx.destination)
  osc.start()
  function beep(hz: number, duration: number) {
    const tone = ctx.createOscillator(),
      g = ctx.createGain()
    tone.frequency.value = hz
    g.gain.value = 0.06
    g.gain.exponentialRampToValueAtTime(0.00001, ctx.currentTime + duration)
    tone.connect(g).connect(ctx.destination)
    tone.start()
    tone.stop(ctx.currentTime + duration)
  }
  let blink = -1,
    reverse = -1,
    said = ''
  return {
    update(s: Session, enable: boolean) {
      const d = s.drive
      gain.gain.setTargetAtTime(
        enable && d.running && d.rpm > 0.1 ? 0.021 + 0.032 * d.throttle : 0,
        ctx.currentTime,
        0.09,
      )
      osc.frequency.setTargetAtTime(17 + d.rpm / 26, ctx.currentTime, 0.05)
      if (!enable) {
        if (window.speechSynthesis?.speaking) window.speechSynthesis.cancel()
        return
      }
      if (s.signal && blink !== Math.floor(s.time * 2.5)) {
        blink = Math.floor(s.time * 2.5)
        beep(blink % 2 ? 700 : 520, 0.06)
      }
      if (d.gear === -1 && s.c.van && reverse !== Math.floor(s.time)) {
        reverse = Math.floor(s.time)
        beep(960, 0.42)
      }
      if (
        s.c.mode !== 'free' &&
        (s.yard || s.wrong || s.manoeuvre.distance < 70) &&
        said !== s.tip &&
        window.speechSynthesis
      ) {
        said = s.tip
        const voice = speechSynthesis
          .getVoices()
          .find((v) => (s.c.zh ? /zh[-_]HK|yue/i.test(v.lang) : /en[-_]GB/i.test(v.lang)))
        const msg = new SpeechSynthesisUtterance(s.tip)
        msg.lang = s.c.zh ? 'zh-HK' : 'en-GB'
        if (voice) msg.voice = voice
        speechSynthesis.cancel()
        speechSynthesis.speak(msg)
      }
    },
    resume: () => ctx.resume(),
    stop() {
      osc.stop()
      void ctx.close()
      window.speechSynthesis?.cancel()
    },
  }
}
type Props = {
  practiceStart?: number
  c: Config
  exit: () => void
  finish: (r: Report) => void
  replay?: { frames: Frame[]; at: number }
  change: (x: Partial<Config>) => void
}
export default function DriveScreen({ c, exit, finish, replay, change, practiceStart }: Props) {
  const { zh } = c,
    T = (a: string, b: string) => (zh ? b : a)
  const [s] = useState(
      () => new Session(c, practiceStart, crypto.getRandomValues(new Uint32Array(1))[0]),
    ),
    [, tick] = useState(0),
    refresh = () => tick((v) => v + 1)
  const [overlay, setOverlay] = useState(''),
    [attempt, retry] = useState(0),
    [problem, issue] = useState(''),
    [ready, setReady] = useState(false)
  const ref = useRef<HTMLDivElement>(null),
    keys = useRef(new Set<string>()).current
  const [touchInput] = useState(() => new TouchInput())
  const video = useRef<ReturnType<typeof recordVideo> | null>(null)
  const [videoError, setVideoError] = useState(false)
  function stopVideo() {
    video.current?.()
    video.current = null
  }
  useEffect(() => stopVideo, [])
  const [portrait, setPortrait] = useState(() => !replay && portraitPhone().matches)
  useEffect(() => {
    if (replay) return
    const media = portraitPhone()
    const update = () => setPortrait(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  const flags = useRef({
    portrait,
    glance: null as null | { view: Exclude<View, 'front'>; until: number; pointer: number | null },
    settings: c,
    overlay: '',
    sound: c.sound,
    overhead: !!replay,
    play: true,
    at: replay?.at ?? 0,
    drag: null as null | { id: number; x: number; y: number; yaw: number; up: number },
  }).current
  flags.portrait = portrait
  flags.settings = c
  flags.overlay = overlay
  flags.sound = c.sound
  const audio = useRef<ReturnType<typeof AudioFX> | null>(null)
  // Capture taps at input time, even if released before the next frame.
  const observeKey = (k: string) => {
    if (overlay || replay || s.blocked) return
    const shift = keys.has('ShiftLeft') || keys.has('ShiftRight')
    if (k !== 'KeyQ' && k !== 'KeyE' && k !== 'KeyX') return
    const view =
      k === 'KeyX'
        ? 'back'
        : k === 'KeyQ'
          ? shift
            ? 'leftBlind'
            : 'left'
          : shift
            ? 'rightBlind'
            : 'right'
    // Keep even a short key chord active long enough to see the shoulder.
    flags.glance = { view, until: s.time + (view.endsWith('Blind') ? 0.55 : 0.36), pointer: null }
  }
  const act = (k: string) => {
    if (k === 'Escape') {
      if (replay) {
        exit()
        return
      }
      setOverlay((x) => (x ? '' : 'pause'))
      return
    }
    if (replay) {
      if (k === 'Space' && !video.current) {
        flags.play = !flags.play
        refresh()
      }
      return
    }
    if (k === 'KeyM' && !s.blocked) {
      setOverlay((v) => (v ? '' : 'map'))
      return
    }
    if (overlay || s.blocked) return
    if (k === 'Space') s.drive.hand = !s.drive.hand
    if (k === 'KeyI') s.drive.restart()
    if (k === 'KeyH') s.indicate(2)
    if (k === 'KeyZ') s.indicate(-1)
    if (k === 'KeyC') s.indicate(1)
    if (k === 'KeyV') s.indicate(0)
    const pressed = keys.has('ShiftLeft') || keys.has('ShiftRight')
    const assist = s.drive.assistAvailable && s.input.digitalClutch !== false
    if (k === 'KeyR') s.change(-1, pressed || assist)
    if (k === 'KeyN') s.change(0)
    if (k === 'KeyP') s.change(-2)
    if (/^Digit[1-6]$/.test(k)) s.change(Number(k.slice(-1)), pressed || assist)
    if (k === 'KeyG' && c.mode !== 'mock') flags.overhead = !flags.overhead
  }
  useEffect(() => {
    const reset = () => {
      keys.clear()
      flags.glance = null
      flags.drag = null
      touchInput.clear()
    }
    reset()
    if (!ready) return
    const down = (e: KeyboardEvent) => {
      if (portrait && !overlay) return
      if (overlay) {
        if (e.code === 'KeyM' && overlay === 'map') setOverlay('')
        return
      }
      if (e.code === 'Escape') e.preventDefault()
      if (e.code.startsWith('Arrow') || e.code.startsWith('Page') || e.code === 'Space')
        e.preventDefault()
      if (!e.repeat) {
        void audio.current?.resume()
        observeKey(e.code)
        act(e.code)
      }
      keys.add(e.code)
    }
    const up = (e: KeyboardEvent) => keys.delete(e.code)
    const blur = () => {
      reset()
      if (!overlay && !replay && !s.blocked) setOverlay('pause')
    }
    const visibility = () => {
      if (document.hidden) blur()
    }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [overlay, portrait, ready])
  useEffect(() => {
    const get = (name: string) => ref.current!.querySelector('canvas.' + name) as HTMLCanvasElement
    const screens = { front: get('front'), parking: get('parking') }
    let graphics: ReturnType<typeof createScene>
    try {
      graphics = createScene(c, screens)
      s.inView = graphics.inView
    } catch (e) {
      console.error(e)
      issue(
        T(
          '3D graphics could not start. Enable WebGL 2 and hardware acceleration in your browser.',
          '未能啟動 3D 畫面，請啟用 WebGL 2 和硬件加速。',
        ),
      )
      return
    }
    if (!replay && window.AudioContext) audio.current = AudioFX()
    let prev = performance.now(),
      lag = 0,
      id = 0,
      lastRender = 0,
      previousButtons: boolean[] = [],
      preparingSince = performance.now(),
      launched = false
    const has = (k: string) => keys.has(k)
    const turn = new HeadTurn()
    const pitch = new HeadTurn()
    const focus = new HeadTurn()
    // Drivers move their eyes as well as their heads. Keep the road ahead
    // in the windscreen and leave the glass towards its own edge of the view.
    const mirrors = {
      left: { yaw: c.van ? -0.665 : -0.625, pitch: -0.078, zoom: 1.16 },
      right: { yaw: c.van ? 0.455 : 0.403, pitch: -0.124, zoom: 1.13 },
      back: { yaw: -0.055, pitch: 0.077, zoom: 1.1 },
    }
    function input(elapsed: number) {
      const pad = navigator.getGamepads?.().find((x) => x?.connected)
      const buttons = pad?.buttons ?? [],
        btn = (i: number) => buttons[i]?.value ?? 0
      const map = pad ? readMap() : {}
      const sample = (k: string, v: number) => {
        const m = map[k]
        if (!m || m.axis < 0 || pad?.axes[m.axis] === undefined || m.max === m.min) return v
        const x = clamp((pad.axes[m.axis] - m.min) / (m.max - m.min), 0, 1)
        return k === 'steer' ? x * 2 - 1 : x
      }
      const shift = has('ShiftLeft') || has('ShiftRight')
      const left = has('KeyA') || has('ArrowLeft'),
        right = has('KeyD') || has('ArrowRight')
      const st = sample('steer', pad?.axes[0] ?? 0)
      const clutch = sample('clutch', btn(4))
      const axis = map.clutch
      const pedal = axis && axis.axis >= 0 && pad?.axes[axis.axis] !== undefined && axis.min !== axis.max
      const keyboardGas = has('KeyW') || has('ArrowUp')
      const digitalClutch = !pedal
      const clutchKey = shift && !has('KeyQ') && !has('KeyE')
      const steering = touchInput.value('steer')
      s.input = {
        steer:
          left || right ? Number(right) - Number(left) : (steering ?? (Math.abs(st) > 0.06 ? st : 0)),
        throttle: keyboardGas ? 1 : (touchInput.value('throttle') ?? sample('throttle', btn(7))),
        brake:
          has('KeyS') || has('ArrowDown') ? 1 : (touchInput.value('brake') ?? sample('brake', btn(6))),
        clutch: clutchKey ? 1 : clutch,
        digitalClutch,
        keyboardGas,
        biteHold: has('KeyB'),
        analog: !left && !right && (steering !== undefined || (!!pad && !shift)),
      }
      if (pad) {
        const send = (index: number, fn: () => void) => {
          if (btn(index) && !previousButtons[index]) fn()
        }
        const press = digitalClutch && (s.drive.assistAvailable || btn(4) > 0.7)
        send(0, () =>
          s.change(Math.min(s.drive.gear + 1, c.manual ? s.drive.v.ratios.length - 1 : 1), press),
        )
        send(1, () => s.change(Math.max(s.drive.gear - 1, c.manual ? -1 : -2), press))
        send(14, () => s.indicate(-1))
        send(15, () => s.indicate(1))
        send(3, () => (s.drive.hand = !s.drive.hand))
        send(9, () => setOverlay('pause'))
        previousButtons = buttons.map((b) => !!b.value)
      }
      s.flash = has('KeyF')
      const glance = pad?.axes[2] ?? 0
      const tap = flags.glance
      if (
        tap &&
        tap.pointer === null &&
        (s.time >= tap.until || (!tap.view.endsWith('Blind') && shift && (has('KeyQ') || has('KeyE'))))
      )
        flags.glance = null
      const initialView: View =
        flags.glance?.view ??
        (has('KeyQ') || glance < -0.38
          ? shift || btn(5) || glance < -0.84
            ? 'leftBlind'
            : 'left'
          : has('KeyE') || glance > 0.38
            ? shift || btn(5) || glance > 0.84
              ? 'rightBlind'
              : 'right'
            : has('KeyX') || btn(2)
              ? 'back'
              : 'front')
      let view: View = initialView
      const mirror = view === 'left' || view === 'right' || view === 'back' ? mirrors[view] : undefined
      // Turn a little farther on narrow screens to keep both wings in frame.
      const inset =
        mirror && view !== 'back'
          ? Math.max(0, 1.6 - screens.front.width / screens.front.height) * 0.15
          : 0
      const yaw = mirror
        ? mirror.yaw + Math.sign(mirror.yaw) * inset
        : view === 'leftBlind'
          ? -1.94
          : view === 'rightBlind'
            ? 1.94
            : (flags.drag?.yaw ?? 0)
      // Ignore vertical pedal inputs on wheels and remapped controllers.
      const stick =
        pad?.mapping === 'standard' && !Object.values(map).some((m) => m.axis === 3)
          ? -(pad.axes[3] ?? 0)
          : 0
      const tilt = (Math.sign(stick) * Math.max(0, Math.abs(stick) - 0.16)) / 0.84
      const up = has('PageUp') ? 0.69 : has('PageDown') ? -0.35 : (flags.drag?.up ?? tilt)
      // On short phones the thumb controls occupy nearly half the height.
      // Look slightly down so the glass clears the row of mirror buttons.
      const lower =
        mirror && view !== 'back'
          ? clamp((480 - window.innerHeight) / 900, 0, 0.18) * (view === 'left' ? 0.65 : 1)
          : 0
      const target = flags.overhead ? 0 : mirror ? mirror.pitch - lower : clamp(up, -0.5, 1.05)
      s.zoom = focus.step(s.zoom, flags.overhead ? 1 : (mirror?.zoom ?? 1), elapsed)
      const dragging = !!flags.drag && initialView === 'front'
      s.lookUp = pitch.step(s.lookUp, target, elapsed, dragging)
      if (view === 'front' && Math.abs(yaw) > 0.53)
        view = yaw > 0 ? (yaw > 1.5 ? 'rightBlind' : 'right') : yaw < -1.5 ? 'leftBlind' : 'left'
      s.view = view
      s.look = turn.step(s.look, yaw, elapsed, dragging)
      // The simulated driver must finish looking in the requested direction,
      // including when the player watches from the overhead practice camera.
      if (Math.abs(s.look - yaw) < 0.09 && (!view.endsWith('Blind') || Math.abs(s.look) >= 1.8))
        s.observe(view)
    }
    const current = () => (replay ? replayFrame(replay.frames, flags.at) : s.displayFrame(lag))
    function render(now: number) {
      const elapsed = Math.min(0.15, (now - prev) / 1000)
      prev = now
      const paused =
        flags.portrait || !!flags.overlay || !!s.blocked || s.done || (s.yardStep === 2 && s.yard)
      if (graphics.failed() || (!launched && now - preparingSince > 120000)) {
        stopVideo()
        audio.current?.update(s, false)
        if (launched) {
          if (!replay) setOverlay('pause')
          else flags.play = false
        }
        setReady(false)
        issue(
          launched
            ? T(
                'Graphics interrupted. Reload the view to continue from here.',
                '畫面中斷，請重新載入畫面以從原位繼續。',
              )
            : replay && !navigator.onLine
              ? T(
                  'Your replay is saved. Reconnect to load the route.',
                  '重播已儲存，請連接網絡以載入路線。',
                )
              : T(
                  'Could not load the route. Check your connection and try again.',
                  '未能載入路線，請檢查網絡連線後再試。',
                ),
        )
        return
      }
      if (!launched) {
        if (!graphics.ready()) {
          id = requestAnimationFrame(render)
          return
        }
        if (!graphics.presented()) {
          graphics.draw(current(), flags.overhead, false, flags.settings)
          id = requestAnimationFrame(render)
          return
        }
        s.native = graphics.physics()!
        s.distance = s.native.clearance
        launched = true
        setReady(true)
      }
      if (replay) {
        if (flags.play) flags.at += elapsed
        if (flags.at > replay.frames.at(-1)!.time) {
          flags.at = replay.frames.at(-1)!.time
          stopVideo()
          flags.play = false
        }
      } else if (!paused) {
        input(elapsed)
        lag += elapsed
        while (lag >= physicsInterval) {
          s.step()
          lag -= physicsInterval
        }
        if (s.done) {
          finish(s.report())
          return
        }
      }
      if (!paused || !lastRender) {
        const frame = current()
        graphics.draw(frame, flags.overhead, false, flags.settings)
        lastRender = now
        refresh()
      }
      audio.current?.update(s, flags.sound && !paused)
      id = requestAnimationFrame(render)
    }
    id = requestAnimationFrame(render)
    return () => {
      cancelAnimationFrame(id)
      graphics.dispose()
      audio.current?.stop()
    }
  }, [attempt])
  const f = replay ? replay.frames[replayIndex(replay.frames, flags.at)] : s.frame(),
    d = s.drive,
    panel = s.blocked ? 'blocked' : s.yard && s.yardStep === 2 ? 'parked' : overlay
  const blink = Math.floor(f.time * 2.5) % 2 === 0
  const hold = (k: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.currentTarget.setPointerCapture(e.pointerId)
      void audio.current?.resume()
      observeKey(k)
      keys.add(k)
    },
    onLostPointerCapture: () => keys.delete(k),
  })
  const pressure = (axis: TouchAxis) => {
    const release = (e: React.PointerEvent) => touchInput.end(axis, e.pointerId)
    return {
      onPointerDown: (e: React.PointerEvent) => {
        if (e.button !== 0 || overlay || portrait || s.blocked) return
        if (
          !touchInput.start(
            axis,
            e.pointerId,
            e.currentTarget.getBoundingClientRect(),
            e.clientX,
            e.clientY,
          )
        )
          return
        e.currentTarget.setPointerCapture(e.pointerId)
        void audio.current?.resume()
      },
      onPointerMove: (e: React.PointerEvent) => touchInput.move(axis, e.pointerId, e.clientX, e.clientY),
      onPointerUp: release,
      onPointerCancel: release,
      onLostPointerCapture: release,
    }
  }
  const checkView = (view: Exclude<View, 'front'>) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return
      e.currentTarget.setPointerCapture(e.pointerId)
      flags.glance = { view, until: s.time + 0.65, pointer: e.pointerId }
    },
    onLostPointerCapture: (e: React.PointerEvent) => {
      if (flags.glance?.pointer === e.pointerId) flags.glance.pointer = null
    },
    onPointerCancel: (e: React.PointerEvent) => {
      if (flags.glance?.pointer === e.pointerId) flags.glance = null
    },
    onClick: (e: React.MouseEvent) => {
      if (e.detail !== 0) return
      flags.glance = { view, until: s.time + 0.65, pointer: null }
    },
  })
  const toggle = () => {
    flags.overhead = !flags.overhead
    refresh()
  }
  const gear = (n: number, name: string) => (
    <button
      key={n}
      className={d.gear === n ? 'on' : ''}
      onClick={() => {
        s.change(
          n,
          !!s.input.digitalClutch &&
            (d.assistAvailable || keys.has('ShiftLeft') || keys.has('ShiftRight')),
        )
      }}
    >
      {name}
    </button>
  )
  const touch = window.matchMedia('(pointer: coarse), (max-width: 900px)').matches
  const hint = s.guide(touch)
  const practice = s.yard && c.mode !== 'mock'
  const cue = s.manoeuvre
  const direction = practice ? s.exercise.dir : cue.dir
  const detail = !s.yard && !s.wrong && cue.distance < 90 && cue.detail
  const exercise =
    s.yardStep === 0
      ? T('Three-point turn', '三手軚')
      : c.van
        ? T('L-parking', 'L 位')
        : T('S-parking', 'S 位')
  return (
    <div
      ref={ref}
      onContextMenu={(e) => {
        if (touch && !(e.target as Element).closest('dialog')) e.preventDefault()
      }}
      className={
        'cab ' +
        (flags.overhead ? 'overhead ' : '') +
        (f.gear === 'R' ? 'reverse ' : '') +
        (s.view !== 'front' ? 'looking ' + s.view : '')
      }
    >
      <canvas
        className="front"
        data-yaw={f.look.toFixed(3)}
        aria-label={T('Drag to look around · release to centre', '拖曳環顧四周，放手回正')}
        onPointerDown={(e) => {
          if (!ready || replay || flags.overhead || flags.drag || e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          flags.glance = null
          flags.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: 0, up: 0 }
          void audio.current?.resume()
        }}
        onPointerMove={(e) => {
          const drag = flags.drag
          if (!drag || drag.id !== e.pointerId) return
          const sensitivity = 4 / clamp(e.currentTarget.clientHeight, 360, 850)
          drag.yaw = clamp((e.clientX - drag.x) * sensitivity, -2.3, 2.3)
          drag.up = (drag.y - e.clientY) * sensitivity
        }}
        onLostPointerCapture={(e) => {
          if (flags.drag?.id === e.pointerId) flags.drag = null
        }}
      />
      <div className="parkingCamera">
        <canvas className="parking" />
        <small>R · CAM</small>
      </div>
      {s.flash && <div className="beam" />}
      {!ready && (
        <div className="loading">
          {problem || T('Loading Unity Web and route…', '載入 Unity Web 及路線中…')}
          {problem && (
            <div className="loadActions">
              <button
                className="cta"
                onClick={() => {
                  issue('')
                  retry((previous) => previous + 1)
                }}
              >
                {T('Retry', '重試')}
              </button>
              <button onClick={exit}>{T('Back', '返回')}</button>
            </div>
          )}
        </div>
      )}
      {ready && !replay && (
        <>
          <div className={s.wrong ? 'driveNav offRoute' : 'driveNav'}>
            <div className="direction">
              {s.wrong ? (
                <MapIcon />
              ) : (s.yard && !practice) || s.canFinish ? (
                <Flag />
              ) : practice && s.exercise.stop ? (
                <span>
                  {Math.abs(s.drive.speed) >= 0.05 || s.exercise.stage === 6
                    ? T('Stop', '停')
                    : s.exercise.stage === 3 || s.exercise.stage === 4
                      ? c.manual
                        ? '1'
                        : 'D'
                      : 'R'}
                </span>
              ) : direction === 1 ? (
                <CornerUpRight />
              ) : direction === -1 ? (
                <CornerUpLeft />
              ) : (
                <ArrowUp />
              )}
            </div>
            <div>
              <small>
                {practice
                  ? T('Practice yard', '練習場') + ' · ' + exercise
                  : s.wrong
                    ? T('Off route', '偏離路線')
                    : s.road}
                {!s.yard &&
                  !s.wrong &&
                  !s.canFinish &&
                  ' · ' + (cue.distance ? cue.distance + ' m' : T('Now', '現在'))}
              </small>
              <b>{s.tip}</b>
              {detail && <span className="turnDetail">{detail}</span>}
            </div>
          </div>
          <div className="tools">
            {!flags.overhead && (
              <button className="rearCheck" {...checkView('back')}>
                {!touch && <kbd>X</kbd>}
                {T('Rear mirror', '中鏡')}
              </button>
            )}
            <button
              className="icon"
              title={T('Sound', '聲音')}
              onClick={() => {
                void audio.current?.resume()
                change({ sound: !c.sound })
              }}
            >
              {c.sound ? <Volume2 /> : <VolumeX />}
            </button>
            <button
              className="icon"
              aria-label={T('Controls', '操作')}
              title={T('Controls', '操作')}
              onClick={() => setOverlay('controls')}
            >
              <Keyboard />
            </button>
            {c.mode !== 'mock' && (
              <button className="icon" title={T('Change camera', '切換視角')} onClick={toggle}>
                <Camera />
              </button>
            )}
            <button
              className="icon"
              aria-label={T('Pause', '暫停')}
              title={T('Pause', '暫停')}
              onClick={() => setOverlay('pause')}
            >
              <Pause />
            </button>
          </div>
          {s.yard && c.mode !== 'mock' && <YardMap s={s} />}
          {!s.yard && (
            <button className="mini" aria-label="Map" onClick={() => setOverlay('map')}>
              <DrivingMap s={s} />
              <small>
                {Math.round((100 * s.progress) / s.path.length)}% · {clock(s.time)}
              </small>
            </button>
          )}
          {hint && <div className="guide">{hint}</div>}
          {s.view !== 'front' && (
            <div className="lookText">
              {T(
                s.view === 'back'
                  ? 'Checking rear-view mirror'
                  : 'Checking ' +
                      (s.view.endsWith('Blind')
                        ? s.view.replace('Blind', ' blind spot')
                        : s.view + ' mirror'),
                {
                  left: '左鏡',
                  right: '右鏡',
                  leftBlind: '左盲點',
                  rightBlind: '右盲點',
                  back: '倒後鏡',
                }[s.view],
              )}
            </div>
          )}
          <div className="dashControls">
            <button
              aria-label="Left signal"
              className={blink && [-1, 2].includes(s.signal) ? 'lit' : ''}
              onClick={() => act('KeyZ')}
            >
              <ArrowLeft />
              {!touch && 'Z'}
            </button>
            <button
              aria-label="Hazards"
              onClick={() => act('KeyH')}
              className={s.signal === 2 ? 'red' : ''}
            >
              <AlertTriangle />
            </button>
            <button
              aria-label="Right signal"
              className={blink && [1, 2].includes(s.signal) ? 'lit' : ''}
              onClick={() => act('KeyC')}
            >
              {!touch && 'C'}
              <ArrowRight />
            </button>
          </div>
          <div className="gearbox">
            {c.manual ? (
              <>
                {gear(-1, 'R')}
                {gear(0, 'N')}
                {d.v.ratios
                  .slice(1, touch && s.yard ? Math.max(3, d.gear + 1) : undefined)
                  .map((_, i) => gear(i + 1, String(i + 1)))}
              </>
            ) : (
              <>
                {gear(-2, 'P')}
                {gear(-1, 'R')}
                {gear(0, 'N')}
                {gear(1, 'D')}
              </>
            )}
          </div>
          {(['left', 'right'] as const).map((side) => {
            const left = side === 'left'
            return (
              <div key={side} className={'checkButtons ' + side}>
                <button className="wingCheck" {...checkView(side)}>
                  {!touch && <kbd>{left ? 'Q' : 'E'}</kbd>}
                  {left ? T('L mirror', '左鏡') : T('R mirror', '右鏡')}
                </button>
                <button className="blindCheck" {...checkView(left ? 'leftBlind' : 'rightBlind')}>
                  {left ? T('L blind spot', '左盲點') : T('R blind spot', '右盲點')}
                </button>
              </div>
            )
          })}
          <div className="touch">
            <button
              className="steering"
              aria-label={T('Slide to steer', '左右滑動轉向')}
              {...pressure('steer')}
            >
              <ChevronsLeft />
              <span className="steeringTrack">
                <i style={{ left: (1 + s.input.steer) * 50 + '%' }} />
              </span>
              <ChevronsRight />
            </button>
            {c.manual && (
              <>
                <button {...hold('KeyB')}>{T('Bite', '半聯動')}</button>
                <button {...hold('ShiftLeft')}>{T('Clutch', '極力子')}</button>
              </>
            )}
            {(['brake', 'throttle'] as const).map((axis) => (
              <button key={axis} className={'pedal ' + axis} {...pressure(axis)}>
                <i style={{ height: s.input[axis] * 100 + '%' }} />
                <span>{axis === 'brake' ? T('Brake', '腳掣') : T('Gas', '油門')}</span>
              </button>
            ))}
            <div className="speed">
              <button
                aria-label={T('Handbrake', '手掣')}
                className={d.hand ? 'red' : ''}
                onClick={() => act('Space')}
              >
                <span className="hand">P</span>
              </button>
              <strong>{s.km}</strong>
              <small>km/h</small>
              <b>{d.display}</b>
              <p>
                {!d.running ? (
                  <button className="red restartEngine" onClick={() => d.restart()}>
                    {T('Restart engine', '重啟引擎')}
                  </button>
                ) : (
                  Math.round(d.rpm) + ' RPM'
                )}{' '}
                {c.manual && d.running && (
                  <>
                    {' '}
                    · <span className="clutchLabel">{T('Clutch ', '極力子 ')}</span>
                    {Math.round(d.clutch * 100)}%
                  </>
                )}
              </p>
              {c.manual && (
                <div className="clutchMeter">
                  <span
                    role="meter"
                    aria-label={T('Clutch pedal', '極力子踏板')}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(d.clutch * 100)}
                  >
                    <i style={{ width: d.clutch * 100 + '%' }} />
                    <b style={{ left: d.bitePedal * 100 + '%' }} />
                  </span>
                  {s.input.digitalClutch &&
                    (s.input.biteHold && !s.input.clutch
                      ? T('Bite hold', '半聯動')
                      : d.assistAvailable
                        ? T('Assist', '輔助')
                        : touch
                          ? T('Bite', '半聯動')
                          : T('B · Bite', 'B 半聯動'))}
                </div>
              )}
            </div>
          </div>
          {portrait && !panel && (
            <div className="rotatePhone">
              <RotateCcw aria-hidden="true" />
              <strong>{T('Turn your phone sideways to drive', '請將手機橫放以繼續駕駛')}</strong>
              <span>
                {T(
                  'Driving is paused. Enable auto-rotate if needed.',
                  '駕駛已暫停。如有需要，請開啟自動旋轉。',
                )}
              </span>
              <button className="cta" onClick={() => setOverlay('pause')}>
                {T('Pause menu', '暫停選單')}
              </button>
            </div>
          )}
          {panel && (
            <Modal
              title={
                panel === 'blocked'
                  ? s.blocked
                  : panel === 'controls'
                    ? T('Controls', '操作指南')
                    : panel === 'map'
                      ? T('Route map', '行車路線')
                      : panel === 'parked'
                        ? T('Parking complete', '泊位完成')
                        : T('Drive paused', '暫停駕駛')
              }
              close={() => setOverlay('')}
            >
              {panel === 'controls' ? (
                <Controls c={c} change={change} />
              ) : panel === 'map' ? (
                <>
                  <ElevationMap
                    c={c}
                    position={s.yard ? undefined : s.pose}
                    progress={s.yard ? undefined : s.progress}
                  />
                  <p>{s.path.legs.map((l) => (zh ? l.zh : l.name)).join(' → ')}</p>
                  <button className="cta full" onClick={() => setOverlay('')}>
                    {T('Resume', '繼續')}
                  </button>
                </>
              ) : (
                <>
                  <p>
                    {vehicle(c).model} · {area(c.van)[+zh]} · {clock(s.time)}
                  </p>
                  {panel === 'pause' && <RenderSettings c={c} change={change} />}
                  <div className="pauseList">
                    {panel === 'parked' ? (
                      <button
                        className="cta"
                        onClick={() => {
                          s.roadStart()
                          setOverlay('')
                        }}
                      >
                        {s.roadCheckpoint !== undefined
                          ? T('Return to road checkpoint', '返回路試檢查點')
                          : T('Start road test', '開始路試')}
                        <ArrowRight />
                      </button>
                    ) : (
                      panel !== 'blocked' && (
                        <button className="cta" onClick={() => setOverlay('')}>
                          <Play />
                          {T('Resume drive', '繼續駕駛')}
                        </button>
                      )
                    )}
                    <button
                      onClick={() => {
                        s.reset(!s.yard ? s.practiceStart : undefined)
                        setOverlay('')
                        refresh()
                      }}
                    >
                      <RotateCcw />
                      {s.yard
                        ? s.yardStep
                          ? T('Retry parking · assisted', '重試泊位 · 輔助練習')
                          : T('Retry three-point turn · assisted', '重試三手軚 · 輔助練習')
                        : s.hazardPractice
                          ? T('Retry pedestrian practice', '重試行人練習')
                          : s.practiceStart !== undefined
                            ? T('Retry this turn', '重試此彎位')
                            : T('Retry checkpoint · assisted', '重試 · 輔助練習')}
                    </button>
                    {c.mode !== 'mock' && (
                      <button
                        onClick={() => {
                          s.practiseYard(s.yard && s.yardStep ? 0 : 1)
                          setOverlay('')
                          refresh()
                        }}
                      >
                        <CarFront />
                        {s.yard && s.yardStep
                          ? T('Restart three-point turn', '重新練習三手軚')
                          : c.van
                            ? T('Practise left L-parking', '練習左 L 位')
                            : T('Practise S-parking', '練習 S 位')}
                      </button>
                    )}
                    {!s.yard && c.mode !== 'mock' && (
                      <button
                        onClick={() => {
                          s.practiseYard(0)
                          setOverlay('')
                        }}
                      >
                        <CarFront />
                        {T('Practise parking & three-point turn', '練習泊車和掉頭')}
                      </button>
                    )}
                    {s.yard && panel !== 'parked' && (
                      <button
                        onClick={() => {
                          s.roadStart()
                          s.assisted = true
                          setOverlay('')
                        }}
                      >
                        <MapIcon />
                        {s.roadCheckpoint !== undefined
                          ? T('Return to road checkpoint · assisted', '返回路試檢查點 · 輔助練習')
                          : T('Skip to road · assisted', '跳至路試 · 輔助練習')}
                      </button>
                    )}
                    <button onClick={() => finish(s.report())}>
                      <Flag />
                      {T('End drive & view report', '結束並查看報告')}
                    </button>
                  </div>
                </>
              )}
            </Modal>
          )}
        </>
      )}
      {ready && replay && (
        <div className="playbar">
          {videoError && <small role="alert">{T('Recording failed', '錄影失敗')}</small>}
          {typeof MediaRecorder !== 'undefined' &&
            typeof HTMLCanvasElement.prototype.captureStream === 'function' && (
              <button
                onClick={() => {
                  if (video.current) stopVideo()
                  else {
                    setVideoError(false)
                    const failed = () => {
                      video.current = null
                      setVideoError(true)
                    }
                    try {
                      video.current = recordVideo(ref.current!.querySelector('canvas.front')!, failed)
                      if (flags.at >= replay.frames.at(-1)!.time) flags.at = 0
                      flags.play = true
                    } catch {
                      failed()
                    }
                  }
                  refresh()
                }}
              >
                <Download />
                {video.current ? T('Stop & save', '停止並儲存') : T('Record clip', '錄影')}
              </button>
            )}
          <button
            disabled={!!video.current}
            onClick={() => {
              if (flags.at >= replay.frames.at(-1)!.time) flags.at = 0
              flags.play = !flags.play
              refresh()
            }}
          >
            {flags.play ? <Pause /> : <Play />}
          </button>
          <span>
            {clock(f.time)} · {f.speed} km/h · {f.gear}
          </span>
          {f.signal !== 0 && (
            <strong className="lit">{f.signal === 1 ? '→' : f.signal === 2 ? '↔' : '←'}</strong>
          )}
          <input
            disabled={!!video.current}
            aria-label="Replay time"
            type="range"
            min={0}
            max={replay.frames.at(-1)!.time}
            value={flags.at}
            step=".1"
            onChange={(e) => {
              flags.at = +e.target.value
              flags.play = false
              refresh()
            }}
          />
          <button onClick={toggle}>
            <Camera />
            {flags.overhead ? T('Cockpit', '駕駛座') : T('Overhead', '俯視')}
          </button>
          <button aria-label="Close replay" onClick={exit}>
            <X />
          </button>
        </div>
      )}
    </div>
  )
}
