import { vehicle, type Config } from './world'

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
}
