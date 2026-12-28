import test from 'node:test'
import assert from 'node:assert/strict'
import { clearance } from '../src/sim'
import { advance, Session } from './referencePhysics'
import { defaults, yardLayout, move, bayTest } from '../src/world'

for (const van of [false, true]) {
  const y = yardLayout(van)
  for (const manual of [false, true])
    test(
      (van ? 'So Kon Po' : 'Happy Valley') +
        (manual ? ' manual' : ' automatic') +
        ' turn and park within steering lock',
      () => {
        const s = new Session({ ...defaults, van, manual, yard: true })
        const v = s.drive.v
        // Integrate each arc in short steps. No repositioning between exercises.
        function leg(travel: number, yaw = 0) {
          assert.ok(Math.abs(yaw / travel) * v.wheelbase <= Math.tan(0.61))
          const n = Math.ceil(Math.abs(travel) * 20)
          for (let i = 0; i < n; i++) {
            s.drive.speed = Math.sign(travel)
            s.pose = advance(s.pose, v.wheelbase, travel / n, yaw / n)
            s.assessYard()
            assert.equal(s.blocked, '', s.blocked + ' ' + JSON.stringify(s.pose))
            for (const cone of s.actors) assert.ok(clearance(s.pose, v.width, v.length, cone) > 0)
          }
          s.drive.speed = 0
          s.assessYard()
        }
        const r = van ? 4.7 : 3.7
        const a = Math.acos((1 - (y.parkingStart.x - y.start.x) / (2 * r)) / 2)
        leg(6 - y.start.z)
        leg(r * a, a)
        leg(-r * (Math.PI - 2 * a), Math.PI - 2 * a)
        leg(r * a, a)
        assert.equal(s.yardStep, 1)
        assert.ok(Math.abs(s.pose.x - y.parkingStart.x) < 0.01)
        if (van) {
          leg(s.pose.z - y.bay.z + r + v.wheelbase / 2)
          leg((-r * Math.PI) / 2, Math.PI / 2)
          leg(-(y.bay.x - s.pose.x))
        } else {
          const angle = Math.acos(1 - (y.bay.x - s.pose.x) / (2 * r))
          leg(s.pose.z - y.bay.z - 0.95 + 2 * r * Math.sin(angle))
          leg(-r * angle, angle)
          leg(-r * angle, -angle)
        }
        assert.equal(s.yardStep, 2)
        s.reset()
        assert.equal(s.yardStep, 1)
        assert.deepEqual(s.pose, y.parkingStart)
        assert.deepEqual(s.shifts, [])
      },
    )
  for (const manual of [false, true])
    test(`Early R keeps the parking approach target (van=${van}, manual=${manual})`, () => {
      const s = new Session({ ...defaults, van, manual, yard: true, zh: false })
      s.practiseYard(1)
      s.drive.gear = -1
      assert.equal(s.exercise.stage, 4)
      assert.equal(s.exercise.label, manual ? 'Select 1st gear' : 'Select D')
      assert.equal(s.blocked, '')
      s.drive.gear = 1
      assert.equal(s.exercise.stage, 4)
      assert.equal(s.exercise.stop, false)
      s.pose = s.plan.paths[4].at(-1)!
      assert.equal(s.exercise.stage, 5)
      assert.equal(s.exercise.stop, true)
      s.drive.gear = -1
      assert.equal(s.exercise.stop, false)
    })

  test('A yard detour retains the road checkpoint across retries and exercises ' + van, () => {
    const s = new Session({ ...defaults, van, manual: false, yard: false })
    s.progress = 28
    s.practiseYard(1)
    s.reset()
    s.practiseYard(0)
    s.roadStart()
    assert.equal(s.yard, false)
    assert.equal(s.roadCheckpoint, undefined)
    assert.equal(s.progress, 28)
    assert.equal(s.drive.speed, 0)
    assert.ok(s.drive.hand && s.assisted)
  })

  test('Reject reversing before the turn zone and a second parking attempt ' + van, () => {
    const s = new Session({ ...defaults, van, yard: true })
    s.drive.speed = 1
    s.assessYard()
    s.drive.speed = -1
    s.assessYard()
    assert.ok(s.blocked)
    s.yardStep = 1
    s.reset()
    s.drive.speed = -1
    s.assessYard()
    assert.equal(s.blocked, '')
    assert.deepEqual(s.shifts, [])
    s.drive.speed = 1
    s.pose = s.plan.paths[4].at(-1)!
    s.assessYard()
    s.drive.speed = -1
    s.assessYard()
    assert.equal(s.blocked, '')
    s.drive.speed = 1
    s.assessYard()
    assert.ok(s.blocked)
    assert.equal(bayTest(move(y.bay, 0, 1), s.c), false)
  })
}

test('A wheel-length overhang outside the lane blocks a turn even between cones', () => {
  const s = new Session({ ...defaults, van: false, yard: true })
  const y = yardLayout(false)
  s.pose = { x: y.half - 1.9, z: 5, a: Math.PI / 2 }
  s.assessYard()
  assert.ok(s.blocked)
  assert.equal(s.yardStep, 0)
})

test('The whole rear edge of a Hiace must be in the stopping strip', () => {
  const c = { ...defaults, van: true }
  const { bay } = yardLayout(true)
  const straight = move(bay, 0.25)
  assert.ok(bayTest(straight, c))
  assert.equal(bayTest({ ...straight, a: straight.a + 0.1 }, c), false)
})
