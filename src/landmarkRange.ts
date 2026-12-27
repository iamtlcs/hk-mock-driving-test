import { levels } from './renderSettings'
export type { DetailBudget } from './renderSettings'

// Measure the whole cockpit frame including mirrors. Use consecutive one-second
// windows so a single expensive mesh upload cannot switch the detail level.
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
