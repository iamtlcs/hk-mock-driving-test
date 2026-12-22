import { actor, type Actor } from './traffic'
import { dist, move, type Path, type TrafficLevel } from './world'

// Metres along kerbs where the learner can pull out and return before
// a junction. Avoid the trolley, the two turning heads and repeated legs.
const valley = [
  [39, 58],
  [404, 490],
  [554, 638],
  [705, 735],
  [780, 815],
  [891, 917],
  [1302, 1313],
  [1428, 1448],
  [1691, 1744],
]
const stadium = [
  [39, 53],
  [163, 207],
  [236, 277],
  [440, 459],
  [566, 603],
  [725, 753],
  [888, 947],
  [1020, 1108],
  [1438, 1449],
  [1500, 1525],
]

export function streetParking(
  path: Path,
  seed: number,
  traffic: TrafficLevel = 'medium',
  practiceStart?: number,
) {
  const entry = practiceStart === undefined ? undefined : path.laneAt(practiceStart)
  // Separate stream from moving traffic. Sample once per session.
  let state = (seed ^ 0x65e71b59) >>> 0
  const rand = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  const target = traffic === 'low' ? 2 : traffic === 'high' ? 7 : path.van ? 5 : 4
  const zones = (path.van ? stadium : valley)
    .map(([lo, hi]) => ({ lo, hi, order: rand() }))
    .sort((a, b) => a.order - b.order)
  const parked: Actor[] = []
  for (const { lo, hi } of zones) {
    const kind = rand() < 0.54 ? 'van' : 'car'
    const style = rand() < 0.45 ? 1 : 0
    const offset = Math.floor(rand() * (hi - lo + 1))
    for (let i = 0; i <= hi - lo; i++) {
      const s = lo + ((offset + i) % (hi - lo + 1))
      const w = path.widthAt(s, -1)
      if (w < 3.25 || w > 6.5) continue
      const a = {
        ...actor(kind, path.laneAt(s, -w + (kind === 'van' ? 1.14 : 1.05))),
        style,
        parkedAt: s,
      }
      if (
        (entry && dist(entry, a) < 12) ||
        path.controls.some((c) => dist(c, a) < 18) ||
        path.crossings.some((c) => dist(path.at(c.s), a) < 13) ||
        parked.some((b) => dist(a, b) < 42)
      )
        continue
      // Sample both ends as well as the middle. A width estimate can
      // reach through a driveway, across the road or onto the pavement.
      if (
        ![-a.l / 2, 0, a.l / 2].every((d) => {
          const kerb = move(a, d, -a.w / 2)
          return (
            path.onRoad(kerb) &&
            !path.onRoad(move(kerb, 0, -0.55)) &&
            path.onRoad(move(a, d, a.w / 2)) &&
            !path.touchesMark(kerb, 1040, 0.55)
          )
        })
      )
        continue
      parked.push(a)
      break
    }
    if (parked.length === target) break
  }
  return parked
}
