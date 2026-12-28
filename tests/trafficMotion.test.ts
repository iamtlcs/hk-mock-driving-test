import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from './referencePhysics'
import { actor, type Actor } from '../src/traffic'
import { defaults, angle, dist } from '../src/world'
import { physicsInterval, replayFrame, TrafficMotion } from '../src/trafficMotion'

const car = (x: number, id = 0, a = Math.PI / 2): Actor => ({
  ...actor('car', { x, z: 0, a }, 10),
  id,
})

test('traffic moves continuously across six and seven step ticks at different display rates', () => {
  for (const fps of [30, 60, 90, 120, 144]) {
    const motion = new TrafficMotion()
    let tick = 0,
      next = 0,
      actors = [car(0)],
      last = 0
    for (let i = 0; i <= fps; i++) {
      const now = i / fps
      while (next <= now) {
        motion.capture(tick, actors)
        tick = next
        next += (tick % 0.2 < 0.1 ? 6 : 7) * physicsInterval
        actors = [car(tick * 10)]
      }
      const x = motion.sample(actors, tick, now)[0].x
      if (now > 0.15) assert.ok(Math.abs(x - last - 10 / fps) < 1e-8, 'uneven movement at ' + fps)
      assert.ok(x <= actors[0].x + 1e-8)
      last = x
    }
  }
})

test('live smoothing is visual only and clears on retry and intervention', () => {
  for (const van of [false, true]) {
    const s = new Session({ ...defaults, van, traffic: 'high' }, undefined, 12)
    for (let i = 0; i < 60; i++) s.step()
    const saved = structuredClone(s.frames)
    const actual = structuredClone(s.actors)
    const rendered = s.displayFrame(0.003)
    assert.deepEqual(rendered.p, s.pose)
    for (const kind of ['car', 'scooter']) {
      assert.ok(
        rendered.actors.some((a) => {
          const b = actual.find((b) => b.id === a.id)
          return a.kind === kind && a.id !== undefined && b && dist(a, b) > 0.01
        }),
      )
    }
    assert.deepEqual(s.actors, actual)
    assert.deepEqual(s.frames, saved)
    assert.equal(s.frame().actors, s.actors)
    s.intervene('contact')
    assert.equal(s.displayFrame().actors, s.actors)
    s.reset(6)
    assert.equal(s.displayFrame().actors, s.actors)
  }
})

test('replay scrubbing follows vehicle IDs, shortest heading and the driver camera', () => {
  const base = new Session(defaults).frame()
  const rider = { ...car(0, -5, Math.PI - 0.1), kind: 'scooter' as const }
  const parked = actor('van', { x: 5, z: 4, a: 0 })
  const a = { ...base, time: 1, speed: 10, p: car(0), actors: [rider, parked, car(3), car(6, 4)] }
  const b = {
    ...base,
    time: 1.2,
    speed: 14,
    p: car(0.6),
    look: 1,
    signal: 1,
    actors: [car(5), car(300, 4), { ...rider, x: 2, a: -Math.PI + 0.1 }, car(7, 1)],
  }
  const frames = [a, b]
  assert.equal(replayFrame(frames, 2), b)
  const mid = replayFrame(frames, 1.1)
  assert.ok(Math.abs(mid.p.x - 0.3) < 1e-8)
  assert.ok(Math.abs(mid.look - 0.5) < 1e-8)
  assert.equal(mid.signal, 0)
  assert.ok(Math.abs(mid.actors[0].x - 1) < 1e-8)
  assert.ok(Math.abs(angle(mid.actors[0].a - Math.PI)) < 1e-8)
  assert.equal(mid.actors[1], parked)
  assert.ok(Math.abs(mid.actors[2].x - 4) < 1e-8)
  assert.equal(mid.actors[3], a.actors[3])
  assert.equal(replayFrame(frames, 0), a)
  assert.equal(replayFrame(frames, 1.2), b)
  assert.equal(rider.x, 0)
  assert.equal(replayFrame([a, { ...b, yard: true }], 1.1), a)
  assert.equal(replayFrame([a, { ...b, p: car(30) }], 1.1), a)
})
