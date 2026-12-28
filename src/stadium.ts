import type { Batch, XYZ } from './surveyBake'
import { move, stadiumPoint, type P, type Path, type Pose } from './world'

// Reserve four otherwise unused sign cells for the temporary frontage.
export function stadiumLabels(ctx: CanvasRenderingContext2D) {
  function sign(id: number, color: string, foreground: string, lines: string[]) {
    ctx.save()
    ctx.translate((id % 4) * 512, Math.floor(id / 4) * 256)
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 512, 256)
    ctx.strokeStyle = foreground
    ctx.lineWidth = 7
    ctx.strokeRect(10, 10, 492, 236)
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.fillStyle = foreground
    lines.forEach((text, i) => {
      ctx.font = 'bold ' + (lines.length === 1 ? 234 : i === 0 ? 87 : 61) + 'px HK, Arial, sans-serif'
      ctx.fillText(text, 256, lines.length === 1 ? 137 : 80 + 101 * i, 454)
    })
    ctx.restore()
  }
  sign(18, '#1152ac', '#fff', ['P'])
  sign(22, '#126245', '#fff9df', ['香 港 置 業', 'HONG KONG PROPERTY'])
  sign(20, '#efefdf', '#295b39', ['學車新課程', '私家車 · 輕型貨車'])
  sign(23, '#215382', '#fff', ['大球場徑', 'STADIUM PATH'])
  sign(24, '#dddedd', '#334352', ['駕駛學校', 'DRIVING SCHOOL'])
}

export function stadiumEnd(path: Path, batch: (p: P) => Batch) {
  const at = (s: number, x: number, yaw = 0) => stadiumPoint(path, s, x, yaw)
  const h = path.height
  const b = batch(at(6, 0))
  const vertex = (p: P, y: number): XYZ => [p.x, y, p.z]
  const ground = (p: P, y: number) => vertex(p, h(p) + y)
  function railing(p: Pose, q: Pose) {
    const w = Math.hypot(q.x - p.x, q.z - p.z)
    b.quad(ground(p, 0.28), ground(q, 0.28), ground(q, 1.09), ground(p, 1.09), '898f92', 49, 1, w, 0.81)
    for (const y of [0.24, 1.08])
      b.quad(ground(p, y), ground(q, y), ground(q, y + 0.055), ground(p, y + 0.055), '9b9c99')
    b.round(p, h(p) + 0.07, 0.032, 0.032, 1.09, '86898b')
  }

  // Netting follows the bamboo scaffold in narrow, slightly bowed sheets.
  // The installed structure is level even though the street falls away.
  // Leave the north bays of Olympic House visible past the access arm.
  const roof = 34.8,
    start = -6,
    end = 18
  for (let s = start; s < end; s++) {
    const i = s - start
    const post = at(s, -11.48)
    b.box(post, h(post) - 0.38, 0.057, roof - h(post) + 0.43, 0.057, '7f7659')
    b.box(post, roof, 0.82, 0.055, 0.047, '7e765b')
    for (let j = 0; j < 3; j++) {
      const sheet = (u: number, v: number) => {
        const x = -11.38 + 0.123 * Math.sin(Math.PI * u) + 0.038 * Math.sin(v * 1.79 + i)
        return vertex(at(s + u, x), v)
      }
      const a = j / 3,
        d = (j + 1) / 3
      b.quad(
        sheet(a, 19),
        sheet(d, 19),
        sheet(d, roof),
        sheet(a, roof),
        'ffffff',
        61,
        1,
        1 / 3,
        roof - 19,
      )
    }
    b.box(at(s + 0.5, -11.41), roof - 0.08, 0.56, 0.111, 1.01, '376450')
  }
  for (const edge of [start, end]) {
    b.box(at(edge, -14.34), 19, 5.9, roof - 19, 0.1, '8d979d')
    for (let j = 0; j < 6; j++) b.box(at(edge, -11.54 - j), 19, 0.06, roof - 18.92, 0.16, '777567')
  }

  // The left footpath passes the training banners and a raised access arm.
  for (let i = 0; i < 4; i++) railing(at(2 - i * 2, -8.85 + i * 0.31), at(-i * 2, -8.54 + i * 0.31))
  const banner = at(11.2, -11.1, -Math.PI / 2)
  b.box(banner, h(banner) + 1.54, 5.8, 0.91, 0.037, 'ffffff', 20)
  const board = at(5.5, -9.13, -Math.PI / 2)
  b.box(board, h(board) + 0.35, 4.65, 1.7, 0.1, 'ffffff', 23)
  for (const s of [-2.23, 2.23]) {
    b.box(move(board, 0, s), h(board) - 0.3, 0.081, 2.44, 0.136, '97958b')
  }
  const arm = at(16, -11.08)
  b.box(arm, h(arm), 0.47, 1.21, 0.4, '414954')
  for (let i = 0; i < 10; i++)
    b.box(arm, h(arm) + 1.21 + 0.33 * i, 0.096, 0.33, 0.11, i % 2 ? 'dddcd4' : 'b33539')
  const bin = at(9.3, -9.13)
  b.round(bin, h(bin) + 0.1, 0.23, 0.29, 0.89, 'd6622b')
  b.round(bin, h(bin) + 0.99, 0.29, 0.14, 0.14, 'e27137')
  b.box(move(bin, -0.224), h(bin) + 0.77, 0.31, 0.137, 0.064, '282c28')

  // Low service cabin, paired louvres, shallow eaves and a covered side gate.
  const hut = at(-10.05, -1.27),
    floor = h(hut)
  b.box(hut, floor - 0.44, 5.26, 3.29, 3.75, 'c2c8cb')
  for (let i = 0; i < 18; i++)
    b.box(move(hut, -1.88, (i - 8.5) * 0.29), floor + 0.11, 0.017, 2.71, 0.021, 'a9b0b3')
  for (const x of [-1.08, 1.08]) {
    b.box(move(hut, -1.922, x), floor + 1.63, 0.68, 0.87, 0.09, '9caaae')
    b.box(move(hut, -1.98, x), floor + 1.68, 0.56, 0.78, 0.038, '253338')
    for (let i = 0; i < 7; i++)
      b.box(move(hut, -2.012, x), floor + 1.71 + i * 0.105, 0.54, 0.03, 0.046, '4d5a61')
  }
  b.box(move(hut, 0, 0.94), floor + 2.85, 7.86, 0.14, 4.38, '667376')
  b.box(move(hut, -2.19, 0.94), floor + 2.9, 7.96, 0.11, 0.1, 'd3d6d0')
  for (const s of [-1.67, 1.72]) b.box(move(hut, s, 4.57), floor - 0.32, 0.11, 3.22, 0.11, '566360')
  b.box(move(hut, 0.06, 3.62), floor, 1.98, 2.84, 0.12, '293530')
  for (let i = 0; i < 9; i++)
    b.box(move(hut, -0.1, 2.83 + i * 0.21), floor, 0.053, 2.75, 0.055, '61706a')

  // Retaining kerb curves round to the first parking space.
  for (let i = -7; i < 11; i++) {
    const x = 4.36 + 0.027 * i
    const a = at(i, x),
      d = at(i + 1, x + 0.027)
    b.quad(ground(a, -0.57), ground(d, -0.57), ground(d, 0.72), ground(a, 0.72), '80816b', 29)
    b.quad(
      ground(a, 0.72),
      ground(d, 0.72),
      ground(at(i + 1, x + 0.32), 0.72),
      ground(at(i, x + 0.3), 0.72),
      '888777',
    )
  }
  const park = at(11.15, 6.72, 0.35)
  b.round(move(park, 0.064), h(park) + 0.04, 0.046, 0.045, 3.34, '85888a')
  b.box(park, h(park) + 2.68, 0.71, 0.71, 0.074, 'ffffff', 18)
  b.box(park, h(park) + 2, 0.95, 0.62, 0.051, 'dfdfd8')
  for (let i = 0; i < 5; i++)
    b.box(move(park, -0.03), h(park) + 2.13 + 0.093 * i, 0.6 + 0.09 * (i % 3), 0.025, 0.014, '626966')

  // Paint the short termination of the divider and the double yellow
  // edging beside the angled spaces, draped over the surveyed gradient.
  function line(s: number, x: number, t: number, z: number, w: number, colour: string) {
    const n = Math.ceil(Math.hypot(t - s, z - x))
    const across = Math.atan2(z - x, t - s)
    const pt = (i: number, side: number) => {
      const r = w * side * 0.5
      return ground(
        at(s + (i * (t - s)) / n - r * Math.sin(across), x + (i * (z - x)) / n + r * Math.cos(across)),
        0.049,
      )
    }
    for (let j = 0; j < n; j++) b.quad(pt(j, -1), pt(j, 1), pt(j + 1, 1), pt(j + 1, -1), colour)
  }
  for (const i of [0, 0.212]) {
    line(10.92, 5.74 - i, 20.92, 11.23 - i, 0.105, 'd6a333')
    line(20.92 - i, 11.23 - i, 23.38 - i, 7.51 - i, 0.105, 'd6a333')
  }
  line(23.1, -0.16, 27.7, -0.16, 0.082, 'd1d0c3')
  // Fill the bank where isolated survey tree points leave bare ground.
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 9; i++) {
      const p = at(-14 - row * 4.2 + Math.sin(i * 5), -18 + 5 * i + 2 * (row % 2))
      crown(p, 10 + 3.1 * Math.sin(i * 67 + row))
    }
  }
  for (let i = 0; i < 12; i++) {
    const s = -9 + 2.78 * i
    if (s < 10) crown(at(s, 10.6 + 1.5 * Math.cos(i)), 6 + 2.1 * Math.cos(i * 3.4))
    crown(at(s, s < 10 ? 16 + (i % 3) : 19 + (i % 2)), 12 + 2.8 * Math.sin(i * 5))
  }
  for (let i = 0; i < 11; i++) crown(at(-12.9 + (i % 2) * 0.67, -11 + 2.14 * i), 4.9 + 0.8 * Math.cos(i))
  function crown(p: Pose, size: number) {
    const y = h(p) - 1.4
    const q = { ...p, a: p.a + 0.27 }
    const u = move(q, 0, -0.61 * size),
      v = move(q, 0, 0.61 * size)
    batch(p).quad(vertex(u, y), vertex(v, y), vertex(v, y + size), vertex(u, y + size), '839d86', 30)
  }
}
