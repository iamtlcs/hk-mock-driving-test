import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaults, dist, forward, insideBox, lateral, move, routes } from '../src/world'
import { actor, clearance, type Actor } from '../src/traffic'
import { MidblockCrossing, pedestrianPractice } from '../src/pedestrians'
import { Session } from './referencePhysics'
import mesh from '../src/streetMeshes.json'

for (const path of routes) {
  const config = { ...defaults, van: path.van, traffic: 'high' as const }
  const label = path.van ? 'Light goods' : 'Private car'
  const geometry = mesh[path.van ? 'van' : 'car']

  test(label + ' optional pedestrian practice prioritises a nearby clear kerb on every retry', () => {
    const drill = pedestrianPractice(path.van)
    for (const seed of [0, 7, 88, 2026]) {
      const s = new Session({ ...config, zh: false, traffic: 'low', yard: false }, drill.start, seed)
      s.drive.hand = false
      assert.match(s.guide(), /Watch both pavements/)
      for (let i = 0; i < 2; i++) {
        s.step()
        assert.equal(s.progress, drill.start)
        const site = s.midblock.sites[0]
        assert.equal(site.s, drill.crossing)
        assert.equal(site.metres, 0)
        const approach = path.laneAt(drill.crossing - 19)
        s.midblock.step(approach, 5, 0.05, [actor('car', site.center)], [])
        assert.equal(site.metres, 0)
        s.midblock.step(approach, 5, 0.05, [], [])
        assert.ok(site.metres > 0)
        s.reset(drill.start)
      }
    }
  })

  test(label + ' mid-block pedestrian waits for room and crosses once between open pavements', () => {
    const seen = new Set<number>()
    for (let seed = 0; seed < 24; seed++) {
      const event = new MidblockCrossing(path, seed, 'high', [], 6)
      const site = event.sites.find((c) => !seen.has(c.s))
      if (!site) continue
      seen.add(site.s)
      const { s, center, start, length } = site
      assert.ok(
        path.crossings.every((c) => dist(c.center, center) > 20),
        'too close to marked crossing at ' + s,
      )
      for (const p of [start, move(start, length)]) {
        assert.ok(geometry.pavement.some((t) => insideBox(p, t)))
        assert.ok(!path.onRoad(p))
      }
      for (const line of [...geometry.rails, ...geometry.fences, ...geometry.walls, ...geometry.gates]) {
        for (let i = 1; i < line.length; i++) {
          const [[x, z], [u, v]] = [line[i - 1], line[i]]
          const a = { x, z },
            b = { x: u, z: v }
          const d = forward(center, a),
            e = forward(center, b)
          if (d * e > 0 || d === e) continue
          const t = forward(start, a) + (d / (d - e)) * (forward(start, b) - forward(start, a))
          assert.ok(t < 0 || t > length, 'blocked path at ' + s)
        }
      }
      const step = (distance: number, traffic: Actor[] = []) => {
        const people: Actor[] = []
        event.step(move(center, -distance, -1.9), 6, 0.05, traffic, people)
        return people.find((a) => a.crossing === -s)!
      }
      assert.equal(step(10).v, 0)
      assert.equal(step(21, [actor('car', move(center, -9), 7)]).v, 0)
      assert.equal(step(21, [actor('taxi', { ...move(center, 7, 2), a: center.a + Math.PI }, 6)]).v, 0)
      assert.ok(step(21).v > 0)
      for (let i = 0; i < 180; i++) step(17)
      const landed = step(20)
      assert.equal(landed.v, 0)
      assert.ok(dist(landed, move(start, length)) < 0.01)
      assert.equal(event.sites.filter((c) => c.metres > 0).length, 1)
    }
    assert.equal(seen.size, path.van ? 6 : 7)
  })

  test(
    label + ' scooters pass a stationary learner on the right, with guidance only in guided mode',
    () => {
      const s = new Session({ ...config }, path.van ? 799 : 1090, 0)
      s.drive.hand = false
      const behind = new Set<number>()
      for (let i = 1; i < 800; i++) {
        s.time = i * 0.05
        s.traffic()
        for (const a of s.actors) {
          if (a.kind !== 'scooter' || dist(s.pose, a) > 20) continue
          assert.ok(clearance(s.pose, s.drive.v.width, s.drive.v.length, a) > 0.3)
          if (forward(s.pose, a) < -4) behind.add(a.id!)
          if (!behind.has(a.id!) || Math.abs(forward(s.pose, a)) > 1) continue
          assert.ok(lateral(s.pose, a) > 2 && a.v > 0)
          assert.match(s.guide(), /Scooter/)
          s.c.zh = true
          assert.match(s.guide(), /電單車/)
          s.c.mode = 'mock'
          assert.equal(s.guide(), '')
          return
        }
      }
      assert.fail('No scooter filtered through')
    },
  )

  test(label + ' riders can filter past the first queue before the later passing lanes', () => {
    const s = new Session(config, path.van ? 470 : 231, path.van ? 273924082 : 17767598)
    const approaching = new Set<number>()
    for (let tick = 1; tick <= 500; tick++) {
      s.time = tick / 20
      s.traffic()
      for (const a of s.actors) {
        if (a.kind !== 'scooter' || dist(a, s.pose) > 18) continue
        const d = forward(s.pose, a)
        if (d < -6) approaching.add(a.id!)
        if (!approaching.has(a.id!) || Math.abs(d) > 0.5) continue
        assert.ok(a.v > 0 && lateral(s.pose, a) > 2)
        assert.ok(clearance(s.pose, s.drive.v.width, s.drive.v.length, a) > 0.5)
        return
      }
    }
    assert.fail('No rider came alongside at the early queue')
  })

  test(label + ' riders overtake a moving learner with lateral clearance', () => {
    const start = path.van ? 938 : 1060
    const s = new Session({ ...config }, start, 1)
    s.drive.hand = false
    s.drive.speed = 3
    const behind = new Set<number>()
    const alongside = new Set<number>()
    for (let tick = 1; tick <= 200; tick++) {
      s.progress = start + 0.15 * tick
      s.pose = path.laneAt(s.progress)
      s.time = tick * 0.05
      s.traffic()
      for (const a of s.actors) {
        if (a.kind !== 'scooter' || dist(s.pose, a) > 50) continue
        const offset = forward(s.pose, a)
        if (offset < -10) behind.add(a.id!)
        if (!behind.has(a.id!)) continue
        assert.ok(clearance(s.pose, s.drive.v.width, s.drive.v.length, a) > 0.3)
        if (Math.abs(offset) < 0.5) {
          assert.ok(a.v > s.drive.speed)
          assert.ok(path.van ? lateral(s.pose, a) < -2 : lateral(s.pose, a) > 2)
          assert.match(s.guide(), path.van ? /Scooter on the left/ : /Scooter on the right/)
          alongside.add(a.id!)
        }
        if (offset > 5 && alongside.has(a.id!)) return
      }
    }
    assert.fail('No rider came from behind, passed alongside and pulled ahead')
  })

  test(label + ' seeded meter occupancy fits the painted bays and keeps the start clear', () => {
    const used = new Set<string>()
    for (let seed = 0; seed < 12; seed++) {
      const s = new Session({ ...config }, undefined, seed)
      const parked = [...s.parked, ...s.metered].filter((a) => a.bay)
      assert.ok(parked.length >= 4)
      for (const a of parked) {
        const bay = path.street.bays.find((b) => b.id === a.bay)!
        used.add(bay.id)
        for (const sign of [-1, 1])
          for (const side of [-1, 1]) {
            const corner = move(a, (sign * a.l) / 2, (side * a.w) / 2)
            assert.ok(insideBox(corner, bay.corners), bay.id)
            assert.ok(path.onRoad(corner))
          }
        assert.ok(dist(s.pose, a) >= 12)
        assert.ok(
          s.actors.every((b) => b === a || clearance(a, a.w, a.l, b) > 0.08),
          bay.id,
        )
        if (a.parkedAt) assert.ok(Math.cos(a.a - path.at(a.parkedAt).a) > 0.9)
      }
      const original = structuredClone(parked)
      s.reset(6)
      assert.deepEqual(
        s.actors.filter((a) => a.bay),
        original,
      )
    }
    assert.ok(used.size >= (path.van ? 7 : 4))
  })
}

test('a clear approach at 54 km/h gives the pedestrian a window without reducing braking room', () => {
  const path = routes[0]
  const event = new MidblockCrossing(path, 17767598, 'high', [], 6)
  const center = path.at(460)
  const step = (d: number, traffic: Actor[]) => {
    const people: Actor[] = []
    event.step(move(center, -d, -2), 15, 0.05, traffic, people)
    return people.find((a) => a.crossing === -460)!.v
  }
  assert.equal(step(55, []), 0)
  assert.equal(step(68, [actor('car', move(center, -14), 9)]), 0)
  assert.ok(step(68, [actor('car', move(center, 14), 9)]) > 0)
})

test('unmarked crossing holds a filtering scooter, a car and an oncoming bus until the far kerb', () => {
  const s = new Session({ ...defaults, van: true, traffic: 'high' }, undefined, 3)
  const site = s.path.at(585)
  const event = new MidblockCrossing(s.path, 0, 'high', [], 6)
  // Approach as the rider catches the car and the bus comes the other way.
  // Keep the learner out of the stream so only the pedestrian stops them.
  s.midblock.step = (_, __, dt, traffic, people) =>
    event.step(move(site, -21, -2), s.time < 10.5 ? 0 : 6, dt, traffic, people)
  const stopped = new Map<number, Actor>()
  for (let tick = 1; tick <= 440; tick++) {
    s.time = tick * 0.05
    s.traffic()
    if (!s.actors.some((a) => a.crossing === -585 && a.v > 0)) continue
    for (const a of s.actors) {
      if (a.id === undefined || dist(site, a) > 12) continue
      const gap = Math.abs(forward(site, a)) - a.l / 2
      assert.ok(gap > 2, a.kind + ' entered the pedestrian path')
      if (stopped.has(a.id)) assert.ok(a.v < 1e-6)
      if (gap < 3 && a.v < 1e-6) stopped.set(a.id, a)
    }
  }
  assert.deepEqual([...stopped.values()].map((a) => a.kind).sort(), ['bus', 'car', 'scooter'])
  for (const [id, a] of stopped) {
    const after = s.actors.find((b) => b.id === id)!
    assert.ok(forward(site, a) * forward(site, after) < 0, a.kind + ' failed to resume')
  }
})
