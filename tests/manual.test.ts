import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Drive, Session } from './referencePhysics'
import { idleInput, type Input } from '../src/drive'
import { defaults, routes } from '../src/world'
import mesh from '../src/streetMeshes.json'

function keys(d: Drive, seconds: number, command: Partial<Input>, grade = 0) {
  const input = { ...idleInput(), digitalClutch: true, keyboardGas: true, ...command }
  for (let i = 0; i < seconds * 120; i++) d.step(input, grade, 1 / 120)
}
for (const van of [false, true]) {
  const label = van ? 'Hiace' : 'Echo'
  const config = { ...defaults, van, manual: true }
  test(label + ' digital bite hold, hill start, queued upshift and assisted stop', () => {
    const d = new Drive(config)
    d.hand = true
    const hill = 0.12
    keys(d, 1, { throttle: 1, biteHold: true }, hill)
    assert.equal(d.clutch, d.bitePedal)
    assert.equal(d.speed, 0)
    assert.ok(d.running && d.rpm > 800 && d.rpm < 1800)
    d.hand = false
    keys(d, 0.75, { throttle: 1, biteHold: true }, hill)
    assert.ok(d.speed > 0 && d.speed < 1)
    keys(d, 2, { throttle: 1 }, hill)
    assert.equal(d.clutch, 0)
    assert.ok(d.speed > 3)
    assert.ok(!d.change(-1, true))
    assert.ok(d.change(2, d.assistAvailable))
    assert.equal(d.gear, 1)
    keys(d, 0.17, { throttle: 1 }, hill)
    assert.ok(d.clutch > 0.85)
    assert.equal(d.gear, 2)
    keys(d, 1, { throttle: 1 }, hill)
    keys(d, 2, { brake: 1 }, hill)
    assert.equal(d.speed, 0)
    assert.ok(d.running)
    assert.equal(d.clutch, 1)
    assert.ok(d.change(-1))
    keys(d, 1.3, { throttle: 1, biteHold: true })
    assert.ok(d.speed < 0)
  })
  test(label + ' unassisted controls keep clutch mistakes and accept quick Shift chords', () => {
    for (const c of [
      { ...config, clutchAssist: false },
      { ...config, mode: 'mock' as const },
    ]) {
      const d = new Drive(c)
      assert.ok(!d.assistAvailable)
      keys(d, 2, { throttle: 1 })
      assert.ok(!d.change(2))
      assert.ok(d.change(2, true))
      keys(d, 0.3, { clutch: 1 })
      assert.equal(d.gear, 2)
      keys(d, 3, { brake: 1 })
      assert.ok(!d.running)
    }
    const pedal = new Drive(config)
    keys(pedal, 1, { analog: true, clutch: 0.4, brake: 1, digitalClutch: false, biteHold: true })
    assert.equal(pedal.clutch, 0.4)
  })
  test(label + ' practice assistance recorded only with digital controls', () => {
    for (const digitalClutch of [true, false]) {
      const s = new Session(config)
      s.input = { ...idleInput(), digitalClutch, brake: 1 }
      s.step()
      assert.equal(s.report().assisted, digitalClutch)
    }
  })
}

for (const p of routes) {
  test(p.legs[0].name + ' mapped street assets keep poles off the road and bays on it', () => {
    const geo = mesh[p.van ? 'van' : 'car']
    const names = new Set([...p.legs, ...p.links].map((l) => l.name.toUpperCase()))
    const plates = geo.poles.filter((o) => o.kind === 'plate')
    assert.ok(new Set(plates.map((o) => o.name)).size <= 8)
    assert.ok(plates.length > 10)
    assert.ok(geo.poles.some((o) => o.kind === 'meter'))
    assert.ok(geo.poles.some((o) => o.kind === 'stop'))
    for (const {
      pos: [x, z],
      a,
      kind,
      name,
      id,
    } of geo.poles) {
      assert.ok(id && Number.isFinite(a))
      assert.ok(!p.onRoad({ x, z }), id)
      if (kind === 'plate') assert.ok(names.has(name))
      if (kind === 'stop') {
        const { seg } = p.nearest({ x, z }, undefined, undefined, true)
        assert.notEqual((seg.link ? p.links : p.legs)[seg.leg].name, 'Stadium Path')
      }
    }
    assert.ok(p.street.bays.length > 0)
    for (const { id, corners } of p.street.bays)
      for (const [x, z] of corners) assert.ok(p.onRoad({ x, z }), id)
  })
}
