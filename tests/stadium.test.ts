import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clearance } from '../src/sim'
import { Session } from './referencePhysics'
import { defaults, dist, insideBox, move, routes, stadiumPoint, forward } from '../src/world'
import mesh from '../src/streetMeshes.json'

const path = routes[1]
test('Stadium Path ends at the short apron and the four angled bays follow the kerb', () => {
  const end = path.at(0)
  assert.ok(path.onRoad(stadiumPoint(path, -6, 0)))
  assert.ok(!path.onRoad(stadiumPoint(path, -9, 0)))
  const bays = path.street.bays.filter((b) => /^91[23][AB]$/.test(b.id))
  assert.equal(bays.length, 4)
  for (const { corners } of bays) {
    const [a, b] = corners.map(([x, z]) => ({ x, z }))
    assert.ok(Math.abs(dist(a, b) - 5.2) < 0.03)
    const projection = Math.abs(forward(end, b) - forward(end, a))
    assert.ok(projection > 2.4 && projection < 2.65)
  }
  const s = new Session({ ...defaults, van: true }, 2023)
  const parked = s.actors.find((a) => a.kind === 'van' && a.style === 1 && a.parkedAt === undefined)!
  assert.ok(insideBox(parked, bays.find((b) => b.id === '913A')!.corners))
})

test('the terminal vans and cone clear both Hiace lanes, and waiting pedestrians stay on pavement', () => {
  const session = new Session({ ...defaults, van: true }, 1995)
  const nearby = session.actors.filter((a) => dist(a, path.at(0)) < 25)
  assert.equal(nearby.filter((a) => a.kind === 'van').length, 3)
  assert.ok(nearby.some((a) => a.kind === 'walker' && a.v === 0))
  for (const a of nearby) {
    if (a.kind === 'walker') {
      assert.ok(mesh.van.pavement.some((t) => insideBox(a, t)))
      assert.ok(!path.onRoad(a))
    } else {
      for (const x of [-a.w / 2, a.w / 2])
        for (const z of [-a.l / 2, a.l / 2]) assert.ok(path.onRoad(move(a, z, x)))
    }
    for (let t = 0; t < 32; t += 0.2)
      for (const s of [t, path.length - t]) assert.ok(clearance(path.laneAt(s), 1.95, 5.265, a) > 1)
  }
})
