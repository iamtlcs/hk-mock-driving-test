import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from './referencePhysics'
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
  assert.ok(encoded.size > 32768)
  assert.deepEqual(await unpackFrames(encoded), JSON.parse(JSON.stringify(frames)))
  assert.equal(encoded.type, 'application/gzip')
  const legacy = Buffer.from(await encoded.arrayBuffer()).toString('base64')
  assert.deepEqual(await unpackFrames(legacy), JSON.parse(JSON.stringify(frames)))
  await assert.rejects(unpackFrames(encoded.slice(0, 100)))
})
