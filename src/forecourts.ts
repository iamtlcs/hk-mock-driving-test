import type { Batch, XYZ } from './surveyBake'
import { move, type Path } from './world'

// The two station roofs behind the Sing Woo Road kiosks are recorded as
// buildings. Leave their footprints open at street level for the pump lanes.
export function singWooForecourts(path: Path, b: Batch) {
  const origin = path.at(1374)
  const point = (s: number, d: number) => move(origin, s, d)
  const slab = (s: number, d: number): XYZ => {
    const p = point(s, d)
    return [p.x, path.height(p) + 0.14, p.z]
  }
  // The plots rise more than two metres from end to end.
  const edges = [7.9, 12, 16, 20, 24, 25]
  for (let s = 1; s < 34; s += 3) {
    for (let i = 1; i < edges.length; i++) {
      const d = edges[i - 1],
        e = edges[i]
      const shaded = Math.abs(s + 1.5 - (s < 17 ? 7 : 26)) + Math.abs(d - 18) < 10
      b.quad(slab(s, d), slab(s, e), slab(s + 3, e), slab(s + 3, d), shaded ? '797775' : 'aaa39c')
    }
  }
  for (const first of [true, false]) {
    const centre = point(first ? 8.9 : 25.2, 20.3)
    centre.a += first ? -0.83 : 0.76
    const roof = path.height(centre) + 4.7
    const trim = first ? 'c42b37' : 'bd3447'
    const accent = first ? '15736f' : '21559b'
    b.box(centre, roof, 10, 0.62, 12.6, trim)
    b.box(centre, roof - 0.12, 10.04, 0.12, 12.64, 'ece3d8')
    b.plane(centre, roof - 0.12, 10, 12.6, 'c3c2bc')
    for (const side of [-1, 1]) {
      const island = move(centre, 0, side * 2.4)
      b.plane(island, roof - 0.14, 0.24, 9, 'fff2d3', 35)
      const base = path.height(island)
      b.box(island, base - 0.3, 1.25, 0.76, 9.4, '918f89')
      b.box(island, base + 0.46, 1.27, 0.08, 9.42, 'e8e0d2')
      b.box(island, base + 0.54, 0.66, roof - base - 0.65, 0.66, 'd2d1cc')
      for (const end of [-1, 1]) {
        const pump = move(island, end * 2.9)
        b.box(pump, base + 0.54, 0.64, 0.86, 1.18, accent)
        b.box(pump, base + 1.4, 0.66, 0.7, 1.2, 'e6e4db')
        b.box(pump, base + 1.55, 0.7, 0.37, 0.78, '1d2c35')
        b.box(pump, base + 1.7, 0.72, 0.14, 0.58, '98b9b5')
        b.box(pump, base + 2.1, 0.73, 0.12, 1.26, trim)
        for (const edge of [-1, 1]) {
          const handle = move(pump, edge * 0.64)
          b.box(handle, base + 0.72, 0.1, 1.16, 0.07, '30302e')
          b.box(handle, base + 1.56, 0.16, 0.24, 0.1, edge === 1 ? 'f8ca52' : '52ac68')
          const post = move(island, end * 4.13, edge * 0.44)
          b.round(post, base + 0.54, 0.086, 0.086, 0.82, 'ebb237', 'y', 0, 6)
        }
      }
    }
    const sign = point(first ? 6 : 29, 9)
    const y = path.height(sign)
    b.box(sign, y, 0.24, 5.5, 0.24, '787f83')
    b.box(sign, y + 2.35, 0.38, 3.3, 1.56, 'e7e5df')
    b.box(sign, y + 4.58, 0.41, 0.91, 1.58, trim)
    for (let i = 0; i < 3; i++)
      b.box(move(sign, 0, -0.21), y + 2.57 + i * 0.64, 0.06, 0.47, 1.39, accent)
  }
  // Teal roadside kiosk. Its neighbour has a separate fitted shopfront (532).
  const shop = point(13.4, 11.5)
  const y = path.height(shop)
  b.box(shop, y - 0.4, 6.84, 3.55, 7.2, 'b8b5aa')
  b.box(shop, y + 2.18, 7.28, 1.02, 7.4, '137b7d')
  b.box(shop, y + 3.2, 7.3, 0.15, 7.42, '424748')
  b.box(point(13.8, 8.04), y + 0.27, 0.12, 1.88, 5.3, '213941', 34)
  for (let row = 0; row < 4; row++) {
    b.box(point(14.55, 7.94), y + 0.4 + row * 0.37, 0.12, 0.06, 3.45, 'b7b2a8')
    for (let col = 0; col < 9; col++)
      b.box(
        point(13.05 + col * 0.37, 7.94),
        y + 0.46 + row * 0.37,
        0.08,
        0.19 + 0.035 * (col % 3),
        0.31,
        ['a73a32', 'ddb05a', 'e0d3ae', '5a9778', '607aac'][(row + col) % 5],
      )
  }
  for (const s of [11.2, 12.76, 14.6, 16.42]) b.box(point(s, 7.87), y + 0.27, 0.08, 1.91, 0.07, '434b50')
  const panel = point(11.45, 7.78)
  b.box(panel, y + 2.04, 0.21, 1.24, 2.36, 'c7342b')
  b.box(panel, y + 2.04, 0.22, 0.24, 2.38, 'efba45')
  for (let i = -1; i <= 1; i++) {
    const stripe = move(panel, i * 0.45, -0.12)
    b.box(stripe, y + 2.46, 0.06, 0.49, 0.18, 'fff5df')
  }
}
