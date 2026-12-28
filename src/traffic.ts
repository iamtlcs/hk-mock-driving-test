import { type LaneChange, changeZone, laneCentre, laneShift, laneSignal, notice } from './trafficLanes'
import { trackAt, tramStops, tramRange } from './tram'
import type { NativePhysics } from './nativePhysics'
import {
  type Path,
  type TrafficLevel,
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
  kind:
    | 'tram'
    | 'taxi'
    | 'bus'
    | 'school'
    | 'coach'
    | 'green'
    | 'van'
    | 'walker'
    | 'cart'
    | 'car'
    | 'cone'
    | 'scooter'
  id?: number
  indicator?: -1 | 1
  parkedAt?: number
  bay?: string
  style?: number
  lift?: number
  crossing?: number
  w: number
  l: number
  v: number
}
const shape = {
  tram: [2, 8.8],
  taxi: [1.72, 4.5],
  van: [1.94, 5.2],
  bus: [2.45, 10.5],
  school: [2.02, 6.35],
  green: [2.02, 6.99],
  coach: [2.45, 10.1],
  walker: [0.56, 0.55],
  cart: [0.82, 1.75],
  scooter: [0.82, 1.96],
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
  entry?: { id: number; join: number; at: (s: number) => Pose }
  exit?: Exit
  style?: number
  continuation?: { offset: number }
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
  const links = path.roads.filter(
    (k) => k.link && path.links[k.leg].name === 'Caroline Hill Road' && !path.links[k.leg].role,
  )
  function sample(t: number) {
    if (t < fork) return path.at(t)
    let d = t - fork
    for (const k of links) {
      if (d <= k.len) return move(k, d)
      d -= k.len
    }
    return links.at(-1)!.end
  }
  const limit = start + returnAt - fork - 285
  const at = (s: number) => {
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
  return { turn: start + 10, limit, at }
}

// Continue along adjoining streets instead of stopping at the last
// two-way segment. Points are lane centres in the local iB1000 grid.
const leightonEast = [
  [177.5, 1396.2],
  [179.2, 1402.7],
  [204.3, 1428.9],
  [209.5, 1436.6],
  [213.8, 1452.4],
  [213.7, 1463.1],
  [214.3, 1489.7],
  [215.1, 1523.1],
  [215.5, 1538],
]
type Exit = {
  turn: number
  limit: number
  at: (s: number) => Pose
  crossing?: Path['crossings'][number]
}
function departures(path: Path) {
  function branch(turn: number, points: number[][]): Exit {
    const p = path.laneAt(turn, 2.16),
      q = move(p, -4)
    const line = roadPath([[p.x, p.z], [q.x, q.z], ...points])
    return { turn, limit: turn - line.length, at: (s) => line.at(turn - s) }
  }
  if (!path.van) {
    // Route 30 outbound from Holly joins Sing Woo from Hawthorn,
    // then turns left into Village Road, before King Kwong Street.
    const village = branch(1294, [
      [255.3, 394.1],
      [252.5, 396.3],
      [248.5, 396.6],
      [83, 333.3],
      [56, 325.7],
    ])
    const kingKwong = branch(1173, [
      [175, 485.8],
      [170.6, 487],
      [166.5, 486.7],
      [150, 480.8],
      [41, 439],
      [19, 430.8],
      [16, 430.7],
      [12, 435],
      [2, 450],
      [-12, 469],
      [-47, 506],
    ])
    return (t: Trip) => (t.kind === 'green' ? village : kingKwong)
  }
  const leighton = branch(546, [
    [108, 1372.5],
    [126, 1363.9],
    [132, 1363.2],
    [139, 1365.1],
    [151, 1371],
    ...leightonEast,
  ])
  // Downhill Broadwood traffic rounds the southern tip of the refuge,
  // between the waiting area at the crossing and the inside kerb.
  const wong = branch(1237, [
    [-21.38, 1008.43],
    [-25.29, 1010.46],
    [-27.27, 1010.51],
    [-30.59, 1009.23],
    [-33.67, 1006.58],
    [-34.63, 1003.04],
    [-34.6, 1002],
    [-18, 965],
    [-7, 944],
    [26, 867],
    [71, 764],
  ])
  wong.crossing = path.crossings.find((c) => c.id === 280010466)!
  // From Link Road take the left fork up Broadwood. Keep the taxi on
  // the east side of the splitter and follow the surveyed side street.
  const upper = branch(1407, [
    [112.7, 1091],
    [113.1, 1086],
    ...path.roads
      .filter((k) => k.link && path.links[k.leg].name === 'Broadwood Road')
      .slice(1)
      .map((k) => {
        const p = move(k, 0, -1.65)
        return [p.x, p.z]
      }),
  ])
  const caroline = carolineExit(path, path.legs.find((l) => l.name === 'Caroline Hill Road')!.s)
  return (t: Trip) => (t.entry ? upper : t.start < 400 ? caroline : t.start < 800 ? leighton : wong)
}

// Only filter where the model has a continuous strip clear of the kerb,
// tram tracks and opposing lanes. Offsets are from the road centreline.
type Pass = { start: number; end: number; side: number; returnRun?: number }
const carGaps: Pass[] = [
  // The first Sing Woo queue shares the return leg of the traffic loop.
  { start: 1548, end: 1634, side: -0.03, returnRun: 15 },
  { start: 763, end: 856, side: 0.55 },
  { start: 1020, end: 1157, side: 0.55 },
  { start: 1174, end: 1286, side: -4.32 },
]
const vanGaps: Pass[] = [
  { start: 440, end: 501, side: 1.6 },
  { start: 535, end: 634, side: 0.12 },
  { start: 733, end: 848, side: 1.08 },
  { start: 887, end: 1150, side: -4.32 },
]
function passWeight(pass: Pass, s: number) {
  const t = clamp(Math.min((s - pass.start) / 21, (pass.end - s) / (pass.returnRun ?? 21)), 0, 1)
  return t * t * (3 - 2 * t)
}

// Circulate through the one-way approaches as well as the two-way streets.
// Each itinerary revisits the same junction. Switch to the earlier traversal
// there so the stream can continue without spawning anywhere in camera view.
function alongRoute(path: Path, level: TrafficLevel, seed: number) {
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const start = path.van ? 425 : 250
  const length = path.van
    ? 1591 - start
    : path.controls.find((c) => c.kind === 'light' && c.s > 1600)!.s -
      path.controls.find((c) => c.kind === 'light')!.s
  const station = (s: number) => (s >= start + length ? s - length : s)
  // Weekday southbound Sing Woo peak is about one vehicle per five
  // seconds. Allow for time queued at signals over a lap (docs/reference.md).
  const headway = level === 'high' ? (path.van ? 5.4 : 4.9) : level === 'medium' ? 9 : 20
  const meanSpeed = 5 // m/s including the time spent waiting
  const count = Math.round(length / (headway * meanSpeed))
  const riderSlot = (seed >>> 0) % 5
  const slots = Array.from({ length: count }, (_, i) => ({
    s: start + 24 + ((i + 0.2 + random() * 0.6) * (length - 48)) / count,
    kind: random() < 0.42 ? ('taxi' as const) : ('car' as const),
    style: random() < 0.5 ? 1 : 0,
    cruise: 8.2 + random() * 1.7,
    pass: undefined as Pass | undefined,
    change: undefined as LaneChange | undefined,
    considered: false,
    zone: changeZone(path.van, !!(seed & 0x80000000)),
    indicates: (seed >>> 0) % 100 < 85,
    lookAhead: 36 + ((i * 13 + (seed >>> 0)) % 15),
    current: undefined as Actor | undefined,
  }))
  // In heavy traffic add one more rider per ten vehicles, two slots
  // behind a regular rider. Keep the same total volume and seeded spacing.
  const mixed = slots.map((t, i) =>
    i % 5 === riderSlot || (level === 'high' && i % 10 === (riderSlot + 8) % 10)
      ? { ...t, kind: 'scooter' as const, cruise: t.cruise + 1.1 }
      : t,
  )
  // Link Road through traffic stays under the straight arrow. Join the
  // earlier traversal in the left lane, clear of the right-turn pocket.
  const throughStart = 1554
  const throughEnd = 440
  const point = ({ x, z }: Pose) => [x, z]
  const through = path.van
    ? roadPath([
        point(path.laneAt(throughStart)),
        [140.95, 1254],
        [141, 1271.13],
        [141, 1280],
        [140.68, 1287.6],
        point(path.laneAt(throughEnd)),
      ])
    : undefined
  const throughLane = (pos: number) => {
    if (!through || (pos < throughStart && pos >= throughEnd)) return
    const s = pos < throughEnd ? pos + length : pos
    return through.at(((s - throughStart) * through.length) / (throughEnd + length - throughStart))
  }
  // The last few metres of Link Road are already on the approach to
  // Leighton parking. Measure from the same origin on both sides of the wrap.
  const parkingStation = (s: number) => (through && s >= throughStart ? s - length : s)
  return { start, length, slots: mixed, station, throughLane, parkingStation, random }
}
function schedules(path: Path, seed: number, level: TrafficLevel) {
  // Each drive samples once. Pausing or drawing more frames never changes a trip.
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296

  const spacing = level === 'low' ? 205 : level === 'high' ? 66 : 115
  const delay = level === 'low' ? 1.8 : level === 'high' ? 0.6 : 1
  const runs: { start: number; end: number; carsOnly: boolean }[] = []
  for (const k of path.segs) {
    if (k.oneWay || path.repeated.has(k)) continue
    const last = runs.at(-1)
    if (last && last.end === k.s) last.end += k.len
    else runs.push({ start: k.s, end: k.s + k.len, carsOnly: path.carsOnly.has(k) })
  }
  const trips: Trip[] = []
  for (const { start, end } of path.busRuns) {
    const add = (kind: Trip['kind'], fraction: number, base: number, wait: number, entry = end) => {
      const cruise = base * (0.9 + 0.2 * random())
      trips.push({
        start,
        end: entry,
        kind,
        s: start + (end - start) * (fraction + 0.09 * (random() - 0.5)),
        speed: cruise,
        cruise,
        interval: kind === 'green' ? wait + 120 * random() : wait * (0.8 + 0.4 * random()),
        next: 0,
      })
    }
    add('bus', 0.7, 5.1, 23)
    // Fictional school trips share the wide two-way Sing Woo corridor.
    // Do not take coaches around Blue Pool's hairpin or onto Stadium Path.
    if (!path.van && path.legs.findLast((l) => l.s <= start)?.name === 'Sing Woo Road') {
      add('school', 0.245, 6.1, 42)
      add('coach', 0.45, 5.35, 65)
      // Only the stretch from Hawthorn to Village Road is shared with
      // the oncoming 30. Do not respawn it at the Holly Road junction.
      add('green', 0.607, 6.25, 360, 1495)
    }
  }
  for (const { start, end, carsOnly } of runs) {
    // The centre approaches end at a turning head with no through exit.
    if (end - start < 65 || start === 0) continue
    // After the Blue Pool hairpin the two Sing Woo traversals coincide.
    // Use the road's shared end point, independent of the bus service.
    const shared =
      !path.van && start > 250 && start < 270
        ? runs.find((r) => r.start > end && dist(path.at(r.end), path.at(start)) < 0.05)
        : undefined
    const continuation = shared ? { offset: shared.end - start } : undefined
    const count = Math.ceil((end - start) / spacing)
    for (let i = 0; i < count; i++) {
      const s = end - ((i + 0.12 + random() * 0.65) * (end - start)) / count
      const cruise = 7.1 + random() * 2.35
      trips.push({
        start,
        end,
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
  // The Caroline Hill taxi shares the downhill Link Road lane and its
  // traffic lights before taking the other arm of the Broadwood fork.
  if (path.van) {
    const south = path.links.find((l) => l.role === 'caroline-south')!
    const join = 1555
    const p = path.laneAt(join, 2.16)
    const line = roadPath([
      [137.5, 1349.8],
      ...south.points.slice(3, -1),
      [153.1, 1268.1],
      [151.8, 1265.1],
      [147.2, 1260.2],
      [145.3, 1253],
      [p.x, p.z],
    ])
    const end = join + line.length
    trips.push({
      kind: 'taxi',
      start: 1407,
      end,
      s: end,
      speed: 0,
      cruise: 6,
      interval: 4,
      next: 0,
      entry: { id: -4, join, at: (s) => line.at(end - s) },
    })
  }
  const exitFor = departures(path)
  for (const trip of trips) {
    trip.exit = exitFor(trip)
    if (trip.kind === 'car') trip.style = random() < 0.5 ? 1 : 0
    if (trip.kind !== 'green') trip.interval *= delay
  }
  return trips
}

// Short trips through the two arms outside the itinerary. Interpolate the
// vehicle heading over its wheelbase so turns do not snap at waypoints.
function roadPath(points: number[][]) {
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
  return { length, at }
}
function junctionTrip(kind: 'car' | 'taxi', points: number[][], key?: number) {
  return { kind, key, ...roadPath(points), d: 0, current: undefined as Actor | undefined }
}
function forkTraffic(path: Path) {
  if (!path.van) return []
  const key = path.physicalControls.find((c) => c.line?.id === 980354)!.signalKey!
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
        ...leightonEast,
      ],
      key,
    ),
  ]
}

function conflicts(a: Actor, b: Actor) {
  return Math.abs(a.x - b.x) < 12 && Math.abs(a.z - b.z) < 12 && clearance(a, a.w, a.l, b) < 0.08
}

export class Fleet {
  constructor(
    private seed = 0,
    private level: TrafficLevel = 'medium',
  ) {}
  private trams: { s: number; dwell: number; current?: Actor }[] = []
  private trips: Trip[] = []
  private fork: ReturnType<typeof forkTraffic> = []
  private flow?: ReturnType<typeof alongRoute>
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
    native?: Pick<NativePhysics, 'traffic'>,
  ) {
    if (this.first) {
      const [start, end] = tramRange(path.van)
      const count = this.level === 'low' ? 1 : this.level === 'high' ? 3 : 2
      this.trams = Array.from({ length: count }, (_, i) => ({
        s: start + ((end - start) * (i + 0.15 + ((this.seed >>> 0) % 1000) / 2000)) / count,
        dwell: 0,
      }))
      this.trips = schedules(path, this.seed, this.level)
      this.fork = forkTraffic(path)
      this.flow = alongRoute(path, this.level, this.seed ^ 0xa58285c3)
    }
    const flow = this.flow!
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
    // Reserve existing bodies first. Move into clear space, or wait at
    // the old position. Never solve a conflict by hiding a moving car.
    const reserved = new Set<Actor>()
    for (const trip of this.trips) if (trip.current) reserved.add(trip.current)
    for (const t of this.fork) if (t.current) reserved.add(t.current)
    for (const t of flow.slots) if (t.current) reserved.add(t.current)
    if (this.queue) reserved.add(this.queue)
    if (this.cart) reserved.add(this.cart)
    // A mid-block pedestrian reserves the full width until reaching
    // the other pavement. Apply this to every approach, including the
    // released box taxi and vehicles following branch itineraries.
    const unmarked = people
      .filter((a) => a.v > 0 && a.crossing !== undefined && a.crossing < 0)
      .map((a) => path.at(-a.crossing!))
    // Use physical bodies even on shared roads, exits and junction arms
    // where the learner and the NPC have unrelated route distances.
    const driverGap = (a: Actor) => clearance(driver, width, driverLength, a)
    // Check the swept lane around bends and through lateral manoeuvres.
    // A centre-line obstruction may miss the current heading by a few cm.
    type Ahead = (metres: number) => Pose
    const available = (a: Actor, aheadAt: Ahead, creeping = false) => {
      let room = Infinity
      if (dist(a, driver) < 30) {
        const gap = driverGap(a)
        const step = creeping ? 0.25 : 1
        for (let metres = step; metres <= 20; metres += step) {
          const future = { ...a, ...aheadAt(metres) }
          const separation = driverGap(future)
          if (
            separation < (creeping ? 0.45 : a.kind === 'scooter' ? 0.52 : 0.8) &&
            (separation < gap || forward(a, driver) > 0)
          ) {
            room = gap - 1.5
            break
          }
        }
      }
      const nose = move(a, a.l / 2)
      for (const site of unmarked) {
        if (dist(nose, site) > 42 || Math.abs(lateral(site, nose)) > 9) continue
        const alignment = Math.cos(a.a - site.a)
        if (Math.abs(alignment) < 0.65) continue
        const ahead = -forward(site, nose) / alignment
        if (ahead >= 0) room = Math.min(room, ahead - 2.45)
      }
      // Only a stop bar facing this approach controls it. Allow vehicles
      // already through the bar to finish clearing the junction.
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
    for (const tram of this.trams) if (tram.current) reserved.add(tram.current)
    const crossings = people.filter((a) => a.crossing !== undefined)
    for (const a of crossings) if (clear(a)) occupied.push(a)
    const busy = path.crossings.filter((c) => crossings.some((a) => a.crossing === c.id && a.v > 0))

    const stops = busy.map((c) => c.s)
    for (const a of crossings) if (a.crossing! < 0 && a.v > 0) stops.push(-a.crossing!)

    // Tram progress is a single distance along the track. Even a blocked
    // tram must queue here rather than taking the car passing path.
    const [trackStart, trackEnd] = tramRange(path.van)
    for (const [index, t] of this.trams.entries()) {
      const current = t.current
      if (current) reserved.delete(current)
      if (current && t.s >= trackEnd - 5 && !seen(current)) {
        t.current = undefined
        t.s = trackStart + 5
        t.dwell = 0
        continue
      }
      const body = current ?? actor('tram', trackAt(t.s))
      if (!current && (!clear(body) || (this.first ? dist(body, driver) < 14 : seen(body)))) continue
      const ahead = (m: number) => trackAt(t.s + m)
      const stop = tramStops.find((s) => s > t.s + 0.001) ?? Infinity
      let room = Math.min(stop - t.s, trackEnd - 5 - t.s, available(body, ahead))
      // The tracks converge with the westbound lane at Wong Nai Chung
      // Road. Establish a queue before the lanes narrow, so two vehicles
      // cannot arrive abreast and each wait for the other to move.
      if (path.van && t.s >= 320 && t.s < 375) {
        const station = path.nearest(body).s
        for (const car of flow.slots) {
          if (car.current && car.s > station && car.s < 895)
            room = Math.min(room, Math.max(0, car.s - station - (body.l + car.current.l) / 2 - 1.5))
        }
      }
      // Project the tram body through curves. Test the existing traffic
      // reservations before cars take their next step.
      for (const b of [...reserved, ...occupied]) {
        if (dist(body, b) > 36) continue
        const gap = clearance(body, body.w, body.l, b)
        for (let m = 1; m <= Math.min(24, room + 2); m++) {
          const future = clearance(ahead(m), body.w, body.l, b)
          if (future < 0.4 && future < gap) {
            room = Math.min(room, Math.max(0, m - 2))
            break
          }
        }
      }
      const bend = Math.cos(ahead(12).a - body.a) < 0.94
      const v =
        t.dwell > time
          ? 0
          : Math.min(
              bend ? 4 : 6.4,
              (current?.v ?? 0) + dt * 1.05,
              Math.sqrt(3 * Math.max(0, room)),
              dt > 0 ? room / dt : 0,
            )
      const next = t.s + Math.max(0, v) * dt
      const arrived = next >= stop - 0.001
      const proposal = {
        ...actor('tram', trackAt(arrived ? stop : next), arrived ? 0 : v),
        id: -1000 - index,
      }
      if (clear(proposal)) {
        t.current = proposal
        t.s = arrived ? stop : next
        if (arrived) t.dwell = time + (stop === tramStops.at(-1) ? 20 : 7)
      } else if (current) t.current = { ...current, v: 0 }
      if (t.current) occupied.push(t.current)
    }

    for (const [i, t] of this.fork.entries()) {
      const current = t.current
      if (current) reserved.delete(current)
      if (current && t.d > 90 && !seen(current)) {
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
    // Ease out and back over several car lengths. Turn the body along
    // the actual passing path instead of sliding sideways while parallel
    // to the kerb. The box taxi and local traffic share the same line.
    const parked = occupied.flatMap((a) => {
      if (a.parkedAt === undefined) return []
      const centre = a.parkedAt
      // On the wide Leighton approach use the neighbouring lane rather
      // than following the edge of a parked car along the divider.
      const minimum = lateral(path.laneAt(centre, 0), a) + a.w / 2 + 1.45
      const outside = path.van && centre >= 566 && centre <= 603 ? Math.max(0.1, minimum) : minimum
      // On narrow Blue Pool passes, allow space for the overhang of a
      // turning taxi. Use the spare width on the opposite side of the road.
      const extra = !path.van && centre > 395 && centre < 930 ? clamp(outside + 0.38, 0, 0.6) : 0
      return [{ centre, outside, extra }]
    })
    const lanePose = (pos: number, side: number, change?: LaneChange, circulating = false) => {
      const opposing = side > 0
      const station = circulating ? flow.parkingStation(pos) : pos
      const surveyed = laneCentre(path.van, pos, opposing)
      if (
        surveyed === undefined &&
        !change &&
        !parked.some(({ centre, extra }) => (!opposing || extra > 0) && Math.abs(centre - station) < 29)
      )
        return (circulating ? flow.throughLane(pos) : undefined) ?? path.laneAt(pos, side)
      const sample = (s: number) => {
        const base = (s === pos ? surveyed : laneCentre(path.van, s, opposing)) ?? side
        let offset = base + (change ? laneShift(change, s) : 0)
        for (const { centre, outside, extra } of parked) {
          // Parked cars are at least 42 m apart. Add the small overlapping
          // tails so a second pass never snaps back to the lane centre.
          const u = clamp((29 - Math.abs(station + (s - pos) - centre)) / 22, 0, 1)
          const shift = opposing ? extra : Math.max(0, outside - base)
          offset += shift * u * u * (3 - 2 * u)
        }
        if (opposing && offset > base)
          offset = Math.min(offset, Math.max(base, path.widthAt(s, 1) - 1.1))
        // Keep the parking manoeuvre continuous through the junction.
        const connector = circulating && flow.throughLane(s)
        return connector ? move(connector, 0, offset - base) : path.laneAt(s, offset)
      }
      // While changing lanes, align the car over its wheelbase. A short
      // survey bend between the axles must not snap the whole body around.
      const reach = change ? 1.35 : 0.5
      const p = sample(pos),
        before = sample(pos - reach),
        after = sample(pos + reach)
      return { ...p, a: Math.atan2(after.x - before.x, after.z - before.z) }
    }
    const opposite = (s: number) => {
      const p = lanePose(s, 2.16)
      return { ...p, a: p.a + Math.PI }
    }
    // The box exercise starts with a waiting taxi. Once released it keeps
    // driving until it has actually left all the views.
    const box = path.controls.find((c) => c.box && c.box.exit - c.s > 5)
    // On a return-leg retry the outbound exercise is already behind us.
    // Recreating its stationary taxi would block the Link Road right turn.
    if (this.first && path.van && box?.box && progress > box.box.exit) this.cleared = true
    if (box?.box && !this.cleared) {
      if (
        this.queueSince < 0 &&
        (progress > box.s - 95 ||
          (time >= 15 && flow.slots.some((t) => t.current && t.s > flow.start + flow.length - 20)))
      )
        this.queueSince = time
      const origin = box.box.exit + 3.5
      const taxiAt = (offset: number) => {
        const pos = Math.min(path.length - 7, origin + offset)
        // Move out progressively around the trolley and parked vans.
        const onLane = path.laneAt(pos)
        let side = path.van ? -1.92 : lane
        if (this.cart) side += 1.55 * clamp((15 - dist(onLane, this.cart)) / 10, 0, 1)
        return lanePose(pos, side)
      }
      const v =
        this.queueSince < 0 || time - this.queueSince < 18
          ? 0
          : this.queue
            ? approachSpeed(this.queue, Math.min(9.2, this.queue.v + 2 * dt), (m) =>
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

    // Measure gaps along the lane so that the queue follows curves.
    const at = (s: number, change?: LaneChange) => {
      const pos = flow.station(s)
      let side = path.van ? -1.92 : lane
      if (pos > 310 && pos < 395)
        side += 1.55 * clamp((15 - dist(path.laneAt(pos), this.cart ?? path.laneAt(345))) / 10, 0, 1)
      return lanePose(pos, side, change, true)
    }
    type Slot = (typeof flow.slots)[number]
    // Roll once on each visit, not every frame. Keep the decision and
    // the lane reservation for the entire move, including the return.
    const planChange = (t: Slot): LaneChange | undefined => {
      const { zone, current } = t
      if (t.s < zone.start - notice) t.considered = false
      if (!current || t.considered || t.s < zone.start - notice || t.s >= zone.start) return
      t.considered = true
      if (flow.random() > 0.48 || current.v < 3) return
      const change = {
        start: t.s + notice + flow.random() * 5,
        end: zone.end - flow.random() * (path.van ? 35 : 6),
        shift: zone.shift,
        signalOut: flow.random() < 0.85,
        signalBack: flow.random() < 0.85,
      }
      if (
        path.van &&
        flow.random() < 0.5 &&
        !parked.some(({ centre }) => centre > change.start - 24 && centre < change.end + 24)
      )
        change.shift = -zone.shift
      // Check the target corridor ahead and behind, including faster
      // riders and the learner. Cars keep their queue order for re-entry.
      const p = path.laneAt(t.s, 0)
      const blocked = (a: Pose, v: number, length: number, width: number) => {
        if (dist(a, p) > 60) return false
        const d = forward(p, a)
        const closing = d < 0 ? v - current.v : current.v - v
        if (Math.abs(d) > 10 + length / 2 + Math.max(0, closing) * 3) return false
        const s = t.s + d
        const target = path.laneAt(s, (laneCentre(path.van, s, false) ?? lane) + change.shift)
        return Math.abs(lateral(target, a)) < width / 2 + 1.55
      }
      if (blocked(driver, speed, driverLength, width)) return
      for (const b of flow.slots) {
        if (!b.current || b === t) continue
        if (b.s > t.s && b.s - t.s < 12 + Math.max(0, current.v - b.current.v) * 3) return
        if (Math.abs(b.s - t.s) < 24 && (b.change || b.pass)) return
      }
      for (const other of [...reserved, ...occupied])
        if (other.kind !== 'walker' && blocked(other, other.v, other.l, other.w)) return
      return change
    }
    const planPass = (t: Slot): Pass | undefined => {
      const section = (path.van ? vanGaps : carGaps).find((g) => t.s >= g.start && t.s < g.end - 45)
      if (!section) return
      let end = section.end
      // Rejoin before a parked car, with room for the traffic swinging out.
      if (section.side < 0)
        for (const { centre } of parked) {
          if (centre < t.s - 24 || centre > end + 12) continue
          end = Math.min(end, centre - 12)
        }
      if (end - t.s < 45) return
      const p = at(t.s)
      const look = Math.min(end - t.s - 18, t.lookAhead)
      const ahead = forward(p, driver)
      const learner =
        ahead > 9 &&
        ahead < look &&
        speed < t.cruise &&
        Math.abs(lateral(p, driver)) < 3.5 &&
        Math.cos(p.a - driver.a) > 0.85
      const queue = flow.slots.some(
        (b) =>
          b.current &&
          b.kind !== 'scooter' &&
          b.s > t.s + 9 &&
          b.s < t.s + look &&
          b.current.v < t.cruise,
      )
      if (!learner && !queue) return
      // Don't pull out towards a learner who is already in the gap.
      if (
        ahead > -6 &&
        ahead < look + 8 &&
        Math.abs(lateral(path.laneAt(t.s + ahead, section.side), driver)) < 2
      )
        return
      return { ...section, start: t.s, end }
    }
    const riderAt = (pass: Pass, s: number) => {
      if (s <= pass.start || s >= pass.end) return at(s)
      const sample = (u: number) => {
        const side = lateral(path.laneAt(u, 0), at(u))
        return path.laneAt(u, side + (pass.side - side) * passWeight(pass, u))
      }
      const before = sample(s - 0.5),
        after = sample(s + 0.5)
      return { ...sample(s), a: Math.atan2(after.x - before.x, after.z - before.z) }
    }
    const mergingTrams = this.trams.flatMap(({ current, s }) =>
      path.van && current && s >= 320 && s < 375
        ? [{ station: path.nearest(current).s, tram: current }]
        : [],
    )
    // A scooter can change the queue order. Find the nearest leader in
    // actual route distance, including the wrap at the end of the loop.
    for (const [index, t] of flow.slots.entries()) {
      const current = t.current
      if (current) reserved.delete(current)
      else if (!this.first) continue
      const rider = t.kind === 'scooter'
      if (t.pass && (t.s < t.pass.start || t.s >= t.pass.end)) t.pass = undefined
      if (rider && !t.pass) t.pass = planPass(t)
      if (t.change && t.s >= t.change.end) t.change = undefined
      if (!rider && !t.change) t.change = planChange(t)
      const pass = t.pass
      const travel = pass ? (s: number) => riderAt(pass, s) : (s: number) => at(s, t.change)
      const body = current ?? actor(t.kind, travel(t.s))
      if (!current && dist(body, driver) < 14) continue
      const front = t.s + body.l / 2
      let room = available(body, (m) => travel(t.s + m))
      if (t.s >= 840 && t.s < 895) {
        for (const { station, tram } of mergingTrams)
          if (station >= t.s) room = Math.min(room, station - front - tram.l / 2 - 1.5)
      }
      for (const { current: tram } of this.trams) {
        if (!tram || dist(body, tram) > 36) continue
        const gap = clearance(body, body.w, body.l, tram)
        for (let m = 1; m <= Math.min(24, room + 2); m++) {
          // A rider already beside the tram must be able to pull clear.
          if (clearance(travel(t.s + m), body.w, body.l, tram) < Math.min(0.25, gap)) {
            room = Math.min(room, Math.max(0, m - 2))
            break
          }
        }
      }
      let gapToLead = Infinity,
        brakingDistance = 0
      let nearest = Infinity
      for (const b of flow.slots) {
        if (b === t || !b.current) continue
        const gap = (b.s - t.s + flow.length) % flow.length
        if (gap > 40 || gap >= nearest) continue
        // Ignore a leader only if the paths are separated at the
        // overlap. Both vehicles still reserve their physical footprint.
        const passing = t.pass ?? b.pass
        if (
          passing &&
          rider !== (b.kind === 'scooter') &&
          // Leave room to clear the whole car before the paths converge.
          // Otherwise a rider can get wedged alongside a stopped taxi.
          b.s + 5 < passing.end &&
          dist(at(b.s + 5, t.change ?? b.change), riderAt(passing, b.s + 5)) > 2.04 &&
          dist(at(b.s, t.change ?? b.change), riderAt(passing, b.s)) > 2.04 &&
          dist(
            at(Math.max(t.s, b.s - 3), t.change ?? b.change),
            riderAt(passing, Math.max(t.s, b.s - 3)),
          ) > 1.75
        )
          continue
        nearest = gap
        const space =
          !path.van && gap < 30 && ((t.s >= 245 && t.s < 295) || (t.s >= 950 && t.s < 1017))
            ? dist(body, b.current)
            : gap
        gapToLead = space - (body.l + b.current.l) / 2 - 1.8
        brakingDistance = b.current.v ** 2 / 6
      }
      if (this.queue && box?.box) {
        const gap = (box.box.exit + 3.5 + this.queueOffset - t.s + flow.length) % flow.length
        if (gap < 30) room = Math.min(room, gap - (body.l + this.queue.l) / 2 - 1.8)
      }
      for (const stop of stops) {
        if (stop < flow.start || stop > flow.start + flow.length) continue
        const gap = (stop - front + flow.length) % flow.length
        if (gap < 40) room = Math.min(room, gap - 2.45)
      }
      for (const c of path.controls) {
        if (c.s < flow.start || c.s > flow.start + flow.length) continue
        const gap = (c.s - front + flow.length) % flow.length
        if (gap > 40) continue
        if (c.kind === 'light' && stopRequired(phase(c.signalKey ?? c.s, time)))
          room = Math.min(room, gap - 0.85)
        if (c.box && Math.min(room, gapToLead + brakingDistance) < gap + c.box.exit - c.s + body.l + 1)
          room = Math.min(room, gap - 1)
      }
      room = Math.min(room, gapToLead)
      // Leave the Hawthorn Road mouth open when the Sing Woo queue
      // backs up, including room for a vehicle turning out of Hawthorn.
      if (
        !path.van &&
        front >= 1498 &&
        front <= 1530 &&
        (front + room < 1556 || (progress >= 140 && progress < 159 && body.v < 4))
      )
        room = Math.min(room, 1530 - front)
      room = Math.max(0, room)
      // The 30 surveyed metres around the Blue Pool hairpin compress
      // to about 12 m on the rounded inside lane.
      const bend = !path.van && front > 251 && front < 265
      // Brake progressively before the crossing and hold through the exit.
      const turnLimit =
        !path.van && front < 1017 ? Math.sqrt(3.4 ** 2 + 4 * Math.max(0, 945 - front)) : Infinity
      const velocity = Math.min(
        bend ? 3.4 : t.cruise + (pass ? passWeight(pass, t.s) * 1.65 : 0),
        turnLimit,
        // The parked-car chicane and the tight outer arc on Sing Woo
        // are considerably longer than their centreline distances.
        parked.some(({ centre }) => Math.abs(centre - t.s) < 31) ? 8.2 : Infinity,
        pass && !path.van && t.s > 1170 ? 9.1 : Infinity,
        Math.sqrt(5 * room),
        (current?.v ?? t.cruise) + dt * (rider ? 3.1 : 2.25),
        dt > 0 ? room / dt : Infinity,
      )
      const next = flow.station(t.s + dt * velocity)
      const proposal = { ...actor(t.kind, travel(next), velocity), id: -5 - index, style: t.style }
      if (!rider) {
        if (t.change) {
          const lamp = laneSignal(t.change, next)
          if (lamp) proposal.indicator = lamp
        } else if (t.indicates) {
          for (const { centre, outside } of parked) {
            const d = flow.parkingStation(next) - centre
            if (Math.abs(d) > 39 || outside - (laneCentre(path.van, centre, false) ?? lane) < 1.3)
              continue
            if (d < -7) proposal.indicator = 1
            else if (d >= 0 && d < 29) proposal.indicator = -1
          }
        }
      }
      if (clear(proposal)) {
        t.s = next
        t.current = proposal
      } else if (current) t.current = { ...current, v: 0 }
      if (t.current) occupied.push(t.current)
    }

    // On the return leg, part of the opposing stream follows the learner.
    const reverse = path.nearest(driver, driver.a + Math.PI)
    const following =
      Math.cos(reverse.seg.a - driver.a) < -0.8 && Math.abs(reverse.side - 2.16) < width / 2 + 1.05
    // Shared approaches use route distance. Once a vehicle turns onto
    // a branch, its distance only compares with traffic on that branch.
    const branchOf = (t: Trip) =>
      (t.joined || !t.continuation) && t.exit && t.s < t.exit.turn ? t.exit : undefined
    const leads = this.trips
      .filter((t) => t.current)
      .map((t) => ({ branch: branchOf(t), s: t.s, half: t.current!.l / 2, v: t.speed }))
    if (following)
      leads.push({
        branch: undefined,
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
      const exit = trip.exit!
      const limit = join ? -Infinity : exit.limit
      const leaving = branchOf(trip)
      const position = (at: number) =>
        trip.entry && at > trip.entry.join
          ? trip.entry.at(at)
          : !join && at < exit.turn
            ? exit.at(at)
            : opposite(at)
      const remaining = join ? Infinity : s - limit
      if (current && leaving && s < exit.turn - 36 && !seen(current)) {
        trip.hiddenSince ??= time
        if (time - trip.hiddenSince >= 0.6) {
          trip.joined = false
          trip.current = undefined
          trip.next = time + trip.interval
          // Re-enter before the shared hairpin. A long bus spawned on the
          // bend can sweep across a car already turning beside it.
          trip.s = Math.min(end - half - 2, path.van ? Infinity : 1630)
          trip.speed = free
          continue
        }
      } else trip.hiddenSince = undefined
      if (!current && !this.first) {
        const entry = actor(kind, position(s))
        if (seen(entry) || !clear(entry)) continue
        // Wait for room to accelerate into the stream. Never insert a
        // full-speed vehicle immediately against the back of a queue.
        if (
          leads.some((lead) => !lead.branch && lead.s < s && s - lead.s < half + lead.half + free * 1.6)
        )
          continue
      }
      // A learner may stop partway out around a parked vehicle. On the
      // opposing approach, creep past only if the entire swept path clears
      // the stationary vehicle. Keep the usual margin once it moves.
      const creeping =
        current &&
        !path.van &&
        progress > 370 &&
        progress < 955 &&
        Math.abs(speed) < 0.05 &&
        Math.cos(current.a - driver.a) < -0.85 &&
        dist(current, driver) < 16 &&
        parked.some(({ centre }) => Math.abs(centre - progress) < 24)
      let space = Math.max(0, remaining)
      if (current)
        space = Math.min(
          space,
          available(
            current,
            (m) => {
              const at = Math.max(limit, s - m)
              if (join && trip.continuation && at < 255) return opposite(at + trip.continuation.offset)
              return position(at)
            },
            creeping,
          ),
        )
      // Opposite traffic approaches from increasing chainage. The far
      // side of the junction is modelled ten metres past the route bar.
      if (!leaving)
        for (const c of path.controls) {
          const gap = s - c.s - 10 - half
          if (
            c.kind === 'light' &&
            gap >= 0 &&
            gap < 34 &&
            stopRequired(phase(c.signalKey ?? c.s, time))
          )
            space = Math.min(space, Math.max(0, gap - 0.8))
        }
      // The downhill stop line is already on the departure curve. Hold
      // before the refuge until the crossing, track and exit are clear.
      if (exit.crossing && s >= 1225 && s < 1260) {
        const gap = s - half - 1225
        if (
          gap >= 0 &&
          (stopRequired(phase(exit.crossing.stop, time)) ||
            busy.includes(exit.crossing) ||
            this.trams.some((t) => t.current && t.s > tramStops[1] - 40 && t.s < tramStops[1] + 32) ||
            leads.some((b) => b.branch === exit && b.s < s && b.s > (b.v > 2 ? 1215 : 1200)))
        )
          space = Math.min(space, Math.max(0, gap - 0.85))
      }
      let braking = space
      if (!leaving)
        for (const stop of stops) {
          const d = s - stop - 2.45 - half
          if (d >= -1) braking = Math.min(braking, d)
        }
      let target = Math.min(creeping ? 1.6 : free, Math.sqrt(6 * Math.max(0, braking)))
      if (trip.entry && s < exit.turn + 12 && s > exit.turn - 25) target = Math.min(target, 4.2)
      if (exit.crossing && s > 1200)
        target = Math.min(target, Math.sqrt(3.6 ** 2 + 4 * Math.max(0, s - 1228)))
      for (const lead of leads) {
        if (
          lead.s >= s ||
          s - lead.s > 38 ||
          (lead.branch && lead.branch !== exit) ||
          (leaving && !lead.branch)
        )
          continue
        const d = Math.max(0, s - lead.s - half - lead.half - 1.45)
        space = Math.min(space, d)
        target = Math.min(target, Math.sqrt(lead.v ** 2 + 6 * Math.max(0, d - trip.speed * 0.68)))
      }
      // Downhill traffic enters the same box from the opposite side.
      const nose = s - half
      if (path.van && !leaving && nose >= 1407 && nose <= 1427 && nose - space > 1392 - 2 * half - 1) {
        space = Math.min(space, nose - 1407)
        target = Math.min(target, Math.sqrt(6 * space))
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
      // A static preview can place traffic before Unity has bound the clock.
      let v =
        native?.traffic(trip.speed, target, dt, space) ??
        (dt > 0 ? Math.min(trip.speed, space / dt) : trip.speed)
      if (v < 1e-6) v = 0
      s -= v * dt
      const transfer = trip.continuation && join && s < 255 ? trip.continuation : undefined
      if (transfer) s += transfer.offset
      const pose = position(s)
      const proposal = { ...actor(kind, pose, v), id: trip.entry?.id ?? id, style: trip.style }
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
