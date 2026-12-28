import data from './elevation.json'
import type { P } from './world'

// Rows run south to north. Decode once, with no network lookup while driving.
function decode(layer: (typeof data.insets)[number]) {
  return {
    ...layer,
    rows: layer.rows.map((row) => {
      let cm = 0
      return Float32Array.from(row, (delta) => (cm += delta) / 100)
    }),
  }
}
const base = decode(data)
const insets = data.insets.map(decode)

// Uniform cubic B-splines keep grade and curvature continuous at grid lines.
// The convex weights avoid artificial peaks between neighbouring samples.
function spline(a: number, b: number, c: number, d: number, u: number) {
  const v = 1 - u
  return (
    (a * v * v * v +
      b * (4 - 6 * u * u + 3 * u * u * u) +
      c * (4 - 6 * v * v + 3 * v * v * v) +
      d * u * u * u) /
    6
  )
}

function sample(p: P, data: typeof base) {
  const heights = data.rows
  const x = Math.min(heights[0].length - 3, Math.max(1, (p.x - data.x) / data.step))
  const z = Math.min(heights.length - 3, Math.max(1, (p.z - data.z) / data.step))
  const i = Math.floor(x),
    j = Math.floor(z)
  const along = (r: Float32Array) => spline(r[i - 1], r[i], r[i + 1], r[i + 2], x - i)
  return spline(
    along(heights[j - 1]),
    along(heights[j]),
    along(heights[j + 1]),
    along(heights[j + 2]),
    z - j,
  )
}

// Blend each axis separately. Taking the minimum distance to all four
// edges creates a diagonal crease wherever the nearest edge changes.
function fade(t: number) {
  if (t <= 0) return 0
  if (t >= 1) return 1
  return t * t * (3 - 2 * t)
}

function surveyedHeight(p: P) {
  for (const grid of insets) {
    const x = p.x - grid.x,
      z = p.z - grid.z
    const edge = Math.min(x, z, grid.rows[0].length - 1 - x, grid.rows.length - 1 - z)
    if (edge <= 0) continue
    const fine = sample(p, grid)
    if (edge >= 12) return fine
    const weight =
        fade(x / 12) *
        fade(z / 12) *
        fade((grid.rows[0].length - 1 - x) / 12) *
        fade((grid.rows.length - 1 - z) / 12),
      coarse = sample(p, base)
    return coarse + (fine - coarse) * weight
  }
  return sample(p, base)
}

export function elevation(p: P) {
  const y = surveyedHeight(p)
  // At Sing Woo Crescent the wall and the carriageway share 5 m
  // elevation cells. Fit a crest through the lane centres, then project
  // down the outgoing tangent so both kerbs follow the same grade.
  if (p.x > 430 && p.x < 482 && p.z > 169 && p.z < 218) {
    const along = 0.893 * (473 - p.x) + 0.45 * (p.z - 187)
    const across = 0.45 * (p.x - 473) + 0.893 * (p.z - 187)
    const approach = fade((p.z - 169) / 8) * fade((194 - p.z) / 5) * fade((9 - Math.abs(p.x - 473)) / 4)
    const exit = fade((along + 5) / 6) * fade((43 - along) / 12) * fade((10 - Math.abs(across)) / 5)
    const weight = 1 - (1 - approach) * (1 - exit)
    const rise = 42.78 - 0.018 * Math.max(0, 185 - p.z)
    const run = Math.max(0, along)
    const fall = 42.78 - 0.058 * run - 0.002 * run * run
    const crest = rise + (fall - rise) * fade((p.z - 181) / 7) * fade(run / 5)
    return y + (crest - y) * weight
  }
  // Smooth the LiDAR rise at the base of the Shan Kwong retaining wall.
  // Blend into the lower carriageway without lowering the bank behind it.
  if (p.x < 320 || p.x > 334 || p.z < 19 || p.z > 61) return y
  const weight =
    fade((p.x - 320) / 4) * fade((334 - p.x) / 5) * fade((p.z - 19) / 6) * fade((61 - p.z) / 11)
  const lower = 50.42 - (p.z - 30) * 0.023
  return y + (lower - y) * weight
}

// Subdivide 10 m ground cells around the switchbacks. Blend back to the
// shared coarse edge so adjacent ground tiles cannot leave a crack.
export function detailedCell(p: P) {
  // The southern bank rises sharply beside the Hawthorn turning head.
  // Sample it every metre to keep coarse terrain out of the carriageway.
  if (p.x >= 310 && p.x <= 390 && p.z >= 5 && p.z <= 85) return true
  return insets.some(
    (g) => p.x >= g.x && p.x <= g.x + g.rows[0].length && p.z >= g.z && p.z <= g.z + g.rows.length,
  )
}

// A long, flat triangle is cheap. On bends and crests, refine until the
// chord follows the same surface used by the tyres to within 5 mm.
export function roadTriangle(a: P, b: P, c: P, emit: (a: P, b: P, c: P) => void, background = false) {
  const ab = Math.hypot(a.x - b.x, a.z - b.z),
    bc = Math.hypot(b.x - c.x, b.z - c.z),
    ca = Math.hypot(c.x - a.x, c.z - a.z)
  const longest = Math.max(ab, bc, ca)
  if (longest <= (background ? 6 : 2.15)) {
    const tolerance = background ? 0.1 : 0.005
    const error = (u: P, v: P) =>
      Math.abs(elevation({ x: (u.x + v.x) / 2, z: (u.z + v.z) / 2 }) - (elevation(u) + elevation(v)) / 2)
    if (
      longest <= 0.125 ||
      (error(a, b) <= tolerance && error(b, c) <= tolerance && error(c, a) <= tolerance)
    )
      return emit(a, b, c)
  }
  const [u, v, w] = longest === ab ? [a, b, c] : longest === bc ? [b, c, a] : [c, a, b]
  const m = { x: (u.x + v.x) / 2, z: (u.z + v.z) / 2 }
  roadTriangle(u, m, w, emit, background)
  roadTriangle(m, v, w, emit, background)
}

// Adaptive refinement can leave one long edge facing two shorter ones.
// Split the opposite face at the same vertex before sampling kerb ramps
// and elevation, otherwise their heights diverge at the shared midpoint.
export function pavementTriangles(
  triangles: number[][][],
  emit: (a: P, b: P, c: P) => void,
  border?: (a: P, b: P) => void,
) {
  const faces: [P, P, P][] = []
  const vertices = new Map<string, P>()
  const key = (x: number, z: number) => Math.round(x * 1e6) + ':' + Math.round(z * 1e6)
  const point = ([x, z]: number[]) => ({ x, z })
  const collect = (a: P, b: P, c: P) => {
    if (Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) < 1e-10) return
    faces.push([a, b, c])
    for (const p of [a, b, c]) vertices.set(key(p.x, p.z), p)
  }
  for (const [a, b, c] of triangles) roadTriangle(point(a), point(b), point(c), collect)
  // Match edges after refinement so the vertical returns share the exact
  // same samples as the walking surface, even on a steep switchback.
  const boundary = new Map<string, [P, P]>()
  const edge = (a: P, b: P) => {
    const u = key(a.x, a.z),
      v = key(b.x, b.z)
    const id = u < v ? u + '/' + v : v + '/' + u
    if (!boundary.delete(id)) boundary.set(id, [a, b])
  }
  const stitch = (a: P, b: P, c: P) => {
    for (const [u, v, w] of [
      [a, b, c],
      [b, c, a],
      [c, a, b],
    ]) {
      if (Math.abs(u.x - v.x) + Math.abs(u.z - v.z) < 0.0001) continue
      const m = vertices.get(key((u.x + v.x) / 2, (u.z + v.z) / 2))
      if (!m) continue
      stitch(u, m, w)
      stitch(m, v, w)
      return
    }
    if (border) {
      edge(a, b)
      edge(b, c)
      edge(c, a)
    }
    emit(a, b, c)
  }
  for (const face of faces) stitch(...face)
  if (border) for (const [a, b] of boundary.values()) border(a, b)
}
