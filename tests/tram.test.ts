import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from './referencePhysics'
import { defaults, dist, routes } from '../src/world'
import { trackAt, tramRange, tramStops } from '../src/tram'
import { signalSight } from '../src/signalSight'

test('Sing Woo signal excludes the four obstructing tree placements', () => {
  const blocks = signalSight(routes.find((p) => !p.van)!)
  for (const [x, z, size] of [
    [80, 594, 14],
    [72, 590, 11],
    [77, 579, 12],
    [71.51, 583.7, 16.68],
  ])
    assert.ok(blocks({ x, z }, size))
})

for (const van of [false, true])
  test('trams stay on track and dwell at mapped stops, van=' + van, () => {
    const s = new Session({ ...defaults, van, traffic: 'medium' }, undefined, 22)
    const [start, end] = tramRange(van)
    const rail = Array.from({ length: Math.ceil((end - start) * 4) }, (_, i) => trackAt(start + i / 4))
    const stops = tramStops.filter((d) => d >= start && d < end).map(trackAt)
    const dwell = stops.map(() => 0)
    assert.equal(stops.length, 2)
    for (let i = 1; i <= 750; i++) {
      s.time = i / 10
      s.traffic()
      const trams = s.actors.filter((a) => a.kind === 'tram')
      for (const t of trams) {
        if (i % 10 === 0) assert.ok(rail.some((p) => dist(t, p) <= 0.126))
        stops.forEach((p, j) => {
          if (t.v === 0 && dist(t, p) < 0.01) dwell[j]++
        })
      }
      if (trams.length === 2) assert.ok(dist(trams[0], trams[1]) >= 8.8)
    }
    assert.ok(
      dwell.every((n) => n >= 65),
      JSON.stringify(dwell),
    )
  })

test('a tram waits behind a stopped driver on the rails', () => {
  const s = new Session({ ...defaults, van: true, traffic: 'medium' }, undefined, 22)
  s.pose = trackAt(110)
  for (let i = 1; i <= 200; i++) {
    s.time = i / 10
    s.traffic()
  }
  const t = s.actors.find((a) => a.kind === 'tram' && dist(a, s.pose) < 15)!
  assert.ok(t && t.v === 0 && dist(t, s.pose) > 7)
})
