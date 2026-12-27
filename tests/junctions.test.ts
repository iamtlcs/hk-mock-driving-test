import { trackAt } from '../src/tram'
import { signalPoles } from '../src/signalSight'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lineStrokes } from '../src/paint'
import { actor } from '../src/sim'
import { Session } from './referencePhysics'
import { defaults, dist, move, routes, phase, insideBox } from '../src/world'

const path = routes[1]
test('Leighton and Link junctions have distinct refuges and open connecting arms', () => {
  assert.ok(path.links.some((l) => l.name === 'Hoi Ping Road' && l.zh === '開平道'))
  for (const [x, z] of [
    [127, 1355],
    [134, 1350],
    [146.75, 1281],
    [164, 1293],
    [158, 1304],
  ]) {
    assert.equal(path.onRoad({ x, z }), false)
  }
  for (const [x, z] of [
    [130, 1353],
    [138, 1349],
    [133, 1384],
    [154, 1290],
    [145, 1304],
  ]) {
    assert.ok(path.onRoad({ x, z }))
  }
  assert.equal(path.street.sideCrossings.filter((row) => row[0][0] > 110).length, 7)
  for (const [s, kind] of [
    [375, 'give'],
    [484, 'light'],
    [1544, 'box'],
  ] as const) {
    const session = new Session({ ...defaults, van: true }, s)
    assert.equal(session.progress, s)
    assert.equal(session.control?.kind, kind)
    assert.equal(session.blocked, '')
  }
  assert.ok(!path.controls.some((c) => c.kind === 'give' && c.s > 1570 && c.s < 1610))
  const rightArrow = path.street.arrows.find((a) => a.code === 1021 && a.pos[1] < 1280)!
  assert.ok(dist(path.laneAt(1583), { x: rightArrow.pos[0], z: rightArrow.pos[1] }) < 1)
})

test('TD centre, warning, junction and mixed double lines use separate patterns', () => {
  const center = path.street.marks.filter(([code]) => code === 1103)
  assert.ok(
    center.some(([, coords]) => {
      const points = coords as number[][]
      return (
        points.slice(1).reduce((s, [x, z], i) => s + Math.hypot(x - points[i][0], z - points[i][1]), 0) >
        250
      )
    }),
  )
  for (const [code, on, period] of [
    [1101, 1, 6],
    [1103, 3, 8],
    [1104, 4, 6],
    [1106, 0.6, 0.9],
    [1107, 1, 2],
  ]) {
    const [stroke] = lineStrokes(code)
    assert.equal(stroke.on, on)
    assert.ok(Math.abs(stroke.period - period) < 1e-6)
  }
  assert.equal(lineStrokes(1002)[0].offset, -lineStrokes(1003)[0].offset)
  for (const p of routes) assert.ok(p.street.marks.some(([k]) => k === 1052 || k === 1054))
})

test('both angled give-way lines respond to a crossing vehicle only as the bumper enters', () => {
  for (const c of path.controls.filter((c) => c.line && c.kind === 'give')) {
    const [[x, z], [u, v]] = c.line!.ends
    const fraction = c.s < 450 ? 0.75 : 0.36
    const bar = { x: x + (u - x) * fraction, z: z + (v - z) * fraction, a: path.laneAt(c.s).a }
    for (const conflict of [false, true]) {
      const s = new Session({ ...defaults, van: true }, c.s - 5)
      s.drive.speed = 3
      const center = move(bar, -s.drive.v.length / 2)
      const intersect = { ...move(center, 3), a: bar.a + 1 }
      s.actors = [actor('taxi', move(intersect, conflict ? -6 : 6), 6)]
      s.pose = move(center, -0.01)
      s.assessMotion(s.progress, move(s.pose, -0.025))
      assert.ok(!s.events.some((e) => e.item === 'give'))
      s.pose = move(center, 0.015)
      s.assessMotion(s.progress, move(s.pose, -0.025))
      assert.equal(
        s.events.some((e) => e.item === 'give'),
        conflict,
        String(c.s),
      )
    }
  }
})

test('Leighton signal heads enforce their own stop bars and phase', () => {
  for (const id of [980354, 980355]) {
    const signal = path.physicalControls.find((c) => c.line?.id === id)!
    const [[x, z], [u, v]] = signal.line!.ends
    const bar = { x: (x + u) / 2, z: (z + v) / 2, a: Math.atan2(v - z, u - x) }
    const s = new Session({ ...defaults, van: true }, 484)
    s.actors = []
    s.drive.speed = 3
    s.pose = move(bar, 0.01 - s.drive.v.length / 2)
    const red = id === 980354
    assert.equal(phase(signal.signalKey!, s.time), red ? 'red' : 'green')
    s.assessMotion(s.progress, move(s.pose, -0.025))
    assert.equal(
      s.events.some((e) => e.item === 'red'),
      red,
    )
  }
})

test('the Leighton box stays on asphalt and clear of the route slip and detects a queue', () => {
  const { outline, paint } = path.sideBoxes[0]
  for (const [x, z] of paint.flat()) assert.ok(path.onRoad({ x, z }))
  for (let i = 474; i < 550; i += 0.25) assert.ok(!insideBox(path.laneAt(i), outline))
  const start = { x: 138, z: 1356, a: 0 }
  let d = 0
  while (d < 6 && !insideBox(move(start, d), outline)) d += 0.01
  assert.ok(d < 6)
  const entry = move(start, d)
  while (d < 30 && insideBox(move(start, d), outline)) d += 0.01
  for (const blocked of [true, false]) {
    const s = new Session({ ...defaults, van: true }, 484)
    s.drive.speed = 3
    s.pose = move(entry, -s.drive.v.length / 2)
    s.actors = [actor('car', move(start, d + (blocked ? 3 : 12)))]
    s.assessMotion(s.progress, move(s.pose, -0.025))
    assert.equal(
      s.events.some((e) => e.item === 'box'),
      blocked,
    )
  }
})

test('fork traffic waits for its own green and clears the islands without mounting the kerb', () => {
  const s = new Session({ ...defaults, van: true }, 484)
  s.inView = () => true
  for (let i = 0; i < 640; i++) {
    s.time = i * 0.05
    s.traffic()
    for (const id of [-3, -4]) {
      const a = s.actors.find((a) => a.id === id)!
      if (id === -3 && i <= 160) assert.equal(a.v, 0)
      if (i === 290) assert.ok(a.v > 0)
      for (const x of [-a.w / 2, a.w / 2])
        for (const z of [-a.l / 2, a.l / 2])
          assert.ok(path.onRoad(move(a, z, x)), a.kind + ' at ' + a.x + ',' + a.z)
    }
  }
})

test('Percival Street refuge leaves both tram rails and the full tram body clear', () => {
  const crossing = path.crossings.find((c) => c.id === 280010431)!
  const light = path.controls.find((k) => k.s === crossing.stop)!
  const poles = signalPoles(path, light)
  assert.equal(poles.length, 3)
  for (const pole of poles) assert.ok(!path.onRoad(pole))
  assert.ok(!path.onRoad({ x: -41, z: 1445 }))
  assert.equal(path.street.sideCrossings.filter((row) => row[0][0] < 0).length, 2)
  for (let s = 1; s <= 195; s += 0.5)
    for (const side of [-1, 0, 1]) assert.ok(path.onRoad(move(trackAt(s), 0, side)), String(s))
  const box = path.sideBoxes.find((b) => insideBox({ x: -46, z: 1436 }, b.outline))!
  assert.ok(box.paint.length)
  for (const [x, z] of box.outline) assert.ok(path.onRoad({ x, z }))
})
