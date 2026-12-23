import { dist, move, type P, type Path } from './world'

export function signalPoles(path: Path, k: Path['controls'][number]) {
  if (k.line?.id === 980355)
    return [
      { x: 120.8, z: 1348.4, a: k.a },
      { x: 126.15, z: 1352.37, a: k.a },
    ]
  if (k.line?.id === 980354)
    return [
      { x: 127.1, z: 1352.58, a: k.a },
      { x: 132.71, z: 1350.64, a: k.a },
    ]
  const near = move(k, 1, -path.widthAt(k.s, -1) - 0.39)
  if (path.van && path.crossings.some((c) => c.id === 280010431 && c.stop === k.s))
    return [near, { x: -42.45, z: 1443.74, a: -1.38 }, { x: -55.7, z: 1438.2, a: -1.83 }]
  return [near]
}

// Both crossed tree cards must clear the whole lamp, even when the driver
// takes the inside of a bend. Include the second Sing Woo traversal.
export function signalSight(path: Path) {
  const rays = Array.from(new Set([...path.controls, ...path.physicalControls]))
    .filter((k) => k.kind === 'light')
    .flatMap((k) =>
      signalPoles(path, k).flatMap((pole) =>
        Array.from({ length: 17 }, (_, i) => {
          const eye = path.laneAt(k.s - 4 * i)
          const dx = eye.x - pole.x,
            dz = eye.z - pole.z
          return { pole, dx, dz, len2: dx * dx + dz * dz }
        }),
      ),
    )
  return (p: P, size: number) =>
    rays.some(({ pole, dx, dz, len2 }) => {
      const radius = size * 0.51 + 1.6
      if (
        Math.abs(p.x - pole.x) > Math.abs(dx) + radius ||
        Math.abs(p.z - pole.z) > Math.abs(dz) + radius
      )
        return false
      const t = Math.max(0, Math.min(1, ((p.x - pole.x) * dx + (p.z - pole.z) * dz) / (len2 || 1)))
      return dist(p, { x: pole.x + t * dx, z: pole.z + t * dz }) <= radius
    })
}
