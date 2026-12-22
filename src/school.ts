import type { Batch, XYZ } from './scene'
import type { Actor } from './traffic'

// Happy Valley has five street plates. Use the last local plate slot (8)
// for the destination board, leaving the other district's eight plates intact.
export function schoolLabel(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.translate(0, 512)
  ctx.fillStyle = '#ffcd45'
  ctx.fillRect(0, 0, 512, 256)
  ctx.fillStyle = '#25201a'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 124px HK, sans-serif'
  ctx.fillText('校 巴', 256, 78, 456)
  ctx.font = 'bold 78px Arial, sans-serif'
  ctx.fillText('SCHOOL BUS', 256, 192, 474)
  ctx.restore()
}

// Both bodies use local +Z forward, like the other traffic meshes.
export function schoolBody(b: Batch, a: Actor) {
  const coach = a.kind === 'coach',
    w = a.w,
    l = a.l,
    half = w / 2,
    end = l / 2
  const top = coach ? 3.23 : 2.49,
    sill = coach ? 1.53 : 1.14,
    radius = coach ? 0.45 : 0.34
  const body = coach ? 'eeeade' : 'f3a916',
    trim = coach ? '204975' : '9f291b'
  const at = (x: number, z = 0) => ({ x, z, a: 0 })
  const glass = '425e68',
    black = '191e24'
  const rake = coach ? 0.22 : 0.48
  b.box(at(0), 0.21, w - 0.28, 0.18, l - 0.32, black)
  b.box(at(0), 0.27, w - 0.06, sill - 0.27, l - 0.06, body)
  b.box(at(0, -rake / 2), sill, w - 0.13, top - sill - 0.16, l - 0.15 - rake, black)
  b.box(at(0, -rake / 2), top - 0.16, w - 0.12, 0.15, l - 0.15 - rake, 'f3efe1')
  b.box(at(0, -0.38), top - 0.01, w * 0.74, coach ? 0.21 : 0.09, l * 0.44, 'dbdad4')
  for (const side of [-1, 1]) {
    const edge = side * half
    const windows = coach ? 9 : 6,
      pitch = (l - 0.28 - rake) / windows
    for (let i = 0; i < windows; i++) {
      const z = -end + 0.14 + (i + 0.5) * pitch
      const door = side === -1 && i === windows - 1
      b.box(at(edge - side * 0.051, z), sill + 0.064, 0.042, top - sill - 0.275, pitch - 0.07, glass)
      b.box(
        at(edge - side * 0.027, z),
        top - 0.51,
        0.019,
        0.026,
        pitch - 0.07,
        coach ? '526870' : '1a2b32',
      )
      if (door) {
        b.box(at(edge, z), 0.33, 0.03, sill - 0.32, pitch - 0.04, black)
        for (const j of [-1, 1])
          b.box(at(edge * 1.008, z + j * pitch * 0.23), 0.6, 0.03, sill - 0.65, pitch * 0.36, glass)
        b.box(at(edge, z), sill, 0.035, top - sill - 0.16, 0.04, black)
      } else {
        b.box(at(edge - side * 0.018, z), sill - 0.22, 0.034, 0.155, pitch, trim)
        b.box(at(edge - side * 0.018, z), sill - 0.31, 0.034, 0.06, pitch, coach ? 'da9419' : 'f9eee4')
      }
    }
    for (const z of [-0.285 * l, 0.285 * l]) {
      for (const [r, d, col] of [
        [1, 0.22, '17191c'],
        [0.64, 0.24, 'b5b6b3'],
        [0.39, 0.25, '5d6368'],
        [0.24, 0.26, 'c4c3bc'],
      ] as const)
        b.round(at(edge - side * 0.112 - d / 2, z), radius, radius * r, radius * r, d, col, 'x', 0, 18)
    }
    b.box(at(edge, end - rake - 0.18), top - 0.55, 0.41, 0.04, 0.045, black)
    b.box(at(edge * 1.16, end - rake - 0.18), top - 0.86, 0.13, 0.34, 0.14, black)
    const z = side * end
    b.box(at(0, z), 0.31, w - 0.12, 0.21, 0.09, trim)
    b.box(at(0, z), 0.53, 0.52, 0.14, 0.024, side === 1 ? 'f8f6e9' : 'f2b31a')
    for (const x of [-1, 1]) {
      b.box(at(x * (half - 0.235), z), 0.67, 0.32, 0.18, 0.046, side === 1 ? 'edece0' : 'c6271a')
      b.box(at(x * (half - 0.235), z), 0.85, 0.32, 0.055, 0.046, 'f38621')
    }
    const bottom = side === 1 ? sill - 0.065 : sill
    const board = (x: number, y: number, depth = 0.015): XYZ => [
      -x * side,
      y,
      z + side * (depth - 0.03) - (side === 1 ? (rake * (y - bottom)) / (top - bottom - 0.16) : 0),
    ]
    const panel = (x1: number, x2: number, y1: number, y2: number, col: string, depth: number) => {
      b.quad(board(x1, y1, depth), board(x2, y1, depth), board(x2, y2, depth), board(x1, y2, depth), col)
    }
    const frame = half - 0.06
    for (const x of [-frame, frame]) {
      const corner = (y: number): XYZ => [-x * side, y, z - side * (side === 1 ? rake + 0.08 : 0.08)]
      b.quad(corner(bottom), board(x, bottom, 0), board(x, top - 0.16, 0), corner(top - 0.16), body)
    }
    panel(-frame, frame, bottom, top - 0.16, black, 0)
    const span = frame - 0.064
    panel(-span, span, bottom + 0.07, top - 0.26, glass, 0.003)
    panel(-span, span, top - 0.68, top - 0.26, '1c313c', 0.005)
    if (side === 1) {
      for (const x of [-span / 2, span / 2]) {
        b.quad(
          board(x - 0.34, bottom + 0.11, 0.01),
          board(x + 0.34, bottom + 0.155, 0.01),
          board(x + 0.34, bottom + 0.18, 0.01),
          board(x - 0.34, bottom + 0.135, 0.01),
          black,
        )
      }
      panel(-0.018, 0.018, bottom, top - 0.61, black, 0.009)
      for (const x of [-1, 1]) {
        const cx = x * (half - 0.26)
        b.box(at(cx, z + 0.018), 0.635, 0.398, 0.267, 0.04, black)
        for (const dx of [-0.091, 0.091])
          b.round(at(cx + dx, z + 0.04), 0.771, 0.076, 0.076, 0.022, 'fffadd', 'z')
        b.box(at(cx, z + 0.036), 0.876, 0.36, 0.044, 0.02, 'ffae28')
      }
      b.box(at(0, z + 0.02), 0.503, 0.586, 0.177, 0.024, black)
      b.box(at(0, z + 0.038), 0.524, 0.534, 0.135, 0.019, 'f3ede4')
      if (coach)
        for (let j = 0; j < 4; j++) b.box(at(0, z), 1.04 + j * 0.078, w * 0.82, 0.04, 0.029, '8f999f')
    }
    b.quad(
      board(-0.5, top - 0.65),
      board(0.5, top - 0.65),
      board(0.5, top - 0.21),
      board(-0.5, top - 0.21),
      'ffffff',
      58,
    )
    for (let i = 0; i < 4; i++) b.box(at(0, z), 0.72 + i * 0.065, w * 0.48, 0.037, 0.03, black)
  }
}
