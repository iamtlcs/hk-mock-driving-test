import type { Batch } from './scene'
import { move } from './world'
import type { Actor } from './traffic'

export const walkFrames = 24
export function walkScale(id = 0) {
  return [1, 0.93, 0.99, 0.94, 1.01, 0.91, 0.964, 0.956, 1.035, 0.96, 0.99, 0.943][id % 12]
}

// Foot contact lasts just over half the cycle. While planted, the shoe
// travels backwards one metre for every metre of root motion.
export function foot(phase: number) {
  const t = (((phase / (2 * Math.PI)) % 1) + 1) % 1
  const u = Math.max(0, (t - 0.55) / 0.45)
  return t <= 0.55
    ? { z: 0.308 - t * 1.12, lift: 0 }
    : { z: -0.308 + 0.616 * u * u * (3 - 2 * u), lift: 0.103 * Math.sin(u * Math.PI) ** 2 }
}

// Local x is across the body, z points in the direction of travel.
// Loft elliptical sections between the joints. Opposite arms swing with each
// planted foot, while the knee bends to lift the returning shoe.
export function human(b: Batch, a: Actor, phase: number) {
  const id = (a.style ?? 0) % 12
  const shirt = [
    '32647c',
    'd49c87',
    'd1cec6',
    '547492',
    'a9844e',
    '64455b',
    '29323e',
    '91ada9',
    'bbc5cb',
    'cfb385',
    '6d775a',
    'e0d8d0',
  ][id]
  const trouser = [
    '273446',
    '384052',
    '475b70',
    'c9bda4',
    '333637',
    '3e4053',
    '303744',
    '323a45',
    '314156',
    '6b4639',
    '444852',
    '728394',
  ][id]
  const skin = ['cf9871', 'd6a585', 'ba845d', 'dfb693', 'ca9270'][id % 5]
  const hair = id === 2 ? '716965' : id === 9 ? '655950' : id % 3 === 1 ? '3a2824' : '211e20'
  const small = id % 2 === 1
  const shoulder = small ? 0.157 : id === 8 ? 0.207 : 0.185
  const walk = a.v > 0.05
  const swing = walk ? Math.cos(phase) : 0.11
  const bob = walk ? 0.017 * (1 - Math.cos(phase * 2)) : 0.019
  const lean = walk ? 0.027 : 0.008
  const sway = walk ? Math.sin(phase) * 0.017 : small ? 0.014 : -0.009
  const bag = id === 0 || id === 4 || id === 7
  const jacket = id === 6 || id === 8 || id === 3
  const p = { x: 0, z: 0, a: 0 }
  type Ring = [x: number, y: number, z: number, w: number, d: number]
  function form(color: string, ...rings: Ring[]) {
    // Shared ring vertices let Unity interpolate normals over clothing and faces.
    const sides = 12
    const start = b.positions.length / 3
    const value = parseInt(color, 16)
    const red = (value >> 16) / 255,
      green = ((value >> 8) & 255) / 255,
      blue = (value & 255) / 255
    for (const [i, [x, y, z, w, d]] of rings.entries()) {
      for (let j = 0; j < sides; j++) {
        const theta = (j * 2 * Math.PI) / sides
        b.positions.push(x + w * Math.cos(theta), y, z + d * Math.sin(theta))
        b.colors.push(red, green, blue, 1)
        b.uv.push(0.06, 0.06)
        if (!i) continue
        const a = start + i * sides + j,
          next = start + i * sides + ((j + 1) % sides)
        b.indices.push(a - sides, a, next, a - sides, next, next - sides)
      }
    }
  }
  for (const sign of [-1, 1]) {
    const x = sign * (small ? 0.077 : 0.09)
    const { z: stride, lift } = walk
      ? foot(phase + (sign === 1 ? 0 : Math.PI))
      : { z: sign * (small ? 0.045 : 0.065), lift: 0 }
    const ankle = 0.076 + lift
    // Two-link leg. The knee flexes forward as the heel rises.
    const rise = 0.89 + bob - ankle
    const chord = Math.hypot(rise, stride)
    const bend = walk ? Math.sqrt(Math.max(0, 0.431 ** 2 - chord ** 2 / 4)) / chord : 0.022
    const knee = ankle + rise / 2 + stride * bend
    const shin = stride / 2 + rise * bend
    form(
      trouser,
      [x, ankle, stride, 0.062, 0.074],
      [x, knee - 0.1, shin * 0.72 + stride * 0.28, 0.068, 0.084],
      [x, knee, shin, 0.07, 0.08],
      [x + sway, 0.805 + bob, 0, 0.092, 0.111],
      [x + sway, 0.935 + bob, 0, 0.078, 0.081],
    )
    form(
      '2d292b',
      [x, ankle - 0.064, stride + 0.052, 0.075, 0.136],
      [x, ankle - 0.027, stride + 0.052, 0.079, 0.14],
      [x, ankle + 0.04, stride, 0.068, 0.079],
      [x, ankle + 0.05, stride, 0, 0],
    )
    form(
      id % 3 === 1 ? 'dad5c9' : '3a393b',
      [x, ankle - 0.076, stride + 0.046, 0.071, 0.129],
      [x, ankle - 0.054, stride + 0.046, 0.078, 0.136],
    )
    const carry = (id === 1 || id === 9) && sign === 1
    const elbow = carry ? -0.04 : -sign * swing * 0.114 - 0.03
    const hand = carry ? 0.052 : -sign * swing * 0.228 + 0.095
    const wrist = 0.837 + bob + 0.043 * Math.abs(swing),
      outer = sign * (shoulder + 0.041) + sway
    if (carry) {
      b.box(move(p, hand, outer), wrist - 0.44, 0.11, 0.255, 0.31, id === 9 ? '7d5136' : 'a38c6c')
      for (const j of [-1, 1])
        b.round(move(p, hand + j * 0.062, outer), wrist - 0.215, 0.012, 0.012, 0.16, '644e3a')
    }
    form(
      skin,
      [outer, wrist - 0.11, hand, 0, 0],
      [outer, wrist - 0.078, hand, 0.034, 0.048],
      [outer, wrist, hand, 0.032, 0.034],
      [outer, wrist + 0.107, (hand + elbow) / 2, 0.042, 0.046],
      [outer, 1.071 + bob, elbow, 0.054, 0.058],
      [outer, 1.23 + bob, elbow * 0.55, 0.061, 0.061],
    )
    form(
      shirt,
      [outer, jacket ? wrist - 0.01 : 1.176 + bob, jacket ? hand : elbow, 0.059, 0.063],
      [outer, jacket ? 1.071 + bob : 1.184 + bob, elbow, 0.064, 0.073],
      [outer, 1.27 + bob, elbow * 0.55, 0.071, 0.078],
      [sign * shoulder + sway, 1.38 + bob, lean, 0.062, 0.073],
      [sign * (shoulder - 0.015), 1.416 + bob, 0, 0.018, 0.03],
    )
  }
  const y = 0.865 + bob
  if (id === 3 || id === 5 || id === 9) {
    form(
      trouser,
      [sway, y - 0.318, 0, 0.211, 0.185],
      [sway, y - 0.18, 0, 0.203, 0.158],
      [sway, y + 0.04, 0, 0.18, 0.132],
    )
  }
  form(
    shirt,
    [sway, y - 0.02, 0, 0.195, 0.14],
    [sway, y + 0.06, 0, 0.194, 0.137],
    [0, y + 0.17, 0.017, 0.163, 0.113],
    [0, y + 0.4, 0.023, shoulder, 0.128],
    [sway, y + 0.52, lean, shoulder + 0.012, 0.105],
    [sway, y + 0.574, lean, 0.088, 0.073],
  )
  const detail = (dx: number, dz: number) => move(p, lean + dz, sway + dx)
  if (jacket) {
    b.quad(
      [sway - 0.079, y + 0.558, lean + 0.084],
      [sway + 0.079, y + 0.558, lean + 0.084],
      [0, y + 0.28, 0.16],
      [0, y + 0.28, 0.16],
      'ece8d9',
    )
    b.box(detail(0, 0.127), y + 0.045, 0.008, 0.245, 0.009, '383d42')
  }
  // Taper from neck to jaw and cheekbones. Vary the hairline, temple
  // colour and glasses separately from the silhouette and walking cycle.
  const head = (colour: string, ...rings: Ring[]) =>
    form(colour, ...rings.map(([x, h, z, w, d]): Ring => [x + sway, y + h, z + lean, w, d]))
  head(
    skin,
    [0, 0.52, 0, 0.061, 0.06],
    [0, 0.622, 0.011, 0.055, 0.055],
    [0, 0.63, 0.044, 0.049, 0.066],
    [0, 0.683, 0.032, 0.078, 0.096],
    [0, 0.743, 0.024, 0.09, 0.101],
    [0, 0.818, 0.023, 0.088, 0.092],
    [0, 0.856, 0.009, 0.062, 0.069],
  )
  head(
    hair,
    [0, 0.671, -0.043, 0.08, 0.059],
    [0, 0.763, -0.017, 0.1, 0.092],
    [0, 0.801, 0.013, 0.098, 0.113],
    [0, 0.859, 0.01, 0.085, 0.098],
    [0, 0.897, 0, 0.044, 0.061],
    [0, 0.902, 0, 0, 0],
  )
  if (small && id !== 9)
    head(
      hair,
      [0, id === 1 ? 0.4 : 0.53, -0.108, 0.09, 0.048],
      [0, 0.662, -0.069, 0.1, 0.07],
      [0, 0.794, -0.025, 0.105, 0.091],
    )
  if (id === 7 || id === 9)
    head(
      hair,
      [0, 0.79, -0.106, 0.049, 0.042],
      [0, 0.851, -0.106, 0.073, 0.075],
      [0, 0.895, -0.09, 0.039, 0.049],
      [0, 0.912, -0.084, 0, 0],
    )
  const glasses = id === 2 || id === 6 || id === 9
  for (const side of [-1, 1]) {
    b.box(detail(side * 0.035, 0.119), y + 0.727, 0.021, 0.007, 0.008, '332821')
    b.box(detail(side * 0.036, 0.117), y + 0.746, 0.034, 0.006, 0.009, hair)
    b.round(detail(side * 0.085, 0.014), y + 0.685, 0.015, 0.014, 0.049, skin)
    if (glasses) {
      b.round(detail(side * 0.036, 0.124), y + 0.733, 0.031, 0.031, 0.007, '373238', 'z')
      b.round(detail(side * 0.036, 0.131), y + 0.733, 0.025, 0.025, 0.003, '726961', 'z')
    }
  }
  if (glasses) b.box(detail(0, 0.128), y + 0.734, 0.019, 0.005, 0.005, '302e30')
  head(
    skin,
    [0, 0.681, 0.119, 0.012, 0.013],
    [0, 0.698, 0.127, 0.015, 0.018],
    [0, 0.739, 0.11, 0.007, 0.007],
  )
  b.box(detail(0, 0.126), y + 0.665, 0.04, 0.006, 0.008, '915c50')
  if (id === 4 || id === 10) {
    head(
      id === 4 ? '764034' : '263541',
      [0, 0.789, 0.01, 0.108, 0.119],
      [0, 0.853, 0.008, 0.097, 0.105],
      [0, 0.923, 0.004, 0.019, 0.023],
    )
    b.round(detail(0, 0.109), y + 0.791, 0.097, 0.098, 0.012, '383e42')
  }
  if (bag) {
    form(
      '282937',
      [0, y + 0.03, -0.154, 0, 0],
      [0, y + 0.06, -0.154, 0.145, 0.085],
      [0, y + 0.38, -0.155, 0.158, 0.106],
      [0, y + 0.51, -0.105, 0.12, 0.068],
      [0, y + 0.52, -0.1, 0, 0],
    )
    for (const i of [-1, 1]) b.box(move(p, 0.101, i * 0.126), y + 0.23, 0.041, 0.29, 0.034, '393949')
    b.box(move(p, -0.241), y + 0.14, 0.225, 0.114, 0.04, '46455a')
  }
}
