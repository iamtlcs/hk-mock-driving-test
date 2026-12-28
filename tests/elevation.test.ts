import { elevation, roadTriangle } from '../src/elevation'
import type { P } from '../src/world'
import streetMeshes from '../src/streetMeshes.json'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from './referencePhysics'
import { defaults, half, lane, move, routes } from '../src/world'

const [car, van] = routes
test('smoothed route heights follow the CEDD centreline samples through climbs and descents', () => {
  // Raw LiDAR swath medians near Hawthorn, Wong Nai Chung and Broadwood.
  for (const [x, z, expected] of [
    [343, 44, 49.93],
    [387, 149, 40.1],
    [-35, 1018, 7.8],
    [19, 1005, 14.51],
    [79, 1030, 24.46],
    [107, 1084, 31.44],
    [91, 1022, 39.26],
  ]) {
    const p = { x, z }
    assert.ok(Math.abs(car.height(p) - expected) < 1.25, JSON.stringify(p))
    assert.equal(car.height(p), van.height(p))
  }
  const at = (s: number) => van.height(van.at(s))
  assert.ok(at(1397) - at(1207) > 22)
  assert.ok(at(1397) - at(1602) > 20)
  assert.ok(car.height(car.at(420)) - car.height(car.at(960)) > 40)
  for (const r of routes) assert.ok(Math.abs(r.height(r.at(0)) - r.height(r.at(r.length))) < 0.01)
})

test('the two levels of the Broadwood hairpin stay separate across the pavement', () => {
  const lower = van.at(1330)
  const upper = { x: 91, z: 1022, a: 0.7 }
  assert.ok(van.height(upper) - van.height(lower) > 14)
  for (const p of [lower, upper]) {
    const span = van.height(move(p, 0, half)) - van.height(move(p, 0, -half))
    assert.ok(Math.abs(span) < 0.75, String(span))
  }
})

test('road edges and both lanes have continuous grades across grid and inset boundaries', () => {
  // Regression bounds on the generated geometry, not street design limits.
  for (const r of routes) {
    for (const segment of r.roads) {
      for (let s = 0; s < segment.len; s += 0.5)
        for (const side of [-half, lane, 0, -lane, half]) {
          const p = move(segment, s, side)
          const grade = r.grade(p, 2.4)
          assert.ok(Math.abs(grade) < 0.24)
          assert.ok(Math.abs(grade - r.grade(move(p, 1), 2.4)) < 0.04)
          assert.ok(Math.abs(grade + r.grade({ ...p, a: p.a + Math.PI }, 2.4)) < 1e-8)
          assert.ok(Math.abs(r.grade({ ...p, a: p.a + Math.PI / 2 }, 1.6)) < 0.26)
        }
    }
  }
})

test('gravity rolls a disengaged van back on Broadwood and forward on Link Road', () => {
  for (const [s, direction] of [
    [1270, -1],
    [1460, 1],
  ]) {
    const session = new Session(defaults)
    session.reset(s)
    session.drive.launched = true
    session.input.clutch = 1
    for (let i = 0; i < 90; i++) session.step()
    assert.equal(session.drive.speed, 0)
    session.drive.hand = false
    for (let i = 0; i < 90; i++) session.step()
    assert.ok(direction * session.drive.speed > 0.45)
  }
  const yard = new Session({ ...defaults, yard: true })
  yard.drive.launched = true
  yard.input.clutch = 1
  for (let i = 0; i < 90; i++) yard.step()
  assert.equal(yard.drive.speed, 0)
})

test('road mesh edges follow the tyre surface at crests and bends', () => {
  for (const mesh of [streetMeshes.car, streetMeshes.van]) {
    const point = ([x, z]: number[]) => ({ x, z })
    let worst = 0
    const check = (a: P, b: P) => {
      const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }
      worst = Math.max(worst, Math.abs(elevation(middle) - (elevation(a) + elevation(b)) / 2))
    }
    for (const [a, b, c] of mesh.road)
      roadTriangle(point(a), point(b), point(c), (u, v, w) => {
        check(u, v)
        check(v, w)
        check(w, u)
      })
    assert.ok(worst <= 0.005, 'maximum road edge error ' + worst)
  }
})
