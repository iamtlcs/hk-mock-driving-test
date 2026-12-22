import React, { useEffect, useRef, useState } from 'react'
import {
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
import { Session, type View, type Frame, type Report } from './sim'
import { type Config, clamp, vehicle, area, yardLayout } from './world'
import { createScene } from './scene'
import { proximity } from './proximity'
import { RenderSettings, Controls, Modal, ElevationMap, RouteMap, readMap, clock } from './main'

import { meter, measuring, withUnity, split } from './renderStudy'
import './drive.css'

function YardMap({ s }: { s: Session }) {
  const { half, end, depth, opening, z, turnStart } = yardLayout(s.c.van)
  const v = s.drive.v,
    p = s.pose
  const active = '#297867'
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
        (s.yard || s.wrong || (s.next?.s ?? s.path.length) - s.progress < 70) &&
        said !== s.tip &&
        window.speechSynthesis
      ) {
        said = s.tip
        const voices = speechSynthesis.getVoices(),
          voice = voices.find((v) => /zh[-_]HK|yue/i.test(v.lang))
        const zh = s.c.zh || !!voice
        const msg = new SpeechSynthesisUtterance(
          !s.wrong && !s.yard && s.next && zh
            ? (s.next.dir === 1 ? '前面右轉' : s.next.dir === -1 ? '前面左轉' : '向前直駛') + s.next.zh
            : s.tip,
        )
        msg.lang = zh ? 'zh-HK' : 'en-GB'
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
  const [s] = useState(() => new Session(c, practiceStart)),
    [, tick] = useState(0),
    refresh = () => tick((v) => v + 1)
  const [overlay, setOverlay] = useState(''),
    [problem, issue] = useState(''),
    [ready, setReady] = useState(false)
  const ref = useRef<HTMLDivElement>(null),
    keys = useRef(new Set<string>()).current
  const flags = useRef({
    settings: c,
    overlay: '',
    sound: c.sound,
    overhead: !!replay,
    play: true,
    at: replay?.at ?? 0,
    drag: 0,
  }).current
  flags.settings = c
  flags.overlay = overlay
  flags.sound = c.sound
  const audio = useRef<ReturnType<typeof AudioFX> | null>(null)
  const current = () =>
    replay?.frames.findLast((f) => f.time <= flags.at) ?? replay?.frames[0] ?? s.frame()
  // Capture taps at input time, even if released before the next frame.
  const observeKey = (k: string) => {
    if (overlay || replay || s.blocked) return
    const shift = keys.has('ShiftLeft') || keys.has('ShiftRight')
    if (k === 'KeyQ') s.observe(shift ? 'leftBlind' : 'left')
    if (k === 'KeyE') s.observe(shift ? 'rightBlind' : 'right')
    if (k === 'KeyX') s.observe('back')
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
      if (k === 'Space') {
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
    keys.clear()
    flags.drag = 0
    const down = (e: KeyboardEvent) => {
      if (overlay) {
        if (e.code === 'KeyM' && overlay === 'map') setOverlay('')
        return
      }
      if (e.code === 'Escape') e.preventDefault()
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
      if (!e.repeat) {
        void audio.current?.resume()
        observeKey(e.code)
        act(e.code)
      }
      keys.add(e.code)
    }
    const up = (e: KeyboardEvent) => keys.delete(e.code)
    const blur = () => {
      keys.clear()
      if (!overlay && !replay && !s.blocked) setOverlay('pause')
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [overlay])
  useEffect(() => {
    const get = (name: string) => ref.current!.querySelector('canvas.' + name) as HTMLCanvasElement
    const screens = { front: get('front'), left: get('left'), right: get('right'), back: get('back') }
    let graphics: ReturnType<typeof createScene>
    try {
      const unity = split
        ? {
            front: get('secondFront'),
            left: get('secondLeft'),
            right: get('secondRight'),
            back: get('secondBack'),
          }
        : withUnity
          ? screens
          : undefined
      graphics = createScene(
        c,
        screens,
        measuring ? { unity, split, frame: meter(ref.current!) } : undefined,
      )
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
    let stopped = false,
      release: (() => void) | undefined
    proximity()
      .then((h) => {
        if (stopped) h.dispose()
        else {
          s.distance = h.distance
          release = h.dispose
        }
      })
      .catch(() => console.warn('Using geometric collision checks'))
    if (!replay && window.AudioContext) audio.current = AudioFX()
    let prev = performance.now(),
      lag = 0,
      id = 0,
      lastRender = 0,
      previousButtons: boolean[] = [],
      preparingSince = performance.now(),
      launched = false
    const has = (k: string) => keys.has(k)
    function input() {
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
      s.input = {
        steer: left || right ? Number(right) - Number(left) : Math.abs(st) > 0.06 ? st : 0,
        throttle: keyboardGas ? 1 : sample('throttle', btn(7)),
        brake: has('KeyS') || has('ArrowDown') ? 1 : sample('brake', btn(6)),
        clutch: clutchKey ? 1 : clutch,
        digitalClutch,
        keyboardGas,
        biteHold: has('KeyB'),
        analog: !!pad && !left && !right && !shift,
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
      const initialView: View =
        has('KeyQ') || glance < -0.38
          ? shift || btn(5) || glance < -0.84
            ? 'leftBlind'
            : 'left'
          : has('KeyE') || glance > 0.38
            ? shift || btn(5) || glance > 0.84
              ? 'rightBlind'
              : 'right'
            : has('KeyX') || btn(2)
              ? 'back'
              : 'front'
      let view: View = initialView
      const yaw = {
        left: -0.67,
        right: 0.67,
        leftBlind: -1.94,
        rightBlind: 1.94,
        back: Math.PI,
        front: flags.drag,
      }[view]
      if (view === 'front' && Math.abs(yaw) > 0.53)
        view = yaw > 0 ? (yaw > 1.5 ? 'rightBlind' : 'right') : yaw < -1.5 ? 'leftBlind' : 'left'
      s.observe(initialView)
      s.view = view
      s.look = yaw
    }
    function render(now: number) {
      const elapsed = Math.min(0.15, (now - prev) / 1000)
      prev = now
      const paused = !!flags.overlay || !!s.blocked || s.done || (s.yardStep === 2 && s.yard)
      if (!launched) {
        if (graphics.failed()) {
          if (withUnity)
            issue(
              T(
                'Unity or street data failed to load. Check the local Web build.',
                '無法載入 Unity 或街道資料，請檢查本機版本。',
              ),
            )
          else
            issue(
              T('Street textures could not load. Reload to retry.', '街道材質載入失敗，請重新載入。'),
            )
          return
        }
        const buildingsReady = graphics.prepare(current())
        if (!graphics.ready() || (!buildingsReady && now - preparingSince < 2500)) {
          id = requestAnimationFrame(render)
          return
        }
        if (!graphics.presented()) {
          if (now - preparingSince > 120000) {
            issue(T('Unity did not present a frame. Check the Web build.', 'Unity 未能顯示畫面。'))
            return
          }
          graphics.draw(current(), flags.overhead, false, flags.settings)
          id = requestAnimationFrame(render)
          return
        }
        launched = true
        setReady(true)
      }
      if (replay) {
        if (flags.play) flags.at += elapsed
        if (flags.at > replay.frames.at(-1)!.time) {
          flags.at = replay.frames.at(-1)!.time
          flags.play = false
        }
      } else if (!paused) {
        input()
        lag += elapsed
        while (lag >= 1 / 120) {
          s.step()
          lag -= 1 / 120
        }
        if (s.done) {
          finish(s.report())
          return
        }
      }
      if (!paused || !lastRender) {
        const frame = current()
        graphics.draw(
          c.van && frame.look < -1.5 ? { ...frame, look: -0.85 } : frame,
          flags.overhead,
          false,
          flags.settings,
        )
        lastRender = now
        refresh()
      }
      audio.current?.update(s, flags.sound && !paused)
      id = requestAnimationFrame(render)
    }
    id = requestAnimationFrame(render)
    return () => {
      stopped = true
      release?.()
      cancelAnimationFrame(id)
      graphics.dispose()
      audio.current?.stop()
    }
  }, [])
  const f = current(),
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
  return (
    <div
      ref={ref}
      className={
        'cab ' +
        (split ? 'splitStudy ' : '') +
        (flags.overhead ? 'overhead ' : '') +
        (f.gear === 'R' ? 'reverse ' : '') +
        (s.view !== 'front' ? 'looking ' + s.view : '')
      }
    >
      <canvas
        className="front"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          void audio.current?.resume()
        }}
        onPointerMove={(e) => {
          if (e.buttons) flags.drag = clamp(flags.drag + e.movementX * 0.009, -2.3, 2.3)
        }}
        onLostPointerCapture={() => (flags.drag = 0)}
      />
      {split && (
        <>
          <canvas className="secondFront" />
          <div className="secondMirrors">
            <canvas className="secondLeft" />
            <canvas className="secondBack" />
            <canvas className="secondRight" />
          </div>
        </>
      )}
      {measuring && (
        <div className="frameMeter">
          {(!withUnity || split) && <span data-fps="Babylon">Babylon.js</span>}
          {withUnity && <span data-fps="Unity">Unity Web</span>}
        </div>
      )}
      <div className="cockpit">
        <div className="post l" />
        <div className="post r" />
        <div className="dash" />
        <div className="wheel" style={{ transform: 'rotate(' + (f.steer ?? d.steer) * 255 + 'deg)' }}>
          <i />
          <b>
            Drive<span>HK</span>
          </b>
        </div>
      </div>
      {(['left', 'back', 'right'] as const).map((v) => (
        <div
          key={v}
          {...hold(v === 'left' ? 'KeyQ' : v === 'right' ? 'KeyE' : 'KeyX')}
          className={'mirror m' + v}
        >
          <canvas className={v} />
          {(!touch || (v === 'back' && f.gear === 'R')) && (
            <small>{v === 'back' ? (f.gear === 'R' ? 'R · CAM' : 'X') : v === 'left' ? 'Q' : 'E'}</small>
          )}
        </div>
      ))}
      {s.flash && <div className="beam" />}
      {!ready && (
        <div className="loading">
          {problem ||
            (withUnity
              ? T('Loading Unity Web and route…', '載入 Unity Web 及路線中…')
              : T('Preparing route…', '準備路線…'))}
          {problem && (
            <button className="cta" onClick={exit}>
              OK
            </button>
          )}
        </div>
      )}
      {ready && !replay && (
        <>
          <div className="driveNav">
            <div className="direction">
              {s.wrong ? (
                <MapIcon />
              ) : s.yard || s.canFinish ? (
                <Flag />
              ) : s.next?.dir === 1 ? (
                <CornerUpRight />
              ) : s.next?.dir === -1 ? (
                <CornerUpLeft />
              ) : (
                <ArrowUp />
              )}
            </div>
            <div>
              <small>
                {s.road}{' '}
                {!s.yard &&
                  !s.wrong &&
                  !s.canFinish &&
                  ' · ' + Math.max(0, Math.ceil((s.next?.s ?? s.path.length) - s.progress)) + ' m'}
              </small>
              <b>{s.tip}</b>
            </div>
          </div>
          <div className="tools">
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
              <RouteMap c={c} p={s.pose} zoom />
              <small>
                {Math.round((100 * s.progress) / s.path.length)}% · {clock(s.time)}
              </small>
            </button>
          )}
          {hint && <div className="guide">{hint}</div>}
          {s.view !== 'front' && (
            <div className="lookText">
              {s.view === 'leftBlind' && c.van
                ? T('Restricted left view · use side mirror', '左側視野受限 · 請用側鏡')
                : T(
                    s.view === 'back'
                      ? 'Checking rear-view mirror'
                      : 'Checking ' + s.view.replace('Blind', ' blind spot'),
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
                {d.v.ratios.slice(1).map((_, i) => gear(i + 1, String(i + 1)))}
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
                {flags.overhead && (
                  <button onClick={() => s.observe(side)}>
                    {left ? T('L mirror', '左鏡') : T('R mirror', '右鏡')}
                  </button>
                )}
                {(!left || !c.van) && (
                  <button onClick={() => s.observe(left ? 'leftBlind' : 'rightBlind')}>
                    {left ? T('L blind spot', '左盲點') : T('R blind spot', '右盲點')}
                  </button>
                )}
              </div>
            )
          })}
          <div className="touch">
            <button {...hold('KeyA')}>
              <ChevronsLeft />
            </button>
            <button {...hold('KeyD')}>
              <ChevronsRight />
            </button>
            <div />
            {c.manual && (
              <>
                <button {...hold('KeyB')}>{T('Bite', '半聯動')}</button>
                <button {...hold('ShiftLeft')}>{T('Clutch', '極力子')}</button>
              </>
            )}
            <button {...hold('KeyS')}>{T('Brake', '腳掣')}</button>
            <button {...hold('KeyW')}>{T('Gas', '油門')}</button>
          </div>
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
                <button className="red" onClick={() => d.restart()}>
                  {T('Restart engine', '重啟引擎')}
                </button>
              ) : (
                Math.round(d.rpm) + ' RPM'
              )}{' '}
              {c.manual && ' · ' + T('Clutch ', '極力子 ') + Math.round(d.clutch * 100) + '%'}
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
                        {T('Start road test', '開始路試')}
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
                        : s.practiceStart !== undefined
                          ? T('Retry this turn', '重試此彎位')
                          : T('Retry checkpoint · assisted', '重試 · 輔助練習')}
                    </button>
                    {c.mode !== 'mock' && (
                      <button
                        onClick={() => {
                          s.yardStep = s.yard && s.yardStep ? 0 : 1
                          s.yard = true
                          s.reset()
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
                          s.yard = true
                          s.yardStep = 0
                          s.reset()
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
                        {T('Skip to road · assisted', '跳至路試 · 輔助練習')}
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
          <button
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
