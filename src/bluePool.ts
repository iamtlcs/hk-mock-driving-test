import type { Batch, XYZ } from './surveyBake'
import { move, dist, type P, type Path, type Pose } from './world'

// Happy Valley atlas cells 6 and 7. Keep the directional arrows facing
// the approaching driver, with separate destinations for the two lanes.
export function directionPanel(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.translate(1024, 256)
  ctx.fillStyle = '#154888'
  ctx.fillRect(0, 0, 1024, 256)
  ctx.fillStyle = 'white'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const [x, en1, en2, zh] of [
    [256, 'Sing Woo', 'Road', '成和道'],
    [768, 'Wong Nai', 'Chung Road', '黃泥涌道'],
  ] as const) {
    ctx.font = 'bold 48px Arial'
    ctx.save()
    ctx.translate(x, 0)
    ctx.scale(1.52, 1)
    ctx.fillText(en1, 0, 39, 456)
    ctx.fillText(en2, 0, 88, 456)
    ctx.font = 'bold 49px HK'
    ctx.fillText(zh, 0, 146, 282)
    ctx.restore()
    ctx.beginPath()
    ctx.moveTo(x + 54, 245)
    ctx.lineTo(x + 54, 224)
    ctx.quadraticCurveTo(x + 54, 206, x, 206)
    ctx.lineTo(x - 18, 206)
    ctx.lineTo(x - 18, 188)
    ctx.lineTo(x - 89, 211)
    ctx.lineTo(x - 18, 235)
    ctx.lineTo(x - 18, 217)
    ctx.quadraticCurveTo(x + 32, 217, x + 32, 229)
    ctx.lineTo(x + 32, 245)
    ctx.fill()
  }
  ctx.fillRect(497, 0, 10, 256)
  ctx.fillRect(517, 0, 10, 256)
  ctx.restore()
}

// The paths, two carriageways and crossing positions are survey geometry.
// These smaller details approximate the user's July 2023 / January 2024 views.
export function bluePool(
  path: Path,
  batch: (p: P) => Batch,
  plant: (p: Pose, size: number, mapped: boolean) => void,
) {
  const b = batch({ x: 86, z: 602 })
  const at = (x: number, z: number, a = -1.088) => ({ x, z, a })
  const v = (p: P, h: number): XYZ => [p.x, path.height(p) + h, p.z]
  const sign = at(109.8, 599.65)
  const y = path.height(sign)
  for (const side of [-1, 1]) {
    const pole = move(sign, 0, side * 0.91)
    b.round(pole, path.height(pole) - 0.1, 0.053, 0.048, 4.32, '777c7d')
    const left = side < 0 ? -1.82 : 0,
      right = left + 1.82
    const face = (x: number, h: number): XYZ => {
      const p = move(sign, -0.08, x)
      return [p.x, y + h, p.z]
    }
    b.quad(
      face(left, 2.22),
      face(right, 2.22),
      face(right, 4.21),
      face(left, 4.21),
      'ffffff',
      side < 0 ? 56 : 57,
    )
  }
  b.box(sign, y + 2.18, 3.72, 2.06, 0.14, 'd1d1c2')
  // Sheltered stand and notice cases on the paved divider.
  const hut = at(102, 605.13, -0.94)
  const g = path.height(hut)
  for (const side of [-1, 1]) {
    b.box(move(hut, side * 1.54), g, 0.085, 2.58, 0.085, '656e71')
    b.box(move(hut, side * 1.13), g + 0.58, 0.46, 1.56, 0.71, 'afb8b5')
  }
  b.box(hut, g + 2.52, 1.85, 0.16, 4.16, '464a4a')
  b.box(hut, g + 2.41, 1.83, 0.105, 4.1, 'af7933')
  b.box(hut, g + 0.46, 0.48, 0.12, 1.39, '996344')
  // Brick retaining planter inside the curved kerb of the small garden.
  const edge = [
    [112, 586],
    [95, 594.9],
    [86, 599.1],
    [81, 600.45],
    [77, 600.5],
    [73.7, 598.6],
    [69, 592],
    [66.7, 587.3],
    [66.5, 583.7],
    [68, 579],
    [72, 573],
  ]
  let seed = 917
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 1; i < edge.length; i++) {
    const [x, z] = edge[i - 1],
      [u, w] = edge[i]
    const p = at(x, z, Math.atan2(u - x, w - z))
    const len = dist(p, { x: u, z: w })
    const n = Math.ceil(len / 0.85)
    for (let j = 0; j < n; j++) {
      const q = move(p, (j * len) / n),
        r = move(p, ((j + 1) * len) / n)
      b.quad(v(q, -0.96), v(r, -0.96), v(r, 0.65), v(q, 0.65), 'cdc4af', 59, 1, (len / n) * 3.7, 9)
      const mid = move(p, ((j + 0.5) * len) / n)
      b.box(mid, path.height(mid) + 0.61, 0.32, 0.102, len / n + 0.045, 'aea593')
      const bush = move(mid, 0, -0.53)
      const h = path.height(mid)
      b.box(bush, h - 0.9, 0.92, 1.61, len / n + 0.05, '51472d')
      // Low spreading shrubs and small groups of clustered flowers.
      for (let k = 0; k < 5; k++) {
        const leaf = move(bush, ((k / 5 - 0.4) * len) / n, rand() * 0.46 - 0.23)
        const top = h + 0.82 + rand() * 0.27
        const shade = ['526d2e', '405525', '38572b', '5e7332', '314f21'][k]
        b.round(leaf, h + 0.63, 0.21, 0.29, top - h - 0.68, shade, 'y', 0, 6)
        b.round(leaf, top - 0.05, 0.29, 0.1, 0.12, shade, 'y', 0, 6)
        if (rand() < 0.11) {
          const color = rand() < 0.7 ? 'd73e51' : 'eac774'
          for (let m = 0; m < 6; m++) {
            const flower = move(leaf, rand() * 0.37 - 0.185, rand() * 0.31 - 0.155)
            b.round(flower, top + 0.048, 0.045, 0.061, rand() * 0.09 + 0.06, color, 'y', 0, 5)
          }
        }
      }
    }
  }

  // Arching palm fronds over the garden inside the hairpin.
  for (const [x, z, height] of [
    [75, 595, 6.8],
    [77, 596, 7.9],
    [79, 596, 5.9],
    [71, 587, 7.6],
    [89, 593, 6.2],
    [92, 591, 7.2],
    [103, 586, 6.6],
  ]) {
    const p = at(x, z),
      base = path.height(p)
    b.round(p, base - 0.8, 0.165, 0.087, height + 0.8, '897968')
    for (let j = 0; j < 13; j++) {
      const start = at(x, z, 2.4 * j + height),
        length = 1.7 + rand() * 1.45
      const arch = 0.75 + rand() * 0.9,
        drop = 0.3 + rand() * 1.75
      const shade = ['32613a', '506f39', '547532', '386440'][j % 4]
      const frond = (t: number, side: number): XYZ => {
        const q = move(start, t * length, side)
        return [q.x, base + height + t * (arch - (arch + drop) * t) - Math.abs(side) * 0.7, q.z]
      }
      for (let m = 0; m < 11; m++) {
        const t = m / 11,
          u = (m + 1) / 11
        const width = 0.03 + 0.28 * Math.sin(Math.PI * u)
        for (const side of [-1, 1])
          b.quad(
            frond(t, 0),
            frond(u, 0),
            frond(u + 0.053, width * side),
            frond(t + 0.068, width * side),
            shade,
            0,
            side > 0 ? 1 : 0.8,
          )
      }
    }
  }
  for (const [x, z, size] of [
    [80, 594, 14],
    [72, 590, 11],
    [86, 592, 10],
    [96, 589, 8],
    [100, 583, 12],
    [77, 579, 12],
    [89, 583, 9],
    [40, 590, 16],
    [45, 598, 16],
    [50, 607, 18],
    [55, 613, 16],
    [60, 621, 19],
    [64, 630, 14],
    [67, 643, 18],
    [67, 656, 16],
    [32, 589, 17],
    [35, 612, 18],
    [44, 620, 17],
    [51, 633, 17],
    [57, 643, 18],
    [62, 657, 18],
    [74, 671, 20],
    [65, 669, 16],
    [68, 678, 18],
    [75, 687, 17],
    [79, 696, 15],
    [56, 671, 15],
    [59, 683, 17],
    [69, 693, 20],
    [73, 710, 17],
  ]) {
    plant(at(x, z, rand() * Math.PI), size, true)
  }
}

// Follow the outside pavement around Sing Woo Crescent.
export function singWoo(
  path: Path,
  batch: (p: P) => Batch,
  plant: (p: Pose, size: number, mapped: boolean) => void,
) {
  const bank = [
    [475, 169],
    [478.4, 177],
    [479, 180],
    [478.6, 183],
    [478, 187],
    [476, 191.5],
    [473.35, 195],
    [469.6, 198.3],
    [466.1, 200.1],
    [460, 202],
    [454, 204.6],
  ]
  const b = batch({ x: 476, z: 183 })
  // The podium in street-07 steps from 46.1 to 47.8 m HKPD. Finish the
  // exposed foundation at those levels instead of following the road grade.
  const cap = (p: P) =>
    Math.max(
      path.height(p) + 1.42,
      Math.min(46.12, 42 + (p.z - 170) * 0.29),
      Math.min(47.82, 46.12 + (p.z - 192) * 0.53),
    )
  const face = (p: P, dy: number): XYZ => [p.x, cap(p) + dy, p.z]
  for (let i = 1; i < bank.length; i++) {
    const [x, z] = bank[i - 1],
      [u, w] = bank[i]
    const p = { x, z, a: Math.atan2(u - x, w - z) }
    const len = dist(p, { x: u, z: w }),
      n = Math.ceil(len / 1.6)
    for (let j = 0; j < n; j++) {
      const q = move(p, (j * len) / n),
        r = move(p, ((j + 1) * len) / n)
      b.quad(face(q, -7), face(r, -7), face(r, 0), face(q, 0), 'c6bdb0', 29)
      const mid = move(p, ((j + 0.5) * len) / n),
        h = cap(mid)
      b.box(mid, h - 0.08, 0.32, 0.14, len / n + 0.04, 'afa79d')
      b.box(mid, h, 0.055, 0.78, 0.055, '494f48')
      for (const y of [0.33, 0.73])
        b.quad(face(q, y), face(r, y), face(r, y + 0.054), face(q, y + 0.054), '424942')
    }
    if (i % 2 || i === 6) plant(move(p, len * 0.5, 2.4), 10 + (i % 3), true)
  }
  for (const [x, z] of [
    [468, 182],
    [462, 187],
    [455, 190],
    [465, 204],
    [453, 212],
  ])
    plant({ x, z, a: 0 }, 10, true)
}
