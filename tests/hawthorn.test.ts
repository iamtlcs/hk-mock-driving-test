import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaults, dist, insideBox, move, routes } from '../src/world'
import { bankTrees, centreCone, centreVehicles } from '../src/hawthorn'
import { pavementWalkers } from '../src/pedestrians'
import { hawthornParking } from '../src/traffic'
import { clearance } from '../src/sim'
import { Session } from './referencePhysics'
import geometry from '../src/streetMeshes.json'

const path = routes[0]
const { road, pavement } = geometry.car

test('Hawthorn and Shan Kwong meet beyond the planted divider', () => {
  for (const [x, z, asphalt] of [
    [343, 45, true],
    [336, 45, false],
    [331, 45, true],
    [338, 33, true],
    [346, 29, true],
    [343, 18, false],
    [350, 49, false],
  ] as const) {
    assert.equal(path.onRoad({ x, z }), asphalt)
    assert.equal(
      road.some((t) => insideBox({ x, z }, t)),
      asphalt,
    )
  }
  for (const [x, z] of bankTrees) assert.ok(!path.onRoad({ x, z }))
  for (const p of [...centreVehicles, centreCone]) assert.ok(!path.onRoad(p))
  assert.ok(pavement.some((t) => insideBox(centreCone, t)))
})

test('the test centre footway keeps walkers between the fence and the kerb', () => {
  let seen = 0
  for (let tick = 0; tick < 80; tick++) {
    for (const person of pavementWalkers(path, path.at(0), tick * 0.5)) {
      if (person.x < 346.5 || person.x > 350 || person.z < 42 || person.z > 55) continue
      seen++
      assert.ok(pavement.some((t) => insideBox(person, t)))
      assert.ok(dist(person, centreCone) > 0.6)
      for (const side of [-0.28, 0.28]) assert.ok(!path.onRoad(move(person, 0, side)))
    }
  }
  assert.ok(seen >= 75)
})

test('parked cars at the far kerb leave the Hawthorn finish clear', () => {
  for (const car of hawthornParking()) {
    for (const x of [-car.w / 2, car.w / 2])
      for (const z of [-car.l / 2, car.l / 2]) assert.ok(path.onRoad(move(car, z, x)))
    for (let i = 0; i <= 12; i++)
      assert.ok(clearance(move(path.laneAt(path.length), i), 1.695, 4.15, car) > 2)
  }
  const s = new Session({ ...defaults, van: false, manual: false }, 1808)
  assert.equal(s.blocked, '')
  assert.equal(s.done, false)
  for (let i = 1808; i < path.length; i += 0.25) {
    s.pose = path.laneAt(i)
    s.metres = i - 1808
    s.drive.speed = 4
    s.assessMotion(s.progress)
    assert.equal(s.wrong, false)
    assert.equal(s.done, false)
  }
  s.input.brake = 1
  for (let i = 0; i < 120 && !s.done; i++) s.step()
  assert.equal(s.blocked, '')
  assert.equal(s.done, true)
})

test('the Shan Kwong carriageway stays below the retaining bank', () => {
  const h = (x: number, z: number) => path.height({ x, z })
  for (let z = 30; z <= 40; z++) {
    assert.ok(h(320, z) > h(326, z) + 3)
    assert.ok(Math.abs(h(327, z) - h(332, z)) < 0.45)
  }
})
