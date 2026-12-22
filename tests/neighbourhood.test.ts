import { test } from 'node:test'
import assert from 'node:assert/strict'
import { routes } from '../src/world'
import geometry from '../src/streetMeshes.json'

const valley = routes.find((p) => !p.van)!

test('Sing Woo Crescent continues uphill through the gates and around the left bend', () => {
  const road = [
    [469, 168],
    [472, 175],
    [473, 180],
    [474, 184],
    [472, 190],
    [470, 192],
  ].map(([x, z]) => ({ x, z }))
  for (const p of road) assert.ok(valley.onRoad(p), JSON.stringify(p))
  assert.ok(valley.height(road[3]) > valley.height(road[0]))
})

test('the Blue Pool crossing arms have a raised island between them', () => {
  assert.ok(valley.onRoad({ x: 95.57, z: 601.59 }))
  assert.ok(!valley.onRoad({ x: 103, z: 607 }))
  assert.ok(valley.onRoad({ x: 103.64, z: 612.88 }))
  assert.ok(geometry.car.zigzags.length >= 3)
})

for (const path of routes) {
  const key = path.van ? 'van' : 'car'
  test(key + ' has road, building and slope geometry beyond the practice corridor', () => {
    const g = geometry[key]
    const distant = ([x, z]: number[]) => path.nearest({ x, z }).d > 175
    assert.ok(g.outerRoad.some(([p]) => distant(p)))
    assert.ok(g.outerPaving.some(([p]) => distant(p)))
    assert.ok(
      g.outerBuildings.some(
        ([roof, ring]) => typeof roof === 'number' && Array.isArray(ring) && ring.some(distant),
      ),
    )
    assert.ok(g.banks.some((line) => line.some(distant)))
  })
}

test('the retaining wall does not tip the surface of Sing Woo Crescent sideways', () => {
  for (const [x, z, a] of [
    [473, 181, 0],
    [473, 187, -0.44],
    [470, 192, -0.96],
    [462, 196, -1.1],
  ]) {
    const edge = (d: number) => valley.height({ x: x + d * Math.cos(a), z: z - d * Math.sin(a) })
    assert.ok(Math.abs(edge(2) - edge(-2)) < 0.16)
  }
})

test('light goods skyline includes the curved stands and blocks beyond the old map edges', () => {
  const blocks = geometry.van.skyline as [number, number[][]][]
  assert.ok(
    blocks.some(
      ([roof, ring]) =>
        roof > 40 &&
        roof < 48 &&
        ring.some(([x, z]) => x < -350 && z > 780 && z < 950) &&
        ring.some(([x, z]) => x > -260 && z < 700),
    ),
  )
  for (const [x, z] of [
    [-650, 1050],
    [-130, 1650],
    [60, 200],
  ]) {
    assert.ok(
      blocks.some(([roof, ring]) => roof > 40 && ring.some(([u, v]) => Math.hypot(x - u, z - v) < 150)),
      `missing skyline near ${x},${z}`,
    )
  }
})
