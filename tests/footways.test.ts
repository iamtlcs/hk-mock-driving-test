import assert from 'node:assert/strict'
import { test } from 'node:test'
import mesh from '../src/streetMeshes.json'
import streets from '../src/streetscape.json'
import { surfaceAt } from '../src/district'
import { pavementTriangles } from '../src/elevation'

// Sample the entrances of the fitted buildings and gaps left by survey clipping.
const gaps = {
  car: [
    [408.91, 302.37], // Blue Pool Road
    [104.1, 547.86], // Sing Woo shops
    [162.98, 553.84],
    [283.89, 334.76],
    [434.656, 298.46],
    [144.482, 518.43],
    [83.559, 562.445],
    [452.85, 125.571],
    [112.34, 526.695],
    [170.567, 551.915],
    [94.726, 616.785],
    [336.113, 43.67],
    [178.76, 546.6],
    [494.856, 151.015],
    [341.302, 238.6],
  ],
  van: [
    [38.62, 1400.97], // Leighton Road
    [148, 1224.8], // Caroline Hill Road
    [52.22, 1005.82],
    [77.36, 1416.11],
    [-58.372, 1447.338],
    [-61.493, 1474.65],
    [-39.016, 1465.065],
    [-25.592, 1451.07],
    [-25.549, 1004.455],
    [-76.676, 1084.615],
    [-79.451, 1093.09],
    [-161.692, 1351.695],
    [69.198, 1404.335],
    [1.542, 1441.19],
    [91.482, 1012.345],
    [500.57, 1028.435],
    [418.811, 1071.505],
    [398.677, 1076.53],
    [125.884, 1354.335],
    [510.919, 1031.17],
    [550.593, 1299.06],
  ],
}

test('the exposed sides of a sloping path follow its refined perimeter only', () => {
  const a = [320, 41],
    b = [328, 41],
    c = [328, 43],
    d = [320, 43]
  let perimeter = 0
  pavementTriangles(
    [
      [a, b, c],
      [c, d, a],
    ],
    () => {},
    (u, v) => {
      assert.ok(
        (u.x === v.x && (u.x === 320 || u.x === 328)) || (u.z === v.z && (u.z === 41 || u.z === 43)),
        'Interior seam received a side wall',
      )
      const length = Math.hypot(u.x - v.x, u.z - v.z)
      assert.ok(length <= 2.15)
      perimeter += length
    },
  )
  assert.equal(perimeter, 20)
})

for (const route of ['car', 'van'] as const) {
  test(route + ' footways cover enclosed gaps and open frontage seams without paving over roads', () => {
    const geo = mesh[route]
    const paved = surfaceAt(geo.pavement)
    const road = surfaceAt([...geo.road, ...geo.outerRoad])
    for (const [x, z] of gaps[route]) {
      assert.ok(paved({ x, z }), 'Missing paving at ' + [x, z])
      assert.ok(!road({ x, z }), 'Road overlap at ' + [x, z])
    }
  })
  test(route + ' walking paths retain pavement under both feet', () => {
    const paved = surfaceAt(mesh[route].pavement)
    for (const walk of streets[route].walks) {
      for (let i = 1; i < walk.length; i++) {
        const [x, z] = walk[i - 1]
        const dx = walk[i][0] - x,
          dz = walk[i][1] - z
        const length = Math.hypot(dx, dz)
        if (!length) continue
        const steps = Math.ceil(length / 0.25)
        for (let j = 0; j <= steps; j++) {
          for (const side of [-0.2, 0, 0.2]) {
            const p = {
              x: x + (dx * j) / steps + (dz * side) / length,
              z: z + (dz * j) / steps - (dx * side) / length,
            }
            assert.ok(paved(p), 'Unpaved walking route at ' + [p.x, p.z])
          }
        }
      }
    }
  })
  test(route + ' pavement edges share refinement points on slopes', () => {
    const key = (x: number, z: number) => Math.round(x * 1e6) + ':' + Math.round(z * 1e6)
    const points = new Set<string>()
    const midpoints: string[] = []
    pavementTriangles(mesh[route].pavement, (a, b, c) => {
      for (const [u, v] of [
        [a, b],
        [b, c],
        [c, a],
      ]) {
        points.add(key(u.x, u.z))
        midpoints.push(key((u.x + v.x) / 2, (u.z + v.z) / 2))
      }
    })
    for (const m of midpoints) assert.ok(!points.has(m), 'Unmatched edge midpoint ' + m)
  })
}
