import type { Batch, XYZ } from './scene'
import { dist, move, type P, type Path, type Pose } from './world'

// Local HK1980 metres, east and north. The car route shares the van
// route's sign atlas slots because only one district is loaded at a time.
const at = (x: number, z: number, a = 0): Pose => ({ x, z, a })
export function hawthornLabels(ctx: CanvasRenderingContext2D) {
  function label(tile: number, text: string, sub: string, ink: string) {
    ctx.save()
    ctx.translate((tile % 4) * 512, Math.floor(tile / 4) * 256)
    ctx.fillStyle = '#faf9ef'
    ctx.fillRect(0, 0, 512, 256)
    ctx.fillStyle = ink
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = sub ? 'bold 82px HK, sans-serif' : 'bold 246px Arial, sans-serif'
    ctx.fillText(text, 256, sub ? 75 : 140, 458)
    if (sub) {
      ctx.fillRect(20, 139, 472, 99)
      ctx.fillStyle = 'white'
      ctx.font = 'bold 49px Arial, sans-serif'
      ctx.fillText(sub, 256, 191, 447)
    }
    ctx.restore()
  }
  label(18, '30', '', '#222325')
  label(20, '切勿違例練習駕駛', 'NO DRIVING PRACTICE', '#a74030')
  label(23, '駕駛考試中心', 'DRIVING TEST CENTRE', '#325e53')
}

export const centreVehicles = [
  at(351, 42.3, Math.PI / 2),
  at(351, 45.1, Math.PI / 2),
  at(365, 49.2, -Math.PI / 2),
]
export const centreCone = at(349.76, 56.85)
export const bankTrees = [
  [336, 21, 13],
  [340, 18, 15],
  [345, 18, 13],
  [350, 19, 12],
  [355, 23, 15],
  [360, 25, 14],
  [357, 36, 12],
  [362, 35, 15],
  [367, 34, 14],
  [371, 38, 12],
  [375, 43, 13],
  [331, 14, 18],
  [347, 10, 17],
  [356, 13, 18],
  [364, 18, 16],
  [372, 21, 18],
  [333, 7, 21],
  [342, 4, 21],
  [354, 5, 22],
  [365, 10, 20],
]

export function hawthornEnd(path: Path, batch: (p: P) => Batch) {
  const h = path.height
  const b = batch(at(343, 43))
  const vertex = (p: P, y: number): XYZ => [p.x, y, p.z]
  const ground = (p: P, y: number) => vertex(p, h(p) + y)
  function panels(points: number[][], draw: (p: Pose, q: Pose, span: number) => void) {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [u, v] = points[i]
      const p = at(x, z, Math.atan2(u - x, v - z))
      const length = dist(p, { x: u, z: v })
      const count = Math.ceil(length / 1.8)
      for (let j = 0; j < count; j++)
        draw(move(p, (length * j) / count), move(p, (length * (j + 1)) / count), length / count)
    }
  }
  // Retaining face around the outside of the side arm. Keep a level cap
  // over the rising ground, with formwork joints and rain streaks below.
  const outer = [
    [335.7, 17.7],
    [336.4, 21.9],
    [335.7, 23.42],
    [331, 24.95],
    [328.15, 25.87],
    [326.07, 27.22],
    [324.75, 29.19],
    [324.46, 32.8],
    [324.94, 40],
    [325.68, 46],
    [329.24, 55.8],
    [331.45, 61.8],
  ]
  const cap = 57.85
  panels(outer, (p, q, w) => {
    b.quad(ground(p, -1), ground(q, -1), vertex(q, cap), vertex(p, cap), 'bdb5a6', 62, 1, w, 8)
    b.quad(vertex(p, cap), vertex(q, cap), vertex(q, cap + 0.26), vertex(p, cap + 0.26), '766f60')
    b.quad(
      vertex(p, cap + 0.26),
      vertex(q, cap + 0.26),
      vertex(q, cap + 1.36),
      vertex(p, cap + 1.36),
      'acafb1',
      61,
      1,
      w,
      1,
    )
    b.box(p, cap + 0.12, 0.051, 1.6, 0.051, 'ab9377')
    b.quad(
      vertex(p, cap + 1.32),
      vertex(q, cap + 1.32),
      vertex(q, cap + 1.39),
      vertex(p, cap + 1.39),
      '94775c',
    )
  })
  // Concrete stair stringer and landing above the retaining wall.
  b.box(at(323, 29.9), cap - 0.47, 3.3, 0.5, 3, '998d78', 62)
  for (const x of [322.08, 323.94]) {
    b.round(at(x, 30), cap, 0.45, 0.45, 4.34, 'b6ad99', 'y', 62)
    const p = at(x, 29),
      q = at(x, 35)
    b.quad(vertex(p, 61.9), vertex(q, 66.1), vertex(q, 67.04), vertex(p, 62.84), 'c7c0ab', 62)
  }
  b.box(at(323, 29.9), 61.78, 3.3, 0.51, 3, 'afa595', 62)
  // Temporary green sheeting over a scaffold on the July 2023 frontage.
  panels(
    [
      [326, 32],
      [326.42, 40],
      [327.36, 46],
      [331.1, 55],
    ],
    (p, q, w) => {
      b.quad(
        vertex(p, cap + 0.2),
        vertex(q, cap + 0.2),
        vertex(q, 68.7),
        vertex(p, 68.7),
        'ffffff',
        63,
        1,
        w,
        10.65,
      )
      b.box(p, cap, 0.053, 11.2, 0.053, '8f9e75')
    },
  )
  // The cream wing wall tapers into a planted splitter. The walkway on
  // the Hawthorn side passes outside the hedge all the way to the lamp.
  const creamWall = [
    [338.15, 50.9],
    [339.9, 55.5],
    [343.4, 64.5],
    [343.81, 69],
    [344.35, 76],
    [345.3, 84],
  ]
  const top = (p: P) => h(p) + Math.min(6.7, 0.23 + (p.z - 50.9) * 0.57)
  panels(creamWall, (p, q, w) => {
    b.quad(ground(p, -1), ground(q, -1), vertex(q, top(q)), vertex(p, top(p)), 'e2d8bf', 62, 1, w, 5)
    const r = move(p, 0, -0.22),
      s = move(q, 0, -0.22)
    b.quad(vertex(p, top(p)), vertex(q, top(q)), vertex(s, top(q)), vertex(r, top(p)), 'd2c9af')
    b.quad(vertex(r, top(p)), vertex(s, top(q)), ground(s, -1), ground(r, -1), '98917e')
  })
  // Handrail follows the inclined cap.
  panels(creamWall.slice(0, 3), (p, q) => {
    b.box(p, top(p) - 0.03, 0.047, 1.04, 0.047, '4d5050')
    for (const lift of [0.45, 0.97])
      b.quad(
        vertex(p, top(p) + lift),
        vertex(q, top(q) + lift),
        vertex(q, top(q) + lift + 0.048),
        vertex(p, top(p) + lift + 0.048),
        '595654',
      )
  })
  for (let i = 0; i < 19; i++) {
    const t = i / 18,
      p = at(335.04 + 2.09 * t, 39.63 + 7.53 * t, 0.32)
    const width = 1.72 - 1.38 * t
    for (const side of [-1, 1]) {
      const bush = move(p, 0, side * width * 0.42)
      for (const a of [0.26, 1.67]) {
        const radius = 0.72 - 0.32 * t,
          l = move({ ...bush, a }, 0, -radius),
          r = move({ ...bush, a }, 0, radius)
        const y = h(p) + 1.05 + 0.095 * Math.sin(i * 2.8)
        b.quad(ground(l, -0.15), ground(r, -0.15), vertex(r, y), vertex(l, y), 'bbce91', 30)
        b.mapFace(1, 1, [
          [0.19, 0.54],
          [0.81, 0.54],
          [0.81, 0.01],
          [0.19, 0.01],
        ])
      }
    }
  }
  // Fill the lower bank between the taller tree crowns and the kerb.
  // Vary the leaf sample and height to break up the repeating silhouette.
  for (let i = 0; i < 43; i++) {
    const x = 334 + 0.96 * i
    const z = 16.64 + Math.max(0, x - 347) * 0.54
    const p = at(x, z, Math.sin(i * 4.3) * 0.78)
    const l = move(p, 0, -2.4),
      r = move(p, 0, 2.4)
    const top = h(p) + 2.5 + 1.3 * Math.cos(i * 1.62)
    b.quad(ground(l, -1), ground(r, -1), vertex(r, top), vertex(l, top), '839974', 30)
    const u = 0.085 * (i % 4)
    b.mapFace(1, 1, [
      [u, 0.61],
      [u + 0.71, 0.61],
      [u + 0.71, 0.01],
      [u, 0.01],
    ])
  }
  panels(
    [
      [338.3, 22.98],
      [344, 19.86],
      [348, 19.6],
      [352, 21.25],
      [355, 24.6],
      [358.7, 26.7],
    ],
    (p, q, w) => {
      b.quad(ground(p, -1), ground(q, -1), ground(q, 0.36), ground(p, 0.36), '736e61', 62)
      b.quad(ground(p, 0.36), ground(q, 0.36), ground(q, 2.26), ground(p, 2.26), '274038', 50, 1, w, 1.9)
      b.box(p, h(p) + 0.31, 0.054, 1.98, 0.054, '34453c')
    },
  )
  // Circular signs face the side entrance, independent of the test road.
  for (const p of [at(339.23, 38.15, -2.82), at(329.58, 26.41, -2.41)]) {
    const base = h(p)
    b.round(move(p, 0.076), base, 0.04, 0.036, 2.35, '919694')
    b.round(p, base + 2.18, 0.34, 0.34, 0.052, 'b32227', 'z', 0, 32)
    b.round(move(p, -0.006), base + 2.18, 0.284, 0.284, 0.007, 'fffdf5', 'z', 0, 32)
    const l = move(p, -0.011, -0.2),
      r = move(p, -0.011, 0.2)
    b.quad(
      vertex(l, base + 2.05),
      vertex(r, base + 2.05),
      vertex(r, base + 2.31),
      vertex(l, base + 2.31),
      'ffffff',
      18,
    )
  }
  // Grade the training court separately from the public carriageway. Clip
  // its west edge to the fence and keep the parking stripes inside it.
  const court = [
    [38, 351],
    [40, 347.98],
    [43, 347.4],
    [47, 347.4],
    [50, 348.02],
    [54, 349.05],
    [59, 350.92],
    [65.5, 353.76],
  ]
  function paving(
    x: number,
    z: number,
    u: number,
    v: number,
    y: number,
    paint: string,
    tile = 0,
    farX = x,
  ) {
    const n = Math.ceil((u - x) / 1.5)
    for (let j = 0; j < n; j++) {
      const l = x + ((u - x) * j) / n,
        r = x + ((u - x) * (j + 1)) / n
      b.quad(
        ground({ x: l, z }, y),
        ground({ x: r, z }, y),
        ground({ x: r + (farX - x) * (1 - (j + 1) / n), z: v }, y),
        ground({ x: l + (farX - x) * (1 - j / n), z: v }, y),
        paint,
        tile,
      )
    }
  }
  for (let i = 1; i < court.length; i++) {
    const [z, x] = court[i - 1],
      [v, u] = court[i]
    for (let j = 0; j < 4; j++)
      paving(
        x + ((u - x) * j) / 4,
        z + ((v - z) * j) / 4,
        z >= 59 ? 357 : 368.5,
        z + ((v - z) * (j + 1)) / 4,
        0.096,
        'b8b4a8',
        43,
        x + ((u - x) * (j + 1)) / 4,
      )
  }
  for (let j = 0; j <= 6; j++) {
    const z = 40.9 + j * 2.8
    for (const x of [348.46 + Math.max(0, z - 51) * 0.33, 362.6])
      paving(x, z, x + 5.12, z + 0.102, 0.152, j > 3 ? 'edc348' : 'edece4')
  }
  // Drain wall and rear boundary at the toe of the wooded bank.
  panels(
    [
      [353.9, 37.8],
      [361.2, 37.8],
      [368.6, 37.8],
      [368.6, 51.8],
    ],
    (p, q, w) => {
      b.quad(ground(p, -1), ground(q, -1), ground(q, 1.06), ground(p, 1.06), 'aeab9e', 62)
      b.quad(ground(p, 1.06), ground(q, 1.06), ground(q, 2.46), ground(p, 2.46), '354d41', 50, 1, w, 1.4)
      b.box(p, h(p) + 0.95, 0.075, 1.57, 0.075, '465b51')
    },
  )
  // Recessed canopy, open roof frame and tubular handrails over the
  // existing textured test centre. Its entrance is on the uphill side.
  for (const x of [353.4, 361.7]) {
    for (const z of [55.95, 58.7]) b.box(at(x, z), h(at(x, z)), 0.16, 3.85, 0.16, '78776b')
    b.box(at(x, 57.36), 51.94, 0.25, 0.39, 3.05, 'c1b8a5')
  }
  b.box(at(357.63, 57.32), 51.87, 9, 0.36, 3.12, 'c4bcae')
  for (const x of [353.88, 357.91]) {
    for (const z of [58.86, 65.26]) b.box(at(x, z), 52.04, 0.35, 5.45, 0.35, 'c3bca8', 62)
    for (const y of [54.67, 57.23]) b.box(at(x, 62.06), y, 0.34, 0.3, 6.72, 'ccc4b4', 62)
    for (const y of [53.68, 54.01, 54.34]) b.box(at(x, 62.06), y, 0.047, 0.046, 6.43, '949e9f')
  }
  for (const z of [58.86, 65.26]) {
    for (const y of [54.67, 57.23]) b.box(at(355.89, z), y, 4.34, 0.3, 0.34, 'c2baa8', 62)
    for (const y of [53.68, 54.01, 54.34]) b.box(at(355.89, z), y, 4.04, 0.046, 0.047, '949e9f')
  }
  // External ladder, air conditioner and louvred vent at the entrance.
  for (const z of [60.15, 60.83]) b.box(at(353.37, z), 48.3, 0.052, 6.42, 0.052, '8e9795')
  for (let j = 0; j < 20; j++) b.box(at(353.37, 60.49), 48.56 + j * 0.31, 0.044, 0.041, 0.69, 'abb4b1')
  b.box(at(353.44, 62), 51.27, 0.58, 0.69, 1.23, 'bdb6a9')
  for (let j = 0; j < 9; j++) b.box(at(353.14, 62), 51.32 + j * 0.064, 0.04, 0.039, 1.14, '4a5351')
  panels(
    [
      [348.79, 53.21],
      [350.49, 58.06],
    ],
    (p, q, w) => {
      b.quad(
        ground(p, 0.14),
        ground(q, 0.14),
        ground(q, 2.07),
        ground(p, 2.07),
        '425a51',
        50,
        1,
        w,
        1.93,
      )
      b.box(p, h(p), 0.07, 2.08, 0.07, '335247')
    },
  )
  // Anchor the entry board to a frame clear of the gate leaves.
  for (const z of [55.05, 56.14]) {
    const p = at(349.68 + (z - 55.6) * 0.35, z)
    b.box(p, h(p), 0.056, 1.61, 0.056, '415851')
  }
  for (const [x, z, a, tile, width] of [
    [347.27, 45.6, Math.PI / 2, 20, 2.74],
    [349.56, 55.6, 1.24, 23, 1.36],
  ]) {
    const p = at(x, z, a)
    b.box(p, h(p) + 0.88, width, tile === 23 ? 0.65 : 0.85, 0.042, 'ffffff', tile)
  }
}
