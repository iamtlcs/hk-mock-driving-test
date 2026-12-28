import { clamp, dist, forward, lateral, move, type Pose, type Path, type TrafficLevel } from './world'
import { hawthornParking, type Actor } from './traffic'
import { walkerStyles } from './actorModels'

type Crossing = Path['crossings'][number]
type Journey = { fromRight: boolean; metres: number; wait: number }

function walker(p: Pose, v: number, style: number, lift: number): Actor {
  return { ...p, kind: 'walker', w: 0.56, l: 0.55, v, style: style % walkerStyles, lift }
}

export function pavementWalkers(path: Path, near: Pose, time: number) {
  const people: Actor[] = []
  path.walks.forEach(({ parts, length, count }, i) => {
    if (!parts.length || dist(near, parts[0]) > length + 95) return
    for (let j = 0; j < count; j++) {
      const id = i * 29 + j,
        speed = 0.96 + ((id * 7) % 10) * 0.054
      // Keep neighbouring walkers apart even when two paths share an endpoint.
      const margin = 0.85
      const end = length / count - 2 * margin,
        period = end + speed * 2
      const t = (time * speed + id * 17.13) % (period * 2)
      const back = t >= period
      const u = Math.min(end, t % period)
      const s = (j * length) / count + margin + (back ? end - u : u)
      const at = (d: number) => {
        const k = parts.find((k) => d <= k.start + k.len) ?? parts.at(-1)!
        return move(k, d - k.start)
      }
      const pos = at(s)
      const before = at(Math.max(0, s - 0.48)),
        after = at(Math.min(length, s + 0.48))
      pos.a = Math.atan2(after.x - before.x, after.z - before.z)
      if (dist(near, pos) > 90) continue
      // Turn on the spot during the pause instead of flipping by 180°.
      const tTurn = clamp(((t % period) - end) / (speed * 2), 0, 1)
      pos.a += Math.PI * (Number(back) + tTurn * tTurn * (3 - 2 * tTurn))
      people.push(walker(pos, u < end ? speed : 0, id * 7, 0.126))
    }
  })
  return people
}

export function crossingWalker(c: Crossing, metres: number, fromRight: boolean, moving: boolean) {
  const d = fromRight ? c.span + 0.7 - metres : metres - 0.7
  const p = move(c.left, d)
  if (fromRight) p.a += Math.PI
  const a = walker(p, moving ? crossingSpeed(c) : 0, c.id, clamp(Math.max(-d, d - c.span), 0, 0.6) * 0.2)
  a.crossing = c.id
  return a
}
const crossingSpeed = (c: Crossing) =>
  c.kind === 30 ? Math.max(1.35, (c.span + 1.4) / 8.5) : 1.18 + (c.id % 4) * 0.09

// Signalised, zebra and informal crossings have distinct departure decisions.
// A waiting pedestrian stays on the kerb until a safe gap opens. Once crossing,
// vehicles must yield, even if the signal changes partway through.
export class Pedestrians {
  journeys = new Map<number, Journey>()
  step(path: Path, driver: Pose, speed: number, time: number, elapsed: number, traffic: Actor[]) {
    const people = pavementWalkers(path, driver, time)
    for (const c of path.uniqueCrossings) {
      if (dist(c.center, driver) > 108) {
        this.journeys.delete(c.id)
        continue
      }
      // Use only a sample of the numerous informal pedestrian links.
      if (c.kind === 33 && (c.id % 3 !== 0 || c.s < 25)) continue
      let j = this.journeys.get(c.id)
      if (!j) {
        j = { fromRight: c.id % 2 === 0, metres: 0, wait: c.kind === 33 ? 4 + (c.id % 9) : 1.2 }
        this.journeys.set(c.id, j)
      }
      const dt = clamp(elapsed, 0, 0.5)
      const len = c.span + 1.4
      if (j.metres >= len) {
        j.fromRight = !j.fromRight
        j.metres = 0
        j.wait = c.kind === 33 ? 34 : 10 + (c.id % 6)
      }
      if (!j.metres) {
        j.wait -= dt
        const t = (time + c.stop * 0.068) % 29
        const signal = c.kind !== 30 || (t >= 17.35 && t < 18.2)
        const risk = (p: Pose, v: number, l: number) => {
          const d = forward(p, c.center) - l / 2
          if (Math.abs(lateral(p, c.center)) > c.span / 2 + 1.2 || d < -l - 2) return false
          if (d < 2.15) return true
          return (
            v > 0.3 &&
            d < (c.kind >= 32 ? v * (len / crossingSpeed(c) + 0.8) : v * 0.8 + (v * v) / 7 + 2)
          )
        }
        if (
          j.wait <= 0 &&
          signal &&
          !risk(driver, speed, path.van ? 5.27 : 4.15) &&
          !traffic.some((a) => a.kind !== 'walker' && risk(a, a.v, a.l))
        )
          j.metres = 0.001
      }
      if (j.metres > 0) j.metres = Math.min(len, j.metres + dt * crossingSpeed(c))
      people.push(crossingWalker(c, j.metres, j.fromRight, j.metres > 0 && j.metres < len))
    }
    return people
  }
}

// Unmarked gaps between guard rails with pavement on both sides. Distances
// are along the route, outside the signal, tram and turning-head exercises.
const carPractice = { start: 295, crossing: 342 }
const vanPractice = { start: 1773, crossing: 1828 }
export const pedestrianPractice = (van: boolean) => (van ? vanPractice : carPractice)

const midblockSites = {
  car: [406, 460, 572, 744, 877, 190, carPractice.crossing],
  van: [185, 303, 585, 1710, vanPractice.crossing, 152],
}

function crossingSite(path: Path, s: number, fromRight: boolean, style: number) {
  const center = path.at(s)
  const kerb = (side: number) => {
    let d = 0
    while (d < 7 && path.onRoad(move(center, 0, side * d))) d += 0.1
    return d
  }
  const left = kerb(-1),
    right = kerb(1)
  const start = move(center, 0, fromRight ? right + 0.7 : -left - 0.7)
  start.a += ((fromRight ? -1 : 1) * Math.PI) / 2
  return {
    s,
    center,
    start,
    length: left + right + 1.4,
    style,
    metres: 0,
    pace: 1.42 + (style % 7) * 0.1,
  }
}

// Several people may wait at the kerb, but at most one steps into the
// road. A blocked approach leaves another opportunity later on the drive.
export class MidblockCrossing {
  readonly sites: ReturnType<typeof crossingSite>[]
  private started = false

  constructor(
    path: Path,
    seed: number,
    traffic: TrafficLevel,
    parked: Actor[],
    start: number,
    preferred?: number,
  ) {
    let state = (seed ^ 0xf17539ce) >>> 0
    const rand = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
    this.sites = midblockSites[path.van ? 'van' : 'car']
      .map((s) => ({
        s,
        order: rand(),
        fromRight: rand() < 0.5,
        style: Math.floor(rand() * walkerStyles),
      }))
      .filter(({ s, fromRight }) => {
        if (s <= start + 45) return false
        const center = path.at(s)
        // Keep the departure kerb in view. Parking across the road only
        // needs to leave room for the pedestrian to reach that pavement.
        return parked.every((a) => {
          const sameSide = fromRight ? lateral(center, a) > 0 : lateral(center, a) <= 0
          return dist(center, a) > (sameSide ? 24 : 12)
        })
      })
      // A guided exercise prioritises a nearby kerb. It still waits for a
      // clear gap and never forces a pedestrian out in front of traffic.
      .sort((a, b) => Number(b.s === preferred) - Number(a.s === preferred) || a.order - b.order)
      .slice(0, traffic === 'low' ? 1 : traffic === 'medium' ? 3 : undefined)
      .map(({ s, fromRight, style }) => crossingSite(path, s, fromRight, style))
  }

  step(driver: Pose, speed: number, elapsed: number, traffic: Actor[], people: Actor[]) {
    const dt = clamp(elapsed, 0, 0.5)
    for (const site of this.sites) {
      const { s, center, start, length, style, pace } = site
      if (dist(driver, center) > 100 && (!site.metres || site.metres >= length)) continue
      const ahead = forward(driver, center)
      // Leave a usable observation window even when the stopping distance
      // exceeds the usual time to reach the crossing.
      const stopping = Math.max(16, 5 + speed * 1.2 + (speed * speed) / 6)
      const canStart =
        !this.started &&
        dt > 0 &&
        speed > 1 &&
        ahead <= stopping + Math.max(6, speed * 1.2) &&
        ahead >= stopping &&
        Math.abs(lateral(driver, center)) < Math.max(5, ahead * 0.4) &&
        Math.cos(driver.a - center.a) > 0.83 &&
        !traffic.some(
          (a) =>
            a.kind !== 'walker' &&
            Math.abs(lateral(center, a)) < 8 &&
            Math.abs(forward(center, a)) <
              a.l / 2 + 4 + (forward(a, center) > 0 ? (a.v * a.v) / 5 + a.v * 0.5 : 0),
        )
      if (canStart) this.started = true
      if (canStart || site.metres > 0) site.metres = Math.min(length, site.metres + dt * pace)
      const d = site.metres
      const lift = clamp(0.7 - Math.min(d, length - d), 0, 0.63) * 0.2
      const a = walker(move(start, d), d > 0 && d < length ? pace : 0, style, lift)
      // Negative crossing IDs are route metres, distinct from survey IDs.
      a.crossing = -s
      people.push(a)
    }
  }
}

export function previewPeople(path: Path, p: Pose, s: number) {
  const c = path.crossings.find((c) => c.kind <= 31 && c.s >= s && c.s < s + 25)
  const time = c?.kind === 30 ? (21.3 - ((c.stop * 0.068) % 29) + 29) % 29 : 3.4
  const actors = pavementWalkers(path, p, time)
  if (!path.van && dist(p, path.at(0)) < 115) actors.push(...hawthornParking())
  if (c) actors.push(crossingWalker(c, (c.span + 1.4) * 0.39, false, true))
  return { time, actors }
}
