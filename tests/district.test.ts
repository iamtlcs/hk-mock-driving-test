import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blockProfiles, blockReach, districtRoad, sideStreets, type BlockProfile } from '../src/district'
import { Batch } from '../src/surveyBake'
import { signalSight } from '../src/signalSight'
import { shops } from '../src/storefronts'
import { dist, insideBox, routes, type P } from '../src/world'
import buildings from '../src/buildings.json'
import survey from '../src/facadeSurvey.json'
import podiums from '../src/podiumSurvey.json'

for (const path of routes) {
  const key = path.van ? 'van' : 'car'
  const blocks = buildings[key] as [number, number[][]][]
  test(key + ' façades retain direct measurements and fit nearby blocks from measured walls', () => {
    const profiles = blockProfiles(path)
    const original = survey[key] as Record<number, unknown[]>
    const bases = podiums[key] as Record<number, Record<number, unknown>>
    let direct = 0,
      inferred = 0,
      distant = 0
    for (const [id, [, ring]] of blocks.entries()) {
      const center = {
        x: ring.reduce((s, [x]) => s + x, 0) / ring.length,
        z: ring.reduce((s, [, z]) => s + z, 0) / ring.length,
      }
      const profile = profiles(id, center)
      if (!profile) continue
      for (let i = 1; i < ring.length; i++) {
        const row: BlockProfile | undefined = profile(i)
        if (!row) continue
        const [x, z] = ring[i - 1],
          [u, v] = ring[i]
        const d = path.nearest({ x: (x + u) / 2, z: (z + v) / 2 }).d
        assert.ok(d <= blockReach)
        const measured = (original[id]?.[3] as Record<number, unknown>)?.[i]
        if (measured) assert.deepEqual(row.upper, measured)
        if (row.upper && row.source !== id) {
          assert.ok(row.source !== undefined && original[row.source])
          assert.ok(row.upper[2] <= Math.ceil(Math.hypot(u - x, v - z) / 1.5))
          inferred++
          if (d > 75 && row.clear) distant++
        }
        if (shops[key].some(([shop, edge]) => id === shop && i === edge)) {
          assert.equal(row.clear, false)
          assert.equal(row.base, undefined)
        }
        if (row.base) {
          const [band, frame, bays, bits]: NonNullable<BlockProfile['base']> = row.base
          assert.match(band + frame, /^[0-9a-f]{12}$/)
          assert.ok(bays >= 1 && bays <= 16 && bits >= 0 && bits < 2 ** bays)
          if (bases[id]?.[i]) {
            assert.deepEqual(row.base, bases[id][i])
            if (row.clear) direct++
          }
        }
      }
    }
    assert.ok(
      direct > 20 && inferred > 100 && distant > 5,
      JSON.stringify({ direct, inferred, distant }),
    )
  })
  test(key + ' side street lights clear buildings, carriageways and signal sight lines', () => {
    const road = districtRoad(path),
      blocked = signalSight(path)
    const kerbs = new Batch(),
      lights: P[] = []
    const drains = sideStreets(
      path,
      () => kerbs,
      (p) => {
        assert.ok(!road(p) && !blocked(p, 0.4))
        assert.ok(!blocks.some(([, ring]) => insideBox(p, ring)))
        assert.ok(lights.every((q) => dist(p, q) >= 24))
        lights.push(p)
      },
    )
    assert.ok(drains.length > 50 && drains.every((p) => road(p) && !path.onRoad(p)))
    assert.ok(lights.length > 25)
    assert.ok(kerbs.positions.length > 500 * 24 && kerbs.positions.every(Number.isFinite))
  })
}
