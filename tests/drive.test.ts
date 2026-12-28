import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Drive, Session } from './referencePhysics'
import { idleInput } from '../src/drive'
import {
  defaults,
  vehicle,
  move,
  dist,
  routes,
  angle,
  phase,
  bayTest,
  yardBay,
  lane,
} from '../src/world'
import { actor, clearance, signalIssue, boxBlocked, result } from '../src/sim'
const h = 1 / 120
function run(d: Drive, seconds: number, input: Partial<ReturnType<typeof idleInput>>, grade = 0) {
  for (let i = 0; i < seconds * 120; i++) d.step({ ...idleInput(), ...input }, grade, h)
}
for (const van of [true, false])
  for (const manual of [true, false]) {
    const c = { ...defaults, manual, van },
      label = vehicle(c).licence
    test(label + ' starts stationary, pulls away and brakes', () => {
      const d = new Drive(c)
      run(d, 2, {})
      assert.equal(d.speed, 0)
      run(d, 3, { throttle: 1 })
      assert.ok(d.speed > 3)
      run(d, 3, { brake: 1, clutch: 1 })
      assert.equal(d.speed, 0)
      assert.equal(d.running, true)
      assert.ok(d.change(-1))
      run(d, 2, { throttle: 0.45 })
      assert.ok(d.speed < 0)
    })
    test(label + ' gearbox and hill start', () => {
      const d = new Drive(c)
      if (manual) {
        run(d, 2, { brake: 1 })
        assert.equal(d.running, false)
        assert.equal(d.restart(), false)
        run(d, 0.3, { clutch: 1, brake: 1 })
        assert.ok(d.restart())
        run(d, 0.8, { clutch: 1 }, 0.12)
        assert.ok(d.speed < 0)
        d.hand = true
        run(d, 0.6, { clutch: 1 }, 0.12)
        assert.equal(d.speed, 0)
        assert.ok(d.change(2))
      } else {
        run(d, 2, { brake: 1 })
        run(d, 2, {})
        assert.ok(d.speed > 0)
        assert.equal(d.change(-2), false)
        assert.equal(d.change(2), false)
        assert.equal(d.gear, 1)
      }
    })
    test(label + ' supports correct parking and rejects overhang', () => {
      const bay = yardBay(van)
      assert.ok(bayTest(bay, c))
      assert.equal(bayTest(move(bay, 0, 1.2), c), false)
      assert.equal(bayTest(move(bay, -2), c), false)
    })
  }
test('class and transmission select distinct profiles', () => {
  assert.deepEqual(
    [false, true].flatMap((van) =>
      [true, false].map((manual) => vehicle({ ...defaults, manual, van }).licence),
    ),
    ['1', '1A', '2', '2A'],
  )
})
test('route progression stays on the correct traversal of shared roads', () => {
  for (const r of routes) {
    let s = 6
    for (let i = 6; i < r.length; i += 0.5) {
      const p = r.at(i, lane),
        nearest = r.nearest(p, p.a, s)
      assert.ok(Math.abs(nearest.s - i) < 5)
      assert.ok(Math.abs(angle(nearest.seg.a - p.a)) < 1.2)
      s = nearest.s
    }
    assert.ok(s > r.length - 2)
    assert.ok(dist(r.at(0), r.at(r.length)) < 1)
    assert.ok(r.detours.some((l) => l.landing !== undefined))
  }
})
test('yellow box decision depends on clearance, vehicle and rail exception', () => {
  assert.equal(boxBlocked(5, 3.995, false, false), false)
  assert.equal(boxBlocked(5, 5.265, false, false), true)
  assert.equal(boxBlocked(1, 5.265, true, false), false)
  assert.equal(boxBlocked(1, 5.265, true, true), true)
})
function cross(kind: 'box' | 'stop' | 'light', fullStop = false, congested = false) {
  const s = new Session(defaults),
    c = s.path.controls.find((k) => k.kind === kind)!
  s.time = Array.from({ length: 32 }, (_, i) => i).find((i) => phase(c.s, i) === 'red')!
  s.progress = c.s - 3
  s.departure = true
  s.actors = congested ? [actor('taxi', move(c, 14, lane))] : []
  if (fullStop) {
    s.pose = move(c, -s.drive.v.length / 2 - 0.4, lane)
    s.assessMotion(s.progress)
  }
  s.drive.speed = 3
  s.pose = move(c, -s.drive.v.length / 2 + 0.01, lane)
  s.assessMotion(s.progress)
  return s
}
test('entry decisions and full stops use the front bumper', () => {
  assert.equal(cross('stop').events.find((x) => x.item === 'stop')?.grade, 'serious')
  assert.equal(cross('stop', true).events.find((x) => x.item === 'stop')?.grade, 'good')
  assert.ok(cross('light').events.some((x) => x.item === 'red'))
  assert.equal(
    cross('box').events.some((x) => x.item === 'box'),
    false,
  )
  assert.ok(cross('box', false, true).events.some((x) => x.item === 'box'))
})
test('signal timing, side and cancellation', () => {
  assert.equal(signalIssue(1, -1, 2, false), 'wrong')
  assert.equal(signalIssue(1, 1, -1, false), 'late')
  assert.equal(signalIssue(1, 1, 2, false), 'ok')
  assert.equal(signalIssue(-1, -1, 3, true), 'early')
  const s = new Session(defaults)
  s.drive.hand = false
  s.drive.speed = 2
  s.indicate(1)
  const steer = (value: number, frames: number) => {
    s.input.steer = value
    for (let i = 0; i < frames; i++) s.step()
  }
  steer(1, 36)
  for (let i = 0; i < 3; i++) {
    steer(0, 60)
    assert.equal(s.signal, 1)
    steer(1, 4)
  }
  steer(0, 100)
  assert.equal(s.signal, 0)
})
test('blind spot must be intentional, fresh and possible for the vehicle', () => {
  for (const van of [true, false]) {
    const s = new Session({ ...defaults, van })
    s.indicate(-1)
    s.observe('left')
    for (let i = 0; i < 120; i++) s.step()
    s.check(-1, 'moving back')
    assert.equal(
      s.events.some((e) => e.item === 'observation'),
      !van,
    )
    s.time += 8
    s.check(-1, 'stale')
    assert.equal(s.events.at(-1)?.item, 'observation')
  }
  const s = new Session(defaults)
  s.observe('right')
  s.step()
  s.observe('front')
  assert.equal(s.checks.right, 0)
})
test('an obstruction alone does not mandate a signal, moving out does', () => {
  const s = new Session(defaults)
  s.departure = true
  s.progress = 27
  s.drive.speed = 4
  s.pose = s.path.at(27, lane)
  s.assessMotion(27)
  assert.equal(s.events.length, 0)
  s.pose = s.path.at(28, -0.95)
  s.assessMotion(27)
  assert.ok(s.events.some((e) => e.item === 'indicator' && e.grade === 'minor'))
})
test('pedestrian and trolley safety gaps account for vehicle dimensions', () => {
  const p = { x: 0, z: 0, a: 0 }
  const trolley = actor('cart', move(p, 0, 1.32))
  assert.ok(clearance(p, 1.95, 5.2, trolley) < 0)
  assert.ok(clearance(p, 1.69, 4, trolley) > 0)
})
test('only a serious fault or three minor faults in one category fail', () => {
  const s = new Session(defaults)
  for (const k of ['obs', 'gear', 'obs']) s.record(k, 'minor', k, '', 0)
  assert.equal(result(s.events), false)
  s.record('obs', 'minor', 'missed', '', 0)
  assert.ok(result(s.events))
  s.events = []
  s.record('red', 'serious', 'red')
  assert.ok(result(s.events))
})
test('collision intervenes once, retains evidence and assists retries', () => {
  const s = new Session(defaults)
  // Set up an actual obstruction independently of the width of Stadium Path.
  s.actors = [actor('van', move(s.pose, 20))]
  s.nextActor = Infinity
  s.input.throttle = 1
  for (let i = 0; i < 1000; i++) s.step()
  assert.ok(s.blocked)
  assert.equal(s.events.filter((e) => e.item === 'danger').length, 1)
  assert.ok(s.frames.length > 8)
  s.reset()
  assert.equal(s.blocked, '')
  assert.ok(s.report().failed && s.assisted)
})

test('taps during a move count before the scoring threshold', () => {
  const s = new Session(defaults)
  s.departure = true
  s.progress = 27
  s.drive.speed = 4
  s.actors = []
  s.pose = s.path.at(27, lane + 0.35)
  s.assessMotion(27)
  s.time = 1
  s.indicate(1)
  s.checks.right = 1
  s.checks.rightBlind = 1
  s.pose = s.path.at(28, lane + 1)
  s.assessMotion(27)
  assert.ok(s.events.some((e) => e.item === 'indicator' && e.grade === 'good'))
  assert.ok(!s.events.some((e) => e.item === 'observation'))
})
test('opening the blind spot view cannot start an automatic car', () => {
  const d = new Drive({ ...defaults, manual: false })
  run(d, 4, { clutch: 1 })
  assert.equal(d.speed, 0)
  assert.equal(d.change(-1), true)
})
test('both prescribed paths can reach the end and require a stop', () => {
  for (const van of [true, false]) {
    const s = new Session({ ...defaults, van })
    s.actors = []
    s.departure = true
    for (let i = 6; i < s.path.length; i += 0.55) {
      s.pose = s.path.at(i, lane)
      s.time += 0.1
      s.drive.speed = 5.5
      s.metres += 0.55
      s.assessMotion(s.progress)
      assert.equal(s.blocked, '')
    }
    assert.equal(s.done, false)
    s.drive.speed = 0
    s.assessMotion(s.progress)
    assert.ok(s.done)
  }
})
test('Hawthorn Road accepts a stop after braking beyond the finish marker', () => {
  for (const [along, side] of [
    [4.4, -1.6],
    [9.8, -1.7],
  ]) {
    const s = new Session({ ...defaults, van: false, manual: false })
    const end = s.path.length
    s.metres = end
    s.progress = end - 2
    s.drive.speed = 3
    s.pose = move(s.path.at(end), along, side)
    s.assessMotion(s.progress)
    assert.equal(s.wrong, false)
    assert.equal(s.progress, end)
    assert.equal(s.tip, 'Stop here to finish')
    assert.equal(s.done, false)
    s.input.brake = 1
    for (let i = 0; i < 120 && !s.done; i++) s.step()
    assert.equal(s.km, 0)
    assert.equal(s.blocked, '')
    assert.equal(s.report().done, true)
  }
})
test('the finish extension requires a return on the mapped road in the correct direction', () => {
  for (const van of [false, true]) {
    const s = new Session({ ...defaults, van })
    const end = s.path.length
    const marker = s.path.at(end)
    s.progress = end
    s.pose = move(marker, 5, lane)
    s.assessMotion(s.progress)
    assert.equal(s.done, false, 'insufficient distance')
    s.metres = end
    for (const pose of [
      move(marker, van ? 10 : 13, lane),
      move(marker, 5, -6),
      { ...move(marker, 5, lane), a: marker.a + Math.PI },
    ]) {
      s.pose = pose
      s.assessMotion(end)
      assert.equal(s.wrong, true)
      assert.equal(s.done, false)
    }
  }
})
test('tip follows a mapped wrong turn without an automatic fail', () => {
  const s = new Session(defaults)
  const detour = s.path.detours[0]
  s.progress = 1976
  s.pose = move(detour.segments[0], 16, lane)
  s.drive.speed = 3
  s.departure = true
  for (let i = 0; i < 135; i++) s.assessMotion(s.progress)
  assert.ok(s.wrong)
  assert.ok(s.tip.length)
  assert.equal(s.report().failed, false)
})

for (const zh of [false, true]) {
  test('Touch hints use pedal and dashboard labels, zh=' + zh, () => {
    const s = new Session({ ...defaults, zh, manual: true, yard: true })
    s.drive.hand = true
    assert.match(s.guide(true), zh ? /圓圈 P/ : /circled P/)
    assert.match(s.guide(), zh ? /空白鍵/ : /Space/)
    s.drive.running = false
    assert.match(s.guide(true), zh ? /重啟引擎/ : /Restart engine/)
    s.drive.running = true
    s.drive.hand = false
    s.moving = true
    assert.match(s.guide(), / · G /)
    assert.equal(s.guide(true), s.guide().split(' · G ')[0])
    s.input.digitalClutch = s.input.biteHold = true
    s.input.clutch = 0
    s.drive.speed = 2
    assert.match(s.guide(true), zh ? /半聯動.*油門/ : /Bite.*Gas/)
  })
}
