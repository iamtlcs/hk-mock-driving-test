import assert from 'node:assert/strict'
import { test } from 'node:test'
import { routes } from '../src/world'
import { Batch } from '../src/surveyBake'
import { singWooForecourts } from '../src/forecourts'
import { streetside } from '../src/streetside'
import { signalSight } from '../src/signalSight'

for (const path of routes) {
  test(
    (path.van ? 'van' : 'car') + ' boundary architecture stays behind the kerb and clear of signals',
    () => {
      const b = new Batch()
      streetside(path, () => b)
      const blocked = signalSight(path)
      assert.equal(b.positions.length / 3, b.colors.length / 4)
      assert.equal(b.positions.length / 3, b.uv.length / 2)
      assert.ok(b.positions.every(Number.isFinite))
      assert.ok(b.colors.every(Number.isFinite))
      assert.ok(b.uv.every(Number.isFinite))
      const sites = new Set(path.van ? [276, 482, 1340, 1500] : [178, 327, 484])
      for (let i = 0; i < b.positions.length; i += 12) {
        const point = { x: b.positions[i], z: b.positions[i + 2] }
        for (const s of sites)
          if (Math.hypot(path.at(s).x - point.x, path.at(s).z - point.z) < 14) sites.delete(s)
        for (let j = 0; j < 12; j += 3) {
          const from = i + j,
            to = i + ((j + 3) % 12)
          const dx = b.positions[to] - b.positions[from],
            dz = b.positions[to + 2] - b.positions[from + 2]
          const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.25))
          for (let t = 0; t < n; t++) {
            const p = { x: b.positions[from] + (dx * t) / n, z: b.positions[from + 2] + (dz * t) / n }
            if (path.onRoad(p)) assert.fail('On road at ' + JSON.stringify(p))
            if (blocked(p, 0)) assert.fail('In signal sightline at ' + JSON.stringify(p))
          }
        }
      }
      assert.deepEqual([...sites], [])
    },
  )
}

test('Sing Woo fuel stations leave both side roads and signal views clear', () => {
  const path = routes[0]
  const b = new Batch()
  singWooForecourts(path, b)
  const blocked = signalSight(path)
  assert.ok(b.positions.length > 0 && b.positions.every(Number.isFinite))
  for (let i = 0; i < b.positions.length; i += 3) {
    const p = { x: b.positions[i], z: b.positions[i + 2] }
    assert.ok(!path.onRoad(p) && !blocked(p, 0), JSON.stringify(p))
  }
})

test('Broadwood retaining wall reaches from the lower footway to the upper road', () => {
  const path = routes[1]
  const b = new Batch()
  streetside(path, () => b)
  for (let s = 1320; s <= 1381; s++) {
    const foot = path.at(s, 6.05)
    const cap = path.at(s, 6.48)
    const base = path.height(path.at(s, 4.5))
    let bottom = Infinity,
      top = -Infinity
    for (let i = 0; i < b.positions.length; i += 3) {
      const x = b.positions[i],
        y = b.positions[i + 1],
        z = b.positions[i + 2]
      if (Math.abs(x - foot.x) < 0.01 && Math.abs(z - foot.z) < 0.01) bottom = Math.min(bottom, y)
      if (Math.abs(x - cap.x) < 0.01 && Math.abs(z - cap.z) < 0.01) top = Math.max(top, y)
    }
    assert.ok(bottom <= base, 'Floating wall at ' + s)
    assert.ok(top > base && Number.isFinite(top), 'Missing upper wall at ' + s)
  }
})
