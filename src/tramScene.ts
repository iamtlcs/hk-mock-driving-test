import { signalSight } from './signalSight'
import type { Batch, XYZ } from './scene'
import { trackAt, tramRange } from './tram'
import { move, type Path, type P, type Pose } from './world'

export function tramway(path: Path, batch: (p: P) => Pick<Batch, 'box' | 'quad' | 'round'>) {
  const [start, end] = tramRange(path.van)
  const blocksSignal = signalSight(path)
  for (let s = start; s < end; s += 2) {
    const a = trackAt(s),
      b = trackAt(Math.min(end, s + 2))
    const mesh = batch(a)
    function strip(offset: number, width: number, h: number, color: string) {
      const corner = (p: Pose, x: number): XYZ => {
        const q = move(p, 0, offset + (x * width) / 2)
        return [q.x, path.height(q) + h, q.z]
      }
      mesh.quad(corner(a, -1), corner(a, 1), corner(b, 1), corner(b, -1), color)
    }
    strip(0, 2.14, 0.014, '978e84')
    for (const side of [-1, 1]) {
      strip(side * 0.5335, 0.138, 0.022, '484440')
      strip(side * 0.5335, 0.062, 0.026, 'b8b4ad')
    }
    strip(0, 0.035, 6, '343638')
    if ((s - start) % 32 === 0) {
      for (const side of [1, -1]) {
        const pole = move(a, 0, side * 6.45)
        const base = path.height(pole),
          wire = path.height(a) + 6
        if (blocksSignal(pole, 0.2) || Math.abs(base + 6 - wire) > 1) continue
        if ([-0.1, 0, 0.1].some((d) => [-0.1, 0, 0.1].some((x) => path.onRoad(move(pole, d, x)))))
          continue
        batch(pole).round(pole, base, 0.095, 0.065, wire - base + 0.3, '7a8083')
        mesh.box(move(a, 0, side * 3.15), wire, 6.7, 0.065, 0.065, '727a7c')
        break
      }
    }
  }
}

// Narrow double-decker, end balconies, timber window frames and trolley pole.
export function tramBody(b: Batch) {
  const green = '125046',
    cream = 'f7ead0',
    dark = '22282a'
  const at = (x: number, z: number) => ({ x, z, a: 0 })
  const box = (x: number, z: number, y: number, w: number, h: number, l: number, col: string) =>
    b.box(at(x, z), y, w, h, l, col)
  box(0, 0, 0.18, 1.6, 0.32, 7.9, dark)
  box(0, 0, 0.46, 1.98, 4.22, 8.36, green)
  for (const y of [1.19, 2.47, 3.16, 4.49]) box(0, 0, y, 2.04, 0.055, 8.58, cream)
  for (const side of [-1, 1]) {
    for (const z of [-1.6, 1.6])
      b.round(at(side * 0.5335 - 0.056, z), 0.34, 0.32, 0.32, 0.112, '333233', 'x')
    for (const y of [1.26, 3.25]) {
      for (let i = -4; i <= 4; i++) {
        const z = i * 0.88
        box(side * 0.994, z, y, 0.024, 1.18, 0.81, cream)
        box(side * 1.01, z, y + 0.05, 0.018, 1.08, 0.735, i % 3 ? '243b41' : '344b53')
        box(side * 1.02, z, y + 0.84, 0.02, 0.04, 0.75, cream)
      }
      for (const x of [-0.59, 0, 0.59]) {
        box(x, side * 4.2, y, 0.57, 1.18, 0.08, cream)
        box(x, side * 4.25, y + 0.05, 0.5, 1.07, 0.04, '23373e')
      }
    }

    box(0, side * 4.25, 0.48, 1.95, 0.14, 0.29, dark)
    b.round(at(0, side * 4.31), 0.91, 0.146, 0.146, 0.08, side > 0 ? 'ffeaba' : 'ae3124', 'z')
    b.box(at(0, side * 4.26), 2.57, 1.66, 0.52, 0.06, 'ffffff', 37)
    for (const x of [-0.8, 0.8]) b.round(at(x, side * 4.29), 0.77, 0.066, 0.066, 0.06, 'efab42', 'z')
  }
  for (const z of [-3.52, 3.52]) {
    box(-1.025, z, 0.5, 0.055, 1.99, 1.2, dark)
    for (const dz of [-0.27, 0.27]) box(-1.06, z + dz, 0.89, 0.022, 1.45, 0.47, '456168')
  }
  box(0, 0, 4.64, 2.08, 0.14, 8.73, cream)
  box(0, 0, 4.78, 1.77, 0.1, 8.2, 'a7a59a')
  box(0, 1.55, 4.88, 0.48, 0.13, 0.47, dark)
  for (const x of [-0.02, 0.02])
    b.quad([x, 4.95, 1.55], [x, 5.02, 1.55], [x, 6.04, -3.55], [x, 5.97, -3.55], dark)
}
