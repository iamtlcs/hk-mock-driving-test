import { clamp } from './world'

// The survey baseline changes lanes and sometimes follows a tram track.
// [route metres, lateral metres] sampled halfway between the longitudinal
// marks (1101/1104) and kerbs in streets.json and streetInfill.json.
// Only use these corrections on the affected approaches.
type Profile = [number, number][]
const singWoo: Profile = [
  [1030, -2.1],
  [1045, -2.76],
  [1060, -3.42],
  [1075, -2.78],
  [1090, -2.09],
  [1106, -1.67],
  [1128, -1.9],
  [1155, -2.12],
  [1178, -3.85],
  [1186, -4.38],
  [1216, -2.1],
]
const bluePoolOpposite: Profile = [
  [590, 2.16],
  [627, 4.08],
  [687, 4.6],
  [726, 4.85],
  [758, 2.16],
]
const leighton: Profile = [
  [445, -1.92],
  [454, -1.83],
  [477, -3.13],
  [500, -1.92],
  [535, -2.5],
  [552, -3.03],
  [579, -3.32],
  [608, -3.48],
  [630, -3.6],
  [657, -2.95],
  [683, -2],
  [721, -1.34],
  [771, -1.34],
  [800, -1.92],
]
const leightonOpposite: Profile = [
  [546, 2.16],
  [568, 3.73],
  [596, 3.71],
  [620, 3.43],
  [655, 3.76],
  [676, 4.03],
  [707, 2.16],
]
const wongNaiChung: Profile = [
  [850, -1.92],
  [885, -0.32],
  [917, -0.48],
  [970, -1.02],
  [1000, -1.02],
  [1045, -0.65],
  [1090, -0.48],
  [1142, -0.37],
  [1174, -0.12],
  [1215, -1.92],
]
const broadwood: Profile = [
  [1316, -1.92],
  [1332, -2.25],
  [1356, -3.77],
  [1374, -3.8],
  [1400, -1.92],
]

function blend(t: number) {
  return t * t * (3 - 2 * t)
}

function offset(profile: Profile, s: number) {
  if (s < profile[0][0] || s > profile[profile.length - 1][0]) return
  for (let i = 1; i < profile.length; i++) {
    const [end, b] = profile[i]
    if (s > end) continue
    const [start, a] = profile[i - 1]
    return a + (b - a) * blend((s - start) / (end - start))
  }
}

export function laneCentre(van: boolean, s: number, opposing: boolean) {
  if (opposing) return offset(van ? leightonOpposite : bluePoolOpposite, s)
  if (!van) return offset(singWoo, s)
  return offset(leighton, s) ?? offset(wongNaiChung, s) ?? offset(broadwood, s)
}

export type LaneChange = {
  start: number
  end: number
  shift: number
  signalOut: boolean
  signalBack: boolean
}

// Only the uninterrupted adjacent lanes. Finish the return before
// the next junction. Timing is distance based so a stopped car never slides.
const singWooChange = { start: 1042, end: 1138, shift: 3.15 }
const beforeLight = { start: 896, end: 1140, shift: 2.86 }
const afterLight = { start: 996, end: 1140, shift: 2.96 }
export function changeZone(van: boolean, early: boolean) {
  // On Wong Nai Chung, stay in one lane through the 973 m crossing.
  return van ? (early ? beforeLight : afterLight) : singWooChange
}
const ramp = 30
export const notice = 11
export function laneShift(change: LaneChange, s: number) {
  return change.shift * blend(clamp(Math.min(s - change.start, change.end - s) / ramp, 0, 1))
}
export function laneSignal(change: LaneChange, s: number) {
  if (change.signalOut && s >= change.start - notice && s < change.start + ramp)
    return change.shift > 0 ? 1 : -1
  if (change.signalBack && s >= change.end - ramp - notice && s < change.end)
    return change.shift > 0 ? -1 : 1
}
