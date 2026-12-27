import { facade } from '../src/facades'
import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { test } from 'node:test'
import index from '../src/landmarks.json'
import buildings from '../src/buildings.json'
import { AdaptiveDetail } from '../src/landmarkRange'
import { routes } from '../src/world'

test('offline wall surveys have complete triangles and unique building references', () => {
  const seen = { car: new Set<number>(), van: new Set<number>() }
  const ids = new Set<string>()
  for (const batch of index) {
    const base = 'survey/landmarks/' + batch.id
    let count = 0
    for (const [x, y, size, n] of batch.parts) {
      assert.equal(n % 3, 0)
      assert.ok(size >= 0 && x + size <= 4 && y + size <= 4)
      count += n
    }
    assert.equal(statSync(base + '.bin').size, count * 10)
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

test('detail falls after sustained slow frames and recovers conservatively', () => {
  const quality = new AdaptiveDetail(false)
  let now = 1
  quality.sample(now, true, false)
  function run(ms: number, frames: number) {
    for (let i = 0; i < frames; i++) quality.sample((now += ms), true, false)
    return quality.budget.radius
  }
  assert.equal(run(50, 20), 360)
  assert.equal(run(25, 40), 360)
  assert.equal(run(50, 40), 270)
  assert.equal(run(50, 100), 200)
  assert.equal(run(16, 63 * 7), 200)
  assert.equal(run(16, 63), 270)
  assert.equal(run(16, 63 * 24), 420)
})

test('previews, pauses and hidden frames cannot raise or lower detail', () => {
  const quality = new AdaptiveDetail(true)
  let now = 1
  for (let i = 0; i < 500; i++) quality.sample((now += 50), false, true)
  assert.equal(quality.budget.radius, 270)
  for (let i = 0; i < 20; i++) {
    quality.sample((now += 2000), true, true)
    for (let j = 0; j < 20; j++) quality.sample((now += 50), true, true)
  }
  assert.equal(quality.budget.radius, 270)
  for (let i = 0; i < 1500; i++) quality.sample((now += 16), true, true)
  assert.equal(quality.budget.radius, 360)
})

test('a fixed rendering distance stays independent of adaptive resolution', async () => {
  const { distanceBudget, levels } = await import('../src/renderSettings')
  for (const automatic of levels) {
    assert.equal(distanceBudget(0, automatic), automatic)
    assert.equal(distanceBudget(undefined, automatic), automatic)
    assert.equal(distanceBudget(420, automatic).radius, 420)
    assert.equal(distanceBudget(200, automatic).radius, 200)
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

test('survey finishes and street-facing shop signs are present on both routes', () => {
  for (const key of ['car', 'van'] as const) {
    const path = routes[key === 'van' ? 1 : 0]
    const labels = new Set<number>()
    let signed = 0
    for (const [id, [, ring]] of (buildings[key] as [number, number[][]][]).entries()) {
      const pts = ring.map(([x, z]) => ({ x, z }))
      const { finish, style, frontage, label } = facade(path, key, id, pts[0], pts)
      assert.match(finish, /^[a-f0-9]{6}$/)
      assert.ok(style >= 1 && style <= 4)
      if (!label) {
        assert.equal(frontage, -1)
        continue
      }
      labels.add(label)
      signed++
      assert.ok(label >= 9 && label <= 16)
      const a = pts[frontage - 1],
        b = pts[frontage]
      const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }
      const near = path.nearest(mid)
      assert.ok(near.d <= 18)
      assert.match(path.name(near.seg.leg, false), /^(Sing Woo|Leighton|Wong Nai Chung) Road$/)
      const road = path.at(near.s)
      assert.ok((a.z - b.z) * (road.x - mid.x) + (b.x - a.x) * (road.z - mid.z) > 0)
    }
    assert.ok(labels.size >= 4)
    assert.equal(signed, key === 'van' ? 12 : 5)
  }
})

test('archived elevations supply measured window profiles and architectural detail to both loops', () => {
  for (const key of ['car', 'van'] as const) {
    const path = routes[key === 'van' ? 1 : 0]
    let measuredWalls = 0,
      repeatedColumns = 0,
      repeatedFloors = 0
    const profiles = new Set()
    for (const [id, [, ring]] of (buildings[key] as [number, number[][]][]).entries()) {
      const pts = ring.map(([x, z]) => ({ x, z }))
      const { edges } = facade(path, key, id, pts[0], pts)
      for (const [i, [wall, shade, bays, pitch, profile]] of Object.entries(edges)) {
        assert.ok(+i > 0 && +i < pts.length)
        assert.match(wall, /^[a-f0-9]{6}$/)
        assert.match(shade, /^[a-f0-9]{6}$/)
        assert.ok(Number.isInteger(bays) && bays >= 0)
        if (bays) {
          const p = pts[+i],
            q = pts[+i - 1]
          assert.ok(bays <= Math.ceil(Math.hypot(p.x - q.x, p.z - q.z) / 1.5))
          repeatedColumns++
        }
        if (pitch) {
          assert.ok(pitch >= 2.75 && pitch <= 4)
          repeatedFloors++
        }
        profiles.add(profile)
        measuredWalls++
      }
    }
    assert.deepEqual(profiles, new Set([1, 2, 3, 4]))
    assert.ok(measuredWalls > 1200 && repeatedColumns > 65 && repeatedFloors > 190)
  }
})
