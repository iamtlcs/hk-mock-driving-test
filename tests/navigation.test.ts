import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from './referencePhysics'
import { defaults, move, lane } from '../src/world'
import { roadCue } from '../src/navigation'

for (const van of [false, true]) {
  const name = van ? 'Link Road' : 'Sing Woo Road'
  test(name + ' cannot restart a lap or skip the return leg', () => {
    const s = new Session({ ...defaults, van })
    const p = s.path
    const finishTurn = p.legs[van ? 6 : 5].s
    const outbound = van ? 436 : p.legs[2].s
    function drive(start: number, end: number) {
      for (let u = start; u <= end; u += 0.5) {
        s.pose = p.laneAt(u)
        s.drive.speed = 3
        s.metres += 0.5
        s.assessMotion(s.progress)
      }
    }
    s.progress = finishTurn - 50
    drive(s.progress, finishTurn - 1)
    assert.match(s.tip, van ? /right.*Caroline Hill/ : /right.*Holly Road/)
    drive(outbound, outbound + 120)
    assert.ok(s.wrong)
    assert.ok(Math.abs(s.progress - finishTurn) < 15)
    const frozen = s.progress
    for (let i = 0; i < 300; i++) s.assessMotion(s.progress)
    assert.equal(s.progress, frozen)
    assert.ok(!s.canFinish)
    assert.equal(s.blocked, '')
    s.reset()
    assert.ok(s.progress > finishTurn - 45 && s.progress < finishTurn)
    assert.equal(s.wrong, false)
    drive(s.progress, finishTurn + 35)
    assert.ok(s.progress > finishTurn + 31)
    assert.ok(!s.wrong)
    s.reset(outbound - 6)
    drive(finishTurn, finishTurn + 60)
    assert.ok(s.wrong)
    assert.ok(s.progress < outbound + 15)
  })
  test(name + ' instructions stay on the required exit through the bend', () => {
    const p = new Session({ ...defaults, van }).path
    const turn = p.legs[van ? 6 : 5]
    for (const delta of [-30, -2, 0, 5, ...(van ? [15, 20] : [])]) {
      const cue = roadCue(p, turn.s + delta, true)
      assert.equal(cue.dir, 1)
      assert.ok(cue.label.includes(turn.zh))
    }
    assert.equal(roadCue(p, van ? 403 : 270, false).dir, -1)
  })
}

for (const van of [false, true])
  for (const manual of [false, true]) {
    test(
      'Practice prompts track the full turn and ' +
        (van ? 'L' : 'S') +
        ' parking (' +
        (manual ? 'manual' : 'automatic') +
        ')',
      () => {
        const s = new Session({ ...defaults, van, manual, yard: true })
        const stages = new Set<number>([s.exercise.stage])
        for (const [part, path] of s.plan.paths.entries()) {
          const reverse = part === 2 || part >= 5
          s.drive.gear = reverse ? -1 : 1
          for (const p of path.slice(1)) {
            s.pose = { ...p, a: Math.atan2(Math.sin(p.a), Math.cos(p.a)) }
            s.drive.speed = reverse ? -0.5 : 0.5
            s.assessYard()
            assert.equal(s.blocked, '')
            assert.ok(s.exercise.label)
            stages.add(s.exercise.stage)
            if (part === 6) assert.equal(s.exercise.stage, 6, 'do not repeat the first reverse arc')
          }
          if ([1, 2, 4, 6].includes(part)) assert.equal(s.exercise.stop, true)
          s.drive.speed = 0
          s.assessYard()
          if (part === 1 || part === 4) assert.match(s.tip, /\bR\b/)
          if (part === 2) assert.match(s.tip, manual ? /1st/ : /Select D/)
          if (part === 3) assert.equal(s.yardStep, 1)
        }
        assert.equal(s.yardStep, 2)
        assert.deepEqual([...stages], [0, 1, 2, 3, 4, 5, 6])
      },
    )
  }

test('A connector on the same Sing Woo leg permits an assisted return only from its entrance', () => {
  for (const fromEntrance of [true, false]) {
    const s = new Session({ ...defaults, van: false })
    const p = s.path
    const link = p.detours.find((d) => d.landing !== undefined && d.landing > 1200)!
    const landing = link.landing!
    const start = p.nearest(link.segments[0]).s
    s.progress = fromEntrance ? start : start - 50
    s.drive.speed = 3
    s.departure = true
    for (const segment of link.segments) {
      for (let m = 0; m < segment.len; m += 0.25) {
        s.pose = move(segment, m, lane)
        s.assessMotion(s.progress)
      }
    }
    s.pose = p.laneAt(landing + 2)
    s.assessMotion(s.progress)
    s.assessMotion(s.progress)
    assert.equal(s.wrong, !fromEntrance)
    assert.equal(s.assisted, fromEntrance)
    assert.ok(Math.abs(s.progress - (fromEntrance ? landing : start - 50)) < 5)
  }
})
