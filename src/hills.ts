import type { P } from './world'
import type { Batch, XYZ } from './surveyBake'

type Density = (x: number, z: number) => number
type Height = (p: P) => number

// Use the same edge alignment for the rendered ground and tree roots.
export function terrainCell(x: number, z: number, n: number, height: Height, density: Density) {
  return (i: number, j: number): XYZ => {
    const u = x - 5 + (10 * i) / n,
      v = z - 5 + (10 * j) / n
    let h = height({ x: u, z: v })
    if (n > 1) {
      // Match every edge vertex to the neighbouring coarser chord.
      const align = (t: number, steps: number, at: (s: number) => number) => {
        if (steps >= n) return h
        const v = (t * steps) / n,
          k = Math.floor(v)
        if (k === v) return h
        return at(k / steps) * (k + 1 - v) + at((k + 1) / steps) * (v - k)
      }
      if (i === 0 || i === n)
        h = align(j, density(2 * u - x, z), (t) => height({ x: u, z: z - 5 + 10 * t }))
      else if (j === 0 || j === n)
        h = align(i, density(x, 2 * v - z), (t) => height({ x: x - 5 + 10 * t, z: v }))
    }
    return [u, h - 0.8, v]
  }
}

// Sample the same two triangles Unity uses for each subdivision.
export function forestFloor(p: P, van: boolean, height: Height, density: Density) {
  const offset = van ? 0 : 5
  const x = 10 * Math.round(p.x / 10),
    z = 10 * Math.round((p.z - offset) / 10) + offset
  const n = density(x, z)
  const vertex = terrainCell(x, z, n, height, density)
  const u = ((p.x - x + 5) * n) / 10,
    v = ((p.z - z + 5) * n) / 10
  const i = Math.floor(u),
    j = Math.floor(v)
  const a = u - i,
    b = v - j
  const third = a > b ? vertex(i + 1, j) : vertex(i, j + 1)
  return (
    (1 - Math.max(a, b)) * vertex(i, j)[1] +
    Math.min(a, b) * vertex(i + 1, j + 1)[1] +
    Math.abs(a - b) * third[1]
  )
}

// Only the finished road mesh determines which neighbouring cells are
// refined. Seat the flared trunk below its downhill edge after that pass.
export function groundTrees(batch: Batch, van: boolean, height: Height, density: Density) {
  const { positions: p, uv } = batch
  for (let k = 0; k < uv.length; k += 8) {
    if (uv[k] !== -30) continue
    const i = (k / 8) * 12
    const x = (p[i] + p[i + 3]) / 2,
      z = (p[i + 2] + p[i + 5]) / 2
    const y = (p[i + 1] + p[i + 4]) / 2
    const size = p[i + 7] - y
    if (size < 3) continue
    const base = forestFloor({ x, z }, van, height, density)
    let low = base
    for (let j = 0; j < 8; j++) {
      const a = (j * Math.PI) / 4
      const foot = { x: x + Math.cos(a) * size * 0.055, z: z + Math.sin(a) * size * 0.055 }
      low = Math.min(low, forestFloor(foot, van, height, density))
    }
    // Move a floating tree as a unit, then extend only the trunk on slopes.
    const drop = Math.max(0, y - base)
    p[i + 7] -= drop
    p[i + 10] -= drop
    p[i + 1] = p[i + 4] = Math.min(y, low - 0.09)
  }
}

// A tree anchor on a wall leaves its roots hanging above the lower street.
export function stableTreeBase(p: P, height: (p: P) => number) {
  const h = height(p)
  for (const d of [-1.6, 1.6]) {
    if (
      Math.abs(height({ x: p.x + d, z: p.z }) - h) > 1.55 ||
      Math.abs(height({ x: p.x, z: p.z + d }) - h) > 1.55
    )
      return false
  }
  return true
}
