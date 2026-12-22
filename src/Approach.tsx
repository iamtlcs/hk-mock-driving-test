import { useEffect, useRef, useState } from 'react'
import { previewPeople } from './pedestrians'
import { createScene } from './scene'
import { previewEye, move, route, type Config } from './world'
import { Session } from './sim'

// Draw a stationary view at the chosen distance. Keep this separate from the
// learner's session, traffic clock and assessment, and render only on changes.
export default function Approach({
  c,
  distance,
  landmark,
  look = 0,
}: {
  c: Config
  distance: number
  landmark?: number
  look?: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [overhead, toggle] = useState(false)
  const redraw = useRef<() => void>(() => {})
  const request = useRef({ distance, overhead, look, landmark })
  useEffect(() => {
    const front = ref.current!
    let graphics: ReturnType<typeof createScene>
    try {
      const mirror = () => document.createElement('canvas')
      graphics = createScene(c, { front, left: mirror(), right: mirror(), back: mirror() })
    } catch {
      setStatus('error')
      return
    }
    let frame = 0,
      requestedAt = performance.now()
    const draw = () => {
      if (graphics.failed()) {
        setStatus('error')
        return
      }
      const { distance: s, overhead, look, landmark } = request.current
      const path = route(c),
        p = path.laneAt(s)
      const eye = previewEye(c.van, landmark)
      const pose = eye && !overhead ? move(eye, c.van ? -1.42 : -0.26, -0.34) : p
      const nearbyReady = graphics.prepare({ p: pose, yard: false })
      if (graphics.ready() && (nearbyReady || performance.now() - requestedAt >= 2500)) {
        const snapshot =
          c.van && eye ? new Session({ ...c, yard: false }, s).frame() : previewPeople(path, p, s)
        graphics.draw(
          {
            ...snapshot,
            p: pose,
            s,
            speed: 0,
            gear: 'N',
            signal: 0,
            yard: false,
            look,
            rpm: 0,
            steer: 0,
          },
          overhead,
          true,
        )
        if (graphics.rendered()) {
          setStatus('ready')
          return
        }
      }
      frame = requestAnimationFrame(draw)
    }
    redraw.current = () => {
      cancelAnimationFrame(frame)
      requestedAt = performance.now()
      frame = requestAnimationFrame(draw)
    }
    const observer = new ResizeObserver(redraw.current)
    observer.observe(front)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      graphics.dispose()
    }
  }, [c])
  useEffect(() => {
    request.current = { distance, overhead, look, landmark }
    redraw.current()
  }, [distance, overhead, look, landmark])
  useEffect(() => {
    if (landmark !== undefined) toggle(false)
  }, [landmark])
  return (
    <div className="approach">
      <canvas ref={ref} aria-label={c.zh ? '模擬路面' : 'Simulated street'} />
      {status !== 'ready' ? (
        <small>
          {status === 'error'
            ? c.zh
              ? '未能載入預覽'
              : 'Preview unavailable'
            : c.zh
              ? '載入路面…'
              : 'Loading street…'}
        </small>
      ) : (
        <button type="button" onClick={() => toggle(!overhead)}>
          {overhead ? (c.zh ? '駕駛視角' : 'Driver view') : c.zh ? '俯視圖' : 'Overhead'}
        </button>
      )}
    </div>
  )
}
