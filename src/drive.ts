import { clamp, vehicle, move, type Pose, type Config } from './world'

export type Input = {
  steer: number
  throttle: number
  brake: number
  clutch: number
  analog: boolean
  digitalClutch?: boolean
  biteHold?: boolean
  keyboardGas?: boolean
}
export const idleInput = (): Input => ({ steer: 0, throttle: 0, brake: 0, clutch: 0, analog: false })
const converge = (v: number, d: number, rate: number) => v + clamp(d - v, -rate, rate)
// Speed is measured at the rear axle. Advance its circular arc, then
// recover the centre used by the cockpit, bumpers and collision checks.
export function advance(p: Pose, wheelbase: number, travel: number, yaw: number): Pose {
  const rear = move(p, -wheelbase / 2)
  const half = yaw / 2
  const chord = travel * (Math.abs(half) < 1e-6 ? 1 : Math.sin(half) / half)
  const end = move({ ...rear, a: p.a + half }, chord)
  return move({ ...end, a: p.a + yaw }, wheelbase / 2)
}

export class Drive {
  v
  speed = 0
  rpm = 0
  steer = 0
  clutch = 0
  brake = 0
  throttle = 0
  gear = 1
  hand = false
  running = true
  constructor(public c: Config) {
    this.v = vehicle(c)
    this.rpm = c.manual ? this.v.idle : 0
    this.clutch = c.manual ? 1 : 0
    // Hold the launch clutch until the first throttle or clutch input.
  }
  launched = false
  pendingGear?: number
  get assistAvailable() {
    return this.c.manual && this.c.mode !== 'mock' && this.c.clutchAssist === true
  }
  // The torque curve starts transmitting above the nominal bite midpoint.
  // Hold just inside engagement, at about 20% of clutch capacity.
  get bitePedal() {
    return this.v.bite + 0.13
  }
  get display() {
    return this.gear === -2
      ? 'P'
      : this.gear === -1
        ? 'R'
        : this.gear === 0
          ? 'N'
          : this.c.manual
            ? String(this.gear)
            : this.c.van
              ? 'D'
              : 'D'
  }
  change(g: number, digitalPress = false) {
    this.pendingGear = undefined
    if (g === this.gear) return true
    if ((g === -2 && this.c.manual) || g >= this.v.ratios.length || g < -2 || (!this.c.manual && g > 1))
      return false
    if (
      g !== 0 &&
      ((g < 0 && this.speed > 0.35) ||
        (g > 0 && this.speed < -0.35) ||
        (g === -2 && Math.abs(this.speed) > 0.35))
    )
      return false
    if (this.c.manual && g !== 0 && this.running && this.clutch < 0.72) {
      // A key chord can arrive before the next 120 Hz pedal step. Buffer
      // the change while the clutch travels, then recheck speed and gear.
      if (!digitalPress) return false
      this.pendingGear = g
      return true
    }
    this.gear = g
    return true
  }
  restart() {
    if (!this.running && (this.clutch > 0.7 || this.gear === 0)) {
      this.running = true
      this.rpm = this.v.idle
      return true
    }
    return false
  }
  step(input: Input, grade: number, h: number) {
    const { v } = this
    const digital = this.c.manual && input.digitalClutch === true
    const assist = digital && this.assistAvailable
    const hold = digital && input.biteHold && input.clutch < 0.05
    const shifting = this.pendingGear !== undefined
    const gas = shifting
      ? 0
      : input.keyboardGas && hold
        ? Math.min(input.throttle, 0.32)
        : input.throttle
    this.throttle = converge(
      this.throttle,
      gas,
      (digital && input.keyboardGas && gas > this.throttle ? 1.85 : 4) * h,
    )
    this.brake = converge(this.brake, input.brake, 7 * h)
    this.steer = converge(this.steer, input.steer, h * (input.analog ? 4 : input.steer ? 1.6 : 2.9))
    let force = 0
    if (input.throttle > 0.03 || input.brake > 0.05 || hold) this.launched = true
    if (!this.launched) return 0
    if (this.c.manual) {
      const roadRPM =
        ((Math.abs(this.speed) * (this.gear < 0 ? 3.7 : v.ratios[this.gear]) * 4.1) / v.radius) * 9.55
      const stopping =
        assist &&
        input.throttle < 0.03 &&
        (this.hand || roadRPM < v.idle * (input.brake > 0.05 ? 1.45 : 0.88))
      const pedal = shifting ? 1 : hold ? this.bitePedal : stopping ? 1 : input.clutch
      // Slow only the part of digital pedal travel that transmits torque.
      // A calibrated clutch axis remains under the driver's direct control.
      const engaging =
        digital && this.clutch <= v.bite + 0.23 && this.clutch >= v.bite - 0.22 && roadRPM < v.idle * 1.2
      const release = digital ? (engaging ? 0.62 : 2.5) : input.analog ? 6 : 1.08
      this.clutch = converge(this.clutch, pedal, h * (pedal > this.clutch ? 6 : release))
      if (this.pendingGear !== undefined && this.clutch >= 0.94) this.change(this.pendingGear)
      const gear = this.gear
      const ratio = (gear < 0 ? -3.7 : v.ratios[gear]) * 4.1
      const bite = gear ? clamp((v.bite + 0.22 - this.clutch) / 0.46, 0, 1) : 0
      const wheelRPM = ((this.speed * ratio) / v.radius) * 9.55
      const torque = this.running
        ? v.torque *
          (clamp(this.throttle + clamp((v.idle - this.rpm) / 280, 0, 0.52), 0, 1) *
            clamp(1.35 - this.rpm / (this.c.van ? 7200 : 9800), 0, 1) -
            (0.065 * (this.rpm - v.idle)) / 1000)
        : 0
      const through = clamp(
        (this.rpm - wheelRPM) * (this.c.van ? 0.68 : 0.36),
        -v.torque * 1.45 * bite,
        v.torque * 1.45 * bite,
      )
      this.rpm = this.running
        ? clamp(this.rpm + (torque - through) * h * (this.c.van ? 16 : 33), 0, this.c.van ? 4600 : 6700)
        : 0
      if (this.rpm < 360) {
        this.running = false
        this.rpm = 0
      }
      force = ((through * ratio) / v.radius) * 0.88
    } else {
      const gear = this.gear
      const sign = Math.sign(gear)
      const crawl = clamp((1.45 - this.speed * sign) * 0.8, -0.36, 0.86)
      const drive = (this.c.van ? 3.2 : 3.9) * this.throttle + Math.min(0, crawl)
      force = gear === 0 || gear === -2 ? 0 : v.mass * sign * (drive + Math.max(0, crawl))
      this.rpm = this.c.van
        ? 780 + this.throttle * 1720 + Math.abs(this.speed) * 42
        : this.throttle > 0.12
          ? 1100 + this.throttle * 2100
          : 0
    }
    const next =
      this.speed +
      (clamp(force / v.mass, -5, 4.8) -
        (9.81 * grade) / Math.hypot(1, grade) -
        0.002 * this.speed * Math.abs(this.speed)) *
        h
    const resistance = h * (0.12 + this.brake * 9 + (this.hand || this.gear === -2 ? 9 : 0))
    this.speed = clamp(Math.sign(next) * Math.max(0, Math.abs(next) - resistance), -7, 34)
    if ((this.hand || this.gear === -2 || this.brake > 0.5) && Math.abs(this.speed) < 0.08)
      this.speed = 0
    // Keep full steering lock at manoeuvring speed. Ease it progressively
    // at higher speeds for keyboard and gamepad control.
    const limit = 0.61 / (1 + 0.03 * Math.max(0, Math.abs(this.speed) - 3.7) ** 2)
    return (this.speed * Math.tan(this.steer * limit)) / v.wheelbase
  }
}
