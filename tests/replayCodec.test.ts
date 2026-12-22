import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from '../src/sim'
import { defaults } from '../src/world'
import { packFrames, unpackFrames } from '../src/replayCodec'

test('compressed replays retain scene frames and reject damaged recordings', async () => {
  const session = new Session(defaults)
  const frames = Array.from({ length: 3000 }, (_, i) => ({
    ...session.frame(),
    time: i / 5,
    speed: Math.sin(i),
    steer: Math.cos(i),
  }))
  const encoded = await packFrames(frames)
  assert.ok(encoded.length > 32768)
  assert.deepEqual(await unpackFrames(encoded), JSON.parse(JSON.stringify(frames)))
  await assert.rejects(unpackFrames(encoded.slice(0, 100)))
})
