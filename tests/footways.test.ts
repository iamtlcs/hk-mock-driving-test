import assert from 'node:assert/strict'
import { test } from 'node:test'
import mesh from '../src/streetMeshes.json'
import { surfaceAt } from '../src/district'
import { pavementTriangles } from '../src/elevation'

// Sample the entrances of the fitted buildings and gaps left by survey clipping.
const gaps = {
  car: [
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
for (const route of ['car', 'van'] as const) {
  test(route + ' footways cover enclosed gaps without paving over roads', () => {
    const geo = mesh[route]
    const paved = surfaceAt(geo.pavement)
    const road = surfaceAt([...geo.road, ...geo.outerRoad])
    for (const [x, z] of gaps[route]) {
      assert.ok(paved({ x, z }), 'Missing paving at ' + [x, z])
      assert.ok(!road({ x, z }), 'Road overlap at ' + [x, z])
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
