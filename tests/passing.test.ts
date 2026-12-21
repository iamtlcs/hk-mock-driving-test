import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from '../src/sim'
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
    s.checks.right = 3.5
    s.checks.rightBlind = 4.5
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
  for (const delay of [0.12, 0.85, 1.2]) {
    const { session: s, moveAcross } = passing()
    s.time = 1
    s.indicate(1)
    s.time = 1.8
    s.indicate(0)
    moveAcross(1.8 + delay, lane + 0.45)
    moveAcross(2.8 + delay, lane + 1)
    assert.equal(s.events.find((e) => e.item === 'indicator')?.grade, delay < 1 ? 'good' : 'minor')
    assert.ok(s.events.some((e) => e.item === 'observation'))
  }
})

test('late signals and stale checks still count, and moving off retains the original timing', () => {
  const { session: s, moveAcross } = passing()
  s.time = 9.9
  s.indicate(1)
  s.checks.right = 2.9
  s.checks.rightBlind = 3.9
  moveAcross(10, lane + 0.36)
  moveAcross(10.8, lane + 1)
  assert.ok(s.events.some((e) => e.text.includes('太遲打燈')))
  assert.ok(s.events.some((e) => e.item === 'observation'))
  const start = new Session({ ...defaults, van: false })
  start.time = 9.6
  start.indicate(1)
  start.checks.right = 4
  start.checks.rightBlind = 5
  start.time = 10
  start.check(1, 'Moving off')
  assert.ok(start.events.some((e) => e.text.includes('Late signal')))
  assert.ok(start.events.some((e) => e.item === 'observation'))
})
