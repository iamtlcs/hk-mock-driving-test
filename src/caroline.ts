import type { Batch, XYZ } from './surveyBake'
import { dist, move, type Path, type P, type Pose } from './world'

// Last two cells on the local street-sign atlas.
export function siteLabels(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.translate(1024, 1792)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillStyle = '#144485'
  ctx.fillRect(0, 0, 512, 256)
  ctx.strokeStyle = '#fafafa'
  ctx.lineWidth = 10
  ctx.strokeRect(13, 13, 486, 230)
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 70px Arial'
  ctx.fillText('Kowloon (E)', 211, 77, 337)
  ctx.font = 'bold 78px HK, sans-serif'
  ctx.fillText('九龍 (東)', 211, 172, 319)
  ctx.font = 'bold 111px sans-serif'
  ctx.fillText('↗', 435, 124)
  ctx.translate(512, 0)
  ctx.fillStyle = '#999a9b'
  ctx.fillRect(0, 0, 512, 256)
  ctx.fillStyle = '#4e5257'
  ctx.font = 'bold 88px HK, sans-serif'
  ctx.fillText('隔 音 屏 障', 256, 87, 454)
  ctx.font = 'bold 66px Arial'
  ctx.fillText('NOISE BARRIER', 256, 174, 456)
  ctx.restore()
}

const pose = (x: number, z: number, a = 0): Pose => ({ x, z, a })
const vertex = (p: P, y: number): XYZ => [p.x, y, p.z]
function beam(b: Batch, a: XYZ, d: XYZ, w: number, col: string) {
  // Two intersecting strips keep the lattice legible from both approaches.
  const [x, y, z] = a,
    [u, v, k] = d
  const l = Math.hypot(k - z, u - x) || 1
  const dx = ((k - z) * w) / l,
    dz = ((x - u) * w) / l
  b.quad([x - dx, y, z - dz], [x + dx, y, z + dz], [u + dx, v, k + dz], [u - dx, v, k - dz], col)
  const dy = Math.abs(y - v) > l ? 0 : w
  const r = dy ? 0 : w
  b.quad(
    [x - r, y - dy, z - r],
    [x + r, y + dy, z + r],
    [u + r, v + dy, k + r],
    [u - r, v - dy, k - r],
    col,
  )
}
function crane(b: Batch, p: Pose, ground: number, height: number, col: string) {
  const mast = (s: number, x: number, y: number) => vertex(move(p, s, x), ground + y)
  const n = Math.ceil(height / 2.1)
  for (let j = 0; j < 4; j++) {
    const corner = (i: number, h: number) =>
      mast(i % 4 < 2 ? -0.85 : 0.85, i % 4 === 0 || i % 4 === 3 ? -0.85 : 0.85, h)
    beam(b, corner(j, 0), corner(j, height), 0.094, col)
    for (let i = 0; i < n; i++) {
      const y = (i * height) / n
      beam(b, corner(j, y), corner(j + 1, y), 0.045, col)
      beam(b, corner(j + (i % 2), y), corner(j + 1 - (i % 2), y + height / n), 0.053, col)
    }
  }
  const top = ground + height
  b.box(move(p, -1), top, 3, 1, 7, col)
  b.box(move(p, -3.9), top + 0.8, 2.7, 1.45, 1.9, '525255')
  b.box(move(p, 1.3, -1), top + 1, 1.36, 1.9, 1.75, 'c2bbb2')
  b.box(move(p, 1.3, -1), top + 1.56, 1.4, 1.18, 1.78, '28414d')
  const boom = (i: number, k: number) =>
    mast(2 + i * 1.55, (k - 1) * 0.66, height + 1 + i * 1.18 + (k === 1 ? 1.35 : 0))
  for (let i = 0; i < 17; i++)
    for (let j = 0; j < 3; j++) {
      beam(b, boom(i, j), boom(i + 1, j), 0.06, col)
      beam(b, boom(i, j), boom(i + 1, (j + 1) % 3), 0.036, col)
    }
  const pivot = mast(-0.9, 0, height + 7)
  for (const q of [mast(-4, 0, height + 1), mast(1, 0, height + 1), boom(17, 1)])
    beam(b, pivot, q, 0.042, '333437')
  const tip = boom(17, 0)
  beam(b, tip, [tip[0], top - 6, tip[2]], 0.028, '242429')
  b.box(move(p, 28.35, -0.66), top - 6.5, 0.4, 0.65, 0.42, '403c32')
}

export function caroline(path: Path, batch: (p: P) => Batch) {
  const ground = path.height
  // Across the works frontage the wall follows the falling pavement. Leave
  // a real opening for the gate, with a yard visible behind the louvres.
  function wall(points: number[][], barrier: boolean) {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [u, v] = points[i]
      const p = pose(x, z, Math.atan2(u - x, v - z)),
        length = Math.hypot(u - x, v - z)
      const count = Math.ceil(length / 3.5)
      for (let j = 0; j < count; j++) {
        const a = move(p, (j * length) / count),
          d = move(p, ((j + 1) * length) / count)
        const b = batch(a),
          h = ground(a),
          t = ground(d)
        function face(lo: number, hi: number, c: string, tile = 0) {
          b.quad(
            vertex(d, t + lo),
            vertex(a, h + lo),
            vertex(a, h + hi),
            vertex(d, t + hi),
            c,
            tile,
            1,
            dist(a, d),
            hi - lo,
          )
        }
        face(-0.26, 2.85, 'a7a8ac', 59)
        face(2.85, 2.97, '7f7e7a')
        face(2.97, 4.27, '959699', barrier && j % 3 === 1 ? 81 : 0)
        b.box(a, h + 2.83, 0.084, 1.5, 0.078, '777c80')
        beam(b, vertex(a, h + 4.28), vertex(d, t + 4.28), 0.05, '707679')
        if (!barrier) beam(b, vertex(a, h + 2.97), vertex(d, t + 4.25), 0.032, '777c80')
      }
    }
  }
  wall(
    [
      [162.25, 1285.7],
      [162.1, 1289],
      [161, 1295],
      [157, 1300.5],
      [150, 1305],
      [146.6, 1314],
      [142.1, 1331],
      [141.3, 1343],
      [142.2, 1348],
      [145.8, 1353.5],
      [154.8, 1358.6],
      [164, 1368],
      [177, 1380],
    ],
    true,
  )
  wall(
    [
      [169.55, 1263.45],
      [176.8, 1256.8],
      [185, 1246],
      [197, 1233],
    ],
    false,
  )
  const gate = pose(165.9, 1274.6, 1.247),
    b = batch(gate),
    y = ground(gate)
  for (const side of [-1, 1]) {
    const post = move(gate, 0, side * 3.9)
    b.box(post, y - 0.6, 0.45, 6.05, 0.62, '45474b')
    for (let i = 0; i < 6; i++)
      b.box(move(post, -0.325), y + 0.3 * i, 0.41, 0.28, 0.04, i % 2 ? 'ebb136' : '24262c')
    const screen = move(gate, 0.16, side * 7.87)
    b.box(screen, y - 1, 7.52, 4.72, 0.33, '53555a')
    for (let i = 0; i < 5; i++) {
      b.box(move(screen, -0.24, (i - 2) * 1.79), y - 1, 0.105, 4.8, 0.13, '989999')
      b.box(move(screen, -0.22), y + 2.86 + i * 0.23, 7.56, 0.052, 0.32, '8a8c91')
    }
    b.box(move(screen, -0.42), y - 0.65, 7.38, 1.56, 0.56, '9b6157')
    for (let i = 0; i < 3; i++) {
      const cone = move(post, -0.75, side * (0.58 + i * 2.01)),
        h = ground(cone) + 0.11
      b.box(cone, h, 0.42, 0.086, 0.42, '28282a')
      b.round(cone, h + 0.08, 0.17, 0.026, 0.65, 'e35728')
      b.round(cone, h + 0.37, 0.113, 0.074, 0.15, 'dedcd8')
    }
  }
  b.box(gate, y + 4.65, 8.25, 1.26, 0.62, '404449')
  for (let i = 0; i < 5; i++) b.box(move(gate, -0.36), y + 4.69 + i * 0.3, 8.28, 0.06, 0.24, '797f85')
  // Follow the kerb and slope up to the truck apron.
  for (let j = -3; j < 8; j++) {
    const point = (s: number, x: number) => {
      const q = move(gate, s, x)
      const f = Math.max(0, Math.min(1, (s - 1) / 3))
      return vertex(q, Math.max(ground(q) + 0.14, (1 - f) * (ground(q) + 0.14) + f * (y + 0.16)))
    }
    b.quad(point(j, -3.65), point(j, 3.65), point(j + 1, 3.65), point(j + 1, -3.65), '998e86', 43)
  }
  b.box(move(gate, 15), y - 1, 22, 5.7, 1.3, '786b5a')
  for (let i = -6; i <= 6; i++) {
    b.box(move(gate, 13, i * 1.5), y, 1.48, 3.35, 1, 'b66d32')
    b.box(move(gate, 12.47, i * 1.5), y, 0.08, 3.38, 0.1, '824327')
  }
  // Works truck, ballast and stacked materials within the hoarding.
  const cab = move(gate, 4.7, 0.09)
  b.box(cab, y + 0.43, 2.48, 2.53, 2.08, '706a5c')
  b.box(move(cab, -1.06), y + 1.43, 2.33, 1.24, 0.07, '26343a')
  b.box(move(cab, -1.08), y + 0.68, 1.6, 0.65, 0.1, '353636')
  for (let i = 0; i < 5; i++) b.box(move(cab, -1.15), y + 0.75 + i * 0.114, 1.6, 0.034, 0.06, '89827c')
  b.box(move(cab, -1.15), y + 0.53, 2.32, 0.14, 0.13, '424344')
  b.box(move(cab, 3.54), y + 1.04, 2.52, 2.18, 5.1, 'ac712d')
  for (const side of [-1, 1]) {
    b.box(move(cab, -1.09, side * 0.98), y + 0.72, 0.35, 0.22, 0.08, 'f5e8cb')
    b.round(move(cab, 0, side * 1.1 - 0.18), y + 0.54, 0.43, 0.43, 0.36, '272829', 'x')
    for (let j = 0; j < 6; j++)
      b.box(move(gate, 9 + j * 2.1, side * 4.9), y, 3.6, 1.45 + (j % 3) * 0.45, 2.05, '9a8b74')
  }
  for (const [p, h, color] of [
    [pose(168, 1312, -1.28), 25, 'cc8229'],
    [pose(186, 1326, 1.17), 20, '956331'],
    [pose(179, 1290, 0.9), 18, '49484a'],
    [pose(194, 1276, -0.53), 22, '9b5046'],
  ] as const)
    crane(batch(p), p, ground(p) - 0.8, h, color)

  // Projecting canopy at the glazed corner, clear of the Hoi Ping slip.
  const podium = pose(153.9, 1383, -0.812)
  const front = batch(podium)
  front.box(podium, 11.63, 7.1, 0.25, 2.85, '5b6266')
  for (let i = -3; i <= 3; i++) {
    front.box(move(podium, -0.26, i), 11.9, 0.08, 0.09, 2.53, 'abb6ba')
    if (Math.abs(i) === 3) front.box(move(podium, -0.99, i), 7.13, 0.2, 4.6, 0.2, '7e858a')
  }
  const sign = pose(137.96, 1281.3, 0.04)
  batch(sign).round(sign, ground(sign), 0.066, 0.06, 3.27, '7d8389')
  batch(sign).box(sign, ground(sign) + 2.5, 2.52, 0.94, 0.11, 'ffffff', 80)

  // Shield bollards with either a plain reflector or a keep-left disc.
  function shield(p: Pose, blue = true) {
    const b = batch(p),
      y = ground(p) + 0.115
    b.box(p, y, 0.43, 0.07, 0.32, '1f2023')
    b.box(p, y + 0.06, 0.096, 0.32, 0.1, '212425')
    const at = (x: number, h: number, d: number) => vertex(move(p, d, x), y + h)
    for (const side of [1, -1]) {
      const d = side * 0.072
      b.quad(at(-0.21, 1.16, d), at(0.21, 1.16, d), at(0.17, 0.44, d), at(-0.17, 0.44, d), 'f2a818')
      b.quad(at(-0.17, 0.44, d), at(0.17, 0.44, d), at(0, 0.22, d), at(0, 0.22, d), 'f2a818')
      const x = side * 0.21
      b.quad(
        at(x, 1.16, -0.073),
        at(x, 1.16, 0.073),
        at(x * 0.81, 0.44, 0.073),
        at(x * 0.81, 0.44, -0.073),
        '262626',
      )
    }
    b.round(move(p, -0.093), y + 0.948, 0.173, 0.173, 0.025, blue ? '1347ad' : 'dfdfd9', 'z', 0, 20)
    if (blue) {
      const v = (x: number, h: number) => at(x, h + 0.948, -0.112)
      b.quad(v(-0.089, -0.046), v(-0.046, -0.089), v(0.106, 0.06), v(0.06, 0.106), 'ffffff')
      b.quad(v(-0.105, 0.031), v(-0.105, -0.105), v(0.031, -0.105), v(0.031, -0.105), 'ffffff')
    }
  }
  shield(pose(126.47, 1351.62, -0.37), false)
  shield(pose(133.8, 1346.1, -0.16))
  shield(pose(134.18, 1355.04, 2.93), false)
  shield(pose(146.92, 1279, 0.04))
  shield(pose(146.57, 1283.65, 3.12))
  for (const p of [
    pose(125.35, 1352.6),
    pose(127.55, 1353.6),
    pose(126.37, 1352.74),
    pose(133.1, 1350.6),
  ]) {
    const b = batch(p),
      h = ground(p) + 0.09
    b.round(p, h, 0.064, 0.064, 0.93, '222329')
    b.round(p, h + 0.4, 0.067, 0.067, 0.23, 'e5ac33')
  }
  const rail = (line: number[][]) => {
    for (let i = 1; i < line.length; i++) {
      const [x, z] = line[i - 1],
        [u, v] = line[i],
        p = pose(x, z, Math.atan2(u - x, v - z))
      const b = batch(p),
        l = Math.hypot(u - x, v - z),
        n = Math.ceil(l / 1.8)
      for (let j = 0; j < n; j++) {
        const a = move(p, (l * j) / n),
          d = move(p, (l * (j + 1)) / n)
        const at = (q: P, h: number) => vertex(q, ground(q) + h)
        b.box(a, ground(a) + 0.08, 0.053, 1.06, 0.053, '737980')
        b.quad(at(a, 0.2), at(d, 0.2), at(d, 1.09), at(a, 1.09), '71767a', 49, 1, l / n, 1)
        for (const h of [0.21, 1.1]) beam(b, at(a, h), at(d, h), 0.031, '7a8086')
      }
    }
  }
  rail([
    [141, 1330],
    [144.95, 1314],
    [148.65, 1305.2],
    [155.6, 1300],
    [159.6, 1296],
    [161.4, 1286],
  ])
  rail([
    [148.53, 1250.6],
    [148.95, 1253],
    [150.3, 1255.28],
    [152, 1256.73],
    [154.8, 1257.11],
  ])
}
