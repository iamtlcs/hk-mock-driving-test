import type { Batch, XYZ } from './surveyBake'
import { move, type P, type Path } from './world'

// Local coordinates are metres along the van route and left of its centreline.
// Use one tangent per building so the façades stay straight around bends.
export function frontages(path: Path, batch: (p: P) => Pick<Batch, 'box' | 'quad' | 'round'>) {
  function site(s: number) {
    const origin = path.at(s, 0),
      b = batch(origin)
    function point(x: number, d: number) {
      return { ...move(origin, x, -d), a: origin.a - Math.PI / 2 }
    }
    function vertex(x: number, d: number, y: number): XYZ {
      const p = point(x, d)
      return [p.x, path.height(p) + y, p.z]
    }
    function box(x: number, d: number, y: number, w: number, h: number, l: number, color: string) {
      const p = point(x, d)
      b.box(p, path.height(p) + y, w, h, l, color)
    }
    function face(x: number, d: number, y: number, w: number, h: number, color: string, tile = 0) {
      b.quad(
        vertex(x, d, y),
        vertex(x + w, d, y),
        vertex(x + w, d, y + h),
        vertex(x, d, y + h),
        color,
        tile,
      )
    }
    function glazing(start: number, count: number, d: number) {
      for (let i = 0; i < count; i++) {
        const x = start + i * 1.5
        box(x + 0.75, d, 0, 1.5, 3.6, 0.18, i % 3 ? '294247' : '38555a')
        face(x, d - 0.11, 2.45, 1.5, 0.63, '526970')
        box(x, d - 0.12, 0.1, 0.08, 3.48, 0.14, 'bcb4a6')
        box(x + 0.75, d - 0.14, 0.12, 1.5, 0.18, 0.14, '645a50')
      }
      box(start + count * 0.75, d - 0.25, 3.28, count * 1.5, 0.28, 0.72, 'dfd6c6')
      for (let i = 0; i < count; i += 2)
        box(start + i * 1.5 + 0.75, d - 0.45, 3.25, 0.48, 0.04, 0.15, 'fff2c8')
    }
    function planter(x: number, d: number, w: number, l: number) {
      box(x, d, 0, w, 0.61, l, 'ae8870')
      box(x, d, 0.6, w + 0.06, 0.07, l + 0.06, 'd6b79c')
      box(x, d, 0.67, w - 0.1, 0.29, l - 0.1, '496428')
      for (let i = 0; i < w - 0.3; i += 0.41) {
        const p = point(x - w / 2 + 0.22 + i, d - l / 2 + 0.26)
        b.round(
          p,
          path.height(p) + 0.9,
          0.21,
          0.13,
          0.11,
          Math.sin(i * 5) > 0 ? 'ce5370' : '7c973e',
          'y',
          0,
          6,
        )
      }
    }
    return { b, point, vertex, box, face, glazing, planter }
  }
  // Leighton Road arcade, behind the existing colonnade.
  const arcade = site(811)
  arcade.glazing(-15, 24, 12.6)
  for (const x of [-11, -4, 3, 10]) arcade.planter(x, 10.9, 2.1, 0.8)

  // 188 Wong Nai Chung Road. Leave the passage on the shop side open.
  const shop = site(940)
  shop.planter(-3.3, 11.6, 5, 5.8)
  shop.glazing(2.45, 4, 8.25)
  shop.face(2.45, 8, 2.24, 4.6, 0.98, 'ffffff', 22)
  shop.face(2.45, 8.04, 0.24, 4.6, 2, '10543e')
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 4; j++) {
      const x = 2.53 + i * 0.56,
        y = 0.32 + j * 0.46
      shop.face(x, 8.01, y, 0.51, 0.42, 'f5eed7')
      shop.face(x + 0.03, 7.99, y + 0.15, 0.45, 0.23, ['7398ae', 'b59872', '75988f'][(i + j) % 3])
      shop.face(x + 0.04, 7.99, y + 0.05, 0.3, 0.05, '445963')
    }
  const bin = shop.point(-1.32, 8.24)
  shop.b.round(bin, path.height(bin) + 0.13, 0.23, 0.27, 0.77, 'e56718')
  shop.b.round(bin, path.height(bin) + 0.9, 0.27, 0.2, 0.14, '434342')

  // Leighton Hill motor court and gold fan crest at 131.
  const { b, box, point, vertex, glazing, planter } = site(1078)
  for (let x = -19; x < -2; x++) {
    b.quad(
      vertex(x, 8.6, 0.125),
      vertex(x + 1, 8.6, 0.125),
      vertex(x + 1, 20, 0.125),
      vertex(x, 20, 0.125),
      x % 4 ? 'c6ad92' : 'ae886e',
    )
  }
  glazing(-19, 9, 14.2)
  for (const x of [-17, -12, -7]) {
    box(x, 13, 0.1, 0.55, 3.6, 0.68, 'bea88e')
    box(x, 13, 3.57, 0.88, 0.18, 0.95, '90735a')
    const cone = point(x, 11.7),
      ground = path.height(cone)
    b.round(cone, ground + 0.13, 0.15, 0.04, 0.55, 'e55828')
    b.round(cone, ground + 0.41, 0.105, 0.08, 0.11, 'fff4df')
  }
  box(-12, 13.55, 3.72, 14, 0.35, 3.1, '836554')
  box(-12, 12, 3.98, 14, 0.09, 0.14, 'dfc399')
  planter(-4.1, 10.6, 3.4, 1.35)
  planter(6, 10.6, 7.2, 1.35)
  planter(0, 9.35, 5, 0.82)
  // Layer shrubs behind the open metalwork, below the existing trees.
  for (let i = 0; i < 15; i++) {
    const p = point(i - 4, 13.6 + Math.sin(i))
    b.round(p, path.height(p), 1.18, 0.68, 1.5 + Math.cos(i * 4) * 0.4, i % 2 ? '375b29' : '46652d')
  }
  for (const side of [-1, 1]) {
    box(side * 2.2, 10.2, 0, 0.48, 2, 0.56, 'b7a28d')
    box(side * 2.2, 10.2, 2, 0.28, 0.69, 0.28, 'fff3d7')
    for (const y of [2, 2.68]) box(side * 2.2, 10.2, y, 0.42, 0.09, 0.42, '353435')
  }
  for (let i = -10; i <= 10; i++) box(i * 0.19, 10.2, 0.37, 0.036, 1.44, 0.05, '202628')
  for (const y of [0.42, 1.8]) box(0, 10.2, y, 4, 0.065, 0.08, '222626')
  box(0, 10.1, 0.57, 0.055, 1.34, 0.06, 'f0b545')
  for (const side of [-1, 1])
    for (let row = 0; row < 6; row++) {
      function plume(t: number, offset: number) {
        return vertex(
          side * t * (0.34 + 0.12 * row),
          10.04,
          1.87 - row * 0.12 - 0.59 * t + 0.41 * t * t + offset,
        )
      }
      for (let i = 0; i < 8; i++) {
        const t = i / 8,
          u = (i + 1) / 8
        b.quad(plume(t, 0), plume(u, 0), plume(u, 0.056), plume(t, 0.056), 'ffc95d')
      }
    }
}
