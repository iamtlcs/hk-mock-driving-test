import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stableTreeBase, forestFloor } from '../src/hills'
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
    assert.equal(forestFloor({ x: 0, z }, van, terrain), 25)
    assert.equal(forestFloor({ x: 2, z: z - 2 }, van, terrain), 5 + 2 * z)
    assert.equal(forestFloor({ x: -2, z: z + 2 }, van, terrain), 5 - 2 * z)
  }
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
