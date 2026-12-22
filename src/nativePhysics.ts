import type { Drive, Input } from './drive'
import type { Actor } from './traffic'
import type { Pose } from './world'

// The C# callback is bound to this specific player instance. Re-read the
// WebAssembly heap in the plugin after growth. No global player singleton.
export type NativeTick = (operation: number, values: Float64Array) => void
export class NativePhysics {
  private driveBuffer = new Float64Array(33)
  private poseBuffer = new Float64Array(6)
  private gapBuffer = new Float64Array(10)
  private trafficBuffer = new Float64Array(4)
  private viewBuffer = new Float64Array(4)
  constructor(private tick: NativeTick) {}
  powertrain(d: Drive, i: Input, grade: number, h: number) {
    const b = this.driveBuffer,
      spec = d.v
    const ratio = (gear: number) => 4.1 * (gear < 0 ? -3.7 : spec.ratios[gear])
    b.set([
      h,
      grade,
      i.throttle,
      i.brake,
      i.steer,
      i.clutch,
      +!!i.digitalClutch,
      +i.analog,
      +!!i.keyboardGas,
      +(!!i.digitalClutch && d.assistAvailable),
      +!!i.biteHold,
      +d.c.manual,
      +d.c.van,
      +d.hand,
      d.speed,
      d.rpm,
      d.clutch,
      d.throttle,
      d.brake,
      d.steer,
      d.gear,
      +d.running,
      +d.launched,
      d.pendingGear ?? -99,
      spec.mass,
      spec.idle,
      spec.torque,
      spec.radius,
      spec.bite,
      ratio(d.gear),
      ratio(d.pendingGear ?? 0),
      spec.wheelbase,
    ])
    this.tick(0, b)
    d.speed = b[14]
    d.rpm = b[15]
    d.clutch = b[16]
    d.throttle = b[17]
    d.brake = b[18]
    d.steer = b[19]
    d.gear = b[20]
    d.running = !!b[21]
    d.launched = !!b[22]
    d.pendingGear = b[23] === -99 ? undefined : b[23]
    return b[32]
  }
  advance(p: Pose, wheelbase: number, travel: number, yaw: number) {
    const b = this.poseBuffer
    b.set([p.x, p.z, p.a, wheelbase, travel, yaw])
    this.tick(1, b)
    return { x: b[0], z: b[1], a: b[2] }
  }
  traffic(speed: number, target: number, dt: number, space: number) {
    const b = this.trafficBuffer
    b.set([speed, target, dt, space])
    this.tick(2, b)
    return b[0]
  }
  clearance = (p: Pose, w: number, l: number, a: Actor) => {
    const b = this.gapBuffer
    b.set([p.x, p.z, p.a, w, l, a.x, a.z, a.a, a.w, a.l])
    this.tick(3, b)
    return b[0]
  }
  visible(x: number, y: number, z: number, radius: number) {
    const b = this.viewBuffer
    b.set([x, y, z, radius])
    this.tick(4, b)
    return !!b[0]
  }
}
