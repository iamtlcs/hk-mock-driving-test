import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bake } from '../src/surveyBake'
import { routes, dist, lateral, forward } from '../src/world'
import { trackAt } from '../src/tram'
import { stencilRange } from '../src/paint'

test('Wong Nai Chung lettering stays in its atlas slot and between rails and kerb', () => {
  const path = routes.find((p) => p.van)!
  const { cells } = bake({ van: true })
  for (const [name, s, rail] of [
    ['bus', 937, 418],
    ['driveway', 1067, 548],
  ] as const) {
    const origin = path.at(s, 0)
    const { start, width } = stencilRange(name)
    const coords: number[] = []
    for (const {
      kind,
      buffers: { position, uv },
    } of cells) {
      if (kind !== 'street') continue
      for (let i = 0; i < uv.length / 2; i++) {
        if (uv[2 * i] !== -48) continue
        const p = { x: position[3 * i], z: position[3 * i + 2] }
        if (dist(origin, p) > 8) continue
        const along = forward(origin, p)
        assert.ok(-lateral(origin, p) < path.widthAt(s + along, -1))
        assert.ok(-lateral(trackAt(rail + along), p) > 1.07)
        assert.ok(path.onRoad(p))
        coords.push(uv[2 * i + 1])
      }
    }
    assert.ok(Math.abs(Math.min(...coords) - start) < 1e-6)
    assert.ok(Math.abs(Math.max(...coords) - start - width) < 1e-6)
  }
})
