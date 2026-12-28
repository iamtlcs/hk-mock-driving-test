// Drive with normal controls. This checks reachability, not exam scores or observations.
import { defaults, move, lane, lateral, forward, dist, angle, phase } from '../src/world.ts'
import { clearance } from '../src/sim.ts'
import { Session } from './referencePhysics.ts'
export function driveRoute(van, native, traffic = 'medium', seed = 0) {
  const s = new Session({ ...defaults, manual: false, van, traffic }, undefined, seed),
    p = s.path
  if (native) {
    s.native = native
    s.distance = native.clearance
  }
  const end = p.length - 2
  s.drive.hand = false
  const w = s.drive.v.wheelbase
  let track = 6,
    stops = new Set(),
    wait = 0
  // Fit the passing trajectory to the actual parked body in this drive.
  const passes = s.parked.map((a) => [
    a.parkedAt,
    Math.max(lane, lateral(p.laneAt(a.parkedAt, 0), a) + (a.w + s.drive.v.width) / 2 + 0.66),
  ])
  const aim = (t) => {
    let x = lane
    for (const [a, d] of passes) {
      const y = Math.abs(t - a)
      if (y < 19) x = lane + (d - lane) * Math.min(1, (19 - y) / 12)
    }
    if (t > 310 && t < 395) {
      const cart = s.actors.find((a) => a.kind === 'cart')
      const ds = cart ? dist(p.laneAt(t), cart) : Infinity
      if (ds < 13) x = Math.max(x, lane + 1.5 * Math.min(1, (13 - ds) / 9))
    }
    return p.laneAt(t, x)
  }
  for (let count = 0; count < 15000 && !s.done && !s.blocked; count++) {
    let nearest = Infinity,
      best = track
    for (let t = track; t < track + 3; t += 0.1) {
      const q = aim(t),
        d = dist(s.pose, q)
      if (d < nearest) {
        nearest = d
        best = t
      }
    }
    track = best
    if (count % 10 === 0)
      for (let j = 0; j < s.actors.length; j++) {
        const a = s.actors[j]
        for (const b of s.actors.slice(j + 1))
          if (dist(a, b) < 12 && clearance(a, a.w, a.l, b) < 0)
            throw Error(a.kind + ' overlaps ' + b.kind + ' near ' + s.progress + ' m')
      }
    const v = s.drive.speed,
      rear = move(s.pose, -w / 2)
    const tight = [157, 278, 970, 1592, 1622, 1743, 109, 1936, 1960].some(
      (t) => Math.abs(track - t) < 24,
    )
    const look = tight ? 3.55 : Math.max(4, Math.min(6, v * 0.9))
    let t = track
    while (t < track + 23 && dist(aim(t), rear) < look) t += 0.125
    const q = aim(t)
    // Pure pursuit from the rear axle to a point ahead on the lane.
    const wheel = Math.atan2(2 * w * lateral(rear, q), dist(rear, q) ** 2)
    let desired = tight ? 3.1 : 5
    const straight = aim(track + 14)
    if (Math.abs(angle(straight.a - s.pose.a)) > 0.18) desired = 3.1
    if (track > end - 5) desired = 0
    // At the first junction allow the crossing and the lane we are
    // turning across to clear before moving off from the stop line.
    const first = p.controls[0].s
    if (
      track < first &&
      first - track < 13 &&
      s.actors.some((b) => {
        if (b.kind === 'walker')
          return b.crossing !== undefined && b.v > 0 && dist(b, p.at(first + 5)) < 9
        if (van || b.id === undefined) return false
        if (b.id <= -5) {
          const merge = p.laneAt(159)
          return dist(b, merge) < 9 || (forward(b, merge) > 0 && dist(b, merge) < 40 && b.v > 0.1)
        }
        if (b.v < 0.1) return false
        const fork = p.at(first + 10)
        return dist(b, fork) < 6 + b.v * 6.5 && forward(b, fork) > -4 && Math.abs(lateral(b, fork)) < 7
      })
    )
      desired = Math.min(desired, Math.sqrt(Math.max(0, first - track - s.drive.v.length / 2 - 1) * 3.5))
    // Give way to Link Road through traffic before entering the slip merge.
    const merge = p.controls.find((c) => c.kind === 'give')
    if (van && merge && track < merge.s && merge.s - track < 16) {
      const target = p.laneAt(430)
      if (s.actors.some((b) => b.id <= -5 && forward(b, target) > -5 && dist(b, target) < 9 + b.v * 6))
        desired = Math.min(
          desired,
          Math.sqrt(Math.max(0, merge.s - track - s.drive.v.length / 2 - 1) * 3.5),
        )
    }
    for (const [stop] of passes) {
      if (
        stop - track > 10 &&
        stop - track < 36 &&
        s.actors.some(
          (b) =>
            b.id !== undefined &&
            ['taxi', 'car', 'scooter', 'bus', 'school', 'coach', 'green'].includes(b.kind) &&
            Math.cos(b.a - s.pose.a) < -0.8 &&
            forward(s.pose, b) > -4 &&
            forward(s.pose, b) < 65 &&
            Math.abs(lateral(s.pose, b)) < 12,
        )
      ) {
        desired = Math.min(desired, Math.sqrt(Math.max(0, stop - track - 22) * 4))
      }
    }
    for (const c of p.controls) {
      const gap = c.s - track - s.drive.v.length / 2 - 1
      if (gap < -0.4 || gap > 21) continue
      if (c.kind === 'stop' && !stops.has(c)) {
        if (v < 0.15 && gap < 0.6) stops.add(c)
        desired = Math.min(desired, Math.sqrt(Math.max(0, gap) * 3.5))
      }
      // On the Holly Road pass, wait at the light for vehicles already
      // committed to the opposing Blue Pool turn to clear the box.
      const turning =
        !van && c.s > 1640 && s.actors.some((b) => b.id >= 0 && dist(b, p.at(278, 2.16)) < 17)
      if (c.kind === 'light' && (turning || phase(c.signalKey ?? c.s, s.time) !== 'green'))
        desired = Math.min(desired, Math.sqrt(Math.max(0, gap) * 3.5))
    }
    for (const b of s.actors) {
      // Follow the lane through the hairpin where the leader can be
      // almost perpendicular to the vehicle entering the bend.
      if (b.id <= -5 && dist(s.pose, b) < 15 && !van && track > 236 && track < 301) {
        const next = p.nearest(b, b.a, track)
        if (next.s > track && next.s < track + 32)
          desired = Math.min(desired, Math.sqrt(3.5 * Math.max(0, dist(s.pose, b) - 7)))
      }
      const gap = forward(s.pose, b) - s.drive.v.length / 2 - b.l / 2 - 2.2
      if (gap < -2.2 || gap > 17) continue
      if (
        ((b.kind === 'taxi' || b.kind === 'scooter' || (b.kind === 'car' && b.id !== undefined)) &&
          Math.abs(angle(b.a - s.pose.a)) < 1 &&
          Math.abs(lateral(s.pose, b)) < 1.9) ||
        (b.kind === 'walker' && b.crossing !== undefined && b.v > 0 && Math.abs(lateral(s.pose, b)) < 6)
      )
        desired = Math.min(desired, Math.sqrt(Math.max(0, gap) * 3.5))
    }
    if (track > end - 5 && Math.abs(v) < 0.15) break
    if (v < 0.1) wait += 0.05
    else wait = 0
    if (wait > 65 || nearest > 10) break
    s.input = {
      analog: true,
      steer: Math.min(1, Math.max(-1, wheel / 0.61)),
      clutch: 0,
      brake: desired < 0.1 && v < 0.55 ? 1 : Math.max(0, Math.min(1, (v - desired) * 0.95)),
      throttle: Math.min(1, Math.max(0, (desired - v) * 1.3)),
    }
    for (let j = 0; j < 6; j++) s.step()
  }

  const label = van ? 'Light goods' : 'Private car'
  const where = label + ' near ' + Math.round(s.progress) + ' m on ' + s.road
  if (s.blocked || s.wrong || !s.done) {
    const reason =
      s.blocked || (s.wrong ? 'off route' : wait > 65 ? 'stationary for 65s' : 'did not finish')
    throw Error(where + ' · ' + reason)
  }
  const incidents = s.events.filter((e) => ['kerb', 'route'].includes(e.item))
  if (incidents.length) throw Error(where + ' ' + JSON.stringify(incidents))
  return label + ' finished in ' + Math.round(s.time) + ' simulated seconds'
}

// Keep going after a failed drive so one bad junction doesn't hide the others.
export function stressRoutes(native) {
  const results = []
  for (const seed of [0, 1, 17, 62, 315, 9001, 273924082]) {
    for (const van of [false, true]) {
      for (const traffic of ['low', 'medium', 'high']) {
        const run = { seed, van, traffic }
        try {
          results.push({ ...run, ok: true, message: driveRoute(van, native, traffic, seed) })
        } catch (error) {
          results.push({ ...run, ok: false, message: error.message })
        }
      }
    }
  }
  return results
}
