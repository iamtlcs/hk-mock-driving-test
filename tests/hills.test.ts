import { test } from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { stableTreeBase, forestFloor } from '../src/hills'
import { routes } from '../src/world'
import grid from '../src/elevation.json'
import trees from '../src/woodland.json'

test('the one-metre relief field separates the Broadwood wall, crest and approach', async () => {
  const { data, info } = await sharp('public/scene/relief.png')
    .raw()
    .toBuffer({ resolveWithObject: true })
  assert.equal(info.width, (grid.rows[0].length - 1) * grid.step)
  assert.equal(info.height, (grid.rows.length - 1) * grid.step)
  assert.equal(info.channels, 3)
  const at = (x: number, z: number) => {
    const n = 3 * ((z - grid.z) * info.width + (x - grid.x))
    return { steepness: Math.hypot(data[n] - 128, data[n + 1] - 128) / 124, wall: data[n + 2] / 255 }
  }
  assert.ok(at(85, 1028).wall > 0.85)
  assert.ok(at(85, 1028).steepness > 0.9)
  assert.ok(at(88, 1028).wall < 0.15)
  assert.ok(at(79, 1030).steepness < 0.2)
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
