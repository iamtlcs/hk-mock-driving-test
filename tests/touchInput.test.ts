import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TouchInput } from '../src/touchInput'

const bounds = { left: 20, top: 50, width: 200, height: 100 }

test('steering has a quiet centre, smooth adjustment and full lock at either edge', () => {
  const input = new TouchInput()
  input.start('steer', 1, bounds, 122, 80)
  assert.equal(input.value('steer'), 0)
  input.move('steer', 1, 170, 80)
  const partial = input.value('steer')!
  assert.ok(partial > 0 && partial < 0.5)
  input.move('steer', 1, 70, 80)
  assert.equal(input.value('steer'), -partial)
  input.move('steer', 1, -2, 100)
  assert.equal(input.value('steer'), -1)
  input.move('steer', 1, 240, 100)
  assert.equal(input.value('steer'), 1)
  input.end('steer', 1)
  assert.equal(input.value('steer'), undefined)
})

test('two thumbs keep independent inputs and ignore stray touches', () => {
  const input = new TouchInput()
  input.start('steer', 4, bounds, 20, 75)
  input.start('throttle', 5, bounds, 40, 100)
  assert.equal(input.value('throttle'), 0.390625)
  assert.equal(input.start('throttle', 6, bounds, 10, 10), false)
  input.end('throttle', 6)
  assert.equal(input.value('throttle'), 0.390625)
  input.move('throttle', 5, 44, 5)
  assert.equal(input.value('throttle'), 1)
  assert.equal(input.value('steer'), -1)
  input.start('brake', 6, bounds, 25, 70)
  assert.equal(input.value('brake'), 1)
  input.clear()
  input.move('brake', 6, 40, 55)
  for (const axis of ['steer', 'throttle', 'brake'] as const) assert.equal(input.value(axis), undefined)
})
