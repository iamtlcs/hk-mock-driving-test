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
  // Keep the original random stream for the other streets. Replace the
  // free-position Stadium Path obstacle with a car inside an actual bay.
  const index = parked.findIndex((a) => path.van && a.parkedAt! < 60)
  if (path.van) {
    const bays = path.street.bays.filter((b) => ['915B', '918A', '918B'].includes(b.id))
    const choices = bays
      .map((b) => ({ car: bayCar(b, rand() < 0.5 ? 1 : 0), order: rand() }))
      .sort((a, b) => a.order - b.order)
    const pick = choices.find(({ car }) => !entry || dist(entry, car) >= 12)?.car
    if (pick && (index >= 0 || traffic !== 'low')) {
      pick.parkedAt = path.nearest(pick).s
      if (Math.cos(pick.a - path.at(pick.parkedAt).a) < 0) pick.a += Math.PI
      if (index >= 0) parked[index] = pick
      else parked.push(pick)
    } else if (index >= 0) parked.splice(index, 1)
  } else if (traffic !== 'low') {
    // Hawthorn meters 2801B, 2801A and 2800B. Snap to the simulated
    // left kerb rather than the device coordinates in the carriageway.
    const s = [108, 113, 119][Math.floor(rand() * 3)]
    const a = actor('car', path.laneAt(s, 1.05 - path.widthAt(s, -1)))
    if (!entry || dist(entry, a) >= 12) parked.push({ ...a, style: rand() < 0.5 ? 1 : 0, parkedAt: s })
  }
  return parked
}

// Use the same four corners as the painted bay in the Unity survey. The
// first edge runs along the vehicle, including the angled Stadium Path row.
function bayCar({ corners, id }: Path['street']['bays'][number], style: number): Actor {
  const [[x, z], [u, v], [j, k]] = corners
  return {
    ...actor('car', { x: (x + j) / 2, z: (z + k) / 2, a: Math.atan2(u - x, v - z) }),
    style,
    w: 1.6,
    bay: id,
  }
}

// These bays leave the through lane clear. Keep them in collision checks
// and replays, but don't steer traffic around a car on the far kerb.
export function meteredParking(
  path: Path,
  seed: number,
  traffic: TrafficLevel = 'medium',
  practiceStart?: number,
) {
  const allowed = path.van
    ? ['901B', '904A', '905B', '907B', '913B']
    : ['2996B', '2997A', '2997B', '2998A']
  const entry = path.laneAt(practiceStart ?? 6)
  let state = (seed ^ 0x94acfc17) >>> 0
  const rand = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  return path.street.bays
    .filter((b) => allowed.includes(b.id))
    .map((b) => ({ car: bayCar(b, rand() < 0.5 ? 1 : 0), order: rand() }))
    .filter(({ car }) => dist(entry, car) >= 12)
    .sort((a, b) => a.order - b.order)
    .slice(0, traffic === 'low' ? 1 : traffic === 'medium' ? 2 : 4)
    .map(({ car }) => car)
}
