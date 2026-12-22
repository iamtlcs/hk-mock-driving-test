import type { P } from './world'
import { detailedCell } from './elevation'

// Match the diagonal split of the ground quads on the distant 10 m grid.
// Sampling only the smooth height field can leave a trunk above the mesh.
export function forestFloor(p: P, van: boolean, height: (p: P) => number, fine = detailedCell) {
  const offset = van ? 0 : 5
  const x = 10 * Math.round(p.x / 10),
    z = 10 * Math.round((p.z - offset) / 10) + offset
  if (fine({ x, z })) return height(p)
  const u = (p.x - x + 5) / 10,
    v = (p.z - z + 5) / 10
  const third = u > v ? { x: x + 5, z: z - 5 } : { x: x - 5, z: z + 5 }
  return (
    (1 - Math.max(u, v)) * height({ x: x - 5, z: z - 5 }) +
    Math.min(u, v) * height({ x: x + 5, z: z + 5 }) +
    Math.abs(u - v) * height(third)
  )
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
