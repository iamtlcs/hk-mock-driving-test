import { test } from 'node:test'
import assert from 'node:assert/strict'
import { angle, defaults, dist, forward, lateral, routes, move, phase } from '../src/world'
import { clearance, type Actor } from '../src/sim'
import { Session } from './referencePhysics'
import geometry from '../src/streetMeshes.json'

const vehicles = (list: Actor[]) =>
  new Map(list.filter((a) => a.id !== undefined).map((a) => [a.id!, a]))

for (const path of routes) {
  const name = path.van ? 'So Kon Po' : 'Happy Valley'
  test(name + ' retains visible traffic through stops, conflicts and route boundaries', () => {
    const s = new Session({ ...defaults, van: path.van })
    // Stress the worst case. All views together keep every body in sight
    // throughout the box taxi exercise and more than one bus service.
    s.inView = () => true
    s.progress = 500
    let last = vehicles(s.actors)
    assert.ok(last.size > 7)
    const start = last.get(-1)!
    for (let i = 1; i <= 2800; i++) {
      s.time = i * 0.05
      s.traffic()
      const next = vehicles(s.actors)
      assert.equal(next.size, last.size)
      for (const [id, a] of last) {
        const b = next.get(id)
        assert.ok(b)
        assert.equal(a.kind, b.kind)
        assert.ok(dist(a, b) < 0.75, a.kind + ' jumped at ' + s.time)
      }
      if (i === 1200) assert.ok(dist(start, next.get(-1)!) > 100, 'taxi stuck behind an obstacle')
      last = next
    }
  })
  test(name + ' retires and admits vehicles only clear of all camera views', () => {
    const s = new Session({ ...defaults, van: path.van })
    // Alternate an unobstructed front view with a rear-only view. Keep
    // both wing mirrors active and turn the front camera to check a side.
    let last = vehicles(s.actors),
      entered = 0,
      retired = 0
    for (let i = 1; i <= 2400; i++) {
      s.time = i / 10
      s.progress = 6 + ((path.length - 12) * i) / 2400
      s.pose = path.laneAt(s.progress)
      const view = { ...s.pose, a: s.pose.a + (i % 200 < 50 ? 1.94 : 0) }
      const inView = (a: Actor) => {
        const d = dist(a, s.pose)
        return (
          (d < 495 && forward(view, a) > d * 0.68) ||
          (d < 195 &&
            [0, 0.18, -0.18].some((delta) => forward({ ...s.pose, a: s.pose.a + delta }, a) < -d * 0.76))
        )
      }
      s.inView = inView
      s.traffic()
      const next = vehicles(s.actors)
      for (const [id, a] of last)
        if (!next.has(id)) {
          assert.ok(!inView(a) && dist(s.pose, a) >= 35)
          retired++
        }
      for (const [id, a] of next)
        if (!last.has(id)) {
          assert.ok(!inView(a) && dist(s.pose, a) >= 35)
          entered++
        }
      last = next
    }
    assert.ok(entered > 0 && retired > 0)
  })
  test(name + ' survey furniture keeps roads and the rear approach clear', () => {
    const mesh = geometry[path.van ? 'van' : 'car']
    const start = path.at(0)
    assert.ok(
      mesh.hydrants.length >= 10 &&
        mesh.walls.length > 10 &&
        mesh.fences.length > 10 &&
        mesh.gates.length > 10,
    )
    const check = ([x, z]: number[]) => {
      const p = { x, z }
      assert.ok(!path.onRoad(p), 'object on road at ' + x + ',' + z)
      if (path.van)
        assert.ok(forward(start, p) < -26 || forward(start, p) > 0 || Math.abs(lateral(start, p)) > 4.45)
      else if (dist(start, p) < 28) {
        // The Hawthorn approach now bends around a surveyed divider.
        for (const dx of [-0.25, 0.25])
          for (const dz of [-0.25, 0.25])
            assert.ok(!path.onRoad({ x: x + dx, z: z + dz }), 'object overhangs the bend')
      }
    }
    for (const p of [...mesh.trees, ...mesh.hydrants, ...mesh.lamps]) check(p)
    for (const line of [...mesh.walls, ...mesh.fences, ...mesh.gates]) {
      line.forEach(check)
      for (let i = 1; i < line.length; i++) check(line[i].map((n, k) => (n + line[i - 1][k]) / 2))
    }
  })
}

test('released taxi brakes behind a stationary learner and moves again when clear', () => {
  const s = new Session({ ...defaults, van: true })
  s.inView = () => true
  s.pose = s.path.laneAt(470)
  s.progress = 470
  for (let i = 0; i <= 620; i++) {
    s.time = i / 20
    if (i === 560) s.pose = s.path.laneAt(540)
    s.traffic()
    const a = s.actors.find((a) => a.id === -1)!
    const gap = clearance(s.pose, s.drive.v.width, s.drive.v.length, a)
    assert.ok(gap > 1, 'taxi encroached on learner')
    if (i >= 530 && i < 560) {
      assert.ok(gap < 2)
      assert.equal(a.v, 0)
    }
    if (i === 620) assert.ok(a.v > 4)
  }
})

test('taxi stops before the Leighton slip bar through red and red-amber, then leaves on green', () => {
  const s = new Session({ ...defaults, van: true })
  s.inView = () => true
  const light = s.path.controls.find((c) => c.line?.id === 980355)!
  for (let i = 0; i <= 1100; i++) {
    s.time = i / 20
    if (i === 300) s.progress = 500
    s.traffic()
    const a = s.actors.find((a) => a.id === -1)!
    const nose = forward(light, move(a, a.l / 2))
    if (s.time >= 42 && s.time <= 52) {
      assert.notEqual(phase(light.signalKey!, s.time), 'green')
      assert.ok(nose < 0)
      if (s.time >= 46) {
        assert.ok(nose > -1.5)
        assert.ok(a.v < 0.01)
      }
    }
    if (i === 1100) assert.ok(nose > 0 && a.v > 0)
  }
})

for (const [van, position] of [
  [true, 335],
  [false, 1221],
] as const) {
  test(
    (van ? 'So Kon Po' : 'Happy Valley') +
      ' oncoming traffic brakes for a centre-line obstruction and resumes',
    () => {
      // Select a repeatable approach with a moving car 15–21 m away.
      const s = new Session({ ...defaults, van }, undefined, van ? 11 : 6)
      s.pose = s.path.laneAt(position, 0)
      s.progress = position
      s.inView = () => true
      const oncoming = s.actors.find(
        (a) =>
          a.id !== undefined && a.id >= 0 && a.v > 4 && dist(a, s.pose) < 21 && forward(a, s.pose) > 12,
      )!
      assert.ok(oncoming)
      let previous = oncoming.v
      for (let i = 1; i <= 140; i++) {
        if (i === 101) s.pose = s.path.laneAt(position)
        s.time = i / 20
        s.traffic()
        const a = s.actors.find((b) => b.id === oncoming.id)!
        assert.ok(previous - a.v < 0.5, 'abrupt stop')
        previous = a.v
        if (i <= 100) {
          const gap = clearance(s.pose, s.drive.v.width, s.drive.v.length, a)
          assert.ok(gap > 1.35)
          if (i >= 90) {
            assert.equal(a.v, 0)
            assert.ok(gap < 2)
          }
        }
      }
      assert.ok(previous > 3, 'failed to resume in clear lane')
    },
  )
}

test('traffic varies across drives and a saved seed reproduces the fleet', () => {
  for (const van of [true, false]) {
    const start = (seed: number) => new Session({ ...defaults, van }, undefined, seed)
    const s = start(2141)
    assert.equal(s.report().trafficSeed, 2141)
    assert.deepEqual(vehicles(s.actors), vehicles(start(2141).actors))
    const separate = start(23532)
    assert.notDeepEqual(
      [...vehicles(s.actors).values()].map((a) => [a.x, a.z, a.v]),
      [...vehicles(separate.actors).values()].map((a) => [a.x, a.z, a.v]),
    )
  }
})

test('Happy Valley school vehicles and green minibuses travel the Sing Woo corridor and stay out of So Kon Po', () => {
  const localFleet = (a: Actor) => a.kind === 'school' || a.kind === 'coach' || a.kind === 'green'
  for (const seed of [0, 19, 315, 944768, 0xffffffff]) {
    const van = new Session({ ...defaults, van: true }, undefined, seed)
    assert.ok(!van.actors.some(localFleet))
    const s = new Session({ ...defaults, van: false }, undefined, seed)
    const initial = s.actors.filter(localFleet)
    assert.deepEqual(
      initial.map((a) => a.kind),
      ['school', 'coach', 'green'],
    )
    const { start, end } = s.path.busRuns[0]
    assert.equal(s.path.legs.findLast((l) => l.s <= start)?.name, 'Sing Woo Road')
    s.inView = () => true
    let turned = false
    const corridor = []
    for (let d = start; d <= end; d += 0.5) corridor.push(s.path.laneAt(d, 2.16))
    for (let i = 1; i <= 700; i++) {
      s.time = i * 0.1
      s.traffic()
      for (const a of s.actors.filter(localFleet)) {
        if (a.kind === 'green') {
          assert.ok(a.z < 403 && a.x < 377, 'route 30 left its shared section')
          if (a.x < 241) {
            assert.ok(
              Math.abs(a.z - (333.3 + (a.x - 83) * (a.x < 83 ? 0.282 : 0.382))) < 1.5,
              'expected Village Road',
            )
            turned = true
          }
        } else if (a.x < 181) {
          assert.ok(a.x < 0 || a.z < 491, 'missed King Kwong Street')
        } else assert.ok(corridor.some((p) => dist(p, a) < 1.1))
        if (i === 30)
          assert.ok(
            dist(
              initial.find((b) => b.kind === a.kind)!,
              a,
            ) > 6,
          )
      }
    }
    assert.ok(turned, 'minibus did not turn off Sing Woo')
  }
})

for (const path of routes) {
  const name = path.van ? 'So Kon Po' : 'Happy Valley'
  test(name + ' traffic levels vary moving and parked vehicles while preserving seeded retries', () => {
    for (const seed of [0, 19, 315, 944768, 4294967295]) {
      const drives = (['low', 'medium', 'high'] as const).map(
        (traffic) => new Session({ ...defaults, van: path.van, traffic }, undefined, seed),
      )
      for (const [i, s] of drives.entries()) {
        assert.equal(s.report().c.traffic, s.c.traffic)
        const cars = (d: Session) =>
          d.actors.filter((a) => a.id !== undefined && a.id >= 0 && a.v > 0).length
        if (i > 0) {
          assert.ok(cars(s) > cars(drives[i - 1]))
          assert.ok(s.parked.length > drives[i - 1].parked.length)
        }
        const original = structuredClone(s.parked)
        s.reset(6)
        assert.deepEqual(s.parked, original)
        for (const a of s.parked) {
          assert.ok(path.controls.every((c) => dist(c, a) >= 18))
          for (const k of [-1, 1]) assert.ok(path.onRoad(move(a, (k * a.l) / 2, -a.w / 2)))
        }
      }
    }
    const parking = (seed: number) =>
      new Session({ ...defaults, van: path.van }, undefined, seed).parked.map((a) => a.parkedAt)
    assert.notDeepEqual(parking(101), parking(123))
    const entry = parking(101)[0]!
    const practice = new Session({ ...defaults, van: path.van, yard: false }, entry, 101)
    assert.equal(practice.progress, entry)
    assert.ok(practice.parked.every((a) => dist(practice.pose, a) >= 12))
  })
  test(
    name + ' continuous oncoming traffic clears the original lane endpoints even when visible',
    () => {
      const s = new Session({ ...defaults, van: path.van, traffic: 'high' })
      s.inView = () => true
      const ids = s.actors.filter((a) => a.id !== undefined && a.id >= 0).map((a) => a.id)
      const ends = path.van ? [109, 533, 540, 1224] : [1160, 1167]
      for (let i = 1; i <= 1600; i++) {
        s.time = i / 10
        s.traffic()
      }
      for (const id of ids) {
        const a = s.actors.find((a) => a.id === id)!
        assert.ok(a && ends.every((end) => dist(path.at(end), a) > 35), a.kind + ' stalled on approach')
      }
    },
  )
}

for (const path of routes) {
  const road = path.van ? 'Leighton Road' : 'Sing Woo Road'
  test(road + ' sustains same-direction traffic after the initial vehicles have passed', () => {
    const gate = path.laneAt(path.van ? 602 : 1100)
    let previous = 0
    for (const traffic of ['low', 'medium', 'high'] as const) {
      const s = new Session({ ...defaults, van: path.van, traffic }, undefined, 12)
      const minutes = [0, 0, 0, 0, 0]
      let before = new Set<number>()
      // Count crossings of a fixed line, not parked cars, queue length
      // or the number of vehicle models loaded into the scene.
      for (let i = 0; i < minutes.length * 600; i++) {
        s.time = i / 10
        s.traffic()
        const next = new Set<number>()
        for (const a of s.actors) {
          if (a.id === undefined || dist(a, gate) > 6 || Math.cos(a.a - gate.a) < 0.8) continue
          if (forward(gate, a) < 0) next.add(a.id)
          else if (before.has(a.id)) minutes[Math.floor(i / 600)]++
        }
        before = next
      }
      const count = minutes.reduce((a, b) => a + b, 0)
      assert.ok(
        minutes.every((n) => n > 0),
        traffic + ' dried up: ' + minutes,
      )
      assert.ok(count > previous, traffic + ' failed to increase flow: ' + count)
      if (traffic === 'high') assert.ok(count >= 40 && count <= 75, 'peak scenario: ' + count)
      previous = count
    }
  })
}

test('Link Road through traffic steers continuously around parking across the 440 m join', () => {
  const s = new Session({ ...defaults, van: true, traffic: 'high' }, 479, 273924082)
  const obstacle = s.parked.find((a) => a.parkedAt === 457)!
  assert.ok(obstacle)
  const join = s.path.laneAt(440)
  let last = vehicles(s.actors)
  const passed = new Set<number>()
  for (let tick = 1; tick <= 1200; tick++) {
    s.time = tick / 20
    s.traffic()
    const next = vehicles(s.actors)
    for (const [id, a] of next) {
      const prev = last.get(id)
      if (!prev || id > -5 || a.kind === 'scooter' || dist(a, join) > 22) continue
      assert.ok(Math.abs(lateral(prev, a)) < 0.03, 'slid sideways at the junction')
      assert.ok(Math.abs(angle(a.a - prev.a)) < 0.04, 'snapped to a new heading')
      assert.ok(clearance(a, a.w, a.l, obstacle) > 0.4, 'clipped the parked van')
      if (forward(join, prev) < 0 && forward(join, a) >= 0) passed.add(id)
    }
    last = next
  }
  assert.ok(passed.size >= 2)
})

test('Leighton traffic follows the bend and steers around a car parked at 730 m', () => {
  const s = new Session({ ...defaults, van: true, traffic: 'high' }, undefined, 22)
  const obstacle = s.parked.find((a) => a.parkedAt === 730)!
  assert.ok(obstacle)
  const before = s.path.laneAt(672)
  const entered = new Set<number>()
  const passed = new Set<number>()
  let last = vehicles(s.actors)
  for (let i = 1; i <= 1200; i++) {
    s.time = i / 20
    s.traffic()
    const next = vehicles(s.actors)
    for (const [id, a] of next) {
      if (id > -5) continue
      if (dist(a, before) < 2) entered.add(id)
      if (!entered.has(id) || passed.has(id)) continue
      const prev = last.get(id)!
      assert.ok(Math.abs(angle(a.a - prev.a)) < 0.025, 'abrupt heading change')
      assert.ok(Math.abs(lateral(prev, a)) < 0.025, 'slid across the lane')
      assert.ok(clearance(a, a.w, a.l, obstacle) > 0.4, 'clipped parked car')
      if (forward(obstacle, a) > 31) passed.add(id)
    }
    last = next
  }
  assert.ok(passed.size >= 3, 'expected several complete passes')
})

test('downhill Broadwood traffic waits before the refuge and clears Wong Nai Chung beside a waiting pedestrian', () => {
  const s = new Session({ ...defaults, van: true, traffic: 'high' }, 1160, 123)
  s.inView = () => true
  const crossing = s.path.crossings.find((c) => c.id === 280010466)!
  const downhill = s.actors
    .filter((a) => (a.id ?? -1) >= 0 && a.x > -25 && a.x < 160 && a.z > 995 && a.z < 1250)
    .map((a) => a.id!)
  assert.ok(downhill.length >= 5)
  let waited = false,
    passedWalker = false,
    turned = false
  for (let i = 1; i <= 1400; i++) {
    s.time = i / 10
    s.traffic()
    const taxi = s.actors.find((a) => a.id === -4)!
    if (taxi.z > 1060 && taxi.z < 1096) {
      for (const x of [-taxi.w / 2, taxi.w / 2])
        for (const z of [-taxi.l / 2, taxi.l / 2]) assert.ok(s.path.onRoad(move(taxi, z, x)))
      if (taxi.z < 1074 && taxi.x > 114) turned = true
    }
    for (const a of s.actors) {
      if (!downhill.includes(a.id!) || a.z < 995) continue
      if (a.x > -18 && a.x < -16 && a.v === 0 && phase(crossing.stop, s.time) === 'red') waited = true
      if (a.x > -22) continue
      assert.ok(a.v > 0, 'blocked at Wong Nai Chung at ' + s.time)
      for (const x of [-a.w / 2, a.w / 2])
        for (const z of [-a.l / 2, a.l / 2]) assert.ok(s.path.onRoad(move(a, z, x)))
      for (const b of s.actors) {
        if (a === b || dist(a, b) > 10) continue
        assert.ok(clearance(a, a.w, a.l, b) > 0)
        if (b.crossing === crossing.id && b.v === 0) passedWalker = true
      }
    }
  }
  assert.ok(waited && passedWalker)
  assert.ok(turned, 'Link Road taxi must turn onto upper Broadwood')
  for (const id of downhill) assert.ok(s.actors.find((a) => a.id === id)!.z < 975)
})

test('Link Road through traffic passes a van waiting at the right arrow after a retry', () => {
  const s = new Session({ ...defaults, van: true, traffic: 'high' }, 1544, 19)
  s.time = 182
  s.progress = 1584
  s.reset()
  const passed = new Set<number>()
  for (let i = 0; i <= 600; i++) {
    s.progress = Math.min(1584, s.progress + 0.4)
    s.pose = s.path.laneAt(s.progress)
    s.time += 0.1
    s.traffic()
    assert.ok(!s.actors.some((a) => a.id === -1), 'Outbound box exercise was recreated')
    for (const a of s.actors) {
      if (
        a.id === undefined ||
        a.id > -5 ||
        a.id <= -1000 ||
        a.z < 1267 ||
        a.z > 1286 ||
        a.x < 138 ||
        a.x > 147
      )
        continue
      assert.ok(a.x < 142.1, 'Through car used the right-turn pocket')
      assert.ok(Math.abs(a.a) < 0.23, 'Through car swung across the arrow')
      assert.ok(clearance(s.pose, s.drive.v.width, s.drive.v.length, a) > 0.2)
      if (a.z > 1282) passed.add(a.id)
    }
  }
  assert.ok(passed.size >= 3, 'Through lane queued behind the right-turn vehicle')
})
