import streetMeshes from '../src/streetMeshes.json'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaults, dist, insideBox, lane, move, phase, routes } from '../src/world'
import { actor, clearance } from '../src/sim'
import { Session } from './referencePhysics'
import { crossingWalker, Pedestrians, previewPeople, pavementWalkers } from '../src/pedestrians'
import { walkerStyles } from '../src/actorModels'
import { surfaceAt } from '../src/district'

const [car, van] = routes

test('both routes have busy streets with varied, separated walkers on mapped pavement', () => {
  for (const path of routes) {
    const mesh = streetMeshes[path.van ? 'van' : 'car']
    const paved = surfaceAt(mesh.pavement)
    const road = surfaceAt(mesh.road)
    const styles = new Set<number>()
    let total = 0
    let samples = 0
    for (let s = 0; s < path.length; s += 25) {
      const people = pavementWalkers(path, path.at(s, lane), s / 3)
      samples++
      total += people.length
      for (const [i, a] of people.entries()) {
        assert.ok(paved(a) && !road(a), 'Walker off the pavement at ' + [a.x, a.z])
        for (let j = 0; j < i; j++) assert.ok(dist(a, people[j]) > 0.8)
        styles.add(a.style!)
      }
    }
    assert.equal(styles.size, walkerStyles)
    assert.ok(total / samples >= (path.van ? 18 : 32))
  }
})

test('Road widths and pedestrian crossings follow the two different street networks', () => {
  for (const path of routes) {
    const mesh = streetMeshes[path.van ? 'van' : 'car']
    const width = path.widthAt(40, -1) + path.widthAt(40, 1)
    assert.ok(path.van ? width > 12 : width < 7)
    assert.ok(mesh.rails.length > 50 && mesh.lamps.length > 30)
    assert.ok(!path.controls.some((c) => c.kind === 'zebra' && c.s === 210))
    for (const c of path.crossings) {
      if (c.kind <= 31)
        assert.ok(
          path.controls.some((k) => k.s === c.stop && k.kind === (c.kind === 30 ? 'light' : 'zebra')),
        )
      assert.ok(dist(c.left, c.right) > 5)
    }
    for (const time of [0, 7, 24]) {
      const actors = pavementWalkers(path, path.at(6, lane), time)
      assert.ok(actors.length > 0)
      for (const a of actors) {
        assert.ok(mesh.pavement.some((t) => insideBox(a, t)))
        assert.ok(!mesh.road.some((t) => insideBox(a, t)))
      }
    }
  }
  assert.equal(car.controls.filter((c) => c.kind === 'zebra').length, 1)
  assert.equal(van.controls.filter((c) => c.kind === 'zebra').length, 0)
  assert.equal(van.uniqueCrossings.length, van.crossings.length - 1)
})

test('People wait through green traffic lights and reach the opposite pavement before traffic restarts', () => {
  for (const path of routes)
    for (const c of path.crossings.filter((c) => c.kind === 30)) {
      const people = new Pedestrians()
      const p = path.at(c.s - 16, lane)
      const preview = previewPeople(path, p, c.s - 16)
      assert.equal(phase(c.stop, preview.time), 'red')
      assert.ok(preview.actors.some((a) => a.crossing === c.id))
      let walked = false
      const offset = 29 - ((c.stop * 0.068) % 29)
      for (let i = 0; i <= 290; i++) {
        const time = offset + i / 10
        const a = people.step(path, p, 0, time, 0.1, []).find((a) => a.crossing === c.id)!
        assert.ok(a)
        if (a.v > 0) {
          walked = true
          assert.equal(phase(c.stop, time), 'red')
        }
      }
      assert.ok(walked)
    }
})

test('Blue Pool Road pedestrian waits for a gap and starts when the approaching car stops', () => {
  const zebra = car.crossings.find((c) => c.kind === 31)!
  const people = new Pedestrians()
  const near = car.at(zebra.s - 8, lane)
  for (let i = 0; i < 50; i++) {
    const a = people.step(car, near, 8, i / 10, 0.1, []).find((a) => a.crossing === zebra.id)!
    assert.equal(a.v, 0)
  }
  assert.ok(people.step(car, near, 0, 5, 0.1, []).find((a) => a.crossing === zebra.id)!.v > 0)
})
test('Oncoming traffic yields to pedestrians on two-way Link Road', () => {
  const crossing = van.crossings.find(
    (c) => c.kind === 30 && van.name(van.nearest(c.center).seg.leg, false) === 'Link Road',
  )!
  assert.equal(van.nearest(crossing.center).seg.oneWay, false)
  const s = new Session(defaults)
  s.reset(crossing.s - 18)
  let moving = false,
    yielding = false
  for (let i = 0; i < 1800; i++) {
    s.time += 0.05
    s.traffic()
    const a = s.actors.find((a) => a.crossing === crossing.id)!
    if (!a.v) continue
    moving = true
    for (const b of s.actors) {
      if (!['taxi', 'car', 'bus'].includes(b.kind)) continue
      assert.ok(clearance(a, a.w, a.l, b) > 0)
      if (dist(crossing.center, b) < 12 && b.v < 0.3) yielding = true
    }
  }
  assert.ok(moving && yielding)
})
test('Yielding is assessed against the active crossing, and stopping on the paint is detected', () => {
  const c = car.crossings.find((c) => c.kind === 31)!
  for (const occupied of [true, false]) {
    const s = new Session({ ...defaults, van: false })
    s.reset(c.stop - 3)
    s.drive.speed = 3
    s.pose = move(car.at(c.stop, lane), -s.drive.v.length / 2 + 0.01)
    s.actors = occupied ? [crossingWalker(c, 3, false, true)] : [actor('walker', c.left, 1.2)]
    s.assessMotion(s.progress)
    assert.equal(
      s.events.some((e) => e.item === 'zebra'),
      occupied,
    )
  }
  for (const path of routes) {
    const c = path.crossings.find((c) => c.kind <= 31)!
    const s = new Session({ ...defaults, van: path.van })
    s.reset(c.stop - 4)
    s.assessMotion(s.progress)
    assert.ok(!s.events.some((e) => e.item === 'crossing'))
    s.pose = path.at(c.s, lane)
    s.assessMotion(s.progress)
    assert.ok(s.events.some((e) => e.item === 'crossing'))
  }
})
