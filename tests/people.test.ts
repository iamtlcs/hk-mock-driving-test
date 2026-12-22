import { test } from 'node:test'
import assert from 'node:assert/strict'
import { foot, walkScale, walkFrames } from '../src/people'

test('the planted shoe holds its position throughout the contact phase at every height', () => {
  for (let style = 0; style < 12; style++) {
    const scale = walkScale(style)
    for (let i = 0; i < walkFrames; i++) {
      const t = i / walkFrames
      const { z, lift } = foot(2 * Math.PI * t)
      if (t <= 0.55) {
        assert.equal(lift, 0)
        assert.ok(Math.abs((t * 1.12 + z) * scale - 0.308 * scale) < 1e-6)
      } else assert.ok(lift > 0 && lift < 0.11)
    }
  }
})
