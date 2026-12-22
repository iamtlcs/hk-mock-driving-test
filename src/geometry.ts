// Road survey geometry is compiled into Unity vertex buffers. Coordinates
// are metres, ordered east, height, north in the local HK1980 grid.
export type Buffers = {
  position: Float32Array
  uv: Float32Array
  color: Float32Array
  indices: Uint32Array
}
export class Triple {
  constructor(
    public x = 0,
    public y = 0,
    public z = 0,
  ) {}
  set(x: number, y: number, z: number) {
    this.x = x
    this.y = y
    this.z = z
  }
  toArray(data: Float32Array, i: number) {
    data[i] = this.x
    data[i + 1] = this.y
    data[i + 2] = this.z
  }
}
export class Mesh {
  readonly position = new Triple()
  readonly rotation = new Triple()
  readonly scaling = new Triple(1, 1, 1)
  atlas?: HTMLImageElement
  enabled = true
  // Keep the larger Unity camera range reserved for lightweight city blocks.
  range = 505
  constructor(
    readonly id: number,
    readonly buffers: Buffers,
    readonly bounds: number[],
  ) {}
  setEnabled(value: boolean) {
    this.enabled = value
  }
}
export class Geometry {
  private serial = 0
  readonly parts = new Map<number, Mesh>()
  add(buffers: Buffers, bounds?: number[]) {
    if (!bounds) {
      const p = buffers.position
      let x = Infinity,
        z = Infinity,
        X = -Infinity,
        Z = -Infinity
      for (let i = 0; i < p.length; i += 3) {
        x = Math.min(x, p[i])
        X = Math.max(X, p[i])
        z = Math.min(z, p[i + 2])
        Z = Math.max(Z, p[i + 2])
      }
      bounds = [x, z, X, Z]
    }
    const m = new Mesh(++this.serial, buffers, bounds)
    this.parts.set(m.id, m)
    return m
  }
}
