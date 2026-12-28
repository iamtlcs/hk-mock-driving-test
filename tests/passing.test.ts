import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from './referencePhysics'
import { defaults, lane } from '../src/world'

function passing(van = false) {
  const session = new Session({ ...defaults, van, zh: true })
  session.departure = true
  session.progress = 27
  session.drive.speed = 4
  session.actors = []
  const moveAcross = (time: number, side: number) => {
    session.time = time
    session.pose = session.path.at(27, side)
    session.assessMotion(session.progress)
  }
  return { session, moveAcross }
}

test('a single pass allows more time for observations and evaluates each direction once', () => {
  for (const van of [false, true]) {
    const { session: s, moveAcross } = passing(van)
    s.checks.right = 1.5
    s.checks.rightBlind = 2.5
    moveAcross(9.1, lane + 0.25)
    s.time = 9.6
    s.indicate(1)
    moveAcross(10, lane + 0.4)
    moveAcross(11, lane + 0.9)
    // The car stays partly in its original lane while passing the obstacle.
    for (let i = 0; i < 50; i++) moveAcross(11 + i / 10, lane + 0.91 + i * 0.003)
    assert.equal(s.events.filter((e) => e.item === 'indicator').length, 1)
    s.checks.left = 11.6
    if (!van) s.checks.leftBlind = 12.6
    s.time = 17.6
    s.indicate(-1)
    moveAcross(18, lane + 0.64)
    moveAcross(19, lane + 0.2)
    assert.deepEqual(
      s.events.filter((e) => e.item === 'indicator').map((e) => e.text),
      ['駛出 · 方向燈正確', '駛入 · 方向燈正確'],
    )
    assert.ok(!s.events.some((e) => e.item === 'observation'))
  }
})

test('a recently cancelled signal counts for passing and still expires', () => {
  for (const delay of [0.12, 0.85, 1.2, 1.95, 2.1]) {
    const { session: s, moveAcross } = passing()
    s.time = 1
    s.indicate(1)
    s.time = 1.8
    s.indicate(0)
    moveAcross(1.8 + delay, lane + 0.45)
    moveAcross(2.8 + delay, lane + 1)
    assert.equal(s.events.find((e) => e.item === 'indicator')?.grade, delay < 2 ? 'good' : 'minor')
    assert.ok(s.events.some((e) => e.item === 'observation'))
  }
})

test('short signal taps count but stale observations still expire', () => {
  const { session: s, moveAcross } = passing()
  s.time = 9.9
  s.indicate(1)
  s.checks.right = 0.9
  s.checks.rightBlind = 1.9
  moveAcross(10, lane + 0.36)
  moveAcross(10.8, lane + 1)
  assert.ok(s.events.some((e) => e.item === 'indicator' && e.grade === 'good'))
  assert.ok(s.events.some((e) => e.item === 'observation'))
  const start = new Session({ ...defaults, van: false })
  start.time = 9.6
  start.indicate(1)
  start.checks.right = 4
  start.checks.rightBlind = 5
  start.time = 10
  start.drive.speed = 1
  start.assessMotion(start.progress)
  assert.ok(start.events.some((e) => e.item === 'indicator' && e.grade === 'good'))
  assert.ok(start.events.some((e) => e.item === 'observation'))
})

test('completed observations count in any order on departure and both passing directions', () => {
  for (const order of ['mbs', 'msb', 'bms', 'bsm', 'smb', 'sbm']) {
    const { session: s, moveAcross } = passing()
    const tap = (right: boolean) => {
      for (const key of order) {
        if (key === 'm') s.observe(right ? 'right' : 'left')
        if (key === 'b') s.observe(right ? 'rightBlind' : 'leftBlind')
        if (key === 's') s.indicate(right ? 1 : -1)
      }
      assert.equal(s.view, 'front')
      assert.equal(s.look, 0)
    }
    s.departure = false
    tap(true)
    moveAcross(0, lane)
    s.indicate(0)
    moveAcross(10, lane + 0.4)
    tap(true)
    moveAcross(10.1, lane + 1)
    moveAcross(12, lane + 0.6)
    tap(false)
    moveAcross(12.1, lane)
    assert.equal(s.events.filter((e) => e.item === 'indicator' && e.grade === 'good').length, 3)
    assert.ok(!s.events.some((e) => e.item === 'observation'))
  }
})

test('downhill Blue Pool drift is not a pass, but clearing a parked car is', () => {
  const { session: s } = passing()
  s.progress = 410
  for (let d = 410; d < 950; d++) {
    s.time = d / 5
    s.pose = s.path.laneAt(d, lane + 0.65 + 0.6 * Math.sin(d / 9))
    s.assessMotion(s.progress)
  }
  assert.ok(!s.events.some((e) => /駛出|駛入/.test(e.text)))
  s.progress = 700
  s.actors = [{ ...s.path.laneAt(720), kind: 'car', parkedAt: 720, w: 1.7, l: 4, v: 0 }]
  for (const d of [700, 710, 720, 730, 740]) {
    s.time += 2
    s.pose = s.path.laneAt(d, d === 700 || d === 740 ? lane : 0)
    s.assessMotion(s.progress)
  }
  assert.equal(s.events.filter((e) => e.item === 'indicator' && /駛出|駛入/.test(e.text)).length, 2)
})

test('departure guidance and scoring agree on missed, fresh and stale observations', () => {
  for (const zh of [false, true]) {
    const s = new Session({ ...defaults, manual: false, van: false, zh })
    s.drive.hand = false
    assert.match(s.guide(), /Shift\+E/)
    assert.doesNotMatch(s.guide(true), /Shift/)
    s.observe('right')
    s.observe('rightBlind')
    s.indicate(1)
    s.time = 4
    assert.match(s.guide(), zh ? /起步/ : /Press W/)
    assert.match(s.guide(true), zh ? /油門/ : /Press Gas/)
    s.time = 4.1
    assert.equal(s.guide().match(/✓/g)?.length, 2)
    assert.match(s.guide(true), zh ? /再望右盲點/ : /Recheck Blind spot/)
    s.drive.speed = 1
    s.assessMotion(s.progress)
    assert.match(
      s.events.find((e) => e.item === 'observation')!.text,
      zh ? /觀察已過時/ : /Check expired/,
    )
  }
})

test('A long stationary wait behind parked traffic offers an assisted retry only in guided practice', () => {
  const s = new Session({ ...defaults, van: false, zh: false, mode: 'guided' }, 393)
  s.drive.hand = false
  s.actors = [{ ...s.path.laneAt(404), kind: 'van', parkedAt: 404, w: 1.7, l: 4, v: 0 }]
  assert.match(s.guide(), /give way/)
  s.time = 61
  assert.match(s.guide(), /Pause to retry/)
  s.c.mode = 'mock'
  assert.equal(s.guide(), '')
})
