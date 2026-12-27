import survey from './facadeSurvey.json'
import { dist, type P, type Path } from './world'

// Restrict lettering to selected mixed-use podiums. The key is the first
// surveyed corner, so reordering footprints cannot move labels into housing.
// These are illustrative business categories in the local sign palette.
const retail: Record<string, number> = {
  // Sing Woo
  '337.8,291.3': 9,
  '327.6,292.6': 15,
  '304.9,331': 13,
  '139.3,502.2': 12,
  '347.3,330': 11,
  // Leighton
  '-91.6,1460.8': 14,
  '-77.5,1383.6': 9,
  '48.6,1455.6': 15,
  '13.1,1414.1': 11,
  '-64.9,1401': 12,
  '45.4,1397.2': 9,
  '-42.2,1473.5': 16,
  '-21.4,1386.9': 13,
  // Wong Nai Chung
  '-98.9,1217.6': 13,
  '-96.4,1211.9': 10,
  '-154.4,1326.1': 15,
  '-118.3,1261.1': 9,
}
const concrete = ['dad1c2', 'bead9f', 'c4c8c1', 'd3bb9d']

export function facade(path: Path, key: 'car' | 'van', id: number, center: P, pts: P[]) {
  const rows: Record<number, unknown[]> = survey[key]
  const fallback = 1 + (Math.abs(Math.round(center.x + center.z)) % 4)
  const [wall, layout, accent, edges = {}] = rows[id] ?? [concrete[fallback - 1], fallback, 0]
  const finish = String(wall),
    style = Number(layout)
  const shop = retail[pts[0].x + ',' + pts[0].z]
  let frontage = -1,
    label = 0
  if (shop && accent) {
    let best = 0
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1],
        q = pts[i],
        span = dist(p, q)
      if (span < 4) continue
      const mid = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 }
      const nearest = path.nearest(mid)
      if (nearest.d > 18 || nearest.d < 2) continue
      const name = path.name(nearest.seg.leg, false)
      if (!['Sing Woo Road', 'Leighton Road', 'Wong Nai Chung Road'].includes(name)) continue
      const road = path.at(nearest.s)
      // Outward normal for a clockwise ring. Choose one street-facing
      // bay, leaving angled returns and service entrances unsigned.
      const facing =
        ((p.z - q.z) * (road.x - mid.x) + (q.x - p.x) * (road.z - mid.z)) / (span * nearest.d)
      const score = (span * facing) / nearest.d
      if (facing < 0.72 || score <= best) continue
      best = score
      frontage = i
      // Generic neighbourhood lettering in the observed red/green/blue family.
      label = accent === 3 ? 16 : accent === 2 ? 10 : shop
    }
  }
  return {
    finish,
    style,
    frontage,
    label,
    edges: edges as Record<
      number,
      [wall: string, shadow: string, bays: number, storey: number, treatment: number]
    >,
  }
}
