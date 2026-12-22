import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'
import index from '../src/landmarks.json'
import buildings from '../src/buildings.json'
import { AdaptiveDetail } from '../src/landmarkRange'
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

test('surveyed building previews cover the junction before high resolution is needed', async () => {
  const { landmarkRange } = await import('../src/landmarkRange')
  const { junctionViews } = await import('../src/world')
  const sharp = (await import('sharp')).default
  for (const { id } of index) {
    const page = await sharp('public/landmarks/preview/' + id + '.webp').metadata()
    assert.deepEqual([page.width, page.height], [512, 512])
  }
  for (const compact of [false, true]) {
    const { budget } = new AdaptiveDetail(compact)
    const start = junctionViews.get(1567)!
    const end = junctionViews.get(488)!
    const empty = () => false
    const approach = landmarkRange(start, budget, empty, empty)
    const junction = landmarkRange(
      end,
      budget,
      (i) => approach.some((p) => p.i === i),
      (i) => approach.some((p) => p.i === i && p.full),
    )
    assert.equal(approach.length, compact ? 16 : 28)
    assert.equal(junction.filter((p) => p.full).length, compact ? 4 : 7)
    assert.ok(junction.some((p) => p.full && approach.some((q) => q.i === p.i && !q.full)))
    if (!compact) assert.ok(approach.some((p) => index[p.i].bounds[1] - start.z > 142))
  }
})

test('detail falls after sustained slow frames and recovers conservatively', () => {
  const quality = new AdaptiveDetail(false)
  let now = 1
  quality.sample(now, true, false)
  function run(ms: number, frames: number) {
    for (let i = 0; i < frames; i++) quality.sample((now += ms), true, false)
    return quality.budget.groups
  }
  assert.equal(run(50, 20), 28)
  assert.equal(run(25, 40), 28)
  assert.equal(run(50, 40), 16)
  assert.equal(run(50, 100), 10)
  assert.equal(run(16, 63 * 7), 10)
  assert.equal(run(16, 63), 16)
  assert.equal(run(16, 63 * 24), 36)
  assert.equal(quality.budget.sharp, 8)
})

test('previews, pauses and hidden frames cannot raise or lower detail', () => {
  const quality = new AdaptiveDetail(true)
  let now = 1
  for (let i = 0; i < 500; i++) quality.sample((now += 50), false, true)
  assert.equal(quality.budget.groups, 16)
  for (let i = 0; i < 20; i++) {
    quality.sample((now += 2000), true, true)
    for (let j = 0; j < 20; j++) quality.sample((now += 50), true, true)
  }
  assert.equal(quality.budget.groups, 16)
  for (let i = 0; i < 1500; i++) quality.sample((now += 16), true, true)
  assert.equal(quality.budget.groups, 28)
})

test('a fixed rendering distance stays independent of adaptive resolution', async () => {
  const { distanceBudget, levels } = await import('../src/renderSettings')
  for (const automatic of levels) {
    assert.equal(distanceBudget(0, automatic), automatic)
    assert.equal(distanceBudget(undefined, automatic), automatic)
    assert.equal(distanceBudget(420, automatic).groups, 36)
    assert.equal(distanceBudget(200, automatic).groups, 10)
  }
})

test('loading The Leighton Hill podium preserves the residential towers', () => {
  const podium = index.find((p) => p.models.some(([id]) => id.startsWith('B3701215222')))!
  const towers = index.filter((p) =>
    p.models.some(([, name]) => name?.startsWith('The Leighton Hill Tower')),
  )
  for (const n of [625, 630, 631, 632, 634, 638, 641]) {
    assert.ok(!podium.replace.van.includes(n))
    assert.ok(towers.some((p) => p.replace.van.includes(n)))
  }
})

test('keep the current building until a complete atlas is available', async () => {
  const { readyAtlas } = await import('../src/landmarks')
  const preview = { complete: false, naturalWidth: 512 }
  const full = { complete: false, naturalWidth: 2048 }
  assert.equal(readyAtlas(preview, full), undefined)
  preview.complete = true
  assert.equal(readyAtlas(preview, full), preview)
  full.complete = true
  assert.equal(readyAtlas(preview, full), full)
  full.naturalWidth = 0
  assert.equal(readyAtlas(preview, full), preview)
})
