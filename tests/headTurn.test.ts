import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HeadTurn } from '../src/headTurn'

test('mirror, shoulder and rear checks settle smoothly and return to centre', () => {
  for (const target of [-0.67, 0.67, -0.85, -1.94, 1.94, Math.PI, -Math.PI]) {
    const turn = new HeadTurn()
    let yaw = 0
    for (const end of [target, 0]) {
      for (let i = 0; i < 36; i++) {
        const next = turn.step(yaw, end, 1 / 60)
        assert.ok(next >= Math.min(yaw, end) && next <= Math.max(yaw, end))
        if (i === 0) assert.ok(next !== end && next !== yaw)
        yaw = next
      }
      assert.equal(yaw, end)
    }
  }
})

test('turn response is independent of frame rate and drag follows more closely', () => {
  const sample = (fps: number, drag = false) => {
    const turn = new HeadTurn()
    let yaw = 0
    for (let i = 0; i < fps / 10; i++) yaw = turn.step(yaw, 1, 1 / fps, drag)
    return yaw
  }
  assert.ok(Math.abs(sample(30) - sample(120)) < 1e-8)
  assert.ok(sample(60, true) > sample(60))
})

test('releasing a drag mid-turn eases back without jumping across centre', () => {
  const turn = new HeadTurn()
  let yaw = turn.step(0, 1.5, 1 / 30, true)
  yaw = turn.step(yaw, 0, 1 / 60)
  assert.ok(yaw > 0 && yaw < 1.5)
  for (let i = 0; i < 40; i++) {
    yaw = turn.step(yaw, 0, 1 / 60)
    assert.ok(yaw >= 0)
  }
  assert.equal(yaw, 0)
})
