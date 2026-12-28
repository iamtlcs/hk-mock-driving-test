import type { Batch, XYZ } from './surveyBake'
import { forward, lateral, linkBoxPoint, move, type P, type Path, type Pose } from './world'

// The straight section of the two iB1000 CartoTransLine TW rails.
// Keep the track datum independent of the lane shift at the bus stop.
const track = { x: -137.79, z: 1240, a: Math.atan2(105.11, -234.67) }
const door = { x: 27, z: 1023.1, a: 1.34 }

// Keep the paved approaches between the survey footprints clear.

export function onForecourt(p: P) {
  const along = forward(track, p),
    across = lateral(track, p)
  return (
    (p.x > 84 && p.x < 106 && p.z > 1093 && p.z < 1119) ||
    (along > 137 && along < 225 && across > 4 && across < 23) ||
    (forward(door, p) > -22 && forward(door, p) < 2 && Math.abs(lateral(door, p)) < 7)
  )
}

export function broadwood(
  path: Path,
  batch: (p: P) => Pick<Batch, 'box' | 'quad' | 'round'>,
  plant: (p: Pose, size: number, mapped: boolean) => void,
) {
  const vertex = (p: P, y: number): XYZ => [p.x, y, p.z]
  // Short panels follow the crossfall as well as the gradient.
  function strip(
    p: Pose,
    length: number,
    lo: number,
    hi: number,
    lift: number,
    color: string,
    tile = 0,
  ) {
    const point = (s: number, x: number) => {
      const q = move(p, s, x)
      return vertex(q, path.height(q) + lift)
    }
    for (let s = 0; s < length; s += 2) {
      const t = Math.min(s + 2, length)
      for (let x = lo; x < hi; x += 2) {
        const end = Math.min(x + 2, hi)
        batch(move(p, s)).quad(point(s, x), point(s, end), point(t, end), point(t, x), color, tile)
      }
    }
  }
  // Racecourse service drive and entrance arcade opposite Rose Court.
  const apron = move(track, 139)
  strip(apron, 84, 6.3, 19, 0.105, 'b49d82', 31)
  strip(apron, 84, 8.7, 16, 0.138, 'ede9df', 43)
  strip(move(apron, 13), 8, 4.8, 9, 0.145, 'c1b7ab', 43)
  function hedge(p: Pose, length: number, depth: number) {
    for (let i = 0; i < length; i += 1.5) {
      const q = move(p, i + 0.75),
        y = path.height(q)
      const b = batch(q)
      b.box(q, y - 0.42, depth, 0.96, 1.51, 'a79883', 59)
      b.box(q, y + 0.54, depth + 0.09, 0.085, 1.52, 'd1bfa6')
      b.box(q, y + 0.62, depth - 0.16, 0.37 + 0.08 * Math.sin(i), 1.51, '4f7034', 44)
      for (const x of [-0.24, 0.17])
        b.round(move(q, 0.27 * x, x), y + 0.95, 0.27, 0.15, 0.16, i % 3 ? '657a32' : '883c48')
    }
  }
  hedge(move(apron, -13, 9), 24, 3)
  hedge(move(apron, 23, 7.4), 18, 1.55)
  hedge(move(apron, 1, 19.6), 24, 2.5)
  hedge(move(apron, -12, -8.3), 51, 2.25)
  for (let i = 0; i < 7; i++) {
    plant(move(apron, -10 + i * 7, -12 - (i % 2) * 3), 12 + (i % 4), true)
    plant(move(apron, -12 + i * 10, 21), 10 + (i % 3), true)
  }
  for (const s of [8, 24, 39, 52, 71, 81]) plant(move(apron, s, 7.18), 10 + (s % 3), true)
  // Retain the racecourse boundary behind the arcade.
  for (let s = 0; s < 104; s += 2) {
    const p = move(apron, s, 25)
    batch(p).box(p, path.height(p) - 0.9, 0.38, 4.1, 2.01, '8f9289', 62)
    if (s % 8 === 0) plant(move(p, 0, 2), 9 + (s % 5), true)
  }
  // Shelter with a shallow metal roof and three poster cases at the bus bay.
  const shelter = move(track, 201, -8.92)
  const b = batch(shelter),
    base = path.height(shelter) + 0.12
  strip(move(shelter, -5), 10, -1.7, 1, 0.104, 'b39d85', 31)
  b.box(shelter, base + 2.56, 1.9, 0.13, 6.1, '737b77')
  for (const s of [-2.7, -0.9, 0.9, 2.7])
    b.round(move(shelter, s, -0.72), base, 0.055, 0.055, 2.56, '4c5255')
  for (const s of [-1.8, 0, 1.8]) {
    b.box(move(shelter, s, -0.72), base + 0.34, 0.17, 2, 1.68, '50575a')
    const panel = move(shelter, s, -0.62)
    panel.a += Math.PI / 2
    b.box(panel, base + 0.47, 1.48, 1.74, 0.05, 'ededdf', s === 0 ? 11 : s < 0 ? 13 : 15)
  }

  // St Margaret's entrance faces downhill. The model's threshold sits at
  // 20.31 m HKPD, several metres above the terrain at the foot of the steps.
  const foot = move(door, -15)
  strip(move(foot, -6), 8, -9, 5.2, 0.11, 'bda690', 31)
  strip(move(foot, -7), 9, 5.2, 8.25, 0.11, 'bda690', 31)
  const drive = { x: 8.8, z: 1009.9, a: 0.1 }
  strip(drive, 21, -3.7, 3.7, 0.145, 'e4ded2', 43)
  const steps = batch(door)
  // The parish wing's aerial texture stretches across the entrance walls.
  // Fit recessed glazing and white spandrels to the surveyed wall segments.
  function wing(from: P, to: P, sill: number, floors: number, bays: number) {
    const dx = to.x - from.x,
      dz = to.z - from.z
    const width = Math.hypot(dx, dz)
    const face = { ...from, a: Math.atan2(-dz, dx) }
    const panel = (x: number, y: number, w: number, h: number, depth: number, color: string) =>
      steps.box(move(face, -depth / 2, x), y, w, h, depth, color)
    const bay = width / bays
    panel(width / 2, sill, width, floors * 4, 0.16, 'd1cfc8')
    for (let i = 0; i <= bays; i++) panel(i * bay, sill, 0.36, floors * 4, 0.44, 'e5e2dc')
    for (let f = 0; f < floors; f++) {
      const y = sill + f * 4
      panel(width / 2, y, width, 0.38, 0.36, 'e1dfda')
      for (let i = 0; i < bays; i++) {
        const x = (i + 0.5) * bay
        const w = bay * (i === 0 ? 0.4 : 0.76)
        panel(x, y + 1.05, w, 2.01, 0.21, (i + f) % 3 ? '61717b' : '495966')
        panel(x, y + 1.05, 0.075, 2.01, 0.25, 'afb6b8')
        panel(x, y + 2.55, w, 0.075, 0.25, 'afb6b8')
        panel(x, y + 3.06, w, 0.18, 0.38, 'a7a59f')
      }
    }
    panel(width / 2, sill + floors * 4, width + 0.3, 0.21, 0.52, 'c9c7c3')
  }
  const corner = { x: 10.35, z: 1029.87 },
    upper = { x: 24.5, z: 1033.14 }
  wing({ x: 5.47, z: 1033.01 }, corner, 12.4, 5, 2)
  wing(corner, { x: 46.7, z: 1038.3 }, 12.4, 5, 10)
  wing({ x: 21.2, z: 1047.8 }, upper, 32.4, 4, 4)
  wing(upper, { x: 40.9, z: 1036.9 }, 32.4, 4, 4)
  const annex = { x: 9.1, z: 1026.51 }
  wing({ x: 7.99, z: 1031.36 }, annex, 11, 4, 2)
  wing(annex, { x: 13.76, z: 1027.56 }, 11, 4, 2)

  // The porch columns stand in front of the recessed entrance.
  const porch = { x: 30.08, z: 1024.1, a: 1.342 }
  steps.box(move(porch, -0.12), 20.3, 8.7, 5.76, 0.4, 'a79a89')
  for (const x of [-2.88, 0, 2.88]) {
    const entry = move(porch, -0.36, x)
    steps.box(entry, 20.3, 2.32, 3.98, 0.2, 'c7bca9')
    steps.box(move(entry, -0.13), 20.3, 1.94, 3.67, 0.08, '352e29')
    for (const side of [-1, 1]) {
      const leaf = move(entry, -0.19, side * 0.45)
      steps.box(leaf, 20.31, 0.86, 3.1, 0.06, '584233')
      steps.box(move(leaf, -0.04), 21.41, 0.56, 1.72, 0.05, '3f3832')
      steps.box(move(leaf, -0.08, -side * 0.3), 21.24, 0.04, 0.4, 0.05, 'bd9e65')
    }
    steps.box(move(entry, -0.11), 24.28, 2.64, 0.22, 0.48, 'd4c9b8')
  }
  const start = path.height(foot) + 0.16
  const count = 36,
    rise = (20.31 - start) / count
  for (let i = 0; i < count; i++) {
    const p = move(foot, ((i + 0.5) * 15) / count)
    const top = start + rise * (i + 1)
    steps.box(p, top - 6, 7.8, 6, 15 / count + 0.006, i % 2 ? 'b4a48d' : 'c1b199')
    steps.box(move(p, -0.19), top, 7.76, 0.022, 0.055, 'ded0bc')
    for (const side of [-1, 1]) {
      steps.box(move(p, 0, side * 4), top - 6, 0.42, 6.55, 0.43, 'd2c3ab')
      if (i % 4 === 0) steps.round(move(p, 0, side * 2.85), top, 0.034, 0.034, 0.92, '46413d')
    }
  }
  for (const side of [-1, 1]) {
    // Continuous sloping handrail across the tread joints.
    const rail = (t: number, dy: number) =>
      vertex(move(foot, t * 15, side * 2.85), start + rise / 2 + 0.91 + t * (20.31 - start) + dy)
    steps.quad(rail(0, 0), rail(1, 0), rail(1, 0.06), rail(0, 0.06), '504a45')
    hedge(move(foot, 0, side * 5.3), 15, 1.6)
    for (const d of [5, 11]) plant(move(foot, d, side * 6.8), d === 11 ? 8.2 : 5.2, true)
  }
  hedge({ x: 1.6, z: 1011.8, a: 0.06 }, 18, 2.1)
  for (const x of [1, 5, 11, 19]) plant({ x, z: 1029 + x * 0.34, a: 0.1 * x }, 11 + (x % 4), true)
  // Projecting stone sills and gate piers along the side of the church.
  const wall = { x: 31.2, z: 1014.9, a: 1.34 }
  // Share the end elevations between panels so the cap follows the slope.
  for (let i = 0; i < 32; i++) {
    const p = move(wall, i),
      q = move(wall, i + 1)
    const y = path.height(p),
      h = path.height(q)
    const a = (x: number, dy: number) => vertex(move(p, 0, x), y + dy)
    const b = (x: number, dy: number) => vertex(move(q, 0, x), h + dy)
    for (const x of [-0.27, 0.27]) {
      steps.quad(a(x, -1), b(x, -1), b(x, 1.06), a(x, 1.06), 'beaf9c', 59, 1, 1, 2)
      const edge = Math.sign(x) * 0.31
      steps.quad(a(edge, 1.06), b(edge, 1.06), b(edge, 1.19), a(edge, 1.19), 'c9bca7')
    }
    steps.quad(a(-0.31, 1.19), b(-0.31, 1.19), b(0.31, 1.19), a(0.31, 1.19), 'd9cfbb')
    if (i % 4 === 0) steps.box(p, y - 0.22, 0.74, 1.6, 0.64, 'b8a996')
  }
  // Stone coping and trees above the inside of the uphill bend.
  for (let s = 1325; s < 1378; s += 2) {
    const p = path.at(s, -7.5),
      q = path.at(s + 2, -7.5)
    const y = path.height(p),
      h = path.height(q)
    batch(p).quad(
      vertex(p, y - 1.2),
      vertex(q, h - 1.2),
      vertex(q, h + 3.6),
      vertex(p, y + 3.6),
      '9d998c',
      59,
      1,
      2,
      4.8,
    )
    if ((s - 1325) % 6 === 0) plant(path.at(s, -11.5), 12 + (s % 4), true)
  }

  // Link Road at the crest. The former survey stops at the tower footprint,
  // leaving the entrance podium, gates and private drive across empty terrain.
  const podium = { x: 94, z: 1119, a: -0.53 }
  const site = batch(podium)
  // Project the tower wing over its stepped podium.
  const tower = move(podium, 1.25)
  site.box(tower, 54, 12, 69, 13, 'c99a78')
  for (const side of [-1, 1]) {
    site.box(move(tower, 0, side * 5.94), 54, 0.42, 69, 13.26, 'd5af8c')
    site.box(move(tower, -6.51, side * 4.26), 54, 1.2, 69, 0.28, 'e2b991')
  }
  for (let floor = 0; floor < 22; floor++) {
    const y = 54 + floor * 3.11
    for (const x of [-2.32, 0, 2.32])
      site.box(move(tower, -6.56, x), y + 0.54, 2.05, 2.39, 0.19, '37505b', 34)
    site.box(move(tower, -6.72), y + 0.29, 7.37, 0.26, 0.57, 'ad7e61')
    site.box(move(tower, 0, 6.08), y + 0.62, 0.21, 2.24, 9, '455c63', 34)
  }
  const facade = move(podium, -8)
  strip({ x: 86, z: 1109, a: 2.08 }, 20, -5, 5, 0.084, 'ffffff', 43)
  strip({ x: 89, z: 1115, a: 2.08 }, 16, -1, 3, 0.135, 'b9ab97', 31)
  site.box(podium, 28, 15, 15, 16, 'b29b82')
  site.box(podium, 43, 14.5, 11, 15.5, 'd59f79')
  for (let j = 0; j < 7; j++) {
    site.box(podium, 43 + j * 1.54, 14.63, 0.34, 15.62, 'e7bc95')
    site.box(podium, 32 + j * 1.54, 15.06, 0.095, 16.06, '746553')
  }
  for (const h of [42, 42.6, 52.8, 53.45]) site.box(podium, h, 15.7, 0.35, 16.7, 'dec4a3')
  site.box(facade, 31.1, 10, 7, 0.3, '32363a', 34)
  for (const x of [-5, -2.5, 0, 2.5, 5]) {
    const pier = move(facade, -0.32, x)
    site.box(pier, 30, 0.48, 8.8, 0.69, 'ceb99f')
    site.box(pier, 38, 0.72, 0.36, 0.94, 'e2c8a3')
  }
  site.box(move(facade, -1.4), 38.4, 11.4, 0.41, 3.5, '91745b')
  site.box(move(facade, -3.12), 38.49, 11.6, 0.15, 0.16, 'd4b680')

  // Open ironwork so the approach and the planting remain visible through
  // the fence. Thin gold rails, diamonds and capped columns frame the entry.
  function gate(start: Pose, panels: number, stone: string) {
    const b = batch(start),
      width = 3
    for (let i = 0; i <= panels; i++) {
      const post = move(start, i * width)
      const y = path.height(post)
      b.box(post, y - 0.47, 0.54, 3.65, 0.54, stone)
      b.box(post, y + 3.16, 0.63, 0.16, 0.63, 'efe2c9')
      b.round(post, y + 3.31, 0.17, 0.12, 0.24, 'fff4db', 'y', 0, 8)
      if (i === panels) break
      const mid = move(post, width * 0.5)
      const level = path.height(mid)
      b.box(mid, level - 0.5, 0.32, 1.04, width, 'ab9079')
      for (let k = 1; k < 14; k++)
        b.box(move(post, (k * width) / 14), level + 0.52, 0.056, 2.3, 0.056, '282c2d')
      for (const h of [0.56, 0.87, 2.38, 2.79]) b.box(mid, level + h, 0.078, 0.073, width, '23272a')
      for (const h of [1, 2.24]) b.box(mid, level + h, 0.087, 0.055, width, 'c5a05e')
      for (const side of [-1, 1]) {
        const a = vertex(move(mid, side * 0.44), level + 1.62)
        for (const h of [1.02, 2.24]) {
          const c = vertex(mid, level + h)
          b.quad(a, c, [c[0], c[1] + 0.1, c[2]], [a[0], a[1] + 0.1, a[2]], 'e2b75f')
        }
      }
    }
  }
  gate({ x: 96, z: 1107, a: 1.04 }, 3, '9c907e')
  gate({ x: 103.76, z: 1111.55, a: 0.23 }, 4, '9c907e')
  gate({ x: 120.6, z: 1097, a: 0.31 }, 4, 'eee7d9')
  // Street View shows the private drive climbing behind the gates. The
  // surface survey alone would drape asphalt over the whole hillside.
  const bank = { x: 120.3, z: 1082, a: 0 }
  const retaining = batch(bank)
  for (let i = 0; i < 15; i++) {
    const p = move(bank, i + 0.5)
    const level = path.height(p)
    retaining.box(p, level - 0.5, 0.82, 1.74, 1.02, '928f81', 59)
    retaining.box(p, level + 1.2, 0.91, 0.15, 1.02, 'bfb5a1')
    retaining.box(move(p, 0, 2), level + 0.9, 3.4, 1.24, 1.06, '50653a', 44)
    if (i % 4 === 0) plant(move(p, 0, 3), 11 + (i % 3), true)
  }
  const ramp = { x: 126.5, z: 1085, a: 0.17 }
  for (let i = 0; i <= 7; i++) {
    const p = move(ramp, 4 * i)
    const top = 42 - i * 0.49
    retaining.box(p, 29, 0.49, top - 29, 0.52, 'dddbcf')
    retaining.box(p, top, 0.095, 1.1, 0.095, '484f4d')
    if (i === 7) break
    const across = (s: number, d: number, h: number) => vertex(move(p, s, d), top - (0.49 * s) / 4 + h)
    for (const h of [0, -3.2]) {
      retaining.quad(across(0, 0, h), across(4, 0, h), across(4, 6, h), across(0, 6, h), 'bebdb2')
      retaining.quad(
        across(0, 0, h),
        across(4, 0, h),
        across(4, 0, h - 0.34),
        across(0, 0, h - 0.34),
        'e4ded0',
      )
      retaining.quad(
        across(0, 6, h - 0.34),
        across(4, 6, h - 0.34),
        across(4, 0, h - 0.34),
        across(0, 0, h - 0.34),
        '86857b',
      )
    }
    for (const h of [0.42, 0.77, 1.04])
      retaining.quad(
        across(0, 0, h),
        across(4, 0, h),
        across(4, 0, h + 0.055),
        across(0, 0, h + 0.055),
        '444b48',
      )
    for (const d of [1.35, 2.6]) plant(move(p, 0, d), 15 + (i % 3), true)
  }
  for (const [x, z] of [
    [94, 1110],
    [99, 1111],
    [103, 1115],
    [101, 1120],
    [102, 1126],
    [86, 1098],
    [88, 1092],
    [96, 1087],
  ])
    plant({ x, z, a: 0.4 }, 12 + (x % 4), true)

  // Pink-and-white car park opposite the tower. Follow its actual angled
  // edge and close the parapet around a semicircular opening.
  const carPark = { x: 123, z: 1116.4, a: 0.3 }
  const garage = batch(carPark)
  for (let floor = 0; floor < 4; floor++) {
    const level = 28 + floor * 3.22
    garage.box(move(carPark, 16, 0.3), level, 1.12, 3.23, 32, 'dcb8ac')
    garage.box(move(carPark, 16, 0.3), level, 1.26, 0.62, 32, 'e5dfd6')
    for (let bay = 0; bay < 10; bay++)
      garage.box(move(carPark, 1.6 + bay * 3.2, -0.32), level + 1.1, 0.17, 0.95, 1.69, '3b4142')
  }
  const edge = move(carPark, -0.29, 2.5)
  garage.box(edge, 28, 5.2, 12.9, 0.6, 'dcbbaf')
  for (let level = 28; level < 41; level += 3.22) garage.box(edge, level, 5.3, 0.62, 0.7, 'e9e2da')
  for (const side of [-1, 1]) garage.box(move(edge, 0, side * 2.27), 40.87, 0.66, 2.7, 0.6, 'e9e2da')
  const arch = (a: number, r: number) =>
    vertex(move(edge, -0.32, r * Math.cos(a)), 40.9 + r * Math.sin(a))
  for (let i = 0; i < 20; i++) {
    const a = (Math.PI * i) / 20,
      c = (Math.PI * (i + 1)) / 20
    garage.quad(arch(a, 1.94), arch(c, 1.94), arch(c, 2.23), arch(a, 2.23), '8c8881')
    const cap = (u: number) => vertex(move(edge, -0.32, 2.23 * Math.cos(u)), 43.57)
    garage.quad(arch(a, 2.23), arch(c, 2.23), cap(c), cap(a), 'e9e2da')
  }

  // January 2026 Street View shows a skewed yellow box spanning all three
  // approaches. Subdivide at metre intervals to follow the crown.
  function hatch(x: number, z: number, u: number, v: number) {
    const p = linkBoxPoint(x, z)
    const endPoint = linkBoxPoint(u, v)
    const dx = endPoint.x - p.x,
      dz = endPoint.z - p.z
    const origin = { ...p, a: Math.atan2(dx, dz) }
    const len = Math.hypot(dx, dz)
    const at = (s: number, r: number) => {
      const q = move(origin, s, r)
      return vertex(q, path.height(q) + 0.083)
    }
    for (let s = 0; s < len; s++) {
      const end = Math.min(len, s + 1)
      batch(p).quad(at(s, -0.075), at(s, 0.075), at(end, 0.075), at(end, -0.075), 'd3a53b', 60)
    }
  }
  for (const edge of [0, 12]) {
    hatch(edge, 0, edge, 12)
    hatch(0, edge, 12, edge)
  }
  for (let k = -9; k <= 9; k += 3) {
    const lo = Math.max(0, -k),
      hi = Math.min(12, 12 - k)
    hatch(lo, lo + k, hi, hi + k)
    hatch(12 - lo, lo + k, 12 - hi, hi + k)
  }
}
