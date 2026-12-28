import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bake, Batch } from '../src/surveyBake'
import { signalSight } from '../src/signalSight'
import { stableTreeBase, forestFloor, groundTrees } from '../src/hills'
import { routes } from '../src/world'
import trees from '../src/woodland.json'

test('the Broadwood approach stays gentle beside the steep bank in the Unity terrain', () => {
  const { height } = routes.find((route) => route.van)!
  const slope = (x: number, z: number) =>
    Math.hypot(
      height({ x: x + 1, z }) - height({ x: x - 1, z }),
      height({ x, z: z + 1 }) - height({ x, z: z - 1 }),
    ) / 2
  assert.ok(slope(85, 1028) > 1)
  assert.ok(slope(79, 1030) < 0.2)
})

test('trees avoid the face and sit on the same triangles as the distant hills', () => {
  const height = routes[1].height
  assert.equal(stableTreeBase({ x: 74.28, z: 1014.16 }, height), false)
  assert.equal(stableTreeBase({ x: 70.62, z: 1014.71 }, height), true)
  const terrain = ({ x, z }: { x: number; z: number }) => x * z
  // Two triangles with a high diagonal, different from the smooth surface.
  for (const van of [true, false]) {
    const z = van ? 0 : 5
    const floor = (x: number, dz: number) => forestFloor({ x, z: z + dz }, van, terrain, () => 1)
    assert.ok(Math.abs(floor(0, 0) - 24.2) < 1e-8)
    assert.ok(Math.abs(floor(2, -2) - (4.2 + 2 * z)) < 1e-8)
    assert.ok(Math.abs(floor(-2, 2) - (4.2 - 2 * z)) < 1e-8)
  }
})

test('a root straddling coarse and detailed cells follows the shared edge and downhill slope', () => {
  const density = (x: number) => (x === 0 ? 10 : 1)
  const height = ({ x, z }: { x: number; z: number }) => z * z + x
  // At x=5 the detailed cell matches the chord between z=-5 and z=5.
  assert.equal(forestFloor({ x: 5, z: 0 }, true, height, density), 29.2)
  const b = new Batch()
  b.quad([0, 31, 0], [10, 31, 0], [10, 41, 0], [0, 41, 0], 'ffffff', 30)
  groundTrees(b, true, height, density)
  assert.ok(b.positions[1] < forestFloor({ x: 4.5, z: 0 }, true, height, density))
  assert.equal(b.positions[1], b.positions[4])
  assert.equal(b.positions[7], 39.2)
})

test('both routes include woodland outside the practice roads', () => {
  for (const [k, path] of [
    ['car', routes[0]],
    ['van', routes[1]],
  ] as const) {
    assert.ok(trees[k].length > 100)
    for (const [x, z, size] of trees[k]) {
      assert.ok(size > 0 && size <= 16)
      assert.ok(path.nearest({ x, z }, undefined, undefined, true).d >= 14.99)
    }
  }
})

test('Unity planting envelopes distinguish woodland and keep crowns clear of traffic lights', () => {
  for (const path of routes) {
    const blocked = signalSight(path)
    const woodland = new Set(trees[path.van ? 'van' : 'car'].map(([x, z]) => x + ',' + z))
    let roadside = 0
    let forest = 0
    for (const {
      kind,
      buffers: { position, uv, color },
    } of bake(path).cells) {
      if (kind !== 'street') continue
      for (let i = 0; i < uv.length / 2; i += 4) {
        if (uv[i * 2] !== -30) continue
        const k = i * 3
        const x = (position[k] + position[k + 3]) / 2
        const z = (position[k + 2] + position[k + 5]) / 2
        const span = Math.hypot(position[k] - position[k + 3], position[k + 2] - position[k + 5])
        assert.ok(span > 0 && !blocked({ x, z }, span / 1.02), 'Obstruction near ' + [x, z])
        if (color[i * 4] === 0) {
          assert.ok(woodland.has(Math.round(x) + ',' + Math.round(z)))
          forest++
        } else roadside++
      }
    }
    assert.ok(forest > 100 && roadside > 50)
  }
})
