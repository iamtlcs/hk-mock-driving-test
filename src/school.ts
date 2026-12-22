import type { Batch, XYZ } from './scene'
import type { Actor } from './traffic'

// The Happy Valley atlas has three spare street-plate cells. Cell 8
// supplies the route 30 destination strip in the Unity fleet material.
export function schoolLabel(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.translate(0, 512)
  ctx.fillStyle = '#e8d9ae'
  ctx.fillRect(0, 0, 512, 256)
  ctx.fillStyle = '#891916'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 132px HK, sans-serif'
  ctx.fillText('30 銅鑼灣（蘭芳道）', 256, 84, 490)
  ctx.font = 'bold 86px Arial'
  ctx.fillText('CAUSEWAY BAY · LAN FONG ROAD', 256, 201, 484)
  ctx.restore()
}

// Height and half width in metres/fractions, side elevation UV in pixels,
// then the front and rear image scan lines. +Z points towards the windscreen.
type Section = [
  height: number,
  width: number,
  left: number,
  right: number,
  row: number,
  front: number,
  back: number,
]
const sections: Record<'coach' | 'school' | 'green', Section[]> = {
  school: [
    [0.27, 0.94, 51, 878, 307, 306, 300],
    [0.51, 1, 46, 886, 270, 270, 268],
    [1.08, 1, 52, 884, 184, 198, 161],
    [1.83, 0.969, 92, 877, 81, 76, 66],
    [2.23, 0.927, 122, 865, 46, 46, 39],
    [2.4, 0.8, 160, 837, 30, 32, 32],
  ],
  green: [
    [0.27, 0.94, 42, 871, 655, 657, 650],
    [0.51, 1, 37, 879, 619, 619, 621],
    [1.12, 1, 51, 877, 534, 539, 515],
    [1.95, 0.96, 98, 862, 432, 438, 432],
    [2.24, 0.91, 134, 848, 404, 409, 404],
    [2.39, 0.79, 186, 824, 396, 400, 395],
  ],
  coach: [
    [0.31, 0.955, 44, 941, 982, 983, 976],
    [0.65, 0.999, 38, 949, 955, 958, 949],
    [1.15, 1, 43, 950, 907, 913, 907],
    [1.74, 1, 54, 948, 857, 861, 827],
    [2.91, 0.946, 93, 937, 761, 764, 756],
    [3.19, 0.855, 130, 912, 744, 737, 735],
    [3.3, 0.74, 203, 867, 740, 730, 730],
  ],
}
export function schoolBody(b: Batch, a: Actor) {
  const kind = a.kind === 'coach' ? 'coach' : a.kind === 'green' ? 'green' : 'school'
  const profile = sections[kind],
    coach = kind === 'coach'
  const [front, fw, rear, rw] = coach
    ? [1110, 99, 1400, 101]
    : kind === 'green'
      ? [1072, 120, 1386, 121]
      : [1076, 125, 1389, 123]
  const tint = coach ? 'edeeee' : kind === 'green' ? '168652' : 'fdbb1d'
  const p = (x: number, z: number) => ({ x, z, a: 0 })
  const half = a.w / 2
  const corner = (r: Section, x: number, z: number): XYZ => [
    x * half * r[1],
    r[0],
    a.l *
      (0.5 - (z > 0 ? r[2] - profile[1][2] : profile[1][3] - r[3]) / (profile[1][3] - profile[1][2])) *
      z,
  ]
  for (let i = 1; i < profile.length; i++) {
    const lo = profile[i - 1],
      hi = profile[i]
    for (const sign of [-1, 1]) {
      const center = sign === 1 ? front : rear,
        radius = sign === 1 ? fw : rw,
        row = sign === 1 ? 5 : 6
      b.quad(
        corner(lo, sign, sign),
        corner(lo, -sign, sign),
        corner(hi, -sign, sign),
        corner(hi, sign, sign),
        'ffffff',
        64,
      )
      b.mapFace(1536, 1024, [
        [center - radius * lo[1], lo[row]],
        [center + radius * lo[1], lo[row]],
        [center + radius * hi[1], hi[row]],
        [center - radius * hi[1], hi[row]],
      ])
      b.quad(
        corner(lo, sign, 1),
        corner(lo, sign, -1),
        corner(hi, sign, -1),
        corner(hi, sign, 1),
        'ffffff',
        64,
      )
      b.mapFace(1536, 1024, [
        [lo[2], lo[4]],
        [lo[3], lo[4]],
        [hi[3], hi[4]],
        [hi[2], hi[4]],
      ])
    }
  }
  const roof = profile.at(-1)!
  b.quad(corner(roof, -1, -1), corner(roof, 1, -1), corner(roof, 1, 1), corner(roof, -1, 1), tint)
  b.box(p(0, -0.56), roof[0], a.w * 0.62, 0.105, a.l * 0.29, tint)
  if (kind === 'green') b.box(p(0, a.l / 2 - 0.78), 2.28, 1.16, 0.24, 0.48, tint)
  b.box(p(0, 0), 0.21, a.w - 0.24, 0.15, a.l - 0.38, '28292a')
  for (const side of [-1, 1]) {
    const edge = side * half
    if (kind === 'green' && side > 0) {
      // The offside shares the nearside photograph. Keep the destination
      // legible when the vehicle turns across the driver's view.
      const x = edge + 0.012
      b.quad([x, 0.68, -1.22], [x, 0.68, 0.78], [x, 1.12, 0.78], [x, 1.12, -1.22], 'ffffff', 58)
    }
    for (const z of coach ? [0.3, -0.252] : kind === 'green' ? [0.35, -0.26] : [0.35, -0.265]) {
      const wheel = coach ? 0.504 : 0.355
      for (const [r, d, col] of [
        [1, 0.22, '17191c'],
        [0.64, 0.24, 'b5b6b3'],
        [0.39, 0.25, '5d6368'],
        [0.24, 0.26, 'c4c3bc'],
      ] as const)
        b.round(p(edge - side * 0.086 - d / 2, z * a.l), wheel, wheel * r, wheel * r, d, col, 'x', 0, 20)
    }
    b.box(p(edge, a.l / 2 - 0.48), roof[0] - 0.74, 0.46, 0.045, 0.052, '26282a')
    b.box(p(edge + side * 0.166, a.l / 2 - 0.48), roof[0] - 0.78, 0.135, 0.31, 0.132, '191e24')
  }
}
