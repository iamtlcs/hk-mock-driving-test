import { test } from 'node:test'
import assert from 'node:assert/strict'
import catalog from '../survey/architecture/catalog.json'
import pages from '../src/landmarks.json'
import buildings from '../src/buildings.json'
import { landmarkModels } from '../src/landmarkModels'
import { signalPoles } from '../src/signalSight'
import { Batch, type XYZ } from '../src/surveyBake'
import { routes, move } from '../src/world'

// A 2D exclusion zone would reject the high church cornice above Broadwood
// Road. Test the segment from the driver's eye to each lamp in three dimensions.
function intersects(eye: XYZ, target: XYZ, a: XYZ, b: XYZ, c: XYZ) {
  const sub = ([x, y, z]: XYZ, [u, v, w]: XYZ): XYZ => [x - u, y - v, z - w]
  const cross = ([x, y, z]: XYZ, [u, v, w]: XYZ): XYZ => [y * w - z * v, z * u - x * w, x * v - y * u]
  const dot = ([x, y, z]: XYZ, [u, v, w]: XYZ) => x * u + y * v + z * w
  const ab = sub(b, a),
    ac = sub(c, a),
    dir = sub(target, eye),
    p = cross(dir, ac)
  const det = dot(ab, p)
  if (Math.abs(det) < 1e-7) return false
  const t = sub(eye, a),
    u = dot(t, p) / det
  if (u < 0 || u > 1) return false
  const q = cross(t, ab),
    v = dot(dir, q) / det
  if (v < 0 || u + v > 1) return false
  const d = dot(ac, q) / det
  return d > 0 && d < 1
}

for (const path of routes) {
  const key = path.van ? 'van' : 'car'
  test(key + ' Blender models replace surveyed envelopes and clear traffic and signals', () => {
    const assets = catalog.filter((m) => m.route === key)
    const models: Batch[] = []
    const replaced = landmarkModels(key, () => {
      const b = new Batch()
      models.push(b)
      return b
    })
    assert.equal(models.length, assets.length)
    assert.equal(replaced.size, assets.flatMap((m) => m.replace).length)
    assert.ok(assets.length >= 6)
    for (const [i, asset] of assets.entries()) {
      const b = models[i],
        p = b.positions
      const outline = asset.replace.flatMap((id) => buildings[key][id][1] as number[][])
      const xs = outline.map(([x]) => x)
      const zs = outline.map(([, z]) => z)
      const [left, bottom, right, top] =
        asset.page === null
          ? [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]
          : pages[asset.page].bounds
      assert.ok(p.length > 0 && p.length % 12 === 0 && p.every(Number.isFinite))
      assert.ok(b.colors.every(Number.isFinite) && b.uv.every(Number.isFinite))
      const rays: [XYZ, XYZ][] = []
      for (const k of new Set([...path.controls, ...path.physicalControls])) {
        if (k.kind !== 'light') continue
        for (const pole of signalPoles(path, k)) {
          if (pole.x < left - 70 || pole.x > right + 70 || pole.z < bottom - 70 || pole.z > top + 70)
            continue
          const lamp = move(pole, -0.33)
          for (let s = 4; s <= 64; s += 2) {
            const v = move(path.laneAt(k.s - s), path.van ? 1.42 : 0.26, 0.34)
            for (const y of [2.74, 3.19, 3.64])
              rays.push([
                [v.x, path.height(v) + (path.van ? 1.8 : 1.3), v.z],
                [lamp.x, path.height(pole) + y, lamp.z],
              ])
          }
        }
      }
      const at = (j: number): XYZ => [p[j], p[j + 1], p[j + 2]]
      for (let j = 0; j < p.length; j += 12) {
        const a = at(j),
          b = at(j + 3),
          c = at(j + 6),
          d = at(j + 9)
        for (const [x, y, z] of [a, b, c, d]) {
          assert.ok(x > left - 4 && x < right + 4 && z > bottom - 4 && z < top + 4, asset.name)
          if (path.onRoad({ x, z })) assert.ok(y - path.height({ x, z }) > 4.5, asset.name)
        }
        const low = Math.min(a[1], b[1], c[1], d[1]),
          high = Math.max(a[1], b[1], c[1], d[1])
        for (const [eye, lamp] of rays) {
          if (low > Math.max(eye[1], lamp[1]) || high < Math.min(eye[1], lamp[1])) continue
          if (intersects(eye, lamp, a, b, c) || intersects(eye, lamp, a, c, d))
            assert.fail(asset.name + ' obscures lamp ' + lamp + ' from ' + eye)
        }
      }
    }
  })
}

test('Blue Pool Road has a continuous retaining wall below the raised row of houses', () => {
  const path = routes[0]
  const assets = catalog.filter((m) => m.route === 'car')
  const models: Batch[] = []
  landmarkModels('car', () => {
    const b = new Batch()
    models.push(b)
    return b
  })
  const homes = assets.filter((m) => m.name.startsWith('blue-pool-villas-'))
  assert.equal(homes.flatMap((m) => m.replace).length, 18)
  for (const asset of homes) {
    const vertices = models[assets.indexOf(asset)].positions
    for (let i = 1; i < vertices.length; i += 3) assert.ok(vertices[i] > 43.5, asset.name)
  }
  const wall = models[assets.findIndex((m) => m.name === 'blue-pool-terrace')].positions
  const at = (i: number): XYZ => [wall[i], wall[i + 1], wall[i + 2]]
  for (let s = 580; s <= 750; s++) {
    const a = path.at(s, 5.5),
      b = path.at(s, 9)
    const y = path.height(a) + 1.35
    const eye: XYZ = [a.x, y, a.z],
      target: XYZ = [b.x, y, b.z]
    let found = false
    for (let i = 0; i < wall.length; i += 12) {
      if (
        intersects(eye, target, at(i), at(i + 3), at(i + 6)) ||
        intersects(eye, target, at(i), at(i + 6), at(i + 9))
      ) {
        found = true
        break
      }
    }
    assert.ok(found, 'Missing wall at ' + s + ' m')
  }
})
