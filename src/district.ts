// Offline only. Ground-floor measurements belong to specific edges. Where the
// original atlases stop, fit a nearby building's proportions to the survey ring.
import type { Batch, XYZ } from './surveyBake'
import buildings from './buildings.json'
import elevations from './facadeSurvey.json'
import podiums from './podiumSurvey.json'
import mesh from './streetMeshes.json'
import { shops } from './storefronts'
import { signalSight } from './signalSight'
import { dist, insideBox, move, type P, type Path, type Pose } from './world'

type Upper = [wall: string, shade: string, bays: number, pitch: number, treatment: number]
type Base = [trim: string, stone: string, bays: number, openings: number, vivid: boolean]
export type BlockProfile = {
  upper: Upper | undefined
  base: Base | undefined
  clear: boolean
  commercial: boolean
  source: number | undefined
}
type Ring = [number, number[][]]
export const blockReach = 135

// Test against the surrounding road triangles too. The driving kerbs stop
// before most of the second block. Index by northing to keep baking cheap.
export function surfaceAt(triangles: number[][][]) {
  const strips = new Map<number, number[][][]>()
  for (const t of triangles) {
    const rows = t.map(([, z]) => Math.floor(z / 8))
    for (let i = Math.min(...rows); i <= Math.max(...rows); i++) {
      if (!strips.has(i)) strips.set(i, [])
      strips.get(i)!.push(t)
    }
  }
  return (p: P) => {
    const side = ([x, z]: number[], [u, v]: number[]) => (u - x) * (p.z - z) - (v - z) * (p.x - x)
    for (const [a, b, c] of strips.get(Math.floor(p.z / 8)) ?? []) {
      const ab = side(a, b),
        bc = side(b, c),
        ca = side(c, a)
      if (Math.min(ab, bc, ca) >= 0 || Math.max(ab, bc, ca) <= 0) return true
    }
    return false
  }
}

export function districtRoad(path: Path) {
  const outer = surfaceAt(mesh[path.van ? 'van' : 'car'].outerRoad)
  return (p: P) => path.onRoad(p) || outer(p)
}

function wall(ring: number[][], i: number) {
  const [x, z] = ring[i - 1],
    [u, v] = ring[i]
  const width = Math.hypot(u - x, v - z)
  return { x: (x + u) / 2, z: (z + v) / 2, width, nx: (z - v) / width, nz: (u - x) / width }
}

export function blockProfiles(path: Path) {
  const key = path.van ? 'van' : 'car'
  const blocks = buildings[key] as Ring[]
  const measured = elevations[key] as unknown as Record<
    number,
    [string, number, number, Record<number, Upper>]
  >
  const podium = podiums[key] as unknown as Record<number, Record<number, Base>>
  const road = districtRoad(path)
  const blocked = signalSight(path)
  const fitted = new Set(shops[key].map(([id, edge]) => id + ',' + edge))
  // Score actual measured neighbours only. Never propagate a guess to
  // another street or rescale the surveyed footprints or roof heights.
  const sources = blocks.flatMap(([height, ring], id) => {
    const faces = Object.entries(measured[id]?.[3] ?? {})
      .map(([index, upper]) => ({
        ...wall(ring, +index),
        upper,
        base: podium[id]?.[+index],
      }))
      .filter((f) => f.width >= 3 && f.width <= 65)
    if (!faces.length) return []
    const x = faces.reduce((s, f) => s + f.x, 0) / faces.length
    const z = faces.reduce((s, f) => s + f.z, 0) / faces.length
    return [{ x, z, height, id, faces }]
  })
  return (id: number, center: P, ring = blocks[id][1]) => {
    const height = blocks[id][0]
    const walls = ring.slice(1).map((_, j) => wall(ring, j + 1))
    if (!walls.some((w) => path.nearest(w).d <= blockReach)) return
    let best = Infinity,
      model: (typeof sources)[number] | undefined
    for (const s of sources) {
      const d = dist(center, s)
      if (d > 190) continue
      const score = d + 37 * Math.abs(Math.log((height + 3) / (s.height + 3)))
      if (s.id === id || score < best) {
        best = score
        model = s
      }
      if (s.id === id) break
    }
    return (edge: number): BlockProfile | undefined => {
      const w = walls[edge - 1]
      if (w.width < 2.4) return
      const near = path.nearest(w)
      if (near.d > blockReach) return
      const out = (depth: number, x = 0) => ({
        x: w.x + w.nx * depth + w.nz * x,
        z: w.z + w.nz * depth - w.nx * x,
      })
      const street = [2, 4, 7, 10, 14].some((d) => road(out(d)))
      const own = measured[id]?.[3][edge]
      const direct = podium[id]?.[edge]
      let upper = own,
        base = direct
      if (model && (!own || !base)) {
        let score = Infinity
        for (const f of model.faces) {
          // Match the orientation of the return walls as well as bay width.
          const cost =
            Math.abs(Math.log(w.width / f.width)) +
            0.7 * (1 - w.nx * f.nx - w.nz * f.nz) +
            (!f.base && !direct ? 1 : 0)
          if (cost >= score) continue
          score = cost
          if (!own) {
            const [color, shade, n, pitch, kind] = f.upper
            upper = [
              color,
              shade,
              n ? Math.max(1, Math.round(w.width * Math.min(n / f.width, 1 / 1.5))) : 0,
              pitch,
              kind,
            ]
          }
          base = direct ?? f.base
        }
      }
      const exposed = street && height >= 4 && w.width >= 3 && w.width <= 65
      const fittedShop = fitted.has(id + ',' + edge)
      let clear = exposed && !fittedShop && w.width >= 3.2
      const steps = Math.ceil(w.width / 0.45)
      for (let i = 0; clear && i <= steps; i++) {
        const x = w.width * (i / steps - 0.5)
        const p = out(0.85, x)
        if (road(p) || road(out(0.4, x)) || blocked(p, 0)) clear = false
      }
      // Never infer business names. Use display windows on mixed-use
      // streets only, keeping the school and hillside boundaries quiet.
      const commercial = path.van
        ? w.x < 140 && w.z > 1190
        : (w.x > 261 && w.z > 245 && w.z < 418) || (w.x < 210 && w.z > 425 && w.z < 558)
      return {
        upper,
        base: exposed && !fittedShop ? base : undefined,
        clear,
        commercial,
        source: own ? id : model?.id,
      }
    }
  }
}

// Trace the exposed perimeter of the surrounding carriageways. Sheet seams,
// lane joins and driveways with no mapped pavement must stay open.
export function sideStreets(path: Path, batch: (p: P) => Batch, lamp: (p: Pose, side: number) => void) {
  const key = path.van ? 'van' : 'car'
  const geo = mesh[key]
  const blocks = buildings[key] as Ring[]
  const road = districtRoad(path)
  const paved = surfaceAt(geo.outerPaving)
  const blocked = signalSight(path)
  const lamps = geo.lamps.map(([x, z]) => ({ x, z }))
  const drains: Pose[] = []
  const border = new Map<string, number[][]>()
  for (const tri of geo.outerRoad)
    for (let i = 0; i < 3; i++) {
      const a = tri[i],
        b = tri[(i + 1) % 3]
      const edge = [a, b].sort().join(',')
      if (!border.delete(edge)) border.set(edge, [a, b, tri[(i + 2) % 3]])
    }
  const vertex = (p: P, h: number): XYZ => [p.x, path.height(p) + h, p.z]
  for (const [[x, z], [u, v], [r, t]] of border.values()) {
    const len = Math.hypot(u - x, v - z)
    if (len < 0.35) continue
    const side = Math.sign((t - z) * (u - x) - (r - x) * (v - z))
    const start = { x, z, a: Math.atan2(u - x, v - z) }
    const steps = Math.ceil(len / 2.4)
    for (let i = 0; i < steps; i++) {
      const a = move(start, (len * i) / steps),
        b = move(start, (len * (i + 1)) / steps)
      const mid = move(start, (len * (i + 0.5)) / steps)
      if (path.nearest(mid).d > blockReach) continue
      const foot = move(mid, 0, side * 0.48)
      if (!paved(foot) || road(foot) || !road(move(mid, 0, -side * 0.36))) continue
      const cell = batch(mid)
      cell.quad(vertex(a, -0.11), vertex(b, -0.11), vertex(b, 0.12), vertex(a, 0.12), '7e7770')
      cell.quad(
        vertex(a, 0.12),
        vertex(b, 0.12),
        vertex(move(b, 0, side * 0.16), 0.12),
        vertex(move(a, 0, side * 0.16), 0.12),
        'd3cabb',
      )
      if (len < 4) continue
      const drain = move(mid, 0, -side * 0.34)
      if (!path.onRoad(drain) && drains.every((p) => dist(p, drain) > 18)) drains.push(drain)
      if (lamps.some((p) => dist(p, foot) < 24) || blocked(foot, 0.4)) continue
      if (![1, -1].every((offset) => paved(move(foot, offset)) && !road(move(foot, offset)))) continue
      if (blocks.some(([, ring]) => insideBox(foot, ring))) continue
      lamps.push(foot)
      lamp(foot, side)

      // Keep a clear walking strip behind the occasional litter bin.
      const bin = move(foot, 0.87)
      if (Math.sin(foot.x * 3 + foot.z) < 0 || blocked(bin, 0.65)) continue
      const room = [-0.32, 0.32].every((along) =>
        [-0.32, 0.32, 1.5].every((across) => {
          const p = move(bin, along, side * across)
          return paved(p) && !road(p) && !blocks.some(([, ring]) => insideBox(p, ring))
        }),
      )
      if (!room) continue
      const y = path.height(bin) + 0.08
      cell.round(bin, y, 0.23, 0.29, 0.79, 'cf591e', 'y', 0, 8)
      cell.round(bin, y + 0.79, 0.28, 0.28, 0.18, '383531', 'y', 0, 8)
      cell.round(bin, y + 0.97, 0.3, 0.23, 0.1, 'ef7625', 'y', 0, 8)
    }
  }
  return drains
}
