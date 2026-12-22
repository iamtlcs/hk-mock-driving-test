import points from './tram.json'
import { clamp, dist, move, type Pose } from './world'

// Metres along the surveyed clockwise centreline, independent of exam progress.
let length = 0
const sections = points.slice(1).map(([x, z], i) => {
  const [u, v] = points[i]
  const start = length
  length += Math.hypot(x - u, z - v)
  return { x: u, z: v, a: Math.atan2(x - u, z - v), start, end: length }
})
export const trackLength = length
function point(s: number) {
  let lo = 0,
    hi = sections.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (sections[mid].end < s) lo = mid + 1
    else hi = mid
  }
  const k = sections[lo]
  const { x, z } = move(k, clamp(s, k.start, k.end) - k.start)
  return { x, z }
}
export function trackAt(s: number): Pose {
  const a = point(s - 1.6),
    b = point(s + 1.6)
  return { ...point(s), a: Math.atan2(b.x - a.x, b.z - a.z) }
}
// Transport Department stop coordinates projected onto the running track.
export const tramStops = [
  [-162, 1349],
  [-32, 1010],
  [76, 771],
  [18, 554],
].map(([x, z]) => {
  let best = Infinity,
    stop = 0
  for (let s = 0; s < length; s++) {
    const d = dist(point(s), { x, z })
    if (d < best) {
      best = d
      stop = s
    }
  }
  return stop
})

// Only the part of the branch covered by each scene's street mesh.
export const tramRange = (van: boolean) => (van ? [0, 890] : [890, trackLength])
