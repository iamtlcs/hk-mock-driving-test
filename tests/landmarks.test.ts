import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'
import index from '../src/landmarks.json'
import buildings from '../src/buildings.json'
import { routes } from '../src/world'

test('street batches have complete triangles, atlas tiles and unique fallback buildings', () => {
  const seen = { car: new Set<number>(), van: new Set<number>() }
  const ids = new Set<string>()
  for (const batch of index) {
    const base = 'public/landmarks/' + batch.id
    let count = 0
    for (const [x, y, size, n] of batch.parts) {
      assert.equal(n % 3, 0)
      assert.ok(size >= 0 && x + size <= 4 && y + size <= 4)
      count += n
    }
    assert.equal(statSync(base + '.bin').size, count * 10)
    assert.equal(readFileSync(base + '.webp').toString('ascii', 8, 12), 'WEBP')
    for (const [id] of batch.models) {
      assert.ok(!ids.has(id))
      ids.add(id)
    }
    for (const k of ['van', 'car'] as const)
      for (const n of batch.replace[k]) {
        assert.ok(buildings[k][n] && !seen[k].has(n))
        seen[k].add(n)
      }
  }
  for (const landmark of ['B374351498401063A0', 'B370311502401063A0', 'B372891405201063A0'])
    assert.ok(ids.has(landmark))
})

test('Give Way signs face the approaching lane before the turn on both loops', () => {
  for (const path of routes) {
    const controls = path.controls.filter((k) => k.kind === 'give')
    assert.ok(controls.length >= 2)
    for (const k of controls) {
      const approach = path.at(k.s - 11)
      const sign = path.at(k.s - 1.5)
      assert.ok(Math.cos(sign.a - approach.a) > 0.94)
      assert.ok(Math.cos(k.a - approach.a) > 0.94)
    }
  }
})
