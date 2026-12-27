import type { Batch, XYZ } from './surveyBake'
import { dist, move, type P, type Path } from './world'

// Observed shop widths, colours and display types from the ground floors of
// archived street-26–43 and street-59–76. Names are illustrative, not a
// directory of current tenants. Each record selects one surveyed wall.
type Shop = [
  building: number,
  edge: number,
  type: 'cafe' | 'market' | 'branch' | 'listing' | 'shutter' | 'boutique',
  fascia: string,
  ink: string,
  name: string,
  subtitle: string,
]
export const shops: Record<'car' | 'van', Shop[]> = {
  car: [
    [242, 1, 'market', '1c415d', 'f1f6de', '安健藥行', 'DISPENSARY'],
    [518, 1, 'cafe', '4b6839', 'f9daa0', '清茶舍', 'TEA HOUSE'],
    [17, 3, 'branch', 'b13832', 'fff3e1', '華信銀行', 'WAH SHUN BANK'],
    [58, 2, 'cafe', 'a33533', 'ffe798', '好味粥店', 'CONGEE'],
    [336, 3, 'market', '343939', 'cbdf84', '鮮市集', 'FRESH MARKET'],
    [251, 1, 'listing', 'e5dfcf', '9c3026', '樂谷物業', 'VALLEY HOMES'],
    [281, 3, 'branch', 'e8e3d8', '204779', '港島銀行', 'ISLAND BANK'],
    [187, 2, 'market', 'e5b63a', '422b1a', '金滿行', 'PROVISIONS'],
    [351, 3, 'cafe', '775648', 'ffe4bf', '成和冰室', 'SING WOO CAFE'],
    [313, 2, 'branch', 'e3dbcc', '4f3c37', '恒裕銀行', 'HANG YUE BANK'],
    [497, 6, 'listing', '175540', 'f7f4d8', '安居地產', 'PROPERTY'],
    [364, 2, 'boutique', '822b31', 'f8dfaa', '瑞記洋服', 'TAILOR'],
    [37, 3, 'shutter', 'd6cbbb', '754339', '裕昌行', 'YUE CHEONG'],
    [194, 2, 'boutique', 'e3bf60', '3c251d', '金輝珠寶', 'JEWELLERY'],
    [532, 4, 'market', '1d467b', 'f4d06f', '家品屋', 'HOME STORE'],
    [160, 1, 'cafe', '383438', 'ffeacd', '薄餅坊', 'PIZZA'],
  ],
  van: [
    [243, 3, 'cafe', '566e21', 'fff4d3', '牛腩麵家', 'BEEF NOODLES'],
    [318, 11, 'cafe', '524736', 'f7efe2', '素食廚房', 'GREEN KITCHEN'],
    [542, 9, 'shutter', 'e1dcd2', '8d3d31', '旺舖招租', 'TO LET'],
    [498, 4, 'boutique', '832e35', 'eec788', '麗華珠寶', 'JEWELLERY'],
    [118, 8, 'market', 'ac653b', 'fff4c8', '果籃', 'FRESH FRUIT'],
    [244, 9, 'boutique', '312e2e', 'e0c4a0', '雅緻', 'LEATHER GOODS'],
    [541, 5, 'boutique', '62584c', 'fff7e6', '明亮眼鏡', 'OPTICAL'],
    [592, 5, 'boutique', '294654', 'eee9cf', '動力', 'SPORTS'],
    [95, 7, 'market', 'f9df98', '7c3431', '禮頓特賣', 'SALE'],
    [367, 2, 'listing', 'e99a30', '422b1a', '永興物業', 'WING HING'],
    [366, 3, 'listing', '174278', 'ffe18a', '駿景地產', 'RACING VIEW'],
    [123, 4, 'listing', 'edc545', '563320', '怡居置業', 'YEE KUI'],
    [124, 2, 'listing', 'e6dfcf', '8c3128', '嘉信物業', 'KA SHUN'],
    [258, 4, 'boutique', '54363f', 'e5cc90', '紫蘭花藝', 'FLORIST'],
    [257, 3, 'shutter', '42372c', 'f5ebd7', '裝修中', 'RENOVATION'],
    [335, 7, 'boutique', 'e8d9bb', '6a4c34', '雅庭家居', 'INTERIORS'],
  ],
}

// Reuse the former solid yellow plate tile (25). Vehicle plates are now
// geometry. The road shader's negative material IDs do not sample this atlas.
function tile(index: number) {
  return [512 + (index % 4) * 128, 1536 + Math.floor(index / 4) * 64]
}
export function shopLabels(ctx: CanvasRenderingContext2D, van: boolean) {
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  shops[van ? 'van' : 'car'].forEach(([, , , bg, ink, name, sub], index) => {
    const [x, y] = tile(index)
    ctx.fillStyle = '#' + bg
    ctx.fillRect(x, y, 128, 64)
    ctx.fillStyle = '#' + ink
    ctx.font = 'bold 32px HK, sans-serif'
    ctx.fillText(name, x + 64, y + 24, 114)
    ctx.font = 'bold 13px Arial, sans-serif'
    ctx.fillText(sub, x + 64, y + 48, 114)
  })
  ctx.restore()
}

export function storefronts(path: Path, id: number, pts: P[], batch: (p: P) => Batch) {
  const sites = shops[path.van ? 'van' : 'car']
  const index = sites.findIndex(([building]) => building === id)
  if (index < 0) return
  const [, edge, type, bg, ink] = sites[index]
  const p = pts[edge - 1],
    q = pts[edge]
  const mid = { x: (p.x + q.x) * 0.5, z: (p.z + q.z) * 0.5, a: Math.atan2(p.z - q.z, q.x - p.x) }
  const b = batch(mid),
    width = Math.min(dist(p, q) - 0.32, type === 'branch' ? 12 : 8.3)
  const half = width * 0.5,
    ground = path.height(mid),
    y = ground + 2.57
  // Positive x is right as seen from the pavement.
  const point = (x: number, d: number) => ({ ...move(mid, d, -x), a: mid.a })
  function box(x: number, base: number, w: number, h: number, d: number, depth: number, color: string) {
    b.box(point(x, d), base, w, h, depth, color)
  }
  function face(x: number, base: number, w: number, h: number, d: number, color: string) {
    const corner = (u: number, height: number): XYZ => {
      const pos = point(u, d)
      return [pos.x, height, pos.z]
    }
    b.quad(
      corner(x - w / 2, base),
      corner(x + w / 2, base),
      corner(x + w / 2, base + h),
      corner(x - w / 2, base + h),
      color,
    )
  }
  const metal = '464548',
    brass = 'b79869',
    light = 'f9e6be'
  // Cabinet, cornice and inset lettering. The sign stands proud of the
  // original doorway canopy, which projects .79 m from the envelope.
  box(0, y, width, 0.86, 0.54, 0.72, bg)
  box(0, y + 0.86, width + 0.08, 0.09, 0.55, 0.85, metal)
  box(0, y, width, 0.045, 0.92, 0.07, ink)
  face(0, y + 0.05, 2.65, 0.77, 0.92, 'ffffff')
  const [u, v] = tile(index)
  function lettering() {
    b.uv.splice(
      -8,
      8,
      ...[u + 3, v + 61, u + 125, v + 61, u + 125, v + 3, u + 3, v + 3].map((n) => n / 2048),
    )
  }
  lettering()

  // Small double-sided light boxes make selected shops legible along the
  // street. Two steel brackets land on the podium above the door canopy.
  if (type === 'cafe' || type === 'market' || type === 'branch') {
    const x = half - 0.44,
      base = ground + 3.62
    for (const dy of [0.06, 0.53]) box(x, base + dy, 0.075, 0.06, 0.34, 0.68, metal)
    box(x, base, 0.16, 0.63, 1.29, 1.35, metal)
    for (const side of [-1, 1]) {
      const corner = (end: number, height: number): XYZ => {
        const pos = point(x + side * 0.098, 1.29 - side * end * 0.63)
        return [pos.x, base + height, pos.z]
      }
      b.quad(corner(-1, 0.04), corner(1, 0.04), corner(1, 0.59), corner(-1, 0.59), 'ffffff')
      lettering()
    }
  }

  // The sill runs into the pavement on sloping streets.
  const floor = Math.min(path.height(point(-half, 0)), path.height(point(half, 0)), ground) - 0.12
  box(0, floor, width, y - floor, 0.18, 0.08, type === 'shutter' ? '857f75' : '26383c')
  for (const side of [-1, 1]) box(side * (half - 0.075), floor, 0.15, y - floor, 0.24, 0.22, bg)
  if (type === 'shutter') {
    for (let row = 0; row < 15; row++)
      face(0, ground + 0.19 + row * 0.16, width - 0.3, 0.027, 0.237, '514f4c')
    for (const x of [-half * 0.45, half * 0.45]) {
      face(x, ground + 1, 1.1, 0.81, 0.25, 'e9e5d7')
      for (let i = 0; i < 4; i++)
        face(x, ground + 1.2 + i * 0.14, 0.8, 0.055, 0.26, i === 3 ? '98463a' : metal)
    }
    return
  }
  for (const side of [-1, 1]) {
    const w = half - 1.08,
      x = side * (half / 2 + 0.38)
    box(side * 0.85, floor, 0.09, y - floor, 0.26, 0.13, metal)
    box(side * 0.12, ground + 0.8, 0.038, 0.54, 0.31, 0.09, brass)
    box(x, floor, w, ground + 0.45 - floor, 0.26, 0.14, bg)
    face(x, ground + 2.33, w, 0.05, 0.25, light)
    if (type === 'listing') {
      // Lit property cards on wires, in two- or three-column cases.
      const columns = Math.max(2, Math.floor(w / 0.78))
      for (let j = 0; j < columns; j++)
        for (let k = 0; k < 4; k++) {
          const cx = x + w * ((j + 0.5) / columns - 0.5),
            cy = ground + 0.55 + k * 0.425,
            card = w / columns - 0.07
          face(cx, cy, card, 0.38, 0.25, 'efe9d4')
          face(cx, cy + 0.13, card - 0.09, 0.215, 0.27, ['798b92', '799384', 'bd9f84'][(j + k + id) % 3])
          face(cx, cy + 0.045, card * 0.65, 0.04, 0.27, bg)
        }
    } else if (type === 'market') {
      for (let row = 0; row < 3; row++) {
        box(x, ground + 0.47 + row * 0.58, w, 0.075, 0.34, 0.22, metal)
        for (let j = 0; j < 6; j++)
          face(
            x + w * ((j + 0.5) / 6 - 0.5),
            ground + 0.55 + row * 0.58,
            w / 6 - 0.05,
            0.31 + (j % 3) * 0.06,
            0.28,
            [bg, light, 'a74a34', '739067'][(id + j + row) % 4],
          )
      }
    } else if (type === 'branch') {
      box(x, ground + 0.56, 1.05, 1.54, 0.33, 0.21, 'b5b6ae')
      face(x, ground + 1.25, 0.78, 0.59, 0.46, '273a47')
      face(x, ground + 1.35, 0.57, 0.37, 0.47, '7ba4b0')
      box(x, ground + 1.04, 0.73, 0.1, 0.5, 0.22, metal)
      face(x, ground + 0.78, 0.44, 0.05, 0.47, metal)
    } else if (type === 'cafe') {
      for (let j = 0; j < 5; j++)
        box(x + w * ((j + 0.5) / 5 - 0.5), y - 0.24, w / 5, 0.24, 0.58, 0.72, j % 2 ? light : bg)
      box(x, ground + 0.84, w, 0.09, 0.31, 0.18, brass)
      for (const j of [-1, 1]) {
        const cx = x + j * w * 0.22
        face(cx, ground + 1.92, 0.022, 0.39, 0.24, brass)
        box(cx, ground + 1.79, 0.34, 0.18, 0.32, 0.21, light)
      }
    } else {
      for (const j of [-1, 1]) {
        const cx = x + j * w * 0.22,
          h = j < 0 ? 0.45 : 0.72
        box(cx, ground + 0.45, w * 0.35, h, 0.31, 0.16, j < 0 ? brass : 'c6bbaa')
        box(cx, ground + 0.45 + h, w * 0.24, 0.32, 0.31, 0.17, j < 0 ? bg : ink)
        face(cx, ground + 1.96, 0.23, 0.18, 0.25, light)
      }
    }
  }
  box(0, floor, 0.045, y - floor, 0.26, 0.08, metal)
}
