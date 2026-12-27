import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Batch } from '../src/surveyBake'
import { facade } from '../src/facades'
import { shops, storefronts } from '../src/storefronts'
import buildings from '../src/buildings.json'
import { routes } from '../src/world'

for (const path of routes) {
  const key = path.van ? 'van' : 'car'
  test(
    key + ' fitted shopfronts face the street, stay off asphalt and use distinct atlas rectangles',
    () => {
      const signs = new Set<string>()
      for (const [id, edge, type, , , name] of shops[key]) {
        const ring = buildings[key][id][1] as number[][]
        const pts = ring.map(([x, z]) => ({ x, z }))
        const p = pts[edge - 1],
          q = pts[edge]
        const mid = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 }
        assert.equal(facade(path, key, id, mid, pts).frontage, -1, name)
        const road = path.at(path.nearest(mid).s)
        assert.ok((p.z - q.z) * (road.x - mid.x) + (q.x - p.x) * (road.z - mid.z) > 0, name)
        const b = new Batch()
        storefronts(path, id, pts, () => b)
        assert.ok(b.positions.length > 600, name)
        assert.ok(b.uv.includes(-35), name + ' has no canopy lighting')
        if (type !== 'shutter') assert.ok(b.uv.includes(-34), name + ' has no glazing')
        assert.ok(b.positions.every(Number.isFinite), name)
        assert.equal(b.uv.length / 2, b.positions.length / 3, name)
        for (let i = 0; i < b.positions.length; i += 3) {
          const x = b.positions[i],
            z = b.positions[i + 2]
          assert.ok(!path.onRoad({ x, z }), name + ' ' + x + ', ' + z)
        }
        const uv = b.uv.filter(
          (_, i) =>
            i % 8 === 0 && b.uv[i] > 0.25 && b.uv[i] < 0.5 && b.uv[i + 1] > 0.75 && b.uv[i + 1] < 0.875,
        )
        const projecting = ['market', 'branch', 'cafe'].includes(type) && !(key === 'car' && id === 532)
        assert.equal(uv.length, projecting ? 3 : 1, name)
        assert.equal(new Set(uv).size, 1, name)
        const start = b.uv.findIndex((u, i) => i % 8 === 0 && u === uv[0])
        signs.add(b.uv.slice(start, start + 8).join(','))
      }
      assert.equal(signs.size, shops[key].length)
    },
  )
}
