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
    [532, 4, 'market', '1d467b', 'f4d06f', '便利站', 'KWIK STOP'],
    [160, 1, 'cafe', '383438', 'ffeacd', '薄餅坊', 'PIZZA'],
  ],
  van: [
    [243, 3, 'cafe', '566e21', 'fff4d3', '牛腩麵家', 'BEEF NOODLES'],
    [318, 11, 'cafe', '524736', 'f7efe2', '素食廚房', 'GREEN KITCHEN'],
    [542, 9, 'shutter', 'e1dcd2', '8d3d31', '旺舖招租', 'TO LET'],
    [498, 4, 'boutique', '832e35', 'eec788', '麗華珠寶', 'JEWELLERY'],
    [118, 8, 'market', 'ac653b', 'fff4c8', '果籃', 'FRESH FRUIT'],
    [244, 9, 'boutique', '312e2e', 'e0c4a0', '雅緻', 'LEATHER GOODS'],
    [541, 5, 'boutique', '62584c', 'fff7e6', '舒眠寢室', 'BEDDING'],
    [592, 5, 'boutique', '2f3038', 'eee9cf', '動力', 'SPORTS'],
    [95, 7, 'market', 'f9df98', '7c3431', '禮頓特賣', 'SALE'],
    [367, 2, 'shutter', 'e99a30', '422b1a', '商舖出租', 'FOR LEASE'],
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
  const [, edge, type, bg, ink, , trade] = sites[index]
  const p = pts[edge - 1],
    q = pts[edge]
  const mid = { x: (p.x + q.x) * 0.5, z: (p.z + q.z) * 0.5, a: Math.atan2(p.z - q.z, q.x - p.x) }
  const kiosk = !path.van && id === 532
  const fashion = path.van && id === 592
  const surround = kiosk ? 'ccbaa0' : bg
  const b = batch(mid),
    width = Math.min(dist(p, q) - 0.32, fashion ? 18 : type === 'branch' ? 12 : 8.3)
  const half = width * 0.5,
    ground = path.height(mid),
    y = ground + 2.57
  // Positive x is right as seen from the pavement.
  const point = (x: number, d: number) => ({ ...move(mid, d, -x), a: mid.a })
  function box(x: number, base: number, w: number, h: number, d: number, depth: number, color: string) {
    b.box(point(x, d), base, w, h, depth, color)
  }
  // Local profile coordinates are centre, height, depth and width.
  // Ruled surfaces give the displays tapered sides and sloping canopies.
  type Profile = [number, number, number, number]
  const vertex = (x: number, height: number, d: number): XYZ => {
    const pos = point(x, d)
    return [pos.x, height, pos.z]
  }
  const glass = 34,
    lamp = 35 // Street.shader reflection and emission
  function panel([x, h, d, w]: Profile, [u, t, e, s]: Profile, color: string, material = 0) {
    b.quad(
      vertex(x - w / 2, h, d),
      vertex(x + w / 2, h, d),
      vertex(u + s / 2, t, e),
      vertex(u - s / 2, t, e),
      color,
      material,
    )
  }
  function face(x: number, base: number, w: number, h: number, d: number, color: string, material = 0) {
    panel([x, base, d, w], [x, base + h, d, w], color, material)
  }
  // Open backed half profiles. They sit against the glazing, so no hidden
  // end caps or rear faces are needed for the lamps, ceramics and vases.
  function curved(
    x: number,
    base: number,
    d: number,
    r: number,
    top: number,
    h: number,
    color: string,
    material = 0,
  ) {
    const rim = (angle: number, radius: number, y: number) =>
      vertex(x + Math.cos(angle) * radius, y, d + Math.sin(angle) * radius)
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 6,
        c = ((i + 1) * Math.PI) / 6
      b.quad(
        rim(a, r, base),
        rim(c, r, base),
        rim(c, top, base + h),
        rim(a, top, base + h),
        color,
        material,
        0.82 + 0.16 * Math.sin(a),
      )
    }
  }
  const metal = '464548',
    brass = 'b79869',
    light = 'f9e6be'
  // Cabinet, cornice and inset lettering. The sign stands proud of the
  // original doorway canopy, which projects .79 m from the envelope.
  box(0, y, width, 0.86, 0.54, 0.72, surround)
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
  if (!kiosk && (type === 'cafe' || type === 'market' || type === 'branch')) {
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

  // The recessed Leighton corner has two tiers of aluminium louvres
  // and a dark fascia. Keep clear of the projecting pavement signs.
  if (fashion) {
    for (const h of [3.5, 5.35]) {
      box(0, ground + h, width, 1.85, 0.245, 0.48, surround)
      for (const side of [-1, 1]) {
        const x = side * width * 0.275
        for (let row = 0; row < 5; row++) {
          const y = ground + h + 0.1 + row * 0.17
          panel(
            [x, y, 0.68, width * 0.34],
            [x, y + 0.15, 0.5, width * 0.34],
            row % 2 ? 'b8b5ae' : 'd8d4ca',
          )
        }
        face(side * 1.46, ground + h + 0.08, 2.68, 0.88, 0.51, '364447', glass)
      }
      for (let i = -4; i <= 4; i++) face(i * 1.99, ground + h + 1, 0.022, 0.84, 0.51, '757676')
    }
  }
  // Recessed strip lights underneath the canopy and a shaded ceiling
  // lip. These share the street's emissive material, without point lights.
  const warm = type === 'cafe' || type === 'boutique'
  const glow = warm ? 'ffdb98' : 'ddf3ff'
  panel([0, y, 0.2, width], [0, y, 0.89, width], '675e53')
  for (let i = -1; i <= 1; i++) {
    const x = i * width * 0.33
    panel([x, y - 0.01, 0.59, width * 0.22], [x, y - 0.01, 0.67, width * 0.22], glow, lamp)
  }

  const floor = Math.min(path.height(point(-half, 0)), path.height(point(half, 0)), ground) - 0.12
  const sill = ground + 0.45
  const frame = warm ? '644436' : '3a484f'
  box(0, floor, width, y - floor, 0.18, 0.08, frame)
  for (const side of [-1, 1]) {
    box(side * (half - 0.075), floor, 0.15, y - floor, 0.31, 0.31, surround)
    face(side * (half - 0.083), floor, 0.028, y - floor, 0.475, brass)
  }
  if (type === 'shutter') {
    // Frosted sliding panes at the vacant unit on Wong Nai Chung Road.
    if (trade === 'FOR LEASE') {
      const bay = (width - 0.3) / 4
      for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * bay
        face(x, floor, bay - 0.04, y - floor, 0.26, '617578', glass)
        box(x + bay / 2, floor, 0.035, y - floor, 0.3, 0.1, 'abaeab')
        face(x, ground + 1.53, bay - 0.04, 0.035, 0.295, 'b9cdca')
      }
    } else {
      for (let i = 0; i < 16; i++) {
        const base = floor + ((y - floor) * i) / 16
        panel([0, base, 0.28, width - 0.3], [0, base + (y - floor) / 16, 0.23, width - 0.3], '86827b')
        face(0, base, width - 0.3, 0.023, 0.29, '534e4a')
      }
      box(0, ground + 0.12, width - 0.27, 0.09, 0.3, 0.12, metal)
    }
    for (const x of [-half * 0.45, half * 0.45]) {
      face(x, ground + 1, 1.1, 0.81, 0.34, 'e9e5d7')
      for (let row = 0; row < 4; row++)
        face(x, ground + 1.2 + row * 0.14, 0.8, 0.055, 0.36, row === 3 ? '98463a' : metal)
    }
    return
  }

  // Set the entrance back from the sides of the illuminated display cases.
  // A glazed pair of doors has an overhead transom and separate pull bars.
  box(0, ground + 0.06, 1.72, 0.105, 0.36, 0.34, 'a69b87')
  box(0, ground + 2.16, 1.74, 0.065, 0.32, 0.19, frame)
  face(0, ground + 2.23, 1.62, 0.31, 0.24, '586764', glass)
  face(0, ground + 2.33, 0.44, 0.09, 0.25, glow, lamp)
  for (const side of [-1, 1]) {
    const centre = 0.406 * side
    face(centre, ground + 0.16, 0.79, 2, 0.236, warm ? '4b4141' : '354650', glass)
    face(centre, ground + 0.2, 0.79, 0.11, 0.25, metal)
    face(centre, ground + 1.07, 0.79, 0.044, 0.25, ink)
    panel(
      [centre - 0.24, ground + 1.14, 0.25, 0.11],
      [centre + 0.12, ground + 2.1, 0.25, 0.14],
      '747878',
      glass,
    )
    box(side * 0.855, floor, 0.105, y - floor, 0.355, 0.32, frame)
    for (const height of [0.82, 1.37]) box(side * 0.126, ground + height, 0.04, 0.05, 0.29, 0.12, brass)
    box(side * 0.126, ground + 0.8, 0.046, 0.62, 0.36, 0.05, brass)
  }
  box(0, floor, 0.045, y - floor, 0.27, 0.08, metal)
  face(0.53, ground + 1.27, 0.31, 0.4, 0.275, 'e9e6d7')
  face(0.53, ground + 1.56, 0.31, 0.11, 0.29, bg)
  for (let j = 0; j < 3; j++) face(0.53, ground + 1.32 + 0.07 * j, 0.19, 0.025, 0.29, frame)

  for (const side of [-1, 1]) {
    const w = half - 1.08,
      x = side * (half / 2 + 0.38)
    const left = x - w * 0.5
    face(x, sill, w, y - sill, 0.235, warm ? '58473d' : '385059', glass)
    box(x, floor, w, sill - floor, 0.34, 0.27, surround)
    box(x, sill - 0.05, w, 0.065, 0.395, 0.34, warm ? brass : metal)
    box(x, ground + 2.26, w, 0.085, 0.39, 0.31, frame)
    face(x, ground + 2.28, w - 0.13, 0.04, 0.555, glow, lamp)
    if (type === 'listing') {
      // Suspended property cases use a photo band, miniature skyline and
      // a separate price strip. Stagger the heights and colours per unit.
      const columns = Math.max(2, Math.floor(w / 0.78)),
        step = w / columns
      for (let j = 0; j < columns; j++) {
        const cx = left + step * (j + 0.5)
        for (const dx of [-0.45, 0.45]) face(cx + dx * step, sill, 0.018, 1.8, 0.29, 'b3ae9e')
        for (let k = 0; k < 4; k++) {
          const cy = ground + 0.55 + k * 0.425,
            card = step - 0.07
          face(cx, cy, card, 0.38, 0.32, 'eee8db')
          face(cx, cy + 0.13, card - 0.09, 0.215, 0.335, '93b7c5')
          for (let tower = 0; tower < 3; tower++) {
            const n = (j * 5 + id + k + tower * tower) % 4
            face(
              cx + card * (tower - 1) * 0.285,
              cy + 0.13,
              card * 0.28,
              0.09 + n * 0.038,
              0.35,
              ['c9b991', '59696a', 'b19270', '778b96'][n],
            )
          }
          face(cx, cy + 0.045, card * 0.64, 0.044, 0.345, bg)
        }
      }
    } else if (type === 'market') {
      const packs = [bg, 'e6b450', 'bb4636', '87a557', '7db2b3', 'e3dfd4']
      for (let row = 0; row < 3; row++) {
        const base = ground + 0.47 + row * 0.58
        box(x, base, w, 0.075, 0.36, 0.29, metal)
        face(x, base + 0.02, w - 0.04, 0.03, 0.52, ink)
        for (let j = 0; j < 6; j++) {
          const cx = left + w * ((j + 0.5) / 6),
            col = packs[(row * 3 + j + id) % packs.length],
            size = w / 6 - 0.045
          const h = 0.28 + ((j + row) % 3) * 0.055
          panel([cx, base + 0.08, 0.45, size], [cx, base + h, 0.37, size * 0.85], col)
          panel([cx, base + h, 0.37, size * 0.85], [cx, base + h + 0.05, 0.34, size * 0.56], light)
          face(cx, base + 0.16, size * 0.67, 0.065, 0.46, 'f4ebd3')
          if (j % 2 === 1) face(cx, base - 0.035, 0.115, 0.106, 0.53, 'f8bf47')
        }
      }
    } else if (type === 'branch') {
      // Counter screens and pull-down security grille, as on Sing Woo.
      if (side > 0) {
        for (const dx of [-0.24, 0.24]) {
          box(x + w * dx, sill, 0.11, 1.8, 0.34, 0.19, brass)
          face(x + w * dx, ground + 0.74, w * 0.29, 1.13, 0.445, 'dfc588')
          face(x + w * dx, ground + 1.35, w * 0.26, 0.46, 0.46, '88554a')
        }
        for (let j = 0; j < 10; j++) face(x, sill + j * 0.184, w, 0.035, 0.51, '8a8d89')
      } else {
        for (const dx of w > 3.5 ? [-0.73, 0.73] : [0]) {
          const u = x + dx
          box(u, sill, 1.19, 1.74, 0.33, 0.21, 'b5b6ae')
          box(u, ground + 1.93, 1.18, 0.12, 0.49, 0.28, metal)
          face(u, ground + 1.96, 0.92, 0.055, 0.64, glow, lamp)
          face(u, ground + 1.25, 0.82, 0.6, 0.46, '273a47')
          face(u, ground + 1.35, 0.57, 0.37, 0.47, '7ba4b0', lamp)
          for (let j = 0; j < 3; j++) face(u, ground + 1.41 + j * 0.105, 0.4, 0.035, 0.49, 'd2f3f4')
          box(u, ground + 1, 0.77, 0.1, 0.5, 0.22, metal)
          panel([u, ground + 1.1, 0.62, 0.77], [u, ground + 1.24, 0.45, 0.77], '999fa2')
          face(u, ground + 0.78, 0.44, 0.05, 0.47, metal)
          face(u + 0.48, ground + 1.3, 0.095, 0.075, 0.45, '84d396', lamp)
        }
      }
    } else if (type === 'cafe') {
      // Sloped fabric, hanging shades and glazed ceramics on the counter.
      const shade = id % 2 ? bg : frame
      for (let j = 0; j < 7; j++) {
        const u = left + (w * (j + 0.5)) / 7,
          colour = j % 2 && !path.van ? light : shade
        panel([u, y - 0.22, 1.02, w / 7], [u, y, 0.72, w / 7], colour)
        panel([u, y - 0.33, 1.02, (w / 7) * 0.82], [u, y - 0.22, 1.02, w / 7], colour)
      }
      box(x, ground + 0.84, w, 0.09, 0.38, 0.31, brass)
      for (const j of [-1, 1]) {
        const cx = x + j * w * 0.22,
          h = ground + 1.77 + j * 0.079
        face(cx, h + 0.16, 0.02, ground + 2.26 - h - 0.16, 0.32, metal)
        curved(cx, h, 0.32, 0.19, 0.071, 0.18, shade)
        curved(cx, h - 0.075, 0.32, 0.064, 0.14, 0.075, glow, lamp)
        curved(cx, ground + 0.93, 0.35, 0.085, 0.18, 0.12, 'e5e0d5')
        curved(cx, ground + 1.05, 0.35, 0.18, 0.18, 0.035, '53959a')
      }
      // Backlit menu panel
      face(x, ground + 1.2, 0.52, 0.85, 0.28, '381f18')
      face(x, ground + 1.86, 0.47, 0.14, 0.3, light, lamp)
      for (let j = 0; j < 5; j++) face(x, ground + 1.28 + 0.11 * j, 0.37, 0.037, 0.3, 'fde2a4')
    } else {
      if (fashion) {
        // Layered fabric backdrop and two full-length mannequins.
        for (let i = 0; i < 6; i++) {
          const centre = left + ((i + 0.5) * w) / 6
          panel(
            [centre - 0.21, sill, 0.249, w / 6],
            [centre + 0.21, ground + 2.25, 0.249, w / 6],
            ['aa5451', 'd7ac68', '45716b', '8d7964', 'cad5bf', '5c6f88'][i],
          )
        }
      }
      for (const j of [-1, 1]) {
        const cx = x + j * w * 0.23
        const height = sill + (j < 0 ? 0.25 : 0.42)
        box(cx, sill, w * 0.4, height - sill, 0.375, 0.265, j < 0 ? brass : 'b8ad99')
        box(cx, height - 0.03, w * 0.405, 0.04, 0.38, 0.28, metal)
        curved(cx, ground + 2.1, 0.326, 0.11, 0.07, 0.13, metal)
        face(cx, ground + 2.085, 0.165, 0.042, 0.4, glow, lamp)
        if (trade === 'FLORIST') {
          curved(cx, height, 0.36, 0.08, 0.16, 0.31, 'ac7460')
          for (let i = -2; i <= 2; i++) {
            const end = cx + i * 0.12,
              h = height + 0.73 - Math.abs(i) * 0.08
            panel([cx, height + 0.24, 0.33, 0.035], [end, h, 0.33, 0.058], '739955')
            curved(end, h, 0.34, 0.073, 0.099, 0.13, ['ca6952', 'ecab96', 'eee0c4'][Math.abs(i)])
          }
        } else if (trade === 'BEDDING' || trade === 'INTERIORS') {
          // Leighton Road's layered bedding samples.
          for (let k = 0; k < 5; k++) {
            const thickness = 0.105,
              span = w * 0.34 - k * 0.038
            box(
              cx,
              height + thickness * k,
              span,
              thickness,
              0.37,
              0.235,
              ['e3ccb2', 'cb6650', '6b968f', 'c2bdb2', 'e2dcca'][k],
            )
          }
        } else if (trade === 'JEWELLERY') {
          const bust = j < 0 ? 'eee0cf' : '322d39'
          panel([cx, height, 0.37, 0.24], [cx, height + 0.4, 0.32, 0.55], bust)
          panel([cx, height + 0.4, 0.32, 0.55], [cx, height + 0.59, 0.29, 0.23], bust)
          for (const sign of [-1, 1])
            panel(
              [cx, height + 0.23, 0.385, 0.023],
              [cx + sign * 0.18, height + 0.46, 0.37, 0.025],
              'ecd078',
            )
          curved(cx, height + 0.17, 0.385, 0.023, 0.042, 0.065, 'f4c670', lamp)
        } else if (trade === 'LEATHER GOODS') {
          for (const sign of [-1, 1])
            panel(
              [cx + sign * 0.14, height + 0.23, 0.35, 0.034],
              [cx + sign * 0.08, height + 0.46, 0.35, 0.034],
              brass,
            )
          face(cx, height + 0.44, 0.16, 0.034, 0.35, brass)
          panel([cx, height, 0.45, 0.52], [cx, height + 0.29, 0.39, 0.43], j < 0 ? '945633' : '8c3942')
          face(cx, height + 0.2, 0.07, 0.06, 0.43, brass)
        } else {
          // Tailored jackets and sports tops on narrow display stands.
          face(cx, height, 0.043, 0.85, 0.29, brass)
          if (fashion) {
            curved(cx, height + 0.73, 0.33, 0.108, 0.116, 0.24, 'e2d4bd')
            panel([cx, height, 0.38, 0.72], [cx, height + 0.22, 0.37, 0.38], 'ddc9a3')
          }
          const cloth = j < 0 ? 'c25d4a' : 'd2c1ae'
          panel([cx, height + 0.1, 0.37, 0.4], [cx, height + 0.7, 0.33, 0.51], cloth)
          for (const sign of [-1, 1]) {
            panel(
              [cx + sign * 0.36, height + 0.37, 0.33, 0.135],
              [cx + sign * 0.2, height + 0.7, 0.33, 0.14],
              cloth,
            )
            panel(
              [cx, height + 0.46, 0.39, 0.046],
              [cx + sign * 0.1, height + 0.7, 0.39, 0.065],
              'eee7d9',
            )
          }
        }
      }
    }
  }
}
