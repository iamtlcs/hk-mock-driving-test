import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clearance } from '../src/sim'
import { Session } from './referencePhysics'
import { routes, defaults, dist, angle, move, vehicle } from '../src/world'

for (const manual of [true, false]) {
  test(
    'Holly to Hawthorn uphill left using keyboard steering ' + (manual ? 'manual' : 'automatic'),
    () => {
      const s = new Session({ ...defaults, manual, van: false }, 1758)
      const entry = s.pose.a
      const turn = s.path.legs.at(-1)!
      const exit = s.path.at(turn.s + 12).a
      s.drive.hand = false
      s.indicate(-1)
      let turned = false
      for (let i = 0; i < 120 * 24 && s.progress < 1810; i++) {
        if (angle(s.pose.a - entry) < -0.99) turned = true
        s.input.steer = !turned && s.progress >= turn.s - 3.5 ? -1 : 0
        s.input.throttle = Number(s.drive.speed < 2.7)
        s.input.brake = Number(s.drive.speed > 3.2)
        s.step()
        assert.equal(s.blocked, '')
        assert.equal(s.wrong, false)
        const { length, width } = s.drive.v
        for (const z of [-length / 2, length / 2])
          for (const x of [-width / 2, width / 2])
            assert.ok(s.path.onRoad(move(s.pose, z, x)), 'body over kerb at ' + s.progress)
      }
      assert.ok(s.progress >= 1810)
      assert.ok(Math.abs(angle(s.pose.a - exit)) < 0.08)
      assert.ok(s.side < -0.95 && s.side > -2.7)
      assert.ok(s.assisted)
      assert.equal(s.done, false)
    },
  )
}
test('lane previews sweep through the road without jumping at corners', () => {
  for (const p of routes) {
    const { length, width } = vehicle({ ...defaults, van: p.van })
    for (let s = 6; s < p.length - 6; s += 0.2) {
      const a = p.laneAt(s),
        b = p.laneAt(s + 0.1)
      assert.ok(dist(a, b) < 0.4 && Math.abs(angle(a.a - b.a)) < 0.16, 'discontinuity at ' + s)
      for (const z of [-length / 2, length / 2])
        for (const x of [-width / 2, width / 2])
          assert.ok(p.onRoad(move(a, z, x)), 'body over kerb at ' + s)
    }
  }
})
test('the two Sing Woo visits share one set of lamps and one clock', () => {
  const p = routes[0],
    visits = p.controls.filter((c) => c.kind === 'light' && dist(c, p.at(259)) < 1)
  assert.equal(visits.length, 2)
  assert.equal(visits[0].signalKey, visits[1].signalKey)
  assert.equal(p.physicalControls.filter((c) => visits.includes(c)).length, 1)
})
test('moving traffic and pavement walkers stay separate on both loops', () => {
  for (const p of routes) {
    const s = new Session({ ...defaults, van: p.van })
    for (let i = 0; i < 1800; i++) {
      s.time = i * 0.25
      s.progress = 6 + (i / 1800) * (p.length - 6)
      s.pose = p.laneAt(s.progress)
      s.traffic()
      s.actors.forEach((a, j) => {
        for (const b of s.actors.slice(j + 1))
          if (dist(a, b) < 12)
            assert.ok(
              clearance(a, a.w, a.l, b) >= 0,
              a.kind + ' overlaps ' + b.kind + ' at ' + s.progress,
            )
      })
    }
  }
})

test('retrying after passing a parked vehicle leaves space to pull out', () => {
  for (const van of [false, true]) {
    const s = new Session({ ...defaults, van })
    for (const obstacle of s.parked) {
      const parked = obstacle.parkedAt!
      if (dist(s.path.at(parked), obstacle) > 3.7) continue
      s.progress = parked + 18
      s.time = parked / 4
      s.reset()
      assert.ok(s.progress < parked && s.progress >= parked - 15)
      assert.ok(s.actors.some((a) => a.parkedAt === parked && dist(s.pose, a) < 15))
      const { width, length } = s.drive.v
      for (const a of s.actors)
        assert.ok(clearance(s.pose, width, length + 4, a) >= 0.25, 'occupied checkpoint at ' + parked)
      for (let i = 0; i < 120; i++) s.step()
      assert.equal(s.blocked, '')
    }
  }
})

test('Blue Pool traffic follows a single left arc into the near Sing Woo lane', () => {
  const path = routes[0]
  for (let s = 950; s < 1017; s += 0.1) {
    const p = path.laneAt(s),
      q = path.laneAt(s + 0.1)
    const turn = angle(q.a - p.a)
    if (s < 982) assert.ok(turn <= 0.0001, 'countersteer at ' + s)
    assert.ok(Math.abs(turn) < dist(p, q) * 0.25, 'tight turn at ' + s)
    for (const x of [-0.97, 0.97])
      for (const z of [-2.6, 2.6]) assert.ok(path.onRoad(move(p, z, x)), 'van over kerb at ' + s)
  }
})
