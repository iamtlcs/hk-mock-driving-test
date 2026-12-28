import { signalSight } from './signalSight'
import type { Batch, XYZ } from './surveyBake'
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
