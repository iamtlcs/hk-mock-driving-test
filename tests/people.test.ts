import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nativeActor, walkerStyles } from '../src/actorModels'
import { actor } from '../src/traffic'
import { Batch } from '../src/surveyBake'

const origin = { x: 0, z: 0, a: 0 }

test('all 24 walker models can be reused at rest or in motion', () => {
  assert.equal(walkerStyles, 24)
  for (let style = 0; style < walkerStyles; style++) {
    const pedestrian = { ...actor('walker', origin), style }
    assert.equal(nativeActor(pedestrian).model, 100 + style)
    assert.deepEqual(nativeActor(pedestrian), nativeActor({ ...pedestrian, v: 1.2 }))
  }
})

test('Unity receives exact vehicle dimensions through the float frame buffer', () => {
  const fleet = [
    'car',
    'taxi',
    'van',
    'bus',
    'school',
    'green',
    'coach',
    'tram',
    'cone',
    'cart',
    'scooter',
  ] as const
  const ids = fleet.map((kind) => {
    const vehicle = actor(kind, origin)
    const { model, dimensions } = nativeActor(vehicle)
    const packed = Math.fround(dimensions)
    assert.equal(Math.floor(packed / 10000) / 100, vehicle.w)
    assert.equal((packed % 10000) / 100, vehicle.l)
    return model
  })
  assert.deepEqual(ids, [1, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13])
  assert.equal(nativeActor({ ...actor('car', origin), style: 1 }).model, 2)
  assert.equal(nativeActor({ ...actor('van', origin), style: 1 }).model, 5)
  assert.equal(nativeActor({ ...actor('scooter', origin), style: 1 }).model, 14)
  assert.deepEqual(nativeActor({ ...actor('car', origin), bay: '918B', w: 1.6 }), {
    model: 15,
    dimensions: 1600400,
  })
})

test('plain street geometry does not sample the courier label cell', () => {
  const batch = new Batch()
  batch.box(origin, 0, 1, 1, 1, 'ffffff')
  for (let i = 0; i < batch.uv.length; i += 2) assert.equal(batch.uv[i], -65)
})
