import index from './landmarks.json'
import type { Pose } from './world'

import { levels, type DetailBudget } from './renderSettings'
export type { DetailBudget } from './renderSettings'

// Measure the whole cockpit frame including mirrors. Use consecutive one-second
// windows so a single expensive texture upload cannot switch the detail level.
export class AdaptiveDetail {
  private level: number
  private previous = 0
  private elapsed = 0
  private frames = 0
  private streak = 0

  constructor(private compact: boolean) {
    this.level = compact ? 1 : 2
  }

  get budget() {
    return levels[this.level]
  }

  sample(now: number, active: boolean, compact: boolean) {
    if (compact !== this.compact) {
      this.compact = compact
      this.level = compact ? 1 : 2
      this.previous = 0
    }
    const dt = now - this.previous
    const reset = !active || !this.previous || dt > 500 || dt <= 0
    this.previous = active ? now : 0
    if (reset) {
      this.elapsed = this.frames = this.streak = 0
      return this.budget
    }
    this.elapsed += dt
    this.frames++
    if (this.elapsed >= 1000) {
      const fps = (this.frames * 1000) / this.elapsed
      this.elapsed = this.frames = 0
      this.streak = fps < 28 ? Math.min(0, this.streak) - 1 : fps > 48 ? Math.max(0, this.streak) + 1 : 0
      if (this.streak <= -2 || this.streak >= 8) {
        const ceiling = this.compact ? 2 : levels.length - 1
        this.level = Math.max(0, Math.min(ceiling, this.level + Math.sign(this.streak)))
        this.streak = 0
      }
    }
    return this.budget
  }
}

// Keep the same surveyed mesh across both texture levels. Reserve the large
// atlases for the immediate surroundings, including the rear-view mirrors.
export function landmarkRange(
  pos: Pose,
  budget: DetailBudget,
  resident: (i: number) => boolean,
  sharp: (i: number) => boolean,
) {
  const dx = Math.sin(pos.a),
    dz = Math.cos(pos.a)
  return index
    .map(({ bounds: [x, z, X, Z] }, i) => {
      const distance = Math.hypot(Math.max(x - pos.x, 0, pos.x - X), Math.max(z - pos.z, 0, pos.z - Z))
      const ahead = ((x + X) / 2 - pos.x) * dx + ((z + Z) / 2 - pos.z) * dz
      // Bias distant requests towards the driving direction, keeping a buffer
      // on all sides for turns and reversing.
      const priority =
        distance -
        Math.min(Math.max(distance - 80, 0) * 0.5, Math.max(ahead, 0) * 0.32) -
        (resident(i) ? 22 : 0)
      return { i, distance, priority }
    })
    .filter((p) => p.distance < budget.radius + (resident(p.i) ? 25 : 0))
    .sort((a, b) => a.priority - b.priority)
    .slice(0, budget.groups)
    .sort((a, b) => a.distance - (sharp(a.i) ? 14 : 0) - b.distance + (sharp(b.i) ? 14 : 0))
    .map(({ i, distance }, rank) => ({
      i,
      full: rank < budget.sharp && distance < (sharp(i) ? 165 : 145),
    }))
}
