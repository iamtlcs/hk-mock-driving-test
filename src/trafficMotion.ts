import type { Actor, Frame } from './sim'
import { angle, dist, type Pose } from './world'

export const trafficInterval = 0.05
export const physicsInterval = 1 / 120

const mix = (a: number, b: number, t: number) => a + (b - a) * t

function pose(a: Pose, b: Pose, t: number) {
  return {
    x: mix(a.x, b.x, t),
    z: mix(a.z, b.z, t),
    a: a.a + angle(b.a - a.a) * t,
  }
}

// Array order changes as traffic enters and leaves the scene. Match only
// persistent vehicle IDs and never draw a line to a recycled spawn point.
function vehicles(source: Actor[], other: Actor[], t: number, seconds: number) {
  if (t <= 0 || seconds <= 0 || seconds > 0.5) return source
  const byId = new Map<number, Actor>()
  for (const a of other) if (a.id !== undefined) byId.set(a.id, a)
  return source.map((a) => {
    if (a.id === undefined) return a
    const b = byId.get(a.id)
    if (!b || a.kind !== b.kind || a.style !== b.style) return a
    if (a.x === b.x && a.z === b.z && a.a === b.a) return a
    if (dist(a, b) > 0.25 + seconds * 20) return a
    return { ...a, ...pose(a, b, t), v: mix(a.v, b.v, t) }
  })
}

type Sample = { time: number; actors: Actor[] }

// Traffic runs every six or seven physics steps. Buffer one interval so
// even a fast display can draw between known poses without predicting
// through a stopped vehicle. Keep the driver's camera and controls live.
export class TrafficMotion {
  private previous?: Sample
  private older?: Sample

  capture(time: number, actors: Actor[]) {
    this.older = this.previous
    this.previous = { time, actors }
  }

  sample(actors: Actor[], tick: number, now: number) {
    const at = now - (trafficInterval + physicsInterval)
    const prev = this.previous
    if (!prev || tick <= prev.time) return actors
    if (at < prev.time) {
      if (!this.older || at <= this.older.time) return this.older?.actors ?? prev.actors
      const span = prev.time - this.older.time
      return vehicles(prev.actors, this.older.actors, (prev.time - at) / span, span)
    }
    const span = tick - prev.time
    return vehicles(actors, prev.actors, (tick - at) / span, span)
  }
}

// Scrubbing can move in either direction. Keep discrete cues such as gear,
// indicators and actor membership on the recorded frame until the next one.
export function replayIndex(frames: Frame[], at: number) {
  let lo = 0,
    hi = frames.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (frames[mid].time <= at) lo = mid + 1
    else hi = mid
  }
  return Math.max(0, lo - 1)
}

export function replayFrame(frames: Frame[], at: number) {
  const index = replayIndex(frames, at)
  const a = frames[index],
    b = frames[index + 1]
  if (!b || at <= a.time || a.yard !== b.yard) return a
  const span = b.time - a.time
  // A retry, yard exit or recording gap is a cut, not a drive across town.
  if (span <= 0 || span > 0.5 || dist(a.p, b.p) > 1 + (span * Math.max(a.speed, b.speed)) / 3.6) return a
  const t = (at - a.time) / span
  return {
    ...a,
    time: at,
    p: pose(a.p, b.p, t),
    actors: vehicles(a.actors, b.actors, t, span),
    speed: mix(a.speed, b.speed, t),
    steer: mix(a.steer, b.steer, t),
    rpm: mix(a.rpm, b.rpm, t),
    look: mix(a.look, b.look, t),
    lookUp: mix(a.lookUp ?? 0, b.lookUp ?? 0, t),
    zoom: mix(a.zoom ?? 1, b.zoom ?? 1, t),
  }
}
