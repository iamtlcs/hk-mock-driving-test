// Exact critically damped response for a fixed target between input samples.
// Keep angular velocity across interruptions, including a drag released mid-turn.
export class HeadTurn {
  private velocity = 0
  step(angle: number, target: number, dt: number, dragging = false) {
    const rate = dragging ? 35 : 22
    const error = angle - target
    const impulse = this.velocity + rate * error
    const decay = Math.exp(-rate * dt)
    const next = target + (error + impulse * dt) * decay
    this.velocity = (this.velocity - rate * impulse * dt) * decay
    if ((angle - target) * (next - target) <= 0 || Math.abs(next - target) < 0.001) {
      this.velocity = 0
      return target
    }
    return next
  }
}
