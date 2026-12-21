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

function surveyedHeight(p: P) {
  for (const grid of insets) {
    const x = p.x - grid.x,
      z = p.z - grid.z
    const edge = Math.min(x, z, grid.rows[0].length - 1 - x, grid.rows.length - 1 - z)
    if (edge <= 0) continue
    const fine = sample(p, grid)
    if (edge >= 12) return fine
    const t = edge / 12,
      coarse = sample(p, base)
    return coarse + (fine - coarse) * t * t * (3 - 2 * t)
  }
  return sample(p, base)
}

export function elevation(p: P) {
  const y = surveyedHeight(p)
  // Smooth the LiDAR rise at the base of the Shan Kwong retaining wall.
  // Blend into the lower carriageway without lowering the bank behind it.
  if (p.x < 320 || p.x > 334 || p.z < 19 || p.z > 61) return y
  const fade = Math.min(1, (p.x - 320) / 4, (334 - p.x) / 5, (p.z - 19) / 6, (61 - p.z) / 11)
  const lower = 50.42 - (p.z - 30) * 0.023
  return y + (lower - y) * fade * fade * (3 - 2 * fade)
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
