import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nativeActor } from '../src/actorModels'
import { actor } from '../src/traffic'
import { laneCentre, laneShift, laneSignal } from '../src/trafficLanes'
import { defaults, angle, dist, forward, lateral, move, routes } from '../src/world'
import { Session } from './referencePhysics'

test('amber lamps have distinct left and right meshes and keep the original body size', () => {
  for (const kind of ['car', 'taxi'] as const) {
    const a = actor(kind, { x: 0, z: 0, a: 0 })
    const standard = nativeActor(a)
    assert.deepEqual(nativeActor({ ...a, indicator: -1 }), { ...standard, model: standard.model + 32 })
    assert.deepEqual(nativeActor({ ...a, indicator: 1 }), { ...standard, model: standard.model + 64 })
  }
})

test('signal precedes steering, reverses on return and can be omitted independently', () => {
  for (const shift of [-3, 3]) {
    const change = { start: 100, end: 200, shift, signalOut: true, signalBack: true }
    assert.equal(Math.abs(laneShift(change, 92)), 0)
    assert.equal(laneSignal(change, 92), Math.sign(shift))
    assert.equal(laneSignal(change, 145), undefined)
    assert.equal(laneShift(change, 145), shift)
    assert.equal(laneSignal(change, 165), -Math.sign(shift))
    assert.equal(laneSignal(change, 200), undefined)
    assert.equal(Math.abs(laneShift(change, 200)), 0)
    assert.equal(laneSignal({ ...change, signalOut: false }, 106), undefined)
    assert.equal(laneSignal({ ...change, signalBack: false }, 180), undefined)
  }
})

for (const path of routes) {
  const road = path.van ? 'Wong Nai Chung' : 'Sing Woo'
  test(
    road + ' traffic uses both lanes, steers gradually and stays clear of the divider after moving over',
    () => {
      const s = new Session({ ...defaults, van: path.van, traffic: 'high' }, undefined, 12)
      const gate = path.van ? 1054 : 1084
      const p = path.laneAt(gate, 0)
      const base = laneCentre(path.van, gate, false)!
      const seen = new Set<number>()
      const lights = new Set<number>()
      const changed = new Set<number>()
      const stayed = new Set<number>()
      const returned = new Set<number>()
      // Include cars that start their lane change after the first signal
      // as well as those that moved over before entering the observation area.
      for (let tick = 1; tick <= 1500; tick++) {
        const previous = s.actors
        s.time = tick * 0.1
        s.traffic()
        for (const a of s.actors) {
          if (
            a.id === undefined ||
            a.id > -5 ||
            (a.kind !== 'car' && a.kind !== 'taxi') ||
            dist(p, a) > 90
          )
            continue
          const d = forward(p, a)
          if (d < -24) seen.add(a.id)
          if (!seen.has(a.id)) continue
          if (a.indicator === 1 && d < 0) lights.add(a.id)
          if (d >= 0 && d < 1.3) {
            const delta = lateral(p, a) - base
            if (Math.abs(delta) < 0.45) stayed.add(a.id)
            else {
              assert.ok(Math.abs(Math.abs(delta) - 3) < 0.45, 'car riding on a divider at ' + gate)
              changed.add(a.id)
            }
          }
          if (changed.has(a.id) && a.indicator === -1 && d > 0) returned.add(a.id)
          if (d < -40 || d > 48) continue
          const before = previous.find((b) => b.id === a.id)!
          assert.ok(Math.abs(angle(a.a - before.a)) < 0.065, 'abrupt steering')
          assert.ok(Math.abs(lateral(before, a)) < 0.065, 'sideways jump')
          for (const x of [-1, 1])
            for (const z of [-1, 1])
              assert.ok(path.onRoad(move(a, (z * a.l) / 2, (x * a.w) / 2)), 'wheel over the kerb')
        }
      }
      assert.ok(stayed.size > 0 && changed.size > 0)
      assert.ok([...changed].some((id) => lights.has(id)))
      assert.ok(returned.size > 0)
    },
  )
}
