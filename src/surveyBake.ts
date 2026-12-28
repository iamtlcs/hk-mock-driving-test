// Offline survey compiler. The web player reads only the baked cells.
import { landmarkModels } from './landmarkModels'
import { blockProfiles, sideStreets } from './district'
import { facade } from './facades'
import { storefronts } from './storefronts'
import { frontages } from './frontages'
import { streetside } from './streetside'
import { singWooForecourts } from './forecourts'
import { tramway } from './tramScene'
import { signalPoles, signalSight } from './signalSight'
import { broadwood, onForecourt } from './broadwood'
import { bluePool, singWoo } from './bluePool'
import { hawthornEnd, bankTrees } from './hawthorn'
import { stadiumEnd } from './stadium'
import { caroline } from './caroline'
import { lineStrokes, stencilRange, type stencils } from './paint'
import woodland from './woodland.json'
import { stableTreeBase, forestFloor } from './hills'
import { detailedCell, pavementTriangles, roadTriangle } from './elevation'
import { Geometry, type Mesh } from './geometry'
import buildingData from './buildings.json'
import streetInfill from './streetInfill.json'
import {
  type Pose,
  type Config,
  type P,
  move,
  route,
  dist,
  yardLayout,
  forward,
  lateral,
  insideBox,
  lane,
} from './world'
import streetMeshes from './streetMeshes.json'
export type XYZ = [number, number, number]
const colours = new Map<string, number[]>()
function rgb(c: string) {
  if (!colours.has(c))
    colours.set(
      c,
      [0, 2, 4].map((n) => parseInt(c.slice(n, n + 2), 16) / 255),
    )
  return colours.get(c)!
}
export class Batch {
  positions: number[] = []
  colors: number[] = []
  uv: number[] = []
  quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, color: string, tile = 0, shade = 1, repeatX = 1, repeatY = 1) {
    this.positions.push(...a, ...b, ...c, ...d)
    const rgbv = rgb(color)
    for (let i = 0; i < 4; i++) this.colors.push(rgbv[0] * shade, rgbv[1] * shade, rgbv[2] * shade, 1)
    if (
      (tile > 0 && tile <= 8) ||
      (tile >= 25 && tile <= 35) ||
      (tile >= 40 && tile <= 50) ||
      tile === 59 ||
      tile === 60 ||
      (tile >= 61 && tile <= 64) ||
      tile === 67 ||
      tile === 68
    ) {
      this.uv.push(-tile, 0.001, -tile, repeatX, -tile, repeatX, -tile, 0.001)
      // Repeating façade coordinates are stored independently from vertex tint.
      const y = this.colors.length
      this.colors[y - 5] = repeatY
      this.colors[y - 1] = repeatY
      this.colors[y - 9] = 0.001
      this.colors[y - 13] = 0.001
      return
    }
    if (tile >= 51) tile -= 50
    if (tile >= 36 && tile <= 39) tile -= 11 // 36–39 are the four extra labels
    const u = (tile % 4) / 4 + 0.002,
      v = Math.floor(tile / 4) / 8 + 0.002
    this.uv.push(u, v + 0.121, u + 0.246, v + 0.121, u + 0.246, v, u, v)
  }
  box(p: Pose, y: number, w: number, h: number, l: number, color: string, tile = 0) {
    const corners = [
      move(p, -l / 2, -w / 2),
      move(p, -l / 2, w / 2),
      move(p, l / 2, w / 2),
      move(p, l / 2, -w / 2),
    ]
    const b = corners.map((k) => [k.x, y, k.z] as XYZ),
      t = corners.map((k) => [k.x, y + h, k.z] as XYZ)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.quad(b[i], b[j], t[j], t[i], color, tile, [1, 0.77, 0.85, 0.68][i])
    }
    this.quad(t[0], t[1], t[2], t[3], color, tile === 32 ? 32 : 0)
  }
  plane(p: Pose, y: number, w: number, l: number, color: string, tile = 0, slope = 0) {
    const a = (z: number, x: number): XYZ => {
      const v = move(p, (z * l) / 2, (x * w) / 2)
      return [v.x, y + (z * slope) / 2, v.z]
    }
    this.quad(a(-1, -1), a(-1, 1), a(1, 1), a(1, -1), color, tile)
  }
  // Store the four atlas pixel coordinates of the last body quad.
  mapFace(width: number, height: number, coords: [number, number][]) {
    coords.forEach(([x, y], j) => {
      this.uv[this.uv.length - 7 + 2 * j] = x / width
      this.colors[this.colors.length - 13 + 4 * j] = 1 - y / height
    })
  }
  // Solid of revolution. Use a horizontal axle for wheels and signal lenses.
  round(
    p: Pose,
    y: number,
    r: number,
    r2: number,
    length: number,
    color: string,
    axis: 'x' | 'y' | 'z' = 'y',
    tile = 0,
    n = 12,
  ) {
    const point = (j: number, top: boolean, radius = top ? r2 : r): XYZ => {
      const theta = (j * Math.PI * 2) / n,
        d = Math.cos(theta) * radius,
        h = Math.sin(theta) * radius,
        offset = top ? length : 0
      const q = move(p, axis === 'y' ? h : axis === 'z' ? offset : d, axis === 'x' ? offset : d)
      return [q.x, y + (axis === 'y' ? offset : h), q.z]
    }
    for (let j = 0; j < n; j++) {
      this.quad(
        point(j, false),
        point(j + 1, false),
        point(j + 1, true),
        point(j, true),
        color,
        tile,
        0.83 + 0.17 * Math.sin(((j + 0.5) * 2 * Math.PI) / n),
      )
      for (const end of [false, true]) {
        const center = point(0, end, 0)
        this.quad(center, point(j, end), point(j + 1, end), center, color, tile)
      }
    }
  }
  mesh(scene: Geometry) {
    return scene.add({
      position: new Float32Array(this.positions),
      uv: new Float32Array(this.uv),
      color: new Float32Array(this.colors),
    })
  }
}
// Clip the physical board to the same outline as its face in the atlas.
function prioritySign(b: Batch, p: Pose, h: number, give: boolean) {
  const w = give ? 0.96 : 0.84,
    height = give ? (w * Math.sqrt(3)) / 2 : w,
    tile = give ? 19 : 17
  const corners = give
    ? [
        [0, 0],
        [1, 0],
        [0.5, 1],
      ]
    : [
        [0.29, 0],
        [0.71, 0],
        [1, 0.29],
        [1, 0.71],
        [0.71, 1],
        [0.29, 1],
        [0, 0.71],
        [0, 0.29],
      ]
  const ring: number[][] = []
  for (let i = 0; i < corners.length; i++) {
    const v = corners[i],
      prev = corners[(i + corners.length - 1) % corners.length],
      next = corners[(i + 1) % corners.length]
    for (let j = 0; j <= 5; j++) {
      const t = j / 5
      ring.push(v.map((x, k) => x + 0.085 * ((prev[k] - x) * (1 - t) ** 2 + (next[k] - x) * t * t)))
    }
  }
  const vertex = ([x, y]: number[], depth: number): XYZ => {
    const a = move(p, depth, (x - 0.5) * w)
    return [a.x, h + height * (1 - y), a.z]
  }
  const mid = [0.5, give ? 0.33 : 0.5]
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      d = ring[(i + 1) % ring.length]
    b.quad(vertex(a, -0.07), vertex(d, -0.07), vertex(mid, -0.07), vertex(mid, -0.07), 'ffffff', tile)
    const uv = [a, d, mid, mid].flatMap(([u, v]) => [
      ((tile % 4) + 0.01 + 0.98 * u) / 4,
      (Math.floor(tile / 4) + 0.01 + 0.98 * v) / 8,
    ])
    b.uv.splice(b.uv.length - 8, 8, ...uv)
    b.quad(vertex(a, -0.07), vertex(d, -0.07), vertex(d, -0.036), vertex(a, -0.036), 'abb2b7')
    b.quad(vertex(a, -0.036), vertex(d, -0.036), vertex(mid, -0.036), vertex(mid, -0.036), '899299')
  }
  b.round(p, h - 2.24, 0.038, 0.038, 2.24 + height - 0.09, '878f93')
  for (const f of [0.22, 0.69]) b.box(p, h + height * f, 0.16, 0.045, 0.094, 'b1b7b9')
}

export function bake(c: Pick<Config, 'van'>) {
  const scene = new Geometry()
  const path = route(c)
  const geo = streetMeshes[c.van ? 'van' : 'car']
  const supplement = streetInfill[c.van ? 'van' : 'car']
  const nameKeys = [...new Set(geo.poles.filter((p) => p.kind === 'plate').map((p) => p.name))]
  const labels = nameKeys.map((key) =>
    [...path.legs, ...path.links].find((l) => l.name.toUpperCase() === key)!,
  )

  const batches = new Map<string, Batch>()
  const blocks = new Map<string, Batch>()
  const cell = (p: P, size: number, cells: Map<string, Batch>) => {
    const key = Math.floor(p.x / size) + ',' + Math.floor(p.z / size)
    if (!cells.has(key)) cells.set(key, new Batch())
    return cells.get(key)!
  }
  const batch = (p: P) => cell(p, 75, batches)
  const skyline = new Map<string, Batch>()
  const xyz = (p: P, h: number): XYZ => [p.x, path.height(p) + h, p.z]
  // Every painted surface follows the same height function as the tyre contacts.
  // Subdivide in both directions at junctions where crossfall changes.
  const surface = (
    b: Batch,
    p: Pose,
    lift: number,
    w: number,
    l: number,
    color: string,
    tile = 0,
    text: keyof typeof stencils = 'stop',
  ) => {
    const { start, width } = tile === 48 ? stencilRange(text) : { start: 0, width: 1 }
    const spacing = tile === 48 ? 0.5 : 1.0
    const cols = Math.ceil(w / spacing),
      rows = Math.ceil(l / spacing)
    const vertex = (u: number, v: number) => xyz(move(p, (v - 0.5) * l, (u - 0.5) * w), lift)
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const u0 = i / cols,
          u1 = (i + 1) / cols,
          v0 = j / rows,
          v1 = (j + 1) / rows
        b.quad(vertex(u0, v0), vertex(u1, v0), vertex(u1, v1), vertex(u0, v1), color, tile)
        if (tile === 25 || tile === 48)
          b.mapFace(1, 1, [
            [start + width * u0, 1 - v0],
            [start + width * u1, 1 - v0],
            [start + width * u1, 1 - v1],
            [start + width * u0, 1 - v1],
          ])
      }
  }
  let seed = 812
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296

  // Unity expands each survey edge into a closed wall and roof, with street-level
  // joinery on nearby bays. Group whole footprints to avoid partial façades at cull boundaries.
  const buildings = buildingData[c.van ? 'van' : 'car'] as [number, number[][]][]
  // A podium and its tower sometimes share a street-facing wall. Stack
  // those faces in height order. Opposite-facing party walls stay distinct.
  const profiles = blockProfiles(path)
  const wallTops = new Map<string, number>()
  function envelope(ht: number, ring: number[][], background: boolean, id = -1) {
    const pts = ring.map(([x, z]) => ({ x, z }))
    const center = {
      x: pts.reduce((a, p) => a + p.x, 0) / pts.length,
      z: pts.reduce((a, p) => a + p.z, 0) / pts.length,
    }
    const offGrid = c.van && pts.some((p) => p.x < -535 || p.x > 885 || p.z < 295 || p.z > 1725)
    const ground = offGrid ? -18 : Math.min(...pts.map(path.height)) - 5
    const roof = background ? ht : path.height(center) + ht
    const b = background ? cell(center, 180, skyline) : cell(center, 85, blocks)
    const { finish, style, frontage, label, edges } = facade(
      path,
      c.van ? 'van' : 'car',
      id,
      center,
      pts,
    )
    const profile = background ? undefined : profiles(id, center, ring)
    if (!background && frontage === -1) storefronts(path, id, pts, batch)
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1],
        q = pts[i]
      const edge = [p.x, p.z, q.x, q.z].join(',')
      const sill = background ? undefined : wallTops.get(edge)
      if (!background) wallTops.set(edge, Math.max(sill ?? roof, roof))
      const nearest = background ? undefined : path.nearest(p, undefined, undefined, true)
      const near = nearest && nearest.d < 28
      const shop = i === frontage
      const block = profile?.(i)
      const upper = edges[i] ?? block?.upper
      const detail = background || sill !== undefined ? 1 : shop ? 4 : near ? 3 : block?.clear ? 5 : 2
      // The third vertex alpha stores a label cell for Unity's CityBlock.
      b.quad(
        [p.x, background ? ground : (sill ?? path.height(p)), p.z],
        [q.x, background ? ground : (sill ?? path.height(q)), q.z],
        [q.x, roof, q.z],
        [center.x, roof, center.z],
        upper?.[0] ?? finish,
        style,
        1,
        detail,
        shop ? label : 0,
      )
      // Edge metadata travels in spare components of the four-vertex
      // descriptor. CityBlock expands it before the mesh reaches the GPU.
      const uv = b.uv.length
      if (upper) {
        const [, shadow, bays, storey, treatment] = upper
        b.uv[uv - 7] = bays
        b.uv[uv - 3] = storey
        b.uv[uv - 1] = treatment
        const tint = rgb(shadow)
        for (let j = 0; j < 3; j++) b.colors[b.colors.length - 12 + j] = tint[j]
      }
      if (block?.base && block.clear && (detail === 3 || detail === 5)) {
        const [band, frame, strips, openings, vivid] = block.base
        // CityBlock reads these three positive U values before expanding
        // the wall. Negative U values retain the default frontage.
        b.uv[uv - 6] = block.commercial && (vivid || openings) ? (vivid ? 3 : 2) : 1
        b.uv[uv - 4] = strips
        b.uv[uv - 2] = openings
        for (let j = 0; j < 3; j++) {
          b.colors[b.colors.length - 8 + j] = rgb(band)[j]
          b.colors[b.colors.length - 4 + j] = rgb(frame)[j]
        }
      }
    }
  }
  for (const [roof, ring] of [...geo.outerBuildings, ...geo.skyline, ...supplement.buildings])
    envelope(Number(roof), ring as number[][], true)
  const fitted = landmarkModels(c.van ? 'van' : 'car', batch)
  for (const [id, [ht, ring]] of [...buildings.entries()].sort((a, b) => a[1][0] - b[1][0])) {
    if (fitted.has(id)) continue
    // Replace the Sing Woo kiosks and canopy shells with open pump lanes.
    if (!c.van && (id === 530 || id === 531 || id === 533)) continue
    // The service cabin has its own fitted model at the Stadium Path end.
    if (c.van && ht === 3 && ring[0][0] === 328.9 && ring[0][1] === 981.1) continue
    // Recess the Greenway Terrace shell behind the pink car park and arch.
    if (c.van && id === 527) {
      const recessed = ring.slice()
      recessed.splice(4, 2, [129.5, 1115.8], [124.4, 1117.3])
      envelope(ht, recessed, false, id)
    } else envelope(ht, ring, false, id)
  }
  const base = new Batch()
  const planted: P[] = []
  // Reject trees inside façades before drawing their trunks or shadows.
  const occupiedBuildings = [...buildings, ...(supplement.buildings as [number, number[][]][])]
  const occupied = occupiedBuildings.map(([, ring]) => {
    const xs = ring.map(([x]) => x),
      zs = ring.map(([, z]) => z)
    return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]
  })
  const start = path.at(0)
  function drawTree(b: Batch, p: Pose, y: number, size: number) {
    // One planting envelope per canopy. Preserve the seeded placement sequence.
    rand()
    const l = move(p, 0, -size * 0.51),
      r = move(p, 0, size * 0.51)
    b.quad([l.x, y, l.z], [r.x, y, r.z], [r.x, y + size, r.z], [l.x, y + size, l.z], 'ffffff', 30)
  }
  const obscuresSignal = signalSight(path)
  const plant = (p: Pose, size: number, mapped = false, forest = false) => {
    if (
      path.onRoad(p) ||
      (c.van && dist(p, { x: -46, z: 1444 }) < 19) ||
      (c.van &&
        forward(start, p) > -8 &&
        forward(start, p) < 34 &&
        lateral(start, p) > 9 &&
        lateral(start, p) < 18) ||
      (c.van &&
        forward(start, p) > 9 &&
        forward(start, p) < 25 &&
        lateral(start, p) < -10 &&
        lateral(start, p) > -15) ||
      (!c.van &&
        p.x > 318 &&
        p.x < 376 &&
        p.z > 19 &&
        p.z < 70 &&
        (path.onRoad(p) || (p.x < 356 && p.z > 29) || (p.x > 346 && p.z > 37))) ||
      (c.van &&
        forward(start, p) < 0 &&
        forward(start, p) > -27 &&
        Math.abs(lateral(start, p)) < 5.45) ||
      !stableTreeBase(p, path.height) ||
      (!forest &&
        occupied.some(
          ([x, z, X, Z], i) =>
            p.x > x - 1 &&
            p.x < X + 1 &&
            p.z > z - 1 &&
            p.z < Z + 1 &&
            (insideBox(p, occupiedBuildings[i][1]) ||
              [-1, 1].some((dx) =>
                [-1, 1].some((dz) => insideBox({ x: p.x + dx, z: p.z + dz }, occupiedBuildings[i][1])),
              )),
        )) ||
      planted.some((q) => Math.abs(q.x - p.x) < 6 && dist(q, p) < (mapped ? 3.4 : 6)) ||
      (!mapped && path.nearest(p, undefined, undefined, true).d < 8)
    )
      return
    planted.push(p)
    const b = batch(p),
      y = (forest ? forestFloor(p, c.van, path.height, fine) : path.height(p)) - 0.92
    // Consume the same tint sample so filtering never reshuffles other trees.
    if (obscuresSignal(p, size)) rand()
    else drawTree(b, p, y, size)
  }
  tramway(path, batch)
  if (c.van) stadiumEnd(path, batch)
  else {
    hawthornEnd(path, batch)
    bluePool(path, batch, plant)
    singWoo(path, batch, plant)
    singWooForecourts(path, batch(path.at(1390)))
    for (const [x, z, height] of bankTrees) plant({ x, z, a: rand() * Math.PI }, height, true)
  }
  for (const {
    pos: [x, z],
    kind,
    a,
    name,
  } of geo.poles) {
    const post = { x, z, a },
      b = batch(post),
      y = path.height(post) + 0.1
    if (kind === 'plate' && name === 'HAWTHORN ROAD' && z < 43) {
      post.a = x > 343 ? -0.83 : 1.48
      for (const side of [-1, 1]) {
        const foot = move(post, -0.018, side * 0.415)
        b.round(foot, path.height(foot) + 0.08, 0.036, 0.036, 2.08, '989e9b', 'y', 0, 8)
      }
      b.box(post, y + 1.95, 1.14, 0.45, 0.05, 'ffffff', 51 + nameKeys.indexOf(name))
    } else if (kind === 'plate') {
      b.round(post, y, 0.05, 0.043, 2.78, '858d90', 'y', 0, 8)
      b.box(post, y + 2.18, 1.64, 0.64, 0.075, 'ffffff', 51 + nameKeys.indexOf(name))
    } else if (kind === 'stop') {
      post.a += Math.PI / 2
      b.round(post, y, 0.048, 0.046, 2.82, 'd1a025', 'y', 0, 8)
      b.box(post, y + 2.35, 0.8, 0.5, 0.092, 'ffffff', 38)
      b.box(post, y + 1.03, 0.48, 1.22, 0.09, '424851')
      for (const i of [-1, 1]) {
        b.box(move(post, 0.052 * i), y + 1.09, 0.42, 1.1, 0.02, 'f3efe0')
        for (let j = 0; j < 4; j++) {
          b.box(
            move(post, 0.067 * i),
            y + 1.23 + j * 0.25,
            0.398,
            0.072,
            0.012,
            j % 2 ? '375d85' : 'b22b24',
          )
          b.box(move(post, 0.067 * i), y + 1.18 + j * 0.25, 0.312, 0.017, 0.012, '929a9c')
        }
      }
    } else {
      b.round(post, y, 0.084, 0.065, 1.15, '4a5156', 'y', 0, 8)
      b.box(post, y + 1, 0.29, 0.52, 0.22, '32434d')
      b.box(post, y + 1.48, 0.31, 0.085, 0.245, '318e93')
      b.box(move(post, 0.115), y + 1.23, 0.224, 0.165, 0.014, '89bfc2')
      b.box(move(post, 0.119), y + 1.1, 0.138, 0.046, 0.016, 'e3ac48')
    }
  }
  for (const { corners } of geo.bays) {
    for (let i = 0; i < 4; i++) {
      const [x, z] = corners[i],
        [u, w] = corners[(i + 1) % 4]
      const p = { x: (x + u) / 2, z: (z + w) / 2, a: Math.atan2(u - x, w - z) }
      surface(batch(p), p, 0.029, 0.083, Math.hypot(u - x, w - z), 'e4e2d7')
    }
  }
  const inJunction = (p: P) =>
    path.boxes.some(
      (box) => insideBox(p, box.keepout) || box.approaches.some((a) => insideBox(p, a.outline)),
    )
  // Share the same curved arrow stencil on surveyed and inferred lanes.
  const paintArrow = (p: Pose, code: number) => {
    const b = batch(p)
    const at = (s: number, side: number) => xyz(move(p, s, side), 0.058)
    const white = 'f7f6ee'
    const straight = [1017, 1023, 1025].includes(code)
    const left = [1019, 1023, 1027].includes(code)
    const right = [1021, 1025, 1027].includes(code)
    const end = straight ? 0.58 : -0.05
    for (let i = 0; i < 4; i++) {
      const edge = (j: number, side: number) => at(-2 + ((end + 2) * j) / 4, side * (0.16 - 0.015 * j))
      b.quad(edge(i, -1), edge(i, 1), edge(i + 1, 1), edge(i + 1, -1), white)
    }
    if (straight) b.quad(at(0.52, -0.36), at(0.52, 0.36), at(2, 0), at(2, 0), white)
    for (const side of [-1, 1]) {
      if (side < 0 ? !left : !right) continue
      const h = straight ? -0.32 : -0.05
      const arc = (t: number, edge: number) =>
        at(h + Math.sin(t) * (0.73 + edge), side * (0.73 - Math.cos(t) * (0.73 + edge)))
      for (let i = 0; i < 5; i++) {
        const start = i * 0.26,
          end = start + 0.26
        b.quad(arc(start, -0.105), arc(start, 0.105), arc(end, 0.105), arc(end, -0.105), white)
      }
      b.quad(
        at(h + 0.32, 0.46 * side),
        at(h + 1.19, 0.46 * side),
        at(h + 0.73, 1.24 * side),
        at(h + 0.73, 1.24 * side),
        white,
      )
    }
  }

  const surveyed = path.street.arrows.map(({ code, pos: [x, z], a }) => {
    const p = { x, z, a }
    paintArrow(p, code)
    return p
  })
  const turns: { p: Pose; code: number }[] = []
  for (const l of path.legs) {
    if (!l.dir || (c.van && (l.name === 'Leighton Road' || l.s === path.linkReturn))) continue
    if (path.controls.some((k) => k.kind === 'give' && Math.abs(l.s - 22 - (k.s - 4)) < 4)) continue
    const p = path.laneAt(l.s - 22)
    if (!c.van && l.s > 950 && l.s < 990) continue
    if (inJunction(p) || inJunction(move(p, 2)) || surveyed.some((q) => dist(p, q) < 3.5)) continue
    const overlap = turns.find((t) => dist(p, t.p) < 3.5 && Math.cos(t.p.a - p.a) > 0.8)
    const code = l.dir > 0 ? 1021 : 1019
    if (!overlap) turns.push({ p, code })
    else if (overlap.code !== code) overlap.code = 1027
  }
  for (const { p, code } of turns) paintArrow(p, code)
  const point = ([x, z]: number[]) => ({ x, z })
  const segment = (p: P, q: P) => ({ ...p, a: Math.atan2(q.x - p.x, q.z - p.z) })
  const sideCrossings = path.street.sideCrossings.map((row) => {
    const [start, end] = row.map(point)
    const left = segment(start, end),
      right = { ...end, a: left.a },
      span = dist(start, end)
    return { left, right, span, center: move(left, span / 2) }
  })
  const splitCrossing = c.van
    ? []
    : [{ left: { x: 101.92, z: 611.28, a: 0.823 }, right: { x: 105.37, z: 614.48, a: 0.823 } }]
  const cuts = [...path.uniqueCrossings, ...sideCrossings, ...splitCrossing].flatMap((c) => [
    c.left,
    c.right,
  ])
  const ramp = (p: P) => {
    let h = 1
    for (const end of cuts) {
      if (Math.abs(end.x - p.x) > 3 || Math.abs(end.z - p.z) > 3) continue
      const dz = Math.abs(forward(end, p)),
        dx = Math.abs(lateral(end, p))
      h = Math.min(h, Math.max(0, (dx - 1.4) * 1.6, dz - 0.1))
    }
    return 0.016 + 0.11 * h
  }
  // Refine the terrain underneath streets too. A 10 m chord on a hillside
  // can otherwise protrude through the lower road or a raised footpath.
  const cells = new Set<number>()
  const gridZ = c.van ? 300 : -235
  const cellKey = (x: number, z: number) => x * 4096 + z
  const fine = (p: P) => cells.has(cellKey(p.x, p.z)) || detailedCell(p)
  function markSurface(p: P) {
    const x = Math.round(p.x / 10) * 10,
      z = gridZ + Math.round((p.z - gridZ) / 10) * 10
    cells.add(cellKey(x, z))
    if (Math.abs(x - p.x) > 3) cells.add(cellKey(x + Math.sign(p.x - x) * 10, z))
    if (Math.abs(z - p.z) > 3) cells.add(cellKey(x, z + Math.sign(p.z - z) * 10))
  }
  // Use the same LiDAR surface for surrounding streets. Outside the practice
  // corridor use coarser triangles and refine the 10 m terrain near cut slopes.
  const context = new Set<number>()
  const markContext = ({ x, z }: P) =>
    context.add(cellKey(10 * Math.round(x / 10), gridZ + 10 * Math.round((z - gridZ) / 10)))
  for (const bank of geo.banks) {
    for (let i = 1; i < bank.length; i++) {
      const p = segment(point(bank[i - 1]), point(bank[i]))
      for (let d = 0; d < dist(p, point(bank[i])); d += 5) markContext(move(p, d))
    }
  }
  for (const [paved, triangles] of [geo.outerRoad, geo.outerPaving].entries()) {
    const vertex = (p: P) => {
      markContext(p)
      return xyz(p, paved ? 0.1 : 0.005)
    }
    const emit = (a: P, b: P, d: P) =>
      batch(a).quad(
        vertex(a),
        vertex(b),
        vertex(d),
        vertex(d),
        paved ? 'a79683' : 'ffffff',
        paved ? 31 : 43,
      )
    for (const t of triangles) roadTriangle(point(t[0]), point(t[1]), point(t[2]), emit, true)
  }
  // Drape both sides of the mapped kerb over the same terrain grid.
  for (const [paved, triangles] of [geo.road, geo.pavement].entries()) {
    const vertex = (p: P) => {
      markSurface(p)
      return xyz(p, paved ? ramp(p) : 0.005)
    }
    const emit = (a: P, b: P, d: P) =>
      batch(a).quad(
        vertex(a),
        vertex(b),
        vertex(d),
        vertex(d),
        paved ? 'b4ac9d' : 'ffffff',
        paved ? 31 : 43,
      )
    // The terrain is lowered 80 cm to keep slopes out of the road. Seal the
    // exposed backs of paths down into that ground. Kerbs cover the road side.
    const returnFace = (a: P, b: P) => {
      const middle = segment(a, b)
      const p = move(middle, dist(a, b) / 2)
      if (path.onRoad(move(p, 0, 0.06)) || path.onRoad(move(p, 0, -0.06))) return
      batch(a).quad(xyz(a, -1.1), xyz(b, -1.1), vertex(b), vertex(a), '958e80')
    }
    if (paved) pavementTriangles(triangles, emit, returnFace)
    else for (const t of triangles) roadTriangle(point(t[0]), point(t[1]), point(t[2]), emit)
  }
  const seams = geo.seams.flatMap((line) =>
    line.slice(1).map((end, i) => {
      const p = segment(point(line[i]), point(end))
      return { ...p, length: dist(p, point(end)) }
    }),
  )
  for (const ring of path.street.kerbs) {
    // Adjacent kerbstones must share both ends of the joint even on bends.
    const joint = (i: number, side: number) => {
      const n = ring.length - 1
      const mid = point(ring[i % n])
      const incoming = segment(point(ring[(i + n - 1) % n]), mid).a
      const outgoing = segment(mid, point(ring[(i + 1) % n])).a
      const angle = Math.atan2(Math.sin(outgoing - incoming), Math.cos(outgoing - incoming)) / 2
      return move({ ...mid, a: incoming + angle }, 0, (side * 0.105) / Math.max(0.67, Math.cos(angle)))
    }
    let distance = 0
    for (let i = 1; i < ring.length; i++) {
      const p = segment(point(ring[i - 1]), point(ring[i])),
        len = dist(p, point(ring[i]))
      const n = Math.ceil(len / 0.72)
      for (let j = 0; j < n; j++) {
        const u = move(p, (len * j) / n),
          v = move(p, (len * (j + 1)) / n)
        const mid = move(p, (len * (j + 0.5)) / n)
        if (
          seams.some(
            (s) =>
              Math.abs(s.x - mid.x) < 30 &&
              Math.abs(s.z - mid.z) < 30 &&
              Math.abs(lateral(s, mid)) < 0.14 &&
              forward(s, mid) > -0.1 &&
              forward(s, mid) < s.length + 0.1,
          )
        )
          continue
        const b = batch(u),
          h = ramp(u) + 0.01,
          k = ramp(v) + 0.01
        b.quad(xyz(u, -0.28), xyz(v, -0.28), xyz(v, k), xyz(u, h), '77756f')
        b.quad(
          xyz(j === 0 ? joint(i - 1, -1) : move(u, 0, -0.105), h),
          xyz(j === n - 1 ? joint(i, -1) : move(v, 0, -0.105), k),
          xyz(j === n - 1 ? joint(i, 1) : move(v, 0, 0.105), k),
          xyz(j === 0 ? joint(i - 1, 1) : move(u, 0, 0.105), h),
          'cbc6b8',
        )
        distance += len / n
        if (distance > 18 && len > 1.5 && h > 0.12) {
          const drain = move(p, (len * (j + 0.5)) / n)
          const sign =
            path.nearest(move(drain, 0, 0.38), undefined, undefined, true).d <
            path.nearest(move(drain, 0, -0.38), undefined, undefined, true).d
              ? 1
              : -1
          drainGrate(b, move(drain, 0, 0.34 * sign))
          distance = 0
        }
      }
    }
  }
  for (const rail of geo.rails) {
    for (let i = 1; i < rail.length; i++) {
      const p = segment(point(rail[i - 1]), point(rail[i])),
        len = dist(p, point(rail[i]))
      const n = Math.ceil(len / 1.7)
      const b = batch(p)
      for (let j = 0; j < n; j++) {
        const u = move(p, (len * j) / n),
          v = move(p, (len * (j + 1)) / n)
        for (const level of [0.43, 0.8, 1.18]) {
          b.quad(xyz(u, level), xyz(v, level), xyz(v, level + 0.054), xyz(u, level + 0.054), '626b6d')
          b.quad(
            xyz(move(u, 0, -0.034), level + 0.054),
            xyz(move(v, 0, -0.034), level + 0.054),
            xyz(move(v, 0, 0.034), level + 0.054),
            xyz(move(u, 0, 0.034), level + 0.054),
            'c7cbc7',
          )
        }
        b.box(u, path.height(u) + 0.05, 0.075, 1.19, 0.075, '798283')
        if (j === n - 1) b.box(v, path.height(v) + 0.05, 0.075, 1.19, 0.075, '798283')
      }
    }
  }
  // Send surveyed cross-sections to Unity. Sample at most a metre apart so
  // the paint follows the elevation grid even on long straight gradients.
  const paint = new Map<string, Batch>()
  for (const [code, coords] of [...path.street.marks, ...supplement.marks]) {
    const pts = (coords as number[][]).map(point)
    const yellow = code === 1040 || code === 1041 || code === 1043
    const strokes = lineStrokes(Number(code))
    let total = 0
    for (let i = 1; i < pts.length; i++) {
      const p = segment(pts[i - 1], pts[i]),
        len = dist(p, pts[i])
      const steps = Math.ceil(len)
      for (let j = 0; j < steps; j++) {
        const a = (len * j) / steps,
          z = (len * (j + 1)) / steps
        const mid = move(p, (a + z) / 2)
        if (
          c.van &&
          mid.x < -39 &&
          mid.z > 1427 &&
          path.sideBoxes.some((box) => insideBox(mid, box.outline))
        )
          continue
        const boxGuide = c.van && mid.z > 1256 && mid.z < 1278 && mid.x > 144 && mid.x < 152
        const b = cell(mid, 75, paint)
        const vertex = (d: number, off: number) => xyz(move(p, d, off), boxGuide ? 0.093 : 0.057)
        for (const { on, period, width, offset } of strokes) {
          const left = offset - width / 2,
            right = offset + width / 2
          const at = b.uv.length
          b.quad(
            vertex(a, left),
            vertex(a, right),
            vertex(z, right),
            vertex(z, left),
            yellow ? 'f0c134' : 'efece0',
            60,
          )
          // RoadPaint reads the first two UV pairs as dash style and phase.
          b.uv[at] = Number.isFinite(period) ? on : 0
          b.uv[at + 1] = Number.isFinite(period) ? period : 0
          b.uv[at + 2] = z - a
          b.uv[at + 3] = (total + a) % period
        }
      }
      total += len
    }
  }
  // The split approach and the intersecting arms have separate stop bars.
  for (const line of path.street.stops) {
    const [u, v] = line.ends.map(point)
    const p = segment(u, v),
      len = dist(u, v),
      b = batch(p)
    if (line.id !== 980511 && line.id !== 2587194) {
      surface(b, move(p, len / 2), 0.055, 0.2, len, 'fffdf4')
      continue
    }
    for (const offset of [0, line.id === 980511 ? 0.5 : -0.5]) {
      for (let d = 0; d < len; d += 0.9) {
        const n = Math.min(0.6, len - d)
        surface(b, move(p, d + n / 2, offset), 0.065, 0.2, n, 'fffdf4')
      }
    }
  }

  // Surveyed boundary lines and openings, in short panels that follow
  // the local slope. Heights, pier spacing and paint are approximations.
  for (const kind of ['walls', 'gates', 'fences'] as const) {
    const wall = kind === 'walls',
      gate = kind === 'gates'
    const top = wall ? 1.51 : gate ? 1.77 : 1.68
    for (const line of geo[kind]) {
      for (let j = 1; j < line.length; j++) {
        const end = point(line[j]),
          p = segment(point(line[j - 1]), end)
        const length = dist(p, end),
          count = Math.ceil(length / (gate ? 2.7 : 2.35))
        const b = batch(p)
        for (let i = 0; i < count; i++) {
          const u = move(p, (i * length) / count),
            v = move(p, ((i + 1) * length) / count)
          const panel = (lo: number, hi: number, color: string, tile = 0) => {
            b.quad(
              xyz(u, lo),
              xyz(v, lo),
              xyz(v, hi),
              xyz(u, hi),
              color,
              tile,
              1,
              length / count,
              hi - lo,
            )
          }
          if (wall) {
            panel(-0.56, top - 0.13, 'cdc8bb', 29)
            panel(top - 0.13, top, '989387')
          } else {
            panel(0.22, top, gate ? '3d484d' : '304c42', gate ? 49 : 50)
            for (const h of [0.22, gate ? 0.93 : 1.24, top - 0.05])
              panel(h, h + 0.05, gate ? '596167' : '45645b')
          }
          const r = wall ? 0.145 : 0.046
          b.quad(
            xyz(move(u, 0, -r), top),
            xyz(move(v, 0, -r), top),
            xyz(move(v, 0, r), top),
            xyz(move(u, 0, r), top),
            wall ? 'd6d1c6' : '738383',
          )
          const pier = (base: Pose) => {
            const size = wall ? 0.26 : gate ? 0.13 : 0.083
            b.box(
              base,
              path.height(base) - 0.25,
              size,
              top + 0.29,
              size,
              wall ? 'aea99e' : gate ? '414b51' : '325049',
            )
            if (wall || gate)
              b.box(
                base,
                path.height(base) + top + 0.04,
                size + 0.045,
                0.07,
                size + 0.045,
                wall ? 'ccc5b8' : '848683',
              )
          }
          pier(u)
          if (i === count - 1 && j === line.length - 1) pier(v)
        }
      }
    }
  }
  // UtilityPoint distinguishes fresh-water and salt-water hydrants.
  for (const [x, z, salt] of geo.hydrants) {
    const nearest = path.nearest({ x, z }, undefined, undefined, true)
    const p = { x, z, a: nearest.seg.a - (Math.sign(nearest.side) * Math.PI) / 2 }
    const b = batch(p),
      y = path.height(p),
      paint = salt ? 'e6ad24' : 'bd3229'
    b.round(p, y - 0.12, 0.17, 0.16, 0.34, '636563')
    b.round(p, y + 0.2, 0.115, 0.099, 0.55, paint)
    b.round(p, y + 0.22, 0.146, 0.146, 0.047, paint)
    b.round(p, y + 0.72, 0.14, 0.14, 0.045, paint)
    b.round(p, y + 0.765, 0.131, 0.052, 0.1, paint)
    b.round(p, y + 0.865, 0.045, 0.045, 0.07, '575650', 'y', 0, 6)
    b.round(p, y + 0.57, 0.087, 0.083, 0.21, paint, 'z')
    b.round(move(p, 0.21), y + 0.57, 0.077, 0.077, 0.045, 'b8aca0', 'z')
    b.round(move(p, 0.255), y + 0.57, 0.05, 0.05, 0.03, '585551', 'z', 0, 6)
  }
  function streetLamp(p: Pose, i: number) {
    const b = batch(p),
      g = path.height(p)
    b.box(p, g, 0.175, 1.28, 0.175, '656e70')
    b.box(p, g + 1.2, 0.105, 6.5, 0.105, '969c9a')
    b.box(move(p, 0, -i * 0.94), g + 7.61, 1.97, 0.09, 0.1, '93999a')
    b.box(move(p, 0, -i * 2), g + 7.55, 0.91, 0.16, 0.4, '727c83')
    b.box(move(p, 0, -i * 2), g + 7.5, 0.78, 0.06, 0.32, 'edece1')
  }
  for (const [x, z] of geo.lamps) {
    const pos = { x, z },
      k = path.nearest(pos, undefined, undefined, true)
    const p = { x, z, a: k.seg.a },
      i = c.van && dist(pos, move(start, 11.2, 8.9)) < 0.5 ? -Math.sign(k.side) : Math.sign(k.side)
    if (inJunction(p) || cuts.some((c) => dist(p, c) < 1.2)) continue
    streetLamp(p, i)
  }
  function drainGrate(b: Batch, grate: Pose) {
    surface(b, grate, 0.025, 0.39, 0.68, '343638')
    for (let m = -3; m <= 3; m++) surface(b, move(grate, m * 0.085), 0.029, 0.35, 0.025, '676963')
  }
  for (const p of sideStreets(path, batch, streetLamp)) drainGrate(batch(p), p)
  if (c.van) {
    caroline(path, batch)
    broadwood(path, batch, plant)
    frontages(path, batch)
    // Wong Nai Chung Road. The survey already includes the bus bay outline
    // at 188 and double yellow lines across the driveway at 131.
    const bus = path.at(937, -4.08)
    surface(batch(bus), bus, 0.058, 2.15, 8.4, 'efece0', 48, 'bus')
    const drive = path.at(1067, -3.49)
    const court = batch(drive)
    surface(court, drive, 0.058, 2.18, 8.6, 'efece0', 48, 'driveway')
    for (const end of [-5, 5]) surface(court, move(drive, end), 0.058, 2.48, 0.1, 'efece0', 60)
    for (let x = -4.8; x < 5; x += 2.4)
      surface(court, move(drive, x, 1.19), 0.058, 0.1, 0.4, 'efece0', 60)
    plant({ x: 146.4, z: 1348, a: 0.67 }, 17, true)
    plant({ x: 133, z: 1287, a: 0.18 }, 15, true)
  }
  streetside(path, batch)
  for (const [x, z, height] of geo.trees)
    plant({ x, z, a: rand() * Math.PI }, Math.min(17, Math.max(5, height)), true)
  // Fill the background beyond the roadside inventories.
  for (const k of path.segs) {
    for (let j = 4; j < k.len; j += 11) {
      for (const i of [-1, 1]) {
        const p = move(k, j + rand() * 3, i * (10.4 + rand() * 10))
        if (rand() < 0.63 && !inJunction(p)) {
          const size = 9 + rand() * 8
          if (
            !(c.van && onForecourt(p)) &&
            !(c.van && p.x > 153 && p.x < 211 && p.z > 1250 && p.z < 1348)
          )
            plant(p, size)
        }
      }
    }
  }
  function yellowCrossing(center: Pose, span: number) {
    const b = batch(center)
    for (let j = -span / 2 + 0.5; j < span / 2 - 0.24; j += 1.02)
      surface(b, move(center, j), 0.06, 2.86, 0.49, 'dfb546')
    for (const sign of [-1, 1]) {
      for (let j = -span / 2 + 0.32; j < span / 2 - 0.18; j += 0.78) {
        surface(b, move(center, j, sign * 1.6), 0.061, 0.13, 0.13, 'ddd9c5')
      }
    }
  }
  for (const { center, span } of sideCrossings) yellowCrossing(center, span)
  const pedestrianSignals: { s: number; red: Mesh; green: Mesh }[] = []
  // Draw from surveyed TD zigzag axes on both approaches, including
  // the centre row. Do not extend a generic sawtooth through the junction.
  for (const line of geo.zigzags) {
    for (let j = 1; j < line.length; j++) {
      const p = segment(point(line[j - 1]), point(line[j]))
      const len = dist(p, point(line[j])),
        n = Math.max(2, Math.round(len / 1.85))
      let last = p
      for (let i = 1; i <= n; i++) {
        const next = move(p, (i * len) / n, i === n ? 0 : i % 2 ? -0.21 : 0.21)
        const stroke = segment(last, next),
          length = dist(last, next)
        surface(batch(p), move(stroke, length / 2), 0.055, 0.105, length + 0.025, 'eceadc')
        last = next
      }
    }
  }
  for (const { left, right } of splitCrossing) {
    const span = dist(left, right)
    for (let d = 0.46; d < span - 0.14; d += 1)
      surface(batch(left), move(left, d), 0.06, 3.25, 0.5, 'f5f2e8')
  }
  for (const c of path.uniqueCrossings) {
    const { center, span } = c
    const b = batch(center)
    for (const end of [c.left, c.right]) {
      const outward = end === c.left ? -1 : 1
      if (c.kind === 30) {
        const pole = move(end, 0.52 * outward, 1.87 * outward)
        const g = path.height(pole) + 0.12
        b.round(pole, g, 0.067, 0.058, 2.9, '343942')
        b.box(pole, g + 2.13, 0.4, 0.83, 0.23, '171d20')
        b.box(pole, g + 0.85, 0.18, 0.27, 0.2, 'efa92b')
        const lamp = (walk: boolean) => {
          const lit = new Batch(),
            h = g + (walk ? 2.32 : 2.73)
          const face = move(pole, -outward * 0.127)
          const col = walk ? '41ff98' : 'ff3729'
          lit.round(move(face, 0, walk ? 0.032 : 0), h + 0.067, 0.033, 0.033, 0.022, col, 'z', 35)
          lit.box(face, h - 0.045, 0.063, 0.119, 0.022, col, 35)
          for (const i of [-1, 1]) {
            for (let j = 0; j < 4; j++) {
              lit.box(
                move(face, 0, i * (0.017 + (walk ? j * 0.019 : 0))),
                h - 0.056 - j * 0.024,
                0.031,
                0.032,
                0.021,
                col,
                35,
              )
              lit.box(
                move(face, 0, i * (0.042 + (walk ? j * 0.012 : 0))),
                h + 0.044 - j * 0.018,
                0.023,
                0.028,
                0.021,
                col,
                35,
              )
            }
          }
          return lit.mesh(scene)
        }
        pedestrianSignals.push({ s: c.stop, red: lamp(false), green: lamp(true) })
      }
      const pad = move(end, 0.74 * outward)
      surface(b, pad, 0.146, 2.6, 0.52, 'e3b048')
      for (let j = -10; j <= 10; j++) {
        for (let i = -1; i <= 1; i++) {
          const stud = move(pad, i * 0.13, j * 0.12)
          b.box(stud, path.height(stud) + 0.146, 0.05, 0.012, 0.05, 'ffd575')
        }
      }
    }
    if (c.kind === 30) {
      yellowCrossing(center, span)
    } else if (c.kind === 31) {
      for (let j = -span / 2 + 0.46; j < span / 2 - 0.2; j += 1)
        surface(b, move(center, j), 0.061, 3.25, 0.5, 'fffdf0')
      for (const sign of [-1, 1]) {
        const pole = move(center, sign * (span / 2 + 0.39), sign * 1.83)
        const base = path.height(pole) + 0.12
        for (let j = 0; j < 6; j++)
          b.round(pole, base + j * 0.36, 0.067, 0.067, 0.36, j % 2 ? 'f2eee1' : '282d33')
        b.round(pole, base + 2.16, 0.09, 0.185, 0.16, 'ffb71e')
        b.round(pole, base + 2.32, 0.185, 0.075, 0.16, 'ffb71e')
      }
    }
  }
  // Habitat polygons supply the wooded areas beyond the street inventory.
  for (const [x, z, size] of woodland[c.van ? 'van' : 'car'])
    plant({ x, z, a: rand() * Math.PI }, size, true, true)
  // Paint each physical marking once even where the route visits it twice.
  // Split long triangles to keep the outline and cross-hatching on the grade.
  const extraPaint = path.sideBoxes.map((box) => ({ ...box, paving: [], approaches: [] }))
  for (const box of [...path.boxes, ...extraPaint]) {
    const b = batch({ x: box.outline[0][0], z: box.outline[0][1] })
    const draw = (a: P, c: P, d: P, y: number) => {
      const ac = dist(a, c),
        cd = dist(c, d),
        da = dist(d, a)
      if (Math.max(ac, cd, da) > 1.45) {
        const [first, last, other] = ac >= cd && ac >= da ? [a, c, d] : cd > da ? [c, d, a] : [d, a, c]
        const mid = { x: (first.x + last.x) / 2, z: (first.z + last.z) / 2 }
        draw(first, mid, other, y)
        draw(mid, last, other, y)
        return
      }
      const paint = y > 0.06
      b.quad(xyz(a, y), xyz(c, y), xyz(d, y), xyz(d, y), paint ? 'd3a53b' : 'ffffff', paint ? 60 : 43)
    }
    for (const triangles of [box.paving, box.paint, ...box.approaches.map((a) => a.paving)])
      for (const t of triangles) {
        const [a, c, d] = t.map(([x, z]) => ({ x, z }))
        draw(a, c, d, triangles === box.paint ? 0.085 : triangles === box.paving ? 0.049 : -0.016)
      }
  }
  if (c.van) {
    const p = { x: 146.74, z: 1281.35, a: 0.08 }
    prioritySign(batch(p), p, path.height(p) + 2.16, true)
    const paint = (x: number, z: number, u: number, v: number) => {
      const a = { x, z },
        d = { x: u, z: v },
        l = dist(a, d)
      surface(batch(a), move(segment(a, d), l / 2), 0.057, 0.135, l, 'eeeade')
    }
    paint(128.75, 1340, 125.88, 1350.63)
    paint(128.75, 1340, 127.12, 1350.57)
    paint(127.38, 1345.15, 127.7, 1346.25)
    paint(126.78, 1347.4, 127.43, 1348.6)
    paint(133.12, 1336.9, 132.66, 1345.63)
    paint(133.12, 1336.9, 135, 1345.05)
    paint(133, 1340.1, 134.21, 1341.54)
    paint(132.83, 1342.44, 134.77, 1344.21)
  }
  const lights: { s: number; lamps: Mesh[] }[] = []
  for (const k of path.physicalControls) {
    if (k.kind === 'box') continue
    const b = batch(k)
    const left = path.widthAt(k.s, -1)
    const give = k.kind === 'give'
    if (!give && !k.line) surface(b, move(k, 0, -left / 2), 0.055, left - 0.22, 0.2, 'fff9ef')
    if (k.kind === 'stop' || give) {
      if (give) {
        // RM 1013 has two rows of 600 mm dashes with 300 mm gaps.
        if (!k.line)
          for (const line of [0, -0.5])
            for (let start = 0.1; start < left - 0.12; start += 0.9) {
              const width = Math.min(0.6, left - 0.1 - start)
              surface(b, move(k, line, -start - width / 2), 0.055, width, 0.2, 'fffdf4')
            }
        // RM 1115 has a hollow centre. Follow the running grade.
        const mark =
          k.line?.id === 980511
            ? { x: 151.87, z: 1261.45, a: -1.52 }
            : k.line
              ? { x: 116.05, z: 1359.9, a: -0.62 }
              : move(k, -2.05, lane)
        const point = (s: number, x: number) => xyz(move(mark, -s, x), 0.077)
        b.quad(point(0, -0.6), point(0, 0.6), point(0.6, 0.5), point(0.6, -0.5), 'fffdf4')
        for (const sign of [-1, 1]) {
          for (let i = 0; i < 6; i++) {
            const s = 0.6 + i * 0.5,
              d = s + 0.5
            const outer = (u: number) => point(u, (sign * (3.6 - u)) / 6)
            const inner = (u: number) => point(u, sign * Math.max(0, (2.7 - u) / 6))
            b.quad(outer(s), outer(d), inner(d), inner(s), 'fffdf4')
          }
        }
      } else {
        surface(b, move(k, -4, lane), 0.055, 2.24, 4, 'fffdf4', 48)
      }
      const postS = k.s - 1.5
      const p =
        k.line?.id === 980511
          ? { x: 154.55, z: 1257.18, a: -0.92 }
          : k.line
            ? { x: 113.15, z: 1356.65, a: -0.73 }
            : path.at(postS, -path.widthAt(postS, -1) - 0.65)
      p.a -= 0.12
      prioritySign(b, p, path.height(p) + 2.16, give)
    }
    if (k.kind === 'light') {
      const slip = k.line?.id === 980355
      for (const p of signalPoles(path, k)) {
        const b = batch(p),
          y = path.height(p)
        b.round(p, y, 0.082, 0.061, 3.94, k.line ? '777d80' : '3a3c3f')
        b.box(p, y + 2.45, 0.54, 1.48, 0.29, '202126')
        for (let i = 0; i < 3; i++) {
          b.round(move(p, -0.32), y + 3.64 - i * 0.45, 0.194, 0.194, 0.2, '14161a', 'z')
        }
        const lamps = ['eb2921', 'ffba10', '28fb94'].map((col, i) => {
          const lamp = new Batch(),
            h = y + 3.64 - i * 0.45
          if (slip && i === 2) {
            const pt = (x: number, z: number): XYZ => {
              const q = move(p, -0.34, x)
              return [q.x, h + z, q.z]
            }
            lamp.quad(pt(-0.13, -0.023), pt(0.135, -0.023), pt(0.135, 0.023), pt(-0.13, 0.023), col, 35)
            for (const sign of [-1, 1])
              lamp.quad(
                pt(-0.154, 0),
                pt(-0.096, 0),
                pt(0.006, 0.108 * sign),
                pt(-0.035, 0.137 * sign),
                col,
                35,
              )
          } else lamp.round(move(p, -0.33), h, 0.158, 0.158, 0.03, col, 'z', 35, 20)
          return lamp.mesh(scene)
        })
        lights.push({ s: k.signalKey ?? k.s, lamps })
      }
    }
  }
  // The ground also covers the space between the upper and lower roads.
  base.plane({ x: 100, z: 800, a: 0 }, -18, 4200, 4200, '7a887e')
  const density = (x: number, z: number) => (fine({ x, z }) ? 10 : context.has(cellKey(x, z)) ? 5 : 1)
  for (let x = -530; x < 890; x += 10)
    for (let z = c.van ? 300 : -235; z < (c.van ? 1730 : 1000); z += 10) {
      const b = batch({ x, z }),
        n = density(x, z)
      const vertex = (i: number, j: number): XYZ => {
        const u = x - 5 + (10 * i) / n,
          v = z - 5 + (10 * j) / n
        let h = path.height({ x: u, z: v })
        if (n > 1) {
          // Match every edge vertex to the neighbouring coarser chord.
          const align = (t: number, steps: number, at: (s: number) => number) => {
            if (steps >= n) return h
            const v = (t * steps) / n,
              k = Math.floor(v)
            if (k === v) return h
            return at(k / steps) * (k + 1 - v) + at((k + 1) / steps) * (v - k)
          }
          if (i === 0 || i === n)
            h = align(j, density(2 * u - x, z), (t) => path.height({ x: u, z: z - 5 + 10 * t }))
          else if (j === 0 || j === n)
            h = align(i, density(x, 2 * v - z), (t) => path.height({ x: x - 5 + 10 * t, z: v }))
        }
        return [u, h - 0.8, v]
      }
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++)
          b.quad(vertex(i, j), vertex(i + 1, j), vertex(i + 1, j + 1), vertex(i, j + 1), 'ffffff', 44)
    }
  base.mesh(scene)
  for (const b of batches.values()) b.mesh(scene)
  for (const b of blocks.values()) b.mesh(scene).kind = 'city'
  for (const b of skyline.values()) b.mesh(scene).kind = 'skyline'
  for (const b of paint.values()) b.mesh(scene).kind = 'paint'
  const yard = new Batch(),
    origin = { x: 0, z: 0, a: 0 }
  yard.plane(origin, 0, 46, 52, 'ffffff', 25)
  // Local practice scenery. Keep the fence clear of the widest van bay.
  yard.plane(origin, -0.06, 180, 180, '536242')
  for (let side = 0; side < 4; side++) {
    const facing = { ...origin, a: (side * Math.PI) / 2 }
    const span = side % 2 ? 19 : 15
    const fence = move(facing, side % 2 ? 15 : 19)
    yard.box(fence, 0, span * 2, 0.32, 0.24, 'b9bbb5', 29)
    yard.box(fence, 0.32, span * 2, 0.065, 0.26, 'bfbdb4')
    for (const height of [0.4, 1.24, 1.36]) yard.box(fence, height, span * 2, 0.05, 0.055, '36574f')
    for (let i = -span; i < span; i += 0.16) {
      yard.box(move(fence, 0, i), 0.4, 0.022, 0.86, 0.022, '45605a')
    }
    const count = Math.round((span * 2) / 2.5)
    for (let i = 0; i <= count; i++) {
      const post = move(fence, 0, span * ((2 * i) / count - 1))
      yard.box(post, 0.35, 0.075, 1.1, 0.075, '35564d')
    }
    // Layer low planting, tree canopies and distant residential blocks.
    yard.box(move(fence, 5), -0.1, span * 2 + 10, 0.22, 9.6, '52643c')
    for (let i = -span; i < span; i += 1.2 + rand()) {
      drawTree(yard, move(fence, 1 + rand(), i), -0.58, 1.8 + rand() * 1.6)
    }
    for (let row = 0; row < 2; row++) {
      for (let x = -27; x < 28; x += 4 + rand() * 6) {
        const p = move(fence, 5 + row * 12 + rand() * 5, x)
        p.a += rand() * 0.6
        drawTree(yard, p, -1, 5 + rand() * 8 + row * (c.van ? 3 : 7))
      }
    }
    for (let i = 0; i < 4; i++) {
      const tower = move(facing, 82 + rand() * 48, (i - 1.5) * 34 + rand() * 12)
      tower.a += rand() * 0.65 - 0.32
      const h = 18 + rand() * (c.van ? 32 : 55)
      yard.box(tower, -1, 15, h, 13, 'ebe9dd', 1 + ((side + i) % 4))
      yard.box(tower, h - 1, 15.5, 0.8, 13.5, 'aca99f')
      yard.box(tower, h - 0.2, 7, 2, 6, 'c6c2b9')
    }
  }
  const { half: edge, end, opening, depth, z: bayZ, turnStart, bay } = yardLayout(c.van)
  const atYard = (x: number, z: number, a = 0) => ({ x, z, a })
  const kerb = (x: number, z: number, w: number, l: number) => {
    yard.box(atYard(x, z), 0, w, 0.14, l, 'c2bbaa')
  }
  // Raised edges frame the turn lane and leave one entrance to the bay.
  kerb(-edge - 0.14, 0, 0.28, end * 2)
  for (const sign of [-1, 1]) {
    const lip = bayZ + (sign * opening) / 2
    const span = Math.abs(sign * end - lip)
    kerb(edge + 0.14, lip + (sign * span) / 2, 0.28, span)
    kerb(edge + depth / 2, lip + sign * 0.14, depth, 0.28)
    kerb(0, sign * (end + 0.14), edge * 2, 0.28)
    yard.plane(
      atYard(sign * (edge - 0.08), (end + turnStart) / 2),
      0.015,
      0.12,
      end - turnStart,
      'ffffff',
    )
    // Striped end rails and the two marker posts at the entrance.
    for (let x = -edge; x < edge; x += 1.5) {
      yard.box(atYard(x, sign * (end + 0.24)), 0, 0.08, 0.9, 0.08, '676d6a')
      yard.box(atYard(x, sign * (end + 0.24)), 0.7, 1.5, 0.18, 0.09, 'ece9dc')
      yard.box(atYard(x, sign * (end + 0.24)), 0.7, 0.58, 0.18, 0.1, 'bd432d')
    }
    yard.box(atYard(edge + 0.32, lip + sign * 0.24), 0, 0.1, 1.2, 0.1, 'ffffff')
    for (const h of [0.28, 0.68, 1.08])
      yard.box(atYard(edge + 0.32, lip + sign * 0.24), h, 0.11, 0.12, 0.11, 'd53726')
  }
  kerb(edge + depth + 0.14, bayZ, 0.28, opening)
  for (let x = -edge + 0.6; x < edge; x += 1.2)
    yard.plane(atYard(x, turnStart), 0.02, 0.67, 0.13, 'ffffff')
  for (const i of [-1, 1]) {
    yard.plane(atYard(edge + depth / 2, bayZ + (i * opening) / 2), 0.022, depth, 0.12, 'ffffff')
  }
  yard.plane(atYard(edge + depth, bayZ), 0.022, 0.12, opening, 'ffffff')
  if (c.van) yard.plane(move(bay, -bay.l / 2 + 0.5), 0.01, bay.w, 1, 'e2b441')
  else yard.plane(atYard(edge, bayZ), 0.022, 0.12, opening, 'ffffff')
  yard.mesh(scene).kind = 'yard'
  for (const { s, lamps } of lights) {
    const kinds = ['red', 'amber', 'green'] as const
    lamps.forEach((mesh, i) => {
      mesh.kind = kinds[i]
      mesh.signal = s
    })
  }
  for (const { s, red, green } of pedestrianSignals) {
    red.kind = 'wait'
    green.kind = 'walk'
    red.signal = green.signal = s
  }
  return { cells: scene.parts, labels: labels.map(({ name, zh }) => ({ name, zh })) }
}
