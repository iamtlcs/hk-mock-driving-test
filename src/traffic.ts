import type { NativePhysics } from './nativePhysics'
import {
  type Path,
  type Pose,
  clamp,
  dist,
  forward,
  lateral,
  move,
  phase,
  stopRequired,
  lane,
} from './world'
export type Actor = Pose & {
  kind: 'taxi' | 'bus' | 'school' | 'coach' | 'green' | 'van' | 'walker' | 'cart' | 'car' | 'cone'
  id?: number
  style?: number
  lift?: number
  crossing?: number
  w: number
  l: number
  v: number
}
const shape = {
  taxi: [1.72, 4.5],
  van: [1.94, 5.2],
  bus: [2.45, 10.5],
  school: [2.02, 6.35],
  green: [2.02, 6.99],
  coach: [2.45, 10.1],
  walker: [0.56, 0.55],
  cart: [0.82, 1.75],
  car: [1.76, 4],
  cone: [0.27, 0.27],
}
export function actor(kind: Actor['kind'], pos: Pose, v = 0): Actor {
  const [w, l] = shape[kind]
  return { ...pos, kind, w, l, v }
}
// Parked at the far kerb of the turning head, outside the stopping zone.
export function hawthornParking(): Actor[] {
  return [
    { ...actor('car', { x: 350.6, z: 24.22, a: 0.94 }), style: 1 },
    actor('car', { x: 340.35, z: 25.12, a: 2.03 }),
  ]
}
export function clearance(a: Pose, w: number, l: number, b: Actor) {
  const t = b.a - a.a,
    c = Math.abs(Math.cos(t)),
    s = Math.abs(Math.sin(t))
  return Math.max(
    Math.abs(forward(a, b)) - (l + c * b.l + s * b.w) / 2,
    Math.abs(lateral(a, b)) - (w + c * b.w + s * b.l) / 2,
    Math.abs(forward(b, a)) - (b.l + c * l + s * w) / 2,
    Math.abs(lateral(b, a)) - (b.w + c * w + s * l) / 2,
  )
}

// The same actor stays in the simulation, the collision checks and the replay.
// Only the initial scene can place a vehicle directly inside a camera view.
type Trip = {
  kind: 'bus' | 'school' | 'coach' | 'green' | 'taxi' | 'car'
  cruise: number
  interval: number
  start: number
  end: number
  s: number
  speed: number
  next: number
  exit?: (s: number) => Pose
  continuation?: { start: number; offset: number }
  joined?: boolean
  current?: Actor
  hiddenSince?: number
}

// Caroline Hill is traversed in both directions. Carry oncoming cars
// straight through the turn onto the mapped continuation of the street,
// otherwise they would queue across the learner's return lane.
function carolineExit(path: Path, start: number) {
  const fork = path.legs.find((l) => l.name === 'Eastern Hospital Road')!.s
  const returnAt = path.segs.find((k) => k.s > start + 100 && dist(k, path.at(start)) < 0.05)!.s
  const links = path.roads.filter((k) => k.link && path.links[k.leg].name === 'Caroline Hill Road')
  function sample(t: number) {
    if (t < fork) return path.at(t)
    let d = t - fork
    for (const k of links) {
      if (d <= k.len) return move(k, d)
      d -= k.len
    }
    return links.at(-1)!.end
  }
  return (s: number) => {
    const t = returnAt + start - s
    if (t < fork - 6) return path.laneAt(t, -2.16)
    const a = sample(t - 3),
      b = sample(t + 3),
      p = sample(t)
    const center = {
      x: (a.x + 2 * p.x + b.x) / 4,
      z: (a.z + 2 * p.z + b.z) / 4,
      a: Math.atan2(b.x - a.x, b.z - a.z),
    }
    return move(center, 0, -2.16)
  }
}

function schedules(path: Path, seed: number) {
  // Each drive samples once. Pausing or drawing more frames never changes a trip.
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296

  const runs: { start: number; end: number; carsOnly: boolean }[] = []
  for (const k of path.segs) {
    if (k.oneWay || path.repeated.has(k)) continue
    const last = runs.at(-1)
    if (last && last.end === k.s) last.end += k.len
    else runs.push({ start: k.s, end: k.s + k.len, carsOnly: path.carsOnly.has(k) })
  }
  const trips: Trip[] = []
  // Keep existing vehicle IDs and seeded headways stable across the fleet upgrade.
  let minibus: (() => void) | undefined
  for (const { start, end } of path.busRuns) {
    const add = (kind: Trip['kind'], fraction: number, base: number, wait: number) => {
      const cruise = base * (0.9 + 0.2 * random())
      trips.push({
        start,
        end,
        kind,
        s: start + (end - start) * (fraction + 0.024 * (random() - 0.5)),
        speed: cruise,
        cruise,
        interval: wait * (0.8 + 0.4 * random()),
        next: 0,
      })
    }
    add('bus', 0.7, 5.1, 23)
    // Fictional school trips share the wide two-way Sing Woo corridor.
    // Do not take coaches around Blue Pool's hairpin or onto Stadium Path.
    if (!path.van && path.legs.findLast((l) => l.s <= start)?.name === 'Sing Woo Road') {
      add('school', 0.245, 6.1, 42)
      add('coach', 0.45, 5.35, 65)
      minibus = () => add('green', 0.836, 6.25, 18)
    }
  }
  for (const { start, end, carsOnly } of runs) {
    // A short gap between one-way streets cannot support a traffic stream.
    if (end - start < 65) continue
    const exit =
      path.van && path.legs.find((l) => l.name === 'Caroline Hill Road')?.s === start
        ? carolineExit(path, start)
        : undefined
    // After the Blue Pool hairpin the two Sing Woo traversals coincide.
    // Use the road's shared end point, independent of the bus service.
    const shared =
      !path.van && start > 250 && start < 270
        ? runs.find((r) => r.start > end && dist(path.at(r.end), path.at(start)) < 0.05)
        : undefined
    const continuation = shared ? { start: shared.start, offset: shared.end - start } : undefined
    const count = Math.ceil((end - start) / 115)
    for (let i = 0; i < count; i++) {
      const s = end - ((i + 0.2 + (random() - 0.5) * 0.19) * (end - start)) / count
      const cruise = 6.0 + random() * 2.15
      trips.push({
        start,
        end,
        exit,
        continuation,
        s,
        kind: carsOnly || random() < 0.52 ? 'car' : 'taxi',
        speed: cruise,
        cruise,
        interval: 3 + random() * 5,
        next: 0,
      })
    }
  }
  minibus?.()
  return trips
}

// Short trips through the two arms outside the itinerary. Interpolate the
// vehicle heading over its wheelbase so turns do not snap at waypoints.
function junctionTrip(kind: 'car' | 'taxi', points: number[][], key?: number) {
  const legs = points.slice(1).map(([u, v], i) => {
    const [x, z] = points[i]
    return { x, z, a: Math.atan2(u - x, v - z), length: Math.hypot(u - x, v - z) }
  })
  const length = legs.reduce((s, k) => s + k.length, 0)
  const sample = (d: number) => {
    for (const k of legs) {
      if (d <= k.length || k === legs.at(-1)) return move(k, d)
      d -= k.length
    }
    throw new Error('Empty junction path')
  }
  const at = (d: number) => {
    const p = sample(d),
      a = sample(d - 1.9),
      b = sample(d + 1.9)
    return {
      x: (a.x + 2 * p.x + b.x) / 4,
      z: (a.z + 2 * p.z + b.z) / 4,
      a: Math.atan2(b.x - a.x, b.z - a.z),
    }
  }
  return { kind, key, length, at, d: 0, current: undefined as Actor | undefined }
}
function forkTraffic(path: Path) {
  if (!path.van) return []
  const key = path.physicalControls.find((c) => c.line?.id === 980354)!.signalKey!
  const south = path.links.find((l) => l.role === 'caroline-south')!
  return [
    junctionTrip(
      'car',
      [
        [130.24, 1347.18],
        [129.25, 1351.3],
        [130.27, 1355.8],
        [133.6, 1360.1],
        [138.7, 1363.3],
        [146.2, 1366.4],
        [152.2, 1370.9],
        [180, 1400.1],
        [201, 1420.5],
      ],
      key,
    ),
    junctionTrip('taxi', [
      [137.5, 1349.8],
      ...south.points.slice(3, -1),
      [153.1, 1268.1],
      [151.8, 1265.1],
      [147.2, 1260.2],
      [145.3, 1253],
      [144.8, 1245],
      [143, 1219],
    ]),
  ]
}

function conflicts(a: Actor, b: Actor) {
  return Math.abs(a.x - b.x) < 12 && Math.abs(a.z - b.z) < 12 && clearance(a, a.w, a.l, b) < 0.08
}

export class Fleet {
  constructor(private seed = 0) {}
  private trips: Trip[] = []
  private fork: ReturnType<typeof forkTraffic> = []
  private queueSince = -1
  private queueOffset = 0
  private queue?: Actor
  private cart?: Actor
  private cartTime = 0
  private cleared = false
  private first = true

  advance(
    path: Path,
    driver: Pose,
    speed: number,
    width: number,
    progress: number,
    time: number,
    dt: number,
    occupied: Actor[],
    people: Actor[],
    camera?: (a: Actor) => boolean,
    driverLength = path.van ? 5.265 : 4.15,
    native?: NativePhysics,
  ) {
    if (this.first) {
      this.trips = schedules(path, this.seed)
      this.fork = forkTraffic(path)
    }
    const seen = (a: Actor) => {
      const range = dist(driver, a)
      // Protect the whole vicinity during head turns. Without a renderer
      // (offline simulation) conservatively include front and rear sectors.
      return (
        range < 35 ||
        (camera
          ? camera(a)
          : (range < 510 && forward(driver, a) > range * 0.54) ||
            (range < 245 && forward(driver, a) < -range * 0.48))
      )
    }
    const opposite = (s: number) => {
      const p = path.laneAt(s, 2.16)
      return { ...p, a: p.a + Math.PI }
    }
    // Reserve existing bodies first. Move into clear space, or wait at
    // the old position. Never solve a conflict by hiding a moving car.
    const reserved = new Set<Actor>()
    for (const trip of this.trips) if (trip.current) reserved.add(trip.current)
    for (const t of this.fork) if (t.current) reserved.add(t.current)
    if (this.queue) reserved.add(this.queue)
    if (this.cart) reserved.add(this.cart)
    // Use physical bodies even on shared roads, exits and junction arms
    // where the learner and the NPC have unrelated route distances.
    const driverGap = (a: Actor) => clearance(driver, width, driverLength, a)
    // Check the swept lane around bends and through lateral manoeuvres.
    // A centre-line obstruction may miss the current heading by a few cm.
    type Ahead = (metres: number) => Pose
    const available = (a: Actor, aheadAt: Ahead) => {
      let room = Infinity
      if (dist(a, driver) < 30) {
        const gap = driverGap(a)
        for (let metres = 1; metres <= 20; metres++) {
          const future = { ...a, ...aheadAt(metres) }
          const separation = driverGap(future)
          if (separation < 0.8 && (separation < gap || forward(a, driver) > 0)) {
            room = gap - 1.5
            break
          }
        }
      }
      // A stop bar only controls traffic facing it. Measure from the nose,
      // so a vehicle already through the bar can finish clearing the junction.
      const nose = move(a, a.l / 2)
      for (const light of path.physicalControls) {
        if (light.kind !== 'light' || dist(light, nose) > 30 || Math.cos(light.a - a.a) < 0.7) continue
        const ahead = -forward(light, nose)
        if (ahead < 0 || !stopRequired(phase(light.signalKey ?? light.s, time))) continue
        if (light.line) {
          const [[x, z], [u, v]] = light.line.ends
          const bar = { x, z, a: Math.atan2(u - x, v - z) }
          const along = forward(bar, nose)
          if (along < -a.w / 2 || along > Math.hypot(u - x, v - z) + a.w / 2) continue
        } else {
          const side = lateral(light, nose)
          if (side >= 0 || side < -path.widthAt(light.s, -1)) continue
        }
        room = Math.min(room, ahead - 0.85)
      }
      return Math.max(0, room)
    }
    const approachSpeed = (a: Actor, requested: number, aheadAt: Ahead) => {
      const room = available(a, aheadAt)
      return Math.min(requested, Math.sqrt(6 * room), dt > 0 ? room / dt : Infinity)
    }
    const clear = (a: Actor) => {
      if (a.kind !== 'walker' && a.kind !== 'cart' && driverGap(a) < 0.2) return false
      for (const b of reserved) if (conflicts(a, b)) return false
      return !occupied.some((b) => conflicts(a, b))
    }
    const crossings = people.filter((a) => a.crossing !== undefined)
    for (const a of crossings) if (clear(a)) occupied.push(a)
    const busy = path.crossings.filter((c) => crossings.some((a) => a.crossing === c.id && a.v > 0))

    for (const [i, t] of this.fork.entries()) {
      const current = t.current
      if (current) reserved.delete(current)
      if (current && t.d >= t.length && !seen(current)) {
        t.current = undefined
        t.d = 0
        continue
      }
      const waiting = t.d === 0 && t.key !== undefined && phase(t.key, time) !== 'green'
      const v = waiting
        ? 0
        : approachSpeed(
            current ?? actor(t.kind, t.at(t.d)),
            Math.min(6, (current?.v ?? 0) + dt * 1.85, Math.sqrt(4 * (t.length - t.d))),
            (m) => t.at(Math.min(t.length, t.d + m)),
          )
      const d = Math.min(t.length, t.d + dt * v)
      const candidate = { ...actor(t.kind, t.at(d), v), id: -3 - i, style: i === 0 ? 1 : undefined }
      if (
        clear(candidate) &&
        (current || (this.first ? dist(driver, candidate) > 4.8 : !seen(candidate)))
      ) {
        t.current = candidate
        t.d = d
      } else if (current) t.current = { ...current, v: 0 }
      if (t.current) occupied.push(t.current)
    }
    // The box exercise starts with a waiting taxi. Once released it keeps
    // driving until it has actually left all the views.
    const box = path.controls.find((c) => c.box && c.box.exit - c.s > 5)
    if (box?.box && !this.cleared) {
      if (progress > box.s - 95 && this.queueSince < 0) this.queueSince = time
      const origin = box.box.exit + 3.5
      const taxiAt = (offset: number) => {
        const pos = Math.min(path.length - 7, origin + offset)
        // Move out progressively around the trolley and parked vans.
        const onLane = path.laneAt(pos)
        let side = lane
        if (this.cart) side += 1.55 * clamp((15 - dist(onLane, this.cart)) / 10, 0, 1)
        for (const a of occupied) {
          if (a.kind !== 'van') continue
          const gap = dist(onLane, a)
          side = Math.max(side, lane + 2.25 * clamp((19 - gap) / 12, 0, 1))
        }
        return path.laneAt(pos, side)
      }
      const v =
        this.queueSince < 0 || time - this.queueSince < 18
          ? 0
          : this.queue
            ? approachSpeed(this.queue, Math.min(8, this.queue.v + 2 * dt), (m) =>
                taxiAt(this.queueOffset + m),
              )
            : 0
      const offset = Math.min(path.length - 7 - box.box.exit - 3.5, this.queueOffset + v * dt)
      const candidate = {
        ...actor('taxi', taxiAt(offset), offset > this.queueOffset ? v : 0),
        id: -1,
      }
      if (this.queue) reserved.delete(this.queue)
      if (this.queue && this.queueOffset > 45 && !seen(this.queue) && !seen(candidate)) {
        this.cleared = true
        this.queue = undefined
      } else if (clear(candidate) && (this.queue || this.first || !seen(candidate))) {
        this.queue = candidate
        this.queueOffset = offset
      } else if (this.queue) this.queue = { ...this.queue, v: 0 }
      if (this.queue) occupied.push(this.queue)
    }

    // On the return leg, part of the opposing stream follows the learner.
    const reverse = path.nearest(driver, driver.a + Math.PI)
    const following =
      Math.cos(reverse.seg.a - driver.a) < -0.8 && Math.abs(reverse.side - 2.16) < width / 2 + 1.05
    const leads = this.trips
      .filter((t) => t.current)
      .map((t) => ({ start: t.start, s: t.s, half: t.current!.l / 2, v: t.speed }))
    if (following)
      leads.push({
        start: reverse.seg.s,
        s: reverse.s,
        half: driverLength / 2,
        v: Math.max(0, speed),
      })
    for (const [id, trip] of this.trips.entries()) {
      const { kind, end, current } = trip
      const free = trip.cruise,
        half = shape[kind][1] / 2
      if (!current && time < trip.next) continue
      if (current) reserved.delete(current)
      let s = trip.s
      // Join Blue Pool to the matching Sing Woo traversal where both
      // centrelines coincide, beyond the smooth turn at 255 m.
      const join = trip.continuation && !trip.joined
      const start = trip.joined && trip.continuation ? trip.continuation.start : trip.start
      const limit = trip.exit ? start - 120 : start + half + 2
      const remaining = join ? Infinity : s - limit
      if (current && remaining < 12 && !seen(current)) {
        trip.hiddenSince ??= time
        if (time - trip.hiddenSince >= 0.6) {
          trip.joined = false
          trip.current = undefined
          trip.next = time + trip.interval
          trip.s = end - half - 2
          trip.speed = free
          continue
        }
      } else trip.hiddenSince = undefined
      if (!current && !this.first) {
        const entry = actor(kind, opposite(s))
        if (seen(entry) || !clear(entry)) continue
      }
      let space = Math.max(0, remaining)
      if (current)
        space = Math.min(
          space,
          available(current, (m) => {
            const at = Math.max(limit, s - m)
            if (join && trip.continuation && at < 255) return opposite(at + trip.continuation.offset)
            return trip.exit && at < start + 10 ? trip.exit(at) : opposite(at)
          }),
        )
      // Opposite traffic approaches from increasing chainage. The far
      // side of the junction is modelled ten metres past the route bar.
      for (const c of path.controls) {
        const gap = s - c.s - 10 - half
        if (c.kind === 'light' && gap >= 0 && gap < 34 && stopRequired(phase(c.signalKey ?? c.s, time)))
          space = Math.min(space, Math.max(0, gap - 0.8))
      }
      let braking = space
      for (const c of busy) {
        const d = s - c.s - 2.45 - half
        if (d >= -1) braking = Math.min(braking, d)
      }
      let target = Math.min(free, Math.sqrt(6 * Math.max(0, braking)))
      for (const lead of leads) {
        if (lead.s >= s || s - lead.s > 38 || (trip.exit && lead.start < trip.start)) continue
        const d = Math.max(0, s - lead.s - half - lead.half - 1.45)
        space = Math.min(space, d)
        target = Math.min(target, Math.sqrt(lead.v ** 2 + 6 * Math.max(0, d - trip.speed * 0.68)))
      }
      if (join && s < 319) {
        const approach = path.at(265, lane)
        const ahead = forward(approach, driver)
        const conflict = Math.abs(lateral(approach, driver)) < 4.8 && ahead > -24 && ahead < 12
        const hold = conflict && s >= 295
        const distance = Math.max(0, s - 295)
        if (hold) space = Math.min(space, distance)
        target = Math.min(target, Math.sqrt((hold ? 0 : 3.1 ** 2) + 5 * distance))
      }
      let v = native
        ? native.traffic(trip.speed, target, dt, space)
        : Math.min(
            trip.speed + clamp(target - trip.speed, -5 * dt, 2 * dt),
            dt > 0 ? space / dt : Infinity,
          )
      if (v < 1e-6) v = 0
      s -= v * dt
      const transfer = trip.continuation && join && s < 255 ? trip.continuation : undefined
      if (transfer) s += transfer.offset
      const pose = trip.exit && s < start + 10 ? trip.exit(s) : opposite(s)
      const proposal = { ...actor(kind, pose, v), id }
      if (clear(proposal) && (current || (this.first ? dist(proposal, driver) > 10 : !seen(proposal)))) {
        if (transfer) trip.joined = true
        trip.current = proposal
        trip.speed = v
        trip.s = s
      } else if (current) {
        trip.current = { ...current, v: 0 }
        trip.speed = 0
      }
      if (trip.current) occupied.push(trip.current)
    }
    // Walk the handcart back along the kerb, turning at each end.
    if (this.cart) reserved.delete(this.cart)
    const duration = 30 / 0.65,
      period = duration + 2
    const tick = this.cartTime + dt
    const returning = tick % (period * 2) >= period
    const leg = tick % period,
      walk = Math.min(duration, leg) * 0.65
    const cartS = returning ? 375 - walk : 345 + walk
    const p = path.laneAt(cartS, -path.widthAt(cartS, -1) + 0.5)
    p.a += Math.PI * ((returning ? 1 : 0) + Math.max(0, leg - duration) / 2)
    const cart = { ...actor('cart', p, leg < duration ? 0.65 : 0), id: -2 }
    if (clear(cart) && (this.cart || this.first || !seen(cart))) {
      this.cart = cart
      this.cartTime = tick
    } else if (this.cart) this.cart = { ...this.cart, v: 0 }
    if (this.cart) occupied.push(this.cart)
    for (const a of people) if (a.crossing === undefined && clear(a)) occupied.push(a)
    this.first = false
  }
}
