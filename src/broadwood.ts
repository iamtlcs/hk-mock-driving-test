import type { Batch, XYZ } from './scene'
import { forward, lateral, move, type P, type Path, type Pose } from './world'

// The straight section of the two iB1000 CartoTransLine TW rails.
// Keep the track datum independent of the lane shift at the bus stop.
const track = { x: -137.79, z: 1240, a: Math.atan2(105.11, -234.67) }
const door = { x: 27, z: 1023.1, a: 1.34 }

// The textured models include buildings but no ground between them.
// Keep the automatic tree scatter out of the two paved approaches.
export function onForecourt(p: P) {
  const along = forward(track, p),
    across = lateral(track, p)
  return (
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
  for (let s = 0; s < 256; s += 2) {
    const q = move(track, s)
    if (![-1, 1].every((x) => path.onRoad(move(q, 1, x)))) continue
    strip(q, 2, -1.07, 1.07, 0.014, '978e84')
    for (const x of [-0.55, 0.55]) {
      strip(q, 2, x - 0.067, x + 0.067, 0.022, '484440')
      strip(q, 2, x - 0.024, x + 0.024, 0.025, 'adaaa3')
    }
    if (s % 32 === 0) {
      const pole = move(q, 0, 6.45)
      if (!path.onRoad(pole)) {
        batch(pole).round(pole, path.height(pole), 0.095, 0.065, 6.3, '7a8083')
        batch(pole).box(move(pole, 0, -3.3), path.height(pole) + 5.95, 6.7, 0.065, 0.065, '727a7c')
      }
    }
    strip(q, 2, -0.016, 0.016, 6, '404344')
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
}
