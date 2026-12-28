import type { Batch, XYZ } from './surveyBake'
import { dist, move, type P, type Path } from './world'

// Small-scale boundary architecture from the July 2023 and January 2024
// street views. Coordinates follow the surveyed wall and gate endpoints.
// Local distance runs along the boundary, positive depth faces the pavement.
export function streetside(path: Path, batch: (p: P) => Batch) {
  function span(x: number, z: number, u: number, v: number, side = 1) {
    const origin = { x, z, a: Math.atan2(u - x, v - z) }
    const length = dist(origin, { x: u, z: v })
    const at = (s: number, d = 0) => move(origin, s, side * d)
    const b = batch(at(length / 2))
    const ground = (s: number) => path.height(at(s))
    const block = (
      s: number,
      d: number,
      y: number,
      w: number,
      depth: number,
      h: number,
      color: string,
    ) => b.box(at(s, d), y, depth, h, w, color)
    const point = (s: number, d: number, y: number): XYZ => {
      const p = at(s, d)
      return [p.x, y, p.z]
    }
    const face = (d: number, lo: number, hi: number, color: string, tile = 0) => {
      const corner = (s: number, y: number) => point(s, d, ground(s) + y)
      b.quad(
        corner(0, lo),
        corner(length, lo),
        corner(length, hi),
        corner(0, hi),
        color,
        tile,
        1,
        length,
        hi - lo,
      )
    }
    return { b, point, length, ground, block, face }
  }

  const white = 'e4dfd1',
    iron = '353b41',
    green = '286050'
  if (!path.van) {
    // The salmon-pink school on upper Sing Woo Road. Colourful pickets
    // down the sloping boundary and a sheltered pedestrian gate at 181 m.
    for (const [x, z, u, v] of [
      [407.61, 178.37, 422.2, 171.56],
      [424.8, 170.32, 436.14, 164.88],
    ]) {
      const { block, ground, length, face } = span(x, z, u, v, -1)
      face(0.17, -0.25, 1.62, 'd5a999')
      face(0.18, 0.22, 1.43, white)
      const paint = ['b75e54', 'd59c4c', '79a28b', '5795aa', '8a7292']
      for (let j = 0; j < Math.floor(length); j++) {
        const s = j + 0.5
        block(s, 0.21, ground(s) + 0.32, 0.74, 0.1, 0.66 + 0.15 * (j % 3), paint[j % 5])
      }
    }
    {
      const { block, ground, length } = span(422.2, 171.56, 424.8, 170.32, -1)
      const top = ground(length / 2) + 2.65
      for (const s of [0, length])
        block(s, 0, ground(s) - 0.2, 0.39, 0.53, top - ground(s) + 0.2, 'c88f82')
      block(length / 2, 0, top, length + 0.76, 1.4, 0.21, white)
      block(length / 2, 0, top + 0.21, length + 0.65, 1.3, 0.09, '9d544b')
    }

    // No. 86 Blue Pool Road. White render and red coping break at the
    // existing wrought-iron gate. A peach stone surround frames both leaves.
    const points = [
      [503.12, 154.22],
      [503.4, 159.06],
      [503.36, 163.96],
      [503.06, 168.52],
      [502.44, 173.54],
      [501.82, 176.86],
      [501.26, 179.4],
    ]
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [u, v] = points[i]
      const { face, block, ground, length } = span(x, z, u, v)
      if (i === 5) {
        const y = ground(length / 2) + 2.62
        for (const s of [0, length]) {
          block(s, 0, ground(s) - 0.2, 0.47, 0.66, y - ground(s) + 0.2, 'cf9380')
          block(s, 0.35, y - 0.74, 0.22, 0.08, 0.31, '92623b')
        }
        block(length / 2, 0, y, length + 0.58, 0.78, 0.2, 'd6a28e')
        block(length / 2, 0, y + 0.2, length + 0.79, 0.88, 0.09, white)
        continue
      }
      face(0.18, -0.2, 2.48, 'e4e0db')
      face(0.2, 2.31, 2.5, 'a63237')
      face(0, 2.48, 3.07, iron, 49)
      face(0, 3.02, 3.09, iron)
      block(length / 2, 0, ground(length / 2) + 2.4, length + 0.1, 0.47, 0.13, 'ad3839')
    }

    // Arched podium vents at 76 Blue Pool Road. Keep the clear
    // pedestrian bay in front of the podium and the end passages open.
    {
      const { b, point, block, ground } = span(433.5, 270.7, 396.5, 314.3)
      for (let j = 0; j < 7; j++) {
        const s = 5 + j * 7.5,
          y = ground(s)
        block(s, 1, y - 0.4, 6.3, 0.38, 3.75, '847367')
        block(s, 1.04, y + 3.35, 6.5, 0.54, 0.2, '675b53')
        const arch = (k: number, r: number) =>
          point(
            s + 1.65 * r * Math.cos((k * Math.PI) / 16),
            1.22,
            y + 1.53 + r * Math.sin((k * Math.PI) / 16),
          )
        for (let k = 0; k < 16; k++) {
          const a = arch(k, 1),
            c = arch(k + 1, 1)
          b.quad(a, c, [c[0], y + 0.18, c[2]], [a[0], y + 0.18, a[2]], '484344')
          b.quad(a, c, arch(k + 1, 1.13), arch(k, 1.13), 'ad9c8e')
        }
        for (let k = -6; k <= 6; k++) {
          const h = 1.35 + Math.sqrt(1 - (k / 6.6) ** 2)
          block(s + k * 0.25, 1.24, y + 0.18, 0.045, 0.04, h, '958a7d')
        }
      }
    }

    // The continuous Blue Pool terrace and houses are baked by landmarkModels.
    return
  }

  // Caroline Hill sports complex. A level yellow fascia above a falling
  // granite plinth, with dark ventilation grilles. Visible in both directions.
  {
    const { length, block, b, point } = span(290.2, 1140, 239.4, 1189.3, -1)
    // Close both reveals against the sports centre wall when seen end-on.
    for (const end of [0, length]) block(end, 0.66, 15, 0.18, 1.36, 12.07, '9b968d')
    const n = 14,
      w = length / n
    for (let i = 0; i < n; i++) {
      const s = (i + 0.5) * w,
        base = 15
      const left = i * w,
        right = (i + 1) * w
      b.quad(
        point(left, 1.29, base),
        point(right, 1.29, base),
        point(right, 1.29, 22.15),
        point(left, 1.29, 22.15),
        '908678',
        59,
        1,
        w,
        22.15 - base,
      )
      block(s, 1.13, 22.15, w, 0.32, 1.62, 'b6b2a7')
      block(s, 1.315, 22.67, w, 0.06, 0.45, i < 6 ? 'dbbc56' : i < 10 ? 'c86a56' : 'dfa93d')
      block(s, 1.1, 23.77, w, 0.24, 1.35, '323941')
      for (let j = 0; j < 5; j++) block(s, 1.24, 23.88 + j * 0.26, w, 0.075, 0.04, '657072')
      block(s, 1.12, 25.12, w, 0.46, 1.83, 'd7c348')
      block(s, 1.11, 26.95, w, 0.38, 0.12, iron)
    }
  }

  // The Po Leung Kuk compound at 108 Caroline Hill Road. Green grilles
  // between tiled piers and a framed children's mural on the long wall.
  const boundary = [
    [133.42, 1305.42],
    [125.78, 1334.22],
    [124.84, 1337.22],
    [123.14, 1341.64],
    [121.98, 1343.88],
  ]
  for (let i = 1; i < boundary.length; i++) {
    const [x, z] = boundary[i - 1],
      [u, v] = boundary[i]
    // Recess the high part behind the existing low wall. The driver's
    // sightline to the near traffic signal cuts across this curved corner.
    const { face, block, ground, length } = span(x - 4, z - 1, u - 4, v - 1)
    face(0.18, -0.3, 1.78, 'd5ccbd', 59)
    face(0.1, 1.78, 2.69, green, 49)
    face(0.18, 2.65, 2.82, white)
    const n = Math.ceil(length / 4)
    for (let j = 0; j <= n; j++) {
      const s = (length * j) / n
      if (i === 1 || j > 0) block(s, 0, ground(s) - 0.2, 0.31, 0.43, 3.05, white)
    }
    if (i !== 1) continue
    const s = length - 6,
      y = ground(s) + 1.39
    block(s, 0.25, y, 6.9, 0.12, 1.58, white)
    block(s, 0.32, y + 0.09, 6.72, 0.03, 1.4, '8db7c5')
    for (let j = 0; j < 8; j++) {
      const m = s - 2.8 + j * 0.8
      const paint = ['c45449', 'f1cb62', '408273', 'bd7e87'][j % 4]
      block(m, 0.35, y + 0.1, 0.72, 0.05, 0.29, '92aa68')
      block(m, 0.36, y + 0.32, 0.46, 0.07, 0.39 + 0.11 * (j % 3), paint)
      block(m, 0.36, y + 0.69 + 0.11 * (j % 3), 0.26, 0.07, 0.22, 'f7d5ae')
      block(m, 0.36, y + 0.91 + 0.11 * (j % 3), 0.32, 0.07, 0.09, iron)
    }
  }

  // The two arms of Broadwood Road are only a few metres apart in plan.
  // Sample each road separately. Sampling the cliff at the wall itself
  // put its foundation as much as 12 m above the lower pavement.
  const section = (s: number) => {
    const lower = path.height(path.at(s, 4.5))
    // Follow the narrowing strip between the two kerbs as the roads join.
    let kerb = 7
    while (kerb < 15 && !path.onRoad(path.at(s, kerb))) kerb += 0.1
    const back = kerb - 0.86
    const upper = path.height(path.at(s, kerb))
    const mid = lower + Math.min(4, (upper - lower) * 0.64)
    const at = (offset: number, y: number): XYZ => {
      const p = path.at(s, offset)
      return [p.x, y, p.z]
    }
    return { lower, mid, upper, at, back }
  }
  for (let s = 1320; s < 1381; s++) {
    const p = section(s),
      q = section(s + 1)
    const b = batch(path.at(s, 6))
    if (s === 1320 || s === 1380) {
      const end = s === 1320 ? p : q
      b.quad(
        end.at(6.05, end.lower - 1.4),
        end.at(6.05, end.mid + 0.16),
        end.at(6.48, end.mid + 0.16),
        end.at(6.48, end.lower - 1.4),
        '97958e',
        29,
      )
      b.quad(
        end.at(6.48, end.lower - 1.4),
        end.at(6.48, end.upper + 0.13),
        end.at(end.back, end.upper + 0.06),
        end.at(end.back, end.lower - 1.4),
        '97958e',
        29,
      )
    }
    const panel = (
      offset: number,
      lo: 'lower' | 'mid' | 'upper',
      bottom: number,
      hi: 'mid' | 'upper',
      top: number,
      color: string,
      tile = 0,
    ) => {
      b.quad(
        p.at(offset, p[lo] + bottom),
        q.at(offset, q[lo] + bottom),
        q.at(offset, q[hi] + top),
        p.at(offset, p[hi] + top),
        color,
        tile,
        1,
        dist(path.at(s, offset), path.at(s + 1, offset)),
        (p[hi] + q[hi] - p[lo] - q[lo]) / 2 + top - bottom,
      )
    }
    // Keep the courses level across sloping panels. Tile 59 takes its
    // vertical coordinate in the tint alpha and repeats every 0.95 m across.
    const stone: [XYZ, XYZ, XYZ, XYZ] = [
      p.at(6.05, p.lower - 1.4),
      q.at(6.05, q.lower - 1.4),
      q.at(6.05, q.mid),
      p.at(6.05, p.mid),
    ]
    b.quad(...stone, '98988e', 59, 1, 0.95)
    for (let j = 0; j < 4; j++) b.colors[b.colors.length - 13 + 4 * j] = stone[j][1]
    panel(6.05, 'mid', 0, 'mid', 0.16, 'c9c4b8')
    b.quad(
      p.at(6.05, p.mid + 0.16),
      q.at(6.05, q.mid + 0.16),
      q.at(6.48, q.mid + 0.16),
      p.at(6.48, p.mid + 0.16),
      'cbc9ba',
    )
    panel(6.48, 'mid', 0, 'upper', 0, '87877c', 29)
    panel(6.48, 'upper', 0, 'upper', 0.13, 'beb9af')
    b.quad(
      p.at(6.48, p.upper + 0.13),
      q.at(6.48, q.upper + 0.13),
      q.at(q.back, q.upper + 0.06),
      p.at(p.back, p.upper + 0.06),
      'b6b2a8',
    )
    if (s % 2 === 0) b.box(path.at(s, 6.61), p.upper, 0.07, 1.14, 0.07, '687571')
    for (const h of [0.53, 1.06]) panel(6.61, 'upper', h, 'upper', h + 0.055, '798580')
  }

  // Stepped school boundary on the way down Link Road. Keep the surveyed
  // openings clear and terminate each drop with a separate pier cap.
  const school = [
    [130.04, 1185.3],
    [131.22, 1189.96],
    [132.8, 1198.16],
    [133.62, 1205.44],
  ]
  for (let i = 1; i < school.length; i++) {
    const [x, z] = school[i - 1],
      [u, v] = school[i]
    const { block, ground, length } = span(x, z, u, v)
    const n = Math.ceil(length / 4.5),
      w = length / n
    for (let j = 0; j < n; j++) {
      const s = (j + 0.5) * w,
        y = ground(s)
      block(s, 0, y - 0.54, w, 0.36, 3, 'cec6bb')
      block(s, 0.02, y + 2.46, w, 0.48, 0.11, '9a958b')
      block(s, 0, y + 2.57, w, 0.08, 0.13, green)
      block(s - w / 2, 0, y - 0.25, 0.3, 0.49, 3.04, white)
    }
  }
}
