// Order matches RouteSurvey.Kind in Unity.
export const kinds = [
  'street',
  'city',
  'skyline',
  'paint',
  'yard',
  'red',
  'amber',
  'green',
  'wait',
  'walk',
] as const
export type Buffers = {
  position: Float32Array
  uv: Float32Array
  color: Float32Array
}
export class Mesh {
  kind: (typeof kinds)[number] = 'street'
  signal = 0
  readonly bounds: number[]
  constructor(readonly buffers: Buffers) {
    const p = buffers.position
    let x = Infinity,
      z = Infinity,
      X = -Infinity,
      Z = -Infinity
    for (let i = 0; i < p.length; i += 3) {
      x = Math.min(x, p[i])
      z = Math.min(z, p[i + 2])
      X = Math.max(X, p[i])
      Z = Math.max(Z, p[i + 2])
    }
    this.bounds = [x, z, X, Z]
  }
}
export class Geometry {
  readonly parts: Mesh[] = []
  add(buffers: Buffers) {
    const m = new Mesh(buffers)
    if (buffers.position.length) this.parts.push(m)
    return m
  }
}
