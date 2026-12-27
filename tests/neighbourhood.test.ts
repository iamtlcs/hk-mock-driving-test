import { frontages } from '../src/frontages'
import { tramway } from '../src/tramScene'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { insideBox, move, routes, type Pose } from '../src/world'
import { broadwood } from '../src/broadwood'
import geometry from '../src/streetMeshes.json'
import infill from '../src/streetInfill.json'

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
  test(key + ' keeps additional building footprints off the road and paint on the road', () => {
    const { buildings, marks } = infill[key]
    assert.ok(buildings.length > 0 && marks.length > 0)
    for (const [roof, ring] of buildings as [number, number[][]][]) {
      assert.ok(roof > 0 && ring.length >= 4)
      assert.deepEqual(ring[0], ring.at(-1))
      for (const [x, z] of ring) assert.ok(!path.onRoad({ x, z }))
    }
    for (const [, line] of marks as [number, number[][]][]) {
      assert.ok(line.length >= 2)
      for (const [x, z] of line) assert.ok(path.onRoad({ x, z }))
    }
  })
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

test('tram poles, bus shelter, frontages and church furniture stay clear of the carriageway', () => {
  const path = routes.find((p) => p.van)!
  function check(p: Pose, y: number, width: number, length: number) {
    if (y > path.height(p) + 3.5) return // overhead supports
    for (const end of [-length / 2, length / 2])
      for (const side of [-width / 2, width / 2]) {
        const corner = move(p, end, side)
        assert.ok(!path.onRoad(corner), JSON.stringify(corner))
      }
  }
  const batch: Parameters<typeof broadwood>[1] = () => ({
    box(p, y, w, _h, l) {
      check(p, y, w, l)
    },
    round(p, y, r, r2) {
      const diameter = 2 * Math.max(r, r2)
      check(p, y, diameter, diameter)
    },
    quad() {},
  })
  broadwood(path, batch, () => {})
  frontages(path, batch)
  tramway(path, batch)
})

test('paving reaches the Leighton and Wong Nai Chung frontages without grass seams', () => {
  const path = routes.find((p) => p.van)!
  const spans = [
    [719, 778, 7, 12], // shops across the tram rails
    [798, 838, -5, -13], // colonnade
    [930, 939, -6, -14], // recessed entrance
    [996, 1020, 5, 6.4], // racecourse frontage
    [1045, 1100, -6, -7.2], // approach to the planters
  ]
  for (const [start, end, inner, outer] of spans) {
    for (let s = start; s <= end; s++) {
      for (let i = 0; i <= 8; i++) {
        const p = path.at(s, inner + ((outer - inner) * i) / 8)
        assert.ok(
          geometry.van.pavement.some((t) => insideBox(p, t)),
          JSON.stringify({ s, p }),
        )
      }
    }
  }
})

test('Broadwood gates separate the elevated private drive from the public lanes', () => {
  const path = routes.find((p) => p.van)!
  for (const [x, z] of [
    [122, 1088],
    [126, 1093],
    [126, 1102],
  ]) {
    assert.equal(path.onRoad({ x, z }), false)
  }
  for (const [x, z] of [
    [112, 1084],
    [114, 1088],
    [113, 1092],
  ]) {
    assert.equal(path.onRoad({ x, z }), true)
  }
  for (let s = 1370; s <= 1425; s++) {
    for (const lane of [-1.65, 1.65]) assert.ok(path.onRoad(path.at(s, lane)))
  }
})
