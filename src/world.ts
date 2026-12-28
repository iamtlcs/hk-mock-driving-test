import streetscape from './streetscape.json'
import streets from './streets.json'
import { elevation } from './elevation'
import raw from './routes.json'

export type TrafficLevel = 'low' | 'medium' | 'high'
export type Config = {
  traffic?: TrafficLevel
  renderingDistance?: number
  resolutionCap?: number
  van: boolean
  manual: boolean
  clutchAssist?: boolean
  mode: 'guided' | 'free' | 'mock'
  zh: boolean
  sound: boolean
  yard: boolean
}
export const defaults: Config = {
  traffic: 'medium',
  van: true,
  manual: true,
  clutchAssist: true,
  mode: 'guided',
  zh: false,
  sound: true,
  yard: false,
}
export type P = { x: number; z: number }
export type Pose = P & { a: number }
// Local eye positions for the January 2024 pins and an estimated
// July 2023 view of the end of Stadium Path.
// These preview cameras do not change the vehicle's seat or steering.
type PreviewEye = Pose & { pitch?: number }
export const junctionViews = new Map<number, PreviewEye>([
  [488, { x: 129.45, z: 1338.79, a: (24.41 * Math.PI) / 180 }],
  [512, { x: 126, z: 1361, a: 0.28, pitch: 0.21 }],
  [1567, { x: 144.52, z: 1254.56, a: (22.68 * Math.PI) / 180 }],
  [2023, { x: 351.25, z: 1025.95, a: -2.4983 }],
])
// The side-on yard preview is across the road from the fence. This
// camera is only used for inspection, never as a driving spawn.
export function previewEye(van: boolean, landmark?: number): PreviewEye | undefined {
  if (landmark === undefined) return
  if (van) return junctionViews.get(landmark)
  if (landmark === 298) return { x: 504, z: 138, a: 0.83, pitch: 0.16 }
  if (landmark === 1385) return { x: 310, z: 310, a: 1.98, pitch: 0.3 }
  if (landmark === 1683) return { x: 475, z: 119, a: -1.97, pitch: 0.24 }
  if (landmark === 1866) return { x: 342.86, z: 43.92, a: 1.08 }
}
// s increases away from the dead end. Positive x faces the wooded bank
// on the right of the returning driver, matching stadium() in streetscape.py.
export function stadiumPoint(path: Path, s: number, x: number, yaw = 0): Pose {
  const p = path.at(s, -x)
  p.a += Math.PI + yaw
  return p
}

export function vehicle(c: Config) {
  const model = c.van ? 'Hiace' : c.manual ? 'Echo' : 'Prius C'
  return {
    model: 'Toyota ' + model,
    asset: c.van ? 'hiace' : c.manual ? 'echo' : 'prius',
    licence: (c.van ? '2' : '1') + (c.manual ? '' : 'A'),
    length: c.van ? 5.265 : c.manual ? 4.15 : 3.995,
    width: c.van ? 1.95 : 1.695,
    wheelbase: c.van ? 3.21 : c.manual ? 2.37 : 2.55,
    height: c.van ? 1.99 : 1.5,
    eye: c.van ? 1.68 : 1.21,
    mass: c.van ? 2550 : c.manual ? 1050 : 1210,
    idle: c.van ? 800 : 850,
    torque: c.van ? 355 : 120,
    radius: c.van ? 0.34 : 0.29,
    ratios: c.van ? [0, 4.78, 2.42, 1.44, 1, 0.77, 0.64] : [0, 3.55, 1.9, 1.31, 0.97, 0.81],
    bite: c.van ? 0.51 : 0.42,
  }
}
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
export const dist = (p: P, q: P) => Math.hypot(q.x - p.x, q.z - p.z)
export const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export const move = (p: Pose, along: number, right = 0): Pose => ({
  x: p.x + along * Math.sin(p.a) + right * Math.cos(p.a),
  z: p.z + along * Math.cos(p.a) - right * Math.sin(p.a),
  a: p.a,
})
export const forward = (p: Pose, q: P) => (q.x - p.x) * Math.sin(p.a) + (q.z - p.z) * Math.cos(p.a)
export const lateral = (p: Pose, q: P) => (q.x - p.x) * Math.cos(p.a) - (q.z - p.z) * Math.sin(p.a)
// The skew at Broadwood / Link is shared by street paint and exit checks.
export function linkBoxPoint(x: number, z: number) {
  return { x: 100.8 + x + z * 0.346, z: 1084.5 + z }
}
export function insideBox(p: P, ring: number[][]) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, z] = ring[i],
      [x0, z0] = ring[j]
    if (z > p.z !== z0 > p.z && p.x < x + ((x0 - x) * (p.z - z)) / (z0 - z)) inside = !inside
  }
  return inside
}
export const area = (v: boolean) =>
  v
    ? ['So Kon Po', '掃桿埔', 'Broadwood Road', '樂活道']
    : ['Happy Valley', '跑馬地', 'Blue Pool Road', '藍塘道']
type Segment = Pose & {
  end: P
  len: number
  s: number
  leg: number
  link: boolean
  oneWay: boolean
}
type Leg = { role?: string; name: string; zh: string; dir: number; points: number[][] }
type Control = Pose & {
  s: number
  kind: 'stop' | 'give' | 'light' | 'zebra' | 'box'
  signalKey?: number
  line?: { id: number; ends: number[][] }
  box?: { outline: number[][]; exit: number; id: number; turnExit?: Pose }
}
export type Path = ReturnType<typeof build>
export const half = 4.45,
  lane = -2.1
// Distances in metres, local HK1980 east / north, heading clockwise from north.
function build(van: boolean) {
  const data = van ? raw.van : raw.car
  const legs = data.legs.map((l) => ({ ...l, s: 0 }))
  const segs: Segment[] = [],
    roads: Segment[] = []
  let length = 0
  function insert(start: P, end: P, i: number, link = false, oneWay = false) {
    const len = dist(start, end)
    if (len < 0.1) return
    const seg = {
      ...start,
      a: Math.atan2(end.x - start.x, end.z - start.z),
      end,
      len,
      s: length,
      leg: i,
      link,
      oneWay,
    }
    roads.push(seg)
    if (!link) {
      segs.push(seg)
      length += len
    }
  }
  let last: P | undefined
  legs.forEach((l, i) => {
    l.s = length
    for (const [j, [x, z]] of l.points.entries()) {
      const p = { x, z }
      if (last) insert(last, p, i, false, l.oneWay[j])
      last = p
    }
  })
  const linkReturn = van ? legs[6].s : Infinity
  data.links.forEach((l, i) => {
    let previous: P | undefined
    for (const [j, [x, z]] of l.points.entries()) {
      if (previous) insert(previous, { x, z }, i, true, l.oneWay[j])
      previous = { x, z }
    }
  })
  function at(s: number, r = 0): Pose {
    const seg = segs.find((k) => s <= k.s + k.len) ?? segs.at(-1)!
    return move(seg, s - seg.s, r)
  }
  // Keep surveyed chainage for markings. A vehicle following a lane needs
  // tangent transitions: offsetting each line independently jumps the car
  // sideways by several metres at a junction.
  const bends = segs.slice(1).map((k, i) => {
    const prev = segs[i],
      delta = angle(k.a - prev.a)
    const reach = Math.min(10, 8.6 * Math.tan(Math.abs(delta) / 2))
    return { s: k.s, reach, delta }
  })
  for (const [i, k] of segs.entries()) {
    const a = bends[i - 1],
      b = bends[i]
    const total = (a?.reach ?? 0) + (b?.reach ?? 0)
    if (total > k.len - 0.01) {
      const ratio = (k.len - 0.01) / total
      if (a) a.reach *= ratio
      if (b) b.reach *= ratio
    }
  }
  function curve(from: Pose, to: Pose, t: number, out: number, into = out): Pose {
    const a = move(from, out),
      b = move(to, -into)
    const lerp = (p: P, q: P) => ({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t })
    const mid = lerp(a, b),
      u = lerp(lerp(from, a), mid),
      v = lerp(mid, lerp(b, to))
    return { ...lerp(u, v), a: Math.atan2(v.x - u.x, v.z - u.z) }
  }
  // Leave a little more space beside the kerb for the Hiace overhang.
  function laneAt(s: number, r = van ? -1.92 : lane): Pose {
    // The surveyed one-way slip lanes are already centred on the lane.
    // Ease off the two-way offset before the islands and rejoin the
    // normal lane after the merge. Keep the survey chainage for scoring.
    if (van && s > 360 && s < 444) {
      const offset = r + 1.92
      const entry = move({ x: 166.6, z: 1250, a: -0.61 }, 0, offset)
      const mouth = move({ x: 153.5, z: 1261.95, a: -1.1 }, 0, offset)
      const merge = move({ x: 145.6, z: 1272.9, a: -0.28 }, 0, offset)
      if (s <= 390) return curve(at(360, r), entry, (s - 360) / 30, 10, 9)
      if (s <= 408) return curve(entry, mouth, (s - 390) / 18, 7, 5)
      if (s <= 419) return curve(mouth, merge, (s - 408) / 11, 4, 4)
      return curve(merge, at(444, r), (s - 419) / 25, 7, 9)
    }
    if (van && s > 474 && s < 550) {
      const offset = r + 1.92
      const crossing = move({ x: 121.55, z: 1352.7, a: -0.57 }, 0, offset)
      const merge = move({ x: 106.5, z: 1368.5, a: -0.92 }, 0, offset)
      if (s <= 504) return curve(at(474, r), crossing, (s - 474) / 30, 9, 11)
      if (s <= 526) return curve(crossing, merge, (s - 504) / 22, 8, 6)
      return curve(merge, at(550, r), (s - 526) / 24, 6, 9)
    }
    // Near the Leighton Road crossing the survey switches reference
    // lines over 6.55 m (707–714 m). Follow the curving lanes through
    // that switch. Keep the original distances for lights and scoring.
    if (van && s > 632 && s < 724) {
      const crest = { x: -27.1, z: 1436.35, a: -Math.PI / 2 }
      const centre =
        s <= 678
          ? curve(at(632), crest, (s - 632) / 46, 16, 15)
          : curve(crest, at(724), (s - 678) / 46, 16.4, 15.1)
      return move(centre, 0, r)
    }
    // Follow the right arrow through the short arm of the yellow box.
    // The refuge begins at z=1278.2. Allow room for the van's front corner.
    if (van && s > 1550 && s < 1608 && r <= 0) {
      const turn = linkReturn
      const entry = move({ x: 144.55, z: 1269.45, a: 0.025 }, 0, r + 1.92)
      const apex = move({ x: 151.25, z: 1275.45, a: Math.PI / 2 }, 0, r + 1.92)
      if (s <= turn) return curve(at(1550, r), entry, (s - 1550) / (turn - 1550), 11, 9)
      if (s <= turn + 10) return curve(entry, apex, (s - turn) / 10, 3.46, 3.7)
      return curve(apex, laneAt(1608, r), (s - turn - 10) / (1608 - turn - 10), 6.3, 6)
    }
    // The Sing Woo to Blue Pool hairpin spans several short segments.
    // Leave room on the approach for the front overhang to sweep around.
    if (!van && s > 255 && s < 295) {
      const offset = r - lane
      const entry = move({ x: 495.55, z: 136.9, a: Math.PI }, 0, offset * 0.65)
      if (s <= 265) return curve(at(255, r), entry, (s - 255) / 10, 3, 3.6)
      const apex = move({ x: 499.25, z: 132.9, a: 1.63 }, 0, offset)
      if (s <= 279) return curve(entry, apex, (s - 265) / 14, 2.25 + offset * 0.46, 2 + offset * 0.46)
      return curve(apex, at(295, r), (s - 279) / 16, 1.95 + offset * 0.46, 1.55 + offset * 0.45)
    }
    // Follow the left arm past the Blue Pool zebra and round the island
    // into Sing Woo. The short survey segments otherwise produce a hook
    // followed by an immediate countersteer across the lane divider.
    if (!van && s > 950 && s < 1017 && r <= 0) {
      const entry = { x: 78.6, z: 605.85, a: -1.48 }
      const exit = at(982, -3.95)
      const south = at(997, -3.15)
      const centre =
        s <= 965
          ? curve(at(950, lane), entry, (s - 950) / 15, 5, 4)
          : s <= 982
            ? curve(entry, exit, (s - 965) / 17, 3.6, 3.6)
            : s <= 997
              ? curve(exit, south, (s - 982) / 15, 5, 5)
              : curve(south, at(1017, lane), (s - 997) / 20, 7, 7)
      return move(centre, 0, r - lane)
    }
    const bend = bends.find((b) => Math.abs(s - b.s) < b.reach)
    if (!bend) return at(s, r)
    const { reach, delta } = bend
    const from = at(bend.s - reach, r),
      to = at(bend.s + reach, r)
    const t = 0.5 + (s - bend.s) / (2 * reach)
    const radius = reach / Math.tan(Math.abs(delta) / 2) - r * Math.sign(delta)
    const arm = Math.max(reach * 0.04, (4 / 3) * radius * Math.tan(Math.abs(delta) / 4))
    return curve(from, to, t, arm)
  }
  function nearest(p: P, a?: number, progress?: number, all = false) {
    let best = Infinity,
      s = 0,
      seg = segs[0],
      d = 0
    for (const k of all ? roads : segs) {
      const t = clamp(forward(k, p), 0, k.len),
        u = k.s + t
      const distance = dist(move(k, t), p)
      let cost = distance
      if (a !== undefined) cost += 2.6 * (1 - Math.cos(a - k.a))
      if (progress !== undefined) cost += Math.min(22, Math.abs(u - progress) * 0.21)
      if (cost < best) {
        best = cost
        seg = k
        s = u
        d = distance
      }
    }
    return { s, d, seg, side: lateral(seg, p) }
  }
  const sideBoxes = van ? streets.van.sideBoxes : []
  const { boxes, buses } = van ? streets.van : streets.car
  // The short Sing Woo traversal is repeated within the longer one.
  const busRuns = buses.filter(
    (run) =>
      !buses.some((other) => {
        if (other.end - other.start <= run.end - run.start) return false
        const p = at((run.start + run.end) / 2)
        return segs.some(
          (k) =>
            k.s < other.end &&
            k.s + k.len > other.start &&
            dist(p, move(k, clamp(forward(k, p), 0, k.len))) < 1 &&
            Math.cos(p.a - k.a) > 0.99,
        )
      }),
  )
  // A repeated street gets one opposing traffic stream. Prefer the
  // traversal that carries the bus service, otherwise keep the first.
  const repeated = new Set<Segment>()
  for (const k of segs) {
    const middle = move(k, k.len / 2)
    const duplicate = segs.find(
      (j) =>
        j.s < k.s - 25 &&
        !j.oneWay &&
        Math.abs(Math.cos(j.a - k.a)) > 0.98 &&
        dist(middle, move(j, clamp(forward(j, middle), 0, j.len))) < 0.55,
    )
    if (duplicate && !k.oneWay) {
      const useLater =
        Math.cos(duplicate.a - k.a) > 0.98 &&
        busRuns.some((b) => b.start <= k.s + k.len / 2 && b.end >= k.s + k.len / 2)
      repeated.add(useLater ? duplicate : k)
    }
  }
  // Keep one vehicle type along each continuous opposing lane. A taxi must
  // never turn into a private car at the Stadium Path street-name boundary.
  const carsOnly = new Set<Segment>()
  let run: Segment[] = []
  function finishRun() {
    if (run.some((k) => legs[k.leg].name === 'Stadium Path')) for (const k of run) carsOnly.add(k)
    run = []
  }
  for (const k of segs) {
    if (k.oneWay) finishRun()
    else run.push(k)
  }
  finishRun()
  const controls: Control[] = []
  const add = (s: number, kind: Control['kind']) => {
    // Keep simulated stop lines upstream of the mapped hatch boundary.
    for (const box of boxes)
      for (const [entry, exit] of box.passes) if (s >= entry - 2 && s <= exit) s = entry - 2
    const p = at(s)
    if (s > 20 && s < length - 25 && !controls.some((b) => Math.abs(b.s - s) < 28))
      controls.push({ ...p, s, kind })
  }
  // Geodata locates signal poles, not timing or lane applicability.
  legs.slice(1).forEach((l, i) => {
    const p = at(l.s),
      light = data.lights.some(([x, z]) => dist(p, { x, z }) < 25)
    // The short Wong Nai Chung connector already curves into the junction.
    // Put the simulated priority line on the straight Blue Pool approach.
    let line = legs[i].name === 'Wong Nai Chung junction' ? legs[i].s - 2 : l.s - 11
    // Stadium Path narrows after the broad apron. Keep the stop board
    // and line together on the part visible around the bend.
    if (van && i === 0) line = l.s - 6.8
    // The give-way line faces the Caroline Hill approach, not the
    // northbound Link Road traffic which has already crossed the box.
    if (van && legs[i].name === 'Link Road') return
    if (l.dir) add(line, i === 0 ? 'stop' : light ? 'light' : 'give')
  })
  for (const [x, z] of data.lights) {
    const k = nearest({ x, z })
    if (k.d < 10 && k.s > 175 && !controls.some((c) => dist(c, { x, z }) < 48)) add(k.s - 7, 'light')
  }
  const street = van ? streetscape.van : streetscape.car
  // Use the same kerb rings as the rendered mesh, including junctions
  // and islands. Index the intersecting edges by northing for wheel checks.
  const bands = new Map<number, number[][]>()
  for (const ring of street.kerbs)
    for (let i = 1; i < ring.length; i++) {
      const [x, z] = ring[i - 1],
        [u, v] = ring[i]
      if (z === v) continue
      for (let j = Math.floor(Math.min(z, v) / 5); j <= Math.floor(Math.max(z, v) / 5); j++) {
        if (!bands.has(j)) bands.set(j, [])
        bands.get(j)!.push([x, z, u, v])
      }
    }
  const onRoad = (p: P) => {
    // The private ramp behind the Broadwood gates is mapped as a road
    // above the retaining wall. It is inaccessible from the junction.
    if (van && p.z > 1081 && p.z < 1118 && p.x > 119 + Math.max(0, p.z - 1095) * 0.28 && p.x < 145)
      return false
    let inside = false
    for (const [x, z, u, v] of bands.get(Math.floor(p.z / 5)) ?? [])
      if (z > p.z !== v > p.z && p.x < x + ((u - x) * (p.z - z)) / (v - z)) inside = !inside
    return inside
  }
  const widthAt = (s: number, side: number) => {
    const i = clamp(Math.floor((s / length) * street.widths.length), 0, street.widths.length - 1)
    return street.widths[i][side < 0 ? 0 : 1]
  }
  const crossings = street.crossings.map((row) => {
    const [left, right] = row.ends.map(([x, z]) => ({ x, z }))
    const a = Math.atan2(right.x - left.x, right.z - left.z)
    const span = dist(left, right)
    const center = move({ ...left, a }, span / 2)
    const stop = row.s - 3.45
    if (row.kind === 31) controls.push({ ...at(stop), s: stop, kind: 'zebra' })
    if (row.kind === 30) {
      const light = controls.find((c) => c.kind === 'light' && Math.abs(c.s - row.s) < 21)
      if (light) Object.assign(light, at(stop), { s: stop })
      else controls.push({ ...at(stop), s: stop, kind: 'light' })
    }
    return { ...row, left: { ...left, a }, right: { ...right, a }, center, span, stop }
  })
  // The crossing light and the give-way at the end of the left slip
  // are separate, closer than the generic control de-duplication distance.
  if (van) {
    const line = (id: number) => street.stops.find((row) => row.id === id)!
    const signal = controls.find((c) => c.kind === 'light' && Math.abs(c.s - 500) < 6)!
    signal.line = line(980355)
    // Anchor the signal's lane reference to the centre of the surveyed bar.
    const [[x, z], [u, v]] = signal.line.ends
    Object.assign(
      signal,
      move({ x: (x + u) / 2, z: (z + v) / 2, a: Math.atan2(z - v, u - x) }, 0, -lane),
    )
    for (const [s, id] of [
      [410, 980511],
      [514, 2587194],
    ]) {
      controls.push({ ...at(s), s, kind: 'give', line: line(id) })
    }
  }
  const uniqueCrossings = crossings.filter((c, i) => crossings.findIndex((k) => k.id === c.id) === i)
  const walks = street.walks.map((points) => {
    const parts: (Pose & { start: number; len: number })[] = []
    let length = 0
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [u, v] = points[i],
        len = Math.hypot(u - x, v - z)
      if (len < 0.01) continue
      parts.push({ x, z, a: Math.atan2(u - x, v - z), start: length, len })
      length += len
    }
    // Denser crowds on retail streets, quieter along the residential slopes.
    // Resolve this once from the surveyed path, independent of the player's position.
    const middle = parts[Math.floor(parts.length / 2)]
    const name = middle ? legs[nearest(middle).seg.leg].name : ''
    const shops = ['Leighton Road', 'Sing Woo Road', 'Wong Nai Chung junction'].includes(name)
    const spacing = shops ? 10 : name === 'Wong Nai Chung Road' ? 13 : 17
    return { length, parts, count: Math.ceil(length / spacing) }
  })
  const markings = street.marks.flatMap(([code, points]) => {
    if (code !== 1001 && code !== 1040) return []
    const pts = (points as number[][]).map(([x, z]) => ({ x, z }))
    return pts.slice(1).map((q, i) => {
      const p = pts[i]
      return { ...p, code, len: dist(p, q), a: Math.atan2(q.x - p.x, q.z - p.z) }
    })
  })
  const touchesMark = (p: P, code: number, r: number) =>
    markings.some(
      (m) =>
        m.code === code &&
        Math.abs(lateral(m, p)) < r &&
        forward(m, p) > -r &&
        forward(m, p) < m.len + r,
    )

  for (const { outline, passes, id } of boxes)
    for (const [s, exit] of passes) {
      // The mapped passes follow the left lane. In the right lane the
      // van crosses the short arm of the same L-shaped box as it turns.
      let turnExit: Pose | undefined
      if (exit < linkReturn && linkReturn - exit < 8) {
        for (let u = linkReturn; u < linkReturn + 18; u += 0.05) {
          const p = laneAt(u)
          if (insideBox(p, outline)) turnExit = p
          else if (turnExit) break
        }
      }
      controls.push({ ...at(s), s, kind: 'box', box: { outline, exit, id, turnExit } })
    }
  if (van) {
    const outline = [
      [0, 0],
      [12, 0],
      [12, 12],
      [0, 12],
    ].map(([u, v]) => {
      const { x, z } = linkBoxPoint(u, v)
      return [x, z]
    })
    // Entry and exit along the northbound practice lane. Negative IDs
    // distinguish hand-placed controls from survey records.
    const s = 1390.93
    controls.push({ ...at(s), s, kind: 'box', box: { outline, exit: 1404.18, id: -1 } })
  }
  controls.sort((a, b) => a.s - b.s)
  // Shared roads have two navigation distances but only one set of lamps.
  for (const c of controls)
    if (c.kind === 'light') {
      const first = controls.find(
        (k) => k.kind === 'light' && dist(c, k) < 0.5 && Math.cos(k.a - c.a) > 0.99,
      )!
      c.signalKey = first.s
    }
  const physicalControls = controls.filter((c) => c.signalKey === undefined || c.signalKey === c.s)
  if (van) {
    // The right arm is outside the itinerary. Its offset is a practice cycle.
    const slip = physicalControls.find((c) => c.line?.id === 980355)!
    const line = street.stops.find((row) => row.id === 980354)!
    const [[x, z], [u, v]] = line.ends
    physicalControls.push({
      x: (x + u) / 2,
      z: (z + v) / 2,
      a: Math.atan2(v - z, u - x),
      kind: 'light',
      s: slip.s,
      signalKey: slip.s + 15 / 0.068,
      line,
    })
  }
  const height = elevation
  // The front and rear axle heights determine the slope under the chassis.
  const grade = (p: Pose, wheelbase: number) =>
    (height(move(p, wheelbase / 2)) - height(move(p, -wheelbase / 2))) / wheelbase
  // A link can rejoin a mapped road, or end at the boundary of this practice area.
  const detours = data.links.map((link, i) => {
    const [x, z] = link.points.at(-1)!,
      landing = nearest({ x, z })
    const segments = roads.filter((k) => k.link && k.leg === i)
    const turns = segments.flatMap((k, index) => {
      const next = segments[index + 1]
      if (!next) return []
      const turn = angle(next.a - k.a)
      return Math.abs(turn) > 0.8 ? [{ p: k.end, dir: Math.sign(turn), index }] : []
    })
    return { segments, turns, end: { x, z }, landing: landing.d < 5 ? landing.s : undefined }
  })
  const name = (i: number, zh: boolean) => legs[i]?.[zh ? 'zh' : 'name'] ?? ''
  return {
    legs,
    linkReturn,
    roads,
    detours,
    segs,
    length,
    at,
    laneAt,
    nearest,
    controls,
    physicalControls,
    boxes,
    sideBoxes,
    street,
    widthAt,
    onRoad,
    crossings,
    uniqueCrossings,
    walks,
    touchesMark,
    busRuns,
    carsOnly,
    repeated,
    height,
    grade,
    name,
    van,
    links: data.links as Leg[],
  }
}
export const routes = [build(false), build(true)]
export function route(c: Pick<Config, 'van'>) {
  return routes[Number(c.van)]
}
export const phase = (s: number, time: number) => {
  const t = (time + s * 0.068) % 29
  return t < 14 ? 'green' : t < 17 ? 'amber' : t < 27 ? 'red' : 'ready'
}
export const stopRequired = (f: ReturnType<typeof phase>) => f === 'red' || f === 'ready'
// Local practice coordinates in metres. Both centre layouts are estimates.
// Outbound is +z. On return the left-hand parking opening is on +x.
export const yardLayout = (van: boolean) => {
  const half = van ? 5.65 : 4.65
  const depth = van ? 6.6 : 2.85
  const opening = van ? 3.65 : 7.6
  const z = van ? -5 : -6
  return {
    half,
    depth,
    opening,
    z,
    turnStart: 0,
    end: 16,
    start: { x: van ? -3.55 : -2.8, z: -12, a: 0 },
    parkingStart: { x: van ? 1.55 : 2.3, z: 3, a: Math.PI },
    bay: {
      x: half + depth / 2,
      z,
      a: van ? -Math.PI / 2 : Math.PI,
      w: van ? opening : depth,
      l: van ? depth : opening,
    },
  }
}
export const yardBay = (van: boolean) => yardLayout(van).bay

// Check the entire footprint, including where an edge crosses the bay mouth.
export function insideYard(p: Pose, c: Config, turnOnly: boolean) {
  const y = yardLayout(c.van),
    v = vehicle(c)
  const l = v.length / 2,
    w = v.width / 2
  const corners = [move(p, l, w), move(p, -l, w), move(p, -l, -w), move(p, l, -w)]
  const inOpening = (z: number) => Math.abs(z - y.z) < y.opening / 2
  return corners.every((q, i) => {
    if (Math.abs(q.z) >= y.end || q.x <= -y.half) return false
    if (q.x < y.half) return true
    if (turnOnly || q.x >= y.half + y.depth || !inOpening(q.z)) return false
    return [corners[(i + 1) % 4], corners[(i + 3) % 4]].every(
      (r) => r.x >= y.half || inOpening(q.z + ((r.z - q.z) * (q.x - y.half)) / (q.x - r.x)),
    )
  })
}
export function bayTest(p: Pose, c: Config) {
  const b = yardBay(c.van),
    v = vehicle(c),
    t = p.a - b.a
  const dx = Math.abs(lateral(b, p)),
    dz = forward(b, p)
  const ext = (Math.abs(Math.sin(t)) * v.length) / 2 + (Math.abs(Math.cos(t)) * v.width) / 2
  const tail = (Math.cos(t) * v.length) / 2
  return (
    Math.cos(t) > 0.95 &&
    dx + ext < b.w / 2 - 0.06 &&
    (c.van
      ? Math.abs(dz - tail + b.l / 2 - 0.5) + (Math.abs(Math.sin(t)) * v.width) / 2 <= 0.5
      : Math.abs(dz) + tail + (Math.abs(Math.sin(t)) * v.width) / 2 < b.l / 2 - 0.06)
  )
}
