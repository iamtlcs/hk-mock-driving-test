import { unityWeb } from './unityWeb'
import { distanceBudget, caps } from './renderSettings'
import { hawthornEnd, hawthornLabels, centreCone, centreVehicles, bankTrees } from './hawthorn'
import { stadiumEnd, stadiumLabels } from './stadium'
import { caroline, siteLabels } from './caroline'
import { lineStrokes } from './paint'
import woodland from './woodland.json'
import { stableTreeBase, forestFloor } from './hills'
import { AdaptiveDetail } from './landmarkRange'
import { district } from './landmarks'
import { detailedCell, roadTriangle } from './elevation'
import { daylight } from './daylight'
import buildingData from './buildings.json'
import { Engine } from '@babylonjs/core/Engines/engine'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Color4 } from '@babylonjs/core/Maths/math.color'
import { Frustum } from '@babylonjs/core/Maths/math.frustum'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Viewport } from '@babylonjs/core/Maths/math.viewport'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture'
import {
  type Pose,
  type Config,
  type P,
  vehicle,
  move,
  phase,
  route,
  dist,
  yardLayout,
  forward,
  lateral,
  insideBox,
  lane,
} from './world'
import { type Actor, type Frame, actor } from './sim'
// This module is loaded only when the driver opens a 3D view.
const { default: streetMeshes } = await import('./streetMeshes.json')
// Small labels use one local canvas atlas. Photo textures are loaded by daylight.
function atlas(scene: Scene, van: boolean, names: { name: string; zh: string }[]) {
  const texture = new DynamicTexture('street', { width: 2048, height: 2048 }, scene, true)
  const ctx = texture.getContext() as unknown as CanvasRenderingContext2D
  const rect = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  rect(0, 0, 2048, 2048, '#fff')
  // Eight unused cells sit above the shop labels. Resolve the survey
  // names against bilingual route records and share tiles across poles.
  names.forEach(({ name, zh }, index) => {
    const i = index + 1
    ctx.save()
    ctx.translate((i % 4) * 512, Math.floor(i / 4) * 256)
    rect(0, 0, 512, 256, '#faf9ed')
    ctx.strokeStyle = '#181b21'
    ctx.lineWidth = 12
    ctx.strokeRect(11, 11, 490, 234)
    ctx.fillStyle = '#121820'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 88px Arial, sans-serif'
    ctx.fillText(name, 256, 76, 450)
    ctx.font = 'bold 103px HK, sans-serif'
    ctx.fillText(zh, 256, 176, 446)
    ctx.restore()
  })
  const signs = [
    '茶餐廳',
    '香港藥房',
    '便利店',
    '海鮮酒家',
    '雲吞麵',
    '百貨公司',
    '餅家',
    '士多',
    '停 STOP',
    '慢 SLOW',
    '讓',
    '香港島',
    'TAXI',
    '學 L',
    '銅鑼灣',
    '跑馬地',
  ]
  for (let i = 9; i <= 28; i++) {
    ctx.save()
    ctx.translate((i % 4) * 512, Math.floor(i / 4) * 256)
    if (i === 19 || i === 17) {
      const give = i === 19
      rect(0, 0, 512, 256, give ? '#d60922' : '#fff')
      ctx.fillStyle = give ? '#fff' : '#cb1126'
      const ring = give
        ? [
            [0.128, 0.085],
            [0.872, 0.085],
            [0.5, 0.826],
          ]
        : [
            [0.31, 0.04],
            [0.69, 0.04],
            [0.96, 0.31],
            [0.96, 0.69],
            [0.69, 0.96],
            [0.31, 0.96],
            [0.04, 0.69],
            [0.04, 0.31],
          ]
      ctx.beginPath()
      for (const [x, y] of ring) ctx.lineTo(x * 512, y * 256)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = give ? '#111315' : 'white'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.scale(2, 1)
      ctx.font = '900 38px Inter, Arial, sans-serif'
      if (give) {
        ctx.fillText('GIVE', 128, 53, 95)
        ctx.fillText('WAY', 128, 90, 87)
        ctx.font = 'bold 40px HK, sans-serif'
        ctx.fillText('讓', 128, 134)
      } else {
        ctx.font = 'bold 58px Inter, Arial, sans-serif'
        ctx.fillText('STOP', 128, 94, 189)
        ctx.font = 'bold 78px HK, sans-serif'
        ctx.fillText('停', 128, 179)
      }
    } else if (i <= 24) {
      const text = signs[i - 9]
      const bg = [
        '#912d2e',
        '#184f50',
        '#f3b220',
        '#ae312a',
        '#fbdec1',
        '#27727c',
        '#9d3040',
        '#1d4056',
        '#bd2527',
        '#3b424e',
        '#b93030',
        '#265985',
        '#ece8e1',
        '#fff',
        '#145462',
        '#275668',
      ][i - 9]
      rect(0, 0, 512, 256, bg)
      ctx.fillStyle = [11, 13, 21, 22].includes(i) ? '#ab1a14' : '#fff6db'
      ctx.font = 'bold 124px HK, sans-serif'
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      ctx.fillText(text, 256, 130, 484)
    } else if (i < 27) {
      rect(0, 0, 512, 256, i === 25 ? '#efb925' : '#f4f4eb')
    } else {
      rect(0, 0, 512, 256, i === 28 ? '#141919' : '#f4f4eb')
      ctx.fillStyle = i === 28 ? '#ffae31' : '#1b2024'
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      ctx.font = 'bold 103px HK, sans-serif'
      if (i === 28) ctx.fillText('  8X   小西灣', 256, 130, 460)
      else {
        rect(0, 0, 512, 256, '#e9ae1c')
        rect(0, 0, 512, 24, '#bf3026')
        ctx.fillText('巴士站', 256, 87, 450)
        ctx.font = 'bold 84px Arial, sans-serif'
        ctx.fillText('BUS STOP', 256, 189, 450)
      }
    }
    ctx.restore()
  }
  ctx.save()
  ctx.translate(512, 7 * 256)
  rect(0, 0, 512, 256, 'black')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = 'white'
  ctx.font = 'bold 123px Arial, sans-serif'
  ctx.fillText('STOP', 256, 66, 444)
  ctx.font = 'bold 108px HK, sans-serif'
  ctx.fillText('停', 256, 188)
  ctx.restore()
  siteLabels(ctx)
  if (van) stadiumLabels(ctx)
  else hawthornLabels(ctx)
  texture.update(false)
  return texture
}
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
  indices: number[] = []
  uv: number[] = []
  quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, color: string, tile = 0, shade = 1, repeatX = 1, repeatY = 1) {
    const n = this.positions.length / 3
    this.positions.push(...a, ...b, ...c, ...d)
    const rgbv = rgb(color)
    for (let i = 0; i < 4; i++) this.colors.push(rgbv[0] * shade, rgbv[1] * shade, rgbv[2] * shade, 1)
    this.indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
    if (
      (tile > 0 && tile <= 8) ||
      (tile >= 25 && tile <= 35) ||
      (tile >= 40 && tile <= 50) ||
      tile === 59 ||
      tile === 60 ||
      (tile >= 61 && tile <= 63)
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
  mesh(scene: Scene, mat: ShaderMaterial) {
    const m = new Mesh('block', scene),
      d = new VertexData()
    d.positions = this.positions
    d.colors = this.colors
    d.indices = this.indices
    d.uvs = this.uv
    d.applyToMesh(m)
    m.material = mat
    return m
  }
}
// Local x is across the body, z points in the direction of travel.
// Loft elliptical sections between the joints. Opposite arms swing with each
// planted foot, while the knee bends to lift the returning shoe.
function human(b: Batch, a: Actor, phase: number) {
  const id = a.style ?? 0
  const shirt = ['166b77', 'bb4c35', 'e2dbcd', '395792', 'c9963a', '87566c'][id]
  const trouser = ['2a3445', '303744', '536685', 'b9a68b', '202838', '414052'][id]
  const skin = ['d39e76', 'e6b48d', 'be8258'][id % 3]
  const hair = id === 2 ? '524335' : '231e21'
  const small = id % 2 === 1
  const shoulder = small ? 0.168 : 0.195
  const walk = a.v > 0.05,
    swing = walk ? Math.sin(phase) : 0
  const bob = walk ? 0.028 * (1 - Math.abs(swing)) : 0
  const p = { x: 0, z: 0, a: 0 }
  type Ring = [x: number, y: number, z: number, w: number, d: number]
  function form(color: string, ...rings: Ring[]) {
    const point = ([x, y, z, w, d]: Ring, t: number): XYZ => [
      x + w * Math.cos(t),
      y,
      z + d * Math.sin(t),
    ]
    for (let j = 0; j < 10; j++) {
      const u = (j * Math.PI) / 5,
        v = ((j + 1) * Math.PI) / 5
      for (let i = 1; i < rings.length; i++) {
        const lo = rings[i - 1],
          hi = rings[i]
        b.quad(
          point(lo, u),
          point(lo, v),
          point(hi, v),
          point(hi, u),
          color,
          0,
          0.88 + 0.11 * Math.cos(u - 0.7),
        )
      }
    }
  }
  b.plane(p, 0.013, 0.55, 0.84, 'ffffff', 47)
  for (const sign of [-1, 1]) {
    const x = sign * 0.096
    const lift = walk ? Math.max(0, Math.cos(phase) * sign) : 0
    const stride = sign * (walk ? 0.275 * swing : 0.038)
    const ankle = 0.078 + 0.12 * lift,
      knee = 0.468 + 0.055 * lift
    const shin = stride * 0.48 + 0.035 + 0.145 * lift
    form(
      trouser,
      [x, ankle, stride, 0.062, 0.074],
      [x, knee - 0.1, shin * 0.72 + stride * 0.28, 0.068, 0.084],
      [x, knee, shin, 0.07, 0.08],
      [x, 0.805 + bob, 0, 0.097, 0.118],
      [x, 0.94 + bob, 0, 0.09, 0.11],
    )
    form(
      '2d292b',
      [x, ankle - 0.064, stride + 0.052, 0.075, 0.136],
      [x, ankle - 0.027, stride + 0.052, 0.079, 0.14],
      [x, ankle + 0.04, stride, 0.068, 0.079],
      [x, ankle + 0.05, stride, 0, 0],
    )
    b.box(move(p, stride + 0.052, x), ankle - 0.078, 0.142, 0.025, 0.245, 'cec9b8')
    const elbow = -stride * 0.45 - 0.025,
      hand = -stride * 0.88 + 0.08
    const wrist = 0.835 + bob + 0.066 * Math.abs(swing),
      outer = sign * (shoulder + 0.048)
    form(
      skin,
      [outer, wrist - 0.11, hand, 0, 0],
      [outer, wrist - 0.078, hand, 0.034, 0.048],
      [outer, wrist, hand, 0.032, 0.034],
      [outer, 1.071 + bob, elbow, 0.054, 0.058],
      [outer, 1.23 + bob, elbow * 0.55, 0.061, 0.061],
    )
    form(
      shirt,
      [outer, 1.125 + bob, elbow, 0.064, 0.073],
      [outer, 1.27 + bob, elbow * 0.55, 0.071, 0.078],
      [sign * shoulder, 1.38 + bob, 0, 0.067, 0.073],
      [sign * (shoulder - 0.015), 1.416 + bob, 0, 0.018, 0.03],
    )
  }
  const y = 0.865 + bob
  form(
    shirt,
    [0, y - 0.02, 0, 0.19, 0.126],
    [0, y + 0.06, 0, 0.189, 0.129],
    [0, y + 0.17, 0.017, 0.163, 0.113],
    [0, y + 0.4, 0.023, shoulder, 0.128],
    [0, y + 0.52, 0.01, shoulder + 0.012, 0.105],
    [0, y + 0.574, 0.02, 0.088, 0.073],
  )
  form(
    skin,
    [0, y + 0.52, 0.015, 0.064, 0.062],
    [0, y + 0.62, 0.02, 0.06, 0.056],
    [0, y + 0.625, 0.076, 0.056, 0.074],
    [0, y + 0.685, 0.051, 0.088, 0.107],
    [0, y + 0.794, 0.038, 0.102, 0.113],
    [0, y + 0.87, 0.035, 0.086, 0.081],
  )
  form(
    hair,
    [0, y + 0.69, -0.022, 0.099, 0.069],
    [0, y + 0.8, 0.021, 0.109, 0.122],
    [0, y + 0.86, 0.025, 0.105, 0.113],
    [0, y + 0.906, 0.025, 0.074, 0.082],
    [0, y + 0.92, 0.025, 0, 0],
  )
  if (small)
    form(
      hair,
      [0, y + 0.46, -0.086, 0.084, 0.05],
      [0, y + 0.69, -0.055, 0.11, 0.079],
      [0, y + 0.79, -0.024, 0.1, 0.09],
    )
  for (const side of [-1, 1]) {
    b.box(move(p, 0.151, side * 0.037), y + 0.734, 0.022, 0.01, 0.012, '49322b')
    b.box(move(p, 0.03, side * 0.095), y + 0.687, 0.019, 0.054, 0.028, skin)
  }
  b.box(move(p, 0.154), y + 0.69, 0.022, 0.039, 0.022, skin)
  if (id === 0 || id === 3 || id === 4) {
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

function model(a: Actor, step = 0) {
  const b = new Batch(),
    p = { x: 0, z: 0, a: 0 },
    w = a.w,
    l = a.l
  if (a.kind === 'walker') {
    human(b, a, (step * Math.PI) / 8)
    return b
  }
  b.plane(p, 0.017, w * 1.42, l * 1.23, 'ffffff', 33)
  if (a.kind === 'cone') {
    b.box(p, 0, 0.34, 0.05, 0.34, '292d34')
    b.round(p, 0.05, 0.145, 0.082, 0.29, 'f85712')
    b.round(p, 0.34, 0.082, 0.052, 0.14, 'fffdf4')
    b.round(p, 0.48, 0.052, 0.03, 0.1, 'f85712')
  } else if (a.kind === 'cart') {
    const person = move(p, a.kind === 'cart' ? -0.55 : 0)
    for (const i of [-1, 1]) {
      const foot = move(person, i * 0.09, i * 0.102)
      b.box(foot, 0, 0.128, 0.085, 0.26, '37332c')
      b.round(foot, 0.075, 0.065, 0.093, 0.77, '283348')
      const arm = move(person, 0.04, i * 0.233)
      b.round(arm, 0.72, 0.045, 0.072, 0.49, 'c8916f')
      b.round(arm, 1.08, 0.075, 0.08, 0.29, '397f80')
    }
    b.round(person, 0.8, 0.22, 0.238, 0.55, '397f80')
    b.round(person, 1.35, 0.237, 0.09, 0.083, '397f80')
    b.round(person, 1.43, 0.082, 0.133, 0.19, 'cc9773')
    b.round(person, 1.62, 0.139, 0.112, 0.11, '2a2320')
    b.round(person, 1.73, 0.112, 0.04, 0.03, '2a2320')
    if (a.kind === 'cart') {
      b.box(move(p, 0.27), 0.14, 0.8, 0.1, 1, '487886')
      for (const i of [-1, 1]) {
        b.round(move(p, -0.23, 0.33 * i), 0.14, 0.024, 0.024, 0.84, '929597')
        for (const j of [0, 0.6])
          b.round(move(p, j, 0.31 * i - 0.04), 0.083, 0.082, 0.082, 0.08, '2c3032', 'x')
      }
      b.box(move(p, 0.27), 0.24, 0.68, 0.68, 0.74, 'c6a168')
      b.box(move(p, 0.27), 0.24, 0.07, 0.69, 0.75, 'a78661')
    }
  } else {
    vehicleBody(b, a)
  }
  return b
}
// Each row defines the body width, depth and texture coordinates at a height.
// Adjacent rows form a continuous shell, including the sloped hood and glazing.
type Section = [
  height: number,
  width: number,
  front: number,
  rear: number,
  imageY: number,
  imageHalfWidth: number,
]
function vehicleBody(b: Batch, a: Actor) {
  const p = { x: 0, z: 0, a: 0 },
    w = a.w,
    l = a.l,
    bus = a.kind === 'bus',
    van = a.kind === 'van',
    taxi = a.kind === 'taxi'
  const h = bus ? 4.15 : van ? 2.05 : 1.47
  const silver = a.kind === 'car' && a.style === 1
  const darkVan = van && a.style === 1
  const paint = bus
    ? 'ffca1c'
    : darkVan
      ? '262329'
      : van
        ? 'e5e6e5'
        : taxi
          ? 'ca2926'
          : silver
            ? 'd1d6da'
            : '666e77'
  const profile: Section[] = bus
    ? [
        [0.17, 0.97, 0.49, 0.49, 296, 92],
        [0.44, 1, 0.5, 0.5, 278, 94],
        [1.04, 1, 0.5, 0.5, 226, 94],
        [2.41, 0.99, 0.5, 0.5, 133, 91],
        [2.68, 0.98, 0.5, 0.5, 114, 89],
        [3.93, 0.925, 0.48, 0.49, 13, 81],
        [h, 0.84, 0.468, 0.48, 4, 72],
      ]
    : van
      ? [
          [0.19, 0.94, 0.47, 0.49, 284, 133],
          [0.4, 1, 0.5, 0.5, 250, 138],
          [0.98, 1, 0.49, 0.5, 173, 139],
          [1.31, 0.995, 0.47, 0.5, 131, 138],
          [1.94, 0.85, 0.39, 0.48, 36, 118],
          [h, 0.78, 0.365, 0.46, 26, 107],
        ]
      : [
          [0.16, 0.94, 0.48, 0.48, 581, 134],
          [0.36, 1, 0.5, 0.5, 538, 140],
          [0.66, 0.99, 0.49, 0.49, 482, 132],
          [0.87, 0.958, 0.3, 0.444, 443, 114],
          [1.35, 0.77, 0.119, 0.29, 379, 87],
          [h, 0.697, 0.078, 0.248, 367, 76],
        ]
  const point = (s: Section, sign: number, end: number): XYZ => [
    sign * w * s[1] * 0.5,
    s[0],
    end * l * (end === 1 ? s[2] : s[3]),
  ]
  const center = bus ? 156 : van ? 470 : taxi ? 157 : 471
  // Horizontal extents in each row of the side sheet, in 500 x 750 coordinates.
  const sides = bus
    ? [
        [204, 13, 482],
        [191, 9, 484],
        [157, 9, 483],
        [100, 10, 480],
        [86, 11, 479],
        [39, 15, 464],
        [32, 23, 456],
      ]
    : van
      ? [
          [402, 13, 485],
          [377, 12, 485],
          [330, 13, 480],
          [304, 14, 449],
          [251, 29, 391],
          [244, 35, 368],
        ]
      : taxi
        ? [
            [572, 19, 481],
            [543, 15, 484],
            [503, 21, 473],
            [495, 89, 354],
            [453, 133, 293],
            [447, 154, 275],
          ]
        : [
            [730, 22, 485],
            [701, 17, 485],
            [666, 20, 425],
            [655, 78, 357],
            [622, 124, 284],
            [615, 165, 249],
          ]
  for (let i = 1; i < profile.length; i++) {
    const low = profile[i - 1],
      high = profile[i]
    const glass = bus ? i === 3 || i === 5 : i === 4
    for (const end of [-1, 1]) {
      const detail = !silver && (van ? end < 0 : end > 0)
      const color = glass ? '172432' : i === 1 ? '2a2c30' : paint
      b.quad(
        point(low, end, end),
        point(low, -end, end),
        point(high, -end, end),
        point(high, end, end),
        detail ? 'ffffff' : color,
        detail ? (bus ? 45 : 40) : glass ? 34 : 0,
      )
      if (detail) {
        b.mapFace(627, 627, [
          [center - low[5], low[4]],
          [center + low[5], low[4]],
          [center + high[5], high[4]],
          [center - high[5], high[4]],
        ])
      }
      const [y0, r0, f0] = sides[i - 1],
        [y1, r1, f1] = sides[i]
      b.quad(
        point(low, end, 1),
        point(low, end, -1),
        point(high, end, -1),
        point(high, end, 1),
        silver ? color : darkVan ? '39363d' : 'ffffff',
        silver ? (glass ? 34 : 0) : bus ? 46 : 42,
        end > 0 ? 0.84 : 0.94,
      )
      if (silver) continue
      b.mapFace(500, 750, [
        [f0, y0],
        [r0, y0],
        [r1, y1],
        [f1, y1],
      ])
    }
  }
  const roof = profile.at(-1)!
  b.quad(
    point(roof, -1, -1),
    point(roof, 1, -1),
    point(roof, 1, 1),
    point(roof, -1, 1),
    taxi ? 'd5d5d4' : paint,
  )
  for (const i of [-1, 1]) {
    const radius = bus ? 0.476 : van ? 0.34 : 0.29
    for (const j of bus
      ? [-0.29, -0.172, 0.29]
      : van
        ? [-0.274, 0.284]
        : taxi
          ? [-0.255, 0.338]
          : [-0.29, 0.308]) {
      const x = i * (w * 0.5 - 0.075),
        z = l * j
      b.round(move(p, z, x - 0.085), radius, radius, radius, 0.17, '17191d', 'x', 0, 18)
      b.round(move(p, z, x - 0.091), radius, radius * 0.62, radius * 0.62, 0.182, '9a9da0', 'x')
      b.round(move(p, z, x - 0.095), radius, radius * 0.38, radius * 0.38, 0.19, '42444a', 'x')
      b.round(move(p, z, x - 0.1), radius, radius * 0.23, radius * 0.23, 0.2, 'aaa8a8', 'x')
    }
    const mirror = move(p, l * (bus ? 0.47 : van ? 0.425 : 0.245), i * (w / 2 + 0.06))
    b.box(mirror, bus ? 1.97 : van ? 1.15 : 0.88, 0.18, bus ? 0.34 : 0.125, 0.12, '22272b')
    if (!van) {
      b.box(move(p, -l * 0.495, i * w * 0.354), 0.49, 0.36, 0.14, 0.092, 'b91520')
      b.box(move(p, -l * 0.495, i * w * 0.354), 0.588, 0.33, 0.03, 0.095, 'ffa647')
    }
  }
  if (van) {
    b.box(move(p, 2.544), 0.53, 1.68, 0.37, 0.081, '272a2e')
    for (let j = 0; j < 4; j++) b.box(move(p, 2.597), 0.53 + j * 0.09, 1.19, 0.025, 0.027, 'a2a7a9')
    b.round(move(p, 2.59), 0.712, 0.074, 0.074, 0.055, 'ccd1d1', 'z')
    b.box(move(p, 2.61), 0.35, 0.51, 0.144, 0.036, 'ffffff', 37)
    for (let sign of [-1, 1]) {
      b.box(move(p, 2.568, 0.745 * sign), 0.605, 0.36, 0.245, 0.08, 'ced4d4')
      b.box(move(p, 2.61, 0.88 * sign), 0.61, 0.066, 0.15, 0.022, 'd49846')
      b.box(move(p, 2.61, 0.709 * sign), 0.664, 0.195, 0.089, 0.02, 'f8f6ee')
      b.box(move(p, 2.59, 0.72 * sign), 0.298, 0.159, 0.073, 0.035, '616771')
      b.box(move(p, 2.456, 0.386 * sign), 1.305, 0.65, 0.035, 0.025, '171a20')
      b.box(move(p, 1.93, 0.981 * sign), 1.235, 0.166, 0.29, 0.145, '27292b')
      if (darkVan) {
        b.box(move(p, 1.84, 0.984 * sign), 1.21, 0.16, 0.327, 0.082, '8e9394')
        if (sign === 1) {
          b.box(move(p, 2.551, 0.52), 1.014, 0.216, 0.206, 0.02, 'f1ead9')
          b.box(move(p, 2.57, 0.566), 1.05, 0.028, 0.144, 0.012, 'b22223')
          b.box(move(p, 2.57, 0.52), 1.05, 0.104, 0.026, 0.013, 'b22223')
        }
      }
      if (a.style === 1 || a.style === 3) {
        // Recessed split passenger windows follow the tapered van body.
        const point = (z: number, y: number): XYZ => [
          sign * (0.983 - 0.224 * Math.max(0, y - 1.31)),
          y,
          z,
        ]
        const pane = (z: number, u: number, lo: number, hi: number, color: string) => {
          b.quad(point(z, lo), point(u, lo), point(u, hi), point(z, hi), color)
        }
        for (const [z, u] of [
          [-2.28, -1.08],
          [-1.02, 0.04],
          [0.11, 1.03],
        ])
          pane(z, u, 1.29, 1.865, '1b2b32')
        b.box(move(p, 0.84, sign * 0.977), 1.055, 0.04, 0.056, 0.21, '24262a')
      }
      if (a.style === 2) {
        const panel = move(p, -0.28, sign * 0.982)
        panel.a = (sign * -Math.PI) / 2
        b.box(panel, 0.648, 2.02, 0.482, 0.032, 'ffffff', 24)
        const window = move(panel, 0.091, -0.18)
        b.box(window, 1.25, 1.74, 0.51, 0.045, '16292f')
        b.box(move(window, -0.023, 0.35), 1.25, 0.033, 0.51, 0.035, '191f24')
        for (const x of [-1.44, 1.43])
          for (const k of [-1, 1]) {
            const v = (u: number, y: number): XYZ => {
              const q = move(panel, -0.018, x + u)
              return [q.x, y, q.z]
            }
            const y = 0.87 + 0.13 * k
            b.quad(
              v(-0.35, y + 0.07),
              v(0.17, y - 0.05),
              v(0.35, y - 0.05),
              v(-0.18, y + 0.07),
              k === 1 ? 'b62931' : '263752',
            )
          }
      }
    }
  }
  if (silver) {
    b.box(move(p, -1.82), 0.836, 1.66, 0.056, 0.16, 'bbc0c5')
    b.box(move(p, -1.969), 0.643, 1.51, 0.031, 0.074, '606267')
    b.box(move(p, -2.007), 0.26, 1.39, 0.054, 0.047, '34383a')
    b.round(move(p, -1.97), 0.734, 0.057, 0.057, 0.08, '45494b', 'z')
    b.box(move(p, -1.153), 1.338, 0.56, 0.028, 0.038, 'ae2b23')
    b.box(move(p, 1.956), 0.34, 1.22, 0.243, 0.079, '303539')
    for (const i of [-1, 1]) {
      b.box(move(p, 1.935, i * 0.643), 0.548, 0.33, 0.11, 0.077, 'ebebe3')
      b.box(move(p, -1.97, i * 0.58), 0.636, 0.429, 0.094, 0.069, 'a21922')
      b.box(move(p, -1.982, i * 0.52), 0.649, 0.276, 0.02, 0.068, 'f1847a')
      b.box(move(p, -0.14, i * 0.769), 0.853, 0.176, 0.48, 0.088, '232930')
      for (const z of [0.24, -0.85]) b.box(move(p, z, i * 0.856), 0.775, 0.195, 0.032, 0.026, '878a90')
    }
  }
  if (!van) b.box(move(p, -l * 0.502), 0.34, 0.48, 0.14, 0.022, 'ffffff', 36)
  if (!taxi && !van && !bus) b.box(move(p, l * 0.502), 0.276, 0.46, 0.147, 0.02, 'ffffff', 37)
  if (bus) {
    b.box(move(p, l * 0.5 + 0.012), 2.4, 2.12, 0.64, 0.045, 'ffffff', 39)
    b.box(move(p, l * 0.5 + 0.01), 0.685, 0.78, 0.21, 0.035, '1e3262')
  }
  if (taxi) b.box(move(p, 0.04), h, 0.6, 0.16, 0.29, 'ffffff', 21)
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
export type Cameras = {
  front: HTMLCanvasElement
  left: HTMLCanvasElement
  right: HTMLCanvasElement
  back: HTMLCanvasElement
}
export type RenderStudy = {
  unity?: Cameras
  split?: boolean
  frame: (engine: 'Unity' | 'Babylon') => void
}
export function createScene(c: Config, screens: Cameras, study?: RenderStudy) {
  const off = document.createElement('canvas')
  const engine = new Engine(off, true, { preserveDrawingBuffer: false, stencil: false })
  const scene = new Scene(engine)
  scene.clearColor = new Color4(0.62, 0.81, 0.94, 1)
  const path = route(c)
  const geo = streetMeshes[c.van ? 'van' : 'car']
  const nameKeys = [...new Set(geo.poles.filter((p) => p.kind === 'plate').map((p) => p.name))]
  const labels = nameKeys.map((key) =>
    [...path.legs, ...path.links].find((l) => l.name.toUpperCase() === key)!,
  )
  const sunlight = daylight(scene, atlas(scene, c.van, labels))
  const mat = sunlight.material
  const cams = Array.from({ length: 4 }, (_, i) => {
    const camera = new FreeCamera('view' + i, Vector3.Zero(), scene)
    camera.minZ = 0.09
    camera.maxZ = i ? 195 : 495
    camera.viewport = i === 0 ? new Viewport(0, 0.2, 1, 0.8) : new Viewport((i - 1) / 3, 0, 1 / 3, 0.2)
    return camera
  })
  scene.activeCameras = cams
  scene.activeCamera = cams[0]
  const v = vehicle(c),
    batches = new Map<string, Batch>()
  const batch = (p: P) => {
    const key = Math.floor(p.x / 75) + ',' + Math.floor(p.z / 75)
    if (!batches.has(key)) batches.set(key, new Batch())
    return batches.get(key)!
  }
  const xyz = (p: P, h: number): XYZ => [p.x, path.height(p) + h, p.z]
  // Every painted surface follows the same height function as the tyre contacts.
  // Subdivide in both directions at junctions where crossfall changes.
  const surface = (b: Batch, p: Pose, lift: number, w: number, l: number, color: string, tile = 0) => {
    const cols = Math.ceil(w / 2.3),
      rows = Math.ceil(l / 2.3)
    const vertex = (u: number, v: number) => xyz(move(p, (v - 0.5) * l, (u - 0.5) * w), lift)
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const u0 = i / cols,
          u1 = (i + 1) / cols,
          v0 = j / rows,
          v1 = (j + 1) / rows
        b.quad(vertex(u0, v0), vertex(u1, v0), vertex(u1, v1), vertex(u0, v1), color, tile)
        if (tile === 25)
          b.mapFace(1, 1, [
            [u0, 1 - v0],
            [u1, 1 - v0],
            [u1, 1 - v1],
            [u0, 1 - v1],
          ])
      }
  }
  let seed = 812
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296

  // Actual roof levels and simplified footprints extend the skyline beyond
  // the detailed corridor. Do not project distant shadows onto the road.
  for (const [roof, ring] of geo.skyline) {
    const pts = (ring as number[][]).map(([x, z]) => ({ x, z }))
    const top = Number(roof)
    const ground = path.height(pts[0]) - 8
    if (ground > top - 12) continue
    const tile = 1 + (Math.abs(Math.round(pts[0].x)) % 4)
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1],
        q = pts[i]
      batch(p).quad(
        [p.x, ground, p.z],
        [q.x, ground, q.z],
        [q.x, top, q.z],
        [p.x, top, p.z],
        'bac4d1',
        tile,
        i % 2 ? 0.78 : 0.91,
        Math.max(1, Math.round(dist(p, q) / 15)),
        (top - ground) / 14,
      )
    }
  }
  const buildings = buildingData[c.van ? 'van' : 'car'] as [number, number[][]][]
  const detail = district(scene, c.van, sunlight.concrete)
  const lowDetail = new Map<number, Batch>()
  for (const [buildingIndex, [ht, ring]] of buildings.entries()) {
    // The service cabin has its own fitted model at the Stadium Path end.
    if (c.van && ht === 3 && ring[0][0] === 328.9 && ring[0][1] === 981.1) continue
    const pts = ring.map(([x, z]) => ({ x, z }))
    sunlight.building(pts, ht)
    const center = {
      x: pts.reduce((a, p) => a + p.x, 0) / pts.length,
      z: pts.reduce((a, p) => a + p.z, 0) / pts.length,
    }
    const group = detail.substitutes.get(buildingIndex)
    if (group !== undefined && !lowDetail.has(group)) lowDetail.set(group, new Batch())
    const b = group === undefined ? batch(center) : lowDetail.get(group)!,
      tile = 1 + Math.floor(rand() * 4),
      bottom = path.height(center),
      top = bottom + ht
    const point = (p: P, h: number): XYZ => [p.x, h, p.z]
    for (let i = 1; i < pts.length; i++) {
      const first = pts[i - 1],
        last = pts[i]
      const rise = Math.abs(path.height(last) - path.height(first))
      const steps = Math.max(1, Math.min(Math.ceil(rise / 1.5), Math.floor(dist(first, last) / 7)))
      const along = (t: number) => ({
        x: first.x + (last.x - first.x) * t,
        z: first.z + (last.z - first.z) * t,
      })
      // Step long street-level frontages down steep hills under a common roof.
      for (let part = 0; part < steps; part++) {
        const p = along(part / steps),
          q = along((part + 1) / steps),
          span = dist(p, q)
        if (span < 0.1) continue
        const nearest = path.nearest(p, undefined, undefined, true)
        const near = nearest.d < 28
        const roadName = path.name(nearest.seg.leg, false)
        const shade = 0.96 + (0.14 * ((q.z - p.z) * 0.7 + (q.x - p.x) * 0.7)) / span
        const ground = (path.height(p) + path.height(q)) * 0.5
        const low = Math.min(ground + 3.85, Math.max(top, ground + 0.2))
        const repeat = Math.max(1, Math.round(span / 14))
        if (top > low) {
          b.quad(
            point(p, low),
            point(q, low),
            point(q, top),
            point(p, top),
            'ffffff',
            tile,
            shade,
            repeat,
            (top - low) / 13.5,
          )
        }
        b.quad(point(p, top), point(q, top), point(center, top), point(center, top), 'bcb8ac')
        const shops =
          near &&
          ht > 8 &&
          span > 9 &&
          ['Sing Woo Road', 'Wong Nai Chung Road', 'Leighton Road'].includes(roadName) &&
          rand() < 0.75 &&
          low - ground > 3
        const frontage = shops ? 26 + Math.floor(2 * rand()) : ht < 7 || span < 6 ? 29 : 28
        // The government envelope rings run clockwise in east/north space.
        b.quad(
          point(q, ground - 0.12),
          point(p, ground - 0.12),
          point(p, low),
          point(q, low),
          'ffffff',
          frontage,
          shade,
          repeat,
        )
        b.quad(
          point(q, Math.min(ground, path.height(q)) - 5),
          point(p, Math.min(ground, path.height(p)) - 5),
          point(p, ground - 0.12),
          point(q, ground - 0.12),
          '79766f',
          29,
        )
        if (near && span > 3) {
          const wall = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, a: Math.atan2(p.z - q.z, q.x - p.x) }
          b.box(wall, low - 0.075, span, 0.16, shops ? 1.2 : 0.45, 'b6b2a4')
          for (let j = 0; j < repeat; j++) {
            const column = move(wall, 0, span * (j / repeat - 0.5))
            b.box(column, ground - 0.2, 0.24, low - ground + 0.2, 0.36, '8d8c83')
          }
          if (shops) {
            b.box(wall, low - 1.25, span, 0.12, 1.7, frontage === 26 ? '246353' : '932d26')
            const sign = move(wall, -1.05, span * 0.27)
            sign.a += Math.PI / 2
            b.box(sign, low + 0.5, 2.25, 0.96, 0.13, 'ffffff', 9 + Math.floor(rand() * 8))
          }
        }
      }
    }
  }
  const base = new Batch()
  const sky = new Batch()
  sky.box({ x: 0, z: 0, a: 0 }, -180, 360, 360, 360, 'ffffff', 32)
  const skyMesh = sky.mesh(scene, mat)
  skyMesh.alwaysSelectAsActiveMesh = true
  const planted: P[] = []
  // Reject trees inside façades before drawing their trunks or shadows.
  const occupied = buildings.map(([, ring]) => {
    const xs = ring.map(([x]) => x),
      zs = ring.map(([, z]) => z)
    return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]
  })
  const start = path.at(0)
  function drawTree(b: Batch, p: Pose, y: number, size: number) {
    const tint = ['efefdd', 'c4d8d4', 'e2edff', 'fff6cf'][Math.floor(rand() * 4)]
    for (let j = 0; j < 2; j++) {
      const a = { ...p, a: p.a + 0.15 + (j * Math.PI) / 2 }
      const left = move(a, 0, -size * 0.51),
        right = move(a, 0, size * 0.51)
      b.quad(
        [left.x, y, left.z],
        [right.x, y, right.z],
        [right.x, y + size, right.z],
        [left.x, y + size, left.z],
        tint,
        30,
        1 - j * 0.05,
      )
    }
  }
  const plant = (p: Pose, size: number, mapped = false, forest = false) => {
    if (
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
            (insideBox(p, buildings[i][1]) ||
              [-1, 1].some((dx) =>
                [-1, 1].some((dz) => insideBox({ x: p.x + dx, z: p.z + dz }, buildings[i][1])),
              )),
        )) ||
      planted.some((q) => Math.abs(q.x - p.x) < 6 && dist(q, p) < (mapped ? 3.4 : 6)) ||
      (!mapped && path.nearest(p, undefined, undefined, true).d < 8)
    )
      return
    planted.push(p)
    const b = batch(p),
      y = (forest ? forestFloor(p, c.van, path.height) : path.height(p)) - 0.92
    drawTree(b, p, y, size)
    if (!forest) sunlight.tree(p, size, rand)
  }
  if (c.van) stadiumEnd(path, batch)
  else {
    hawthornEnd(path, batch)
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
  // Use TD arrow positions and bearings on each arm of the two junctions.
  for (const {
    code,
    pos: [x, z],
    a,
  } of path.street.arrows) {
    const p = { x, z, a },
      b = batch(p)
    const at = (s: number, side: number) => xyz(move(p, s, side), 0.058)
    const white = 'f7f6ee'
    const straight = [1017, 1023, 1025].includes(code)
    const left = [1019, 1023, 1027].includes(code)
    const right = [1021, 1025, 1027].includes(code)
    const end = straight ? 0.58 : -0.05
    b.quad(at(-2, -0.16), at(-2, 0.16), at(end, 0.1), at(end, -0.1), white)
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

  const arrowStems: P[] = []
  for (const l of path.legs) {
    if (!l.dir || (c.van && (l.name === 'Leighton Road' || l.s === path.legs[6].s))) continue
    if (path.controls.some((k) => k.kind === 'give' && Math.abs(l.s - 22 - (k.s - 4)) < 4)) continue
    const p = path.at(l.s - 22, lane),
      h = 0.08
    if (inJunction(p) || inJunction(move(p, 2))) continue
    if (!arrowStems.some((q) => dist(p, q) < 0.1)) {
      surface(batch(p), p, h, 0.2, 2.8, 'f9f7ef')
      arrowStems.push(p)
    }
    surface(batch(p), move(p, 1.28, l.dir * 0.64), h, 1.4, 0.2, 'f9f7ef')
    for (const i of [-1, 1]) {
      const arrow = move(p, 1.28 + 0.28 * i, l.dir * 1.03)
      arrow.a += i * l.dir * 0.9
      surface(batch(p), arrow, h, 0.2, 0.93, 'f9f7ef')
    }
  }
  const point = ([x, z]: number[]) => ({ x, z })
  const segment = (p: P, q: P) => ({ ...p, a: Math.atan2(q.x - p.x, q.z - p.z) })
  const sideCrossings = path.street.sideCrossings.map((row) => {
    const [start, end] = row.map(point)
    const left = segment(start, end),
      right = { ...end, a: left.a },
      span = dist(start, end)
    return { left, right, span, center: move(left, span / 2) }
  })
  const cuts = [...path.uniqueCrossings, ...sideCrossings].flatMap((c) => [c.left, c.right])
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
  // Drape both sides of the mapped kerb over the same terrain grid.
  for (const [paved, triangles] of [geo.road, geo.pavement].entries()) {
    const vertex = (p: P) => xyz(p, paved ? ramp(p) : 0.005)
    const emit = (a: P, b: P, d: P) =>
      batch(a).quad(
        vertex(a),
        vertex(b),
        vertex(d),
        vertex(d),
        paved ? 'b4ac9d' : 'ffffff',
        paved ? 31 : 43,
      )
    for (const t of triangles) roadTriangle(point(t[0]), point(t[1]), point(t[2]), emit)
  }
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
          const grate = move(drain, 0, 0.34 * sign)
          surface(b, grate, 0.025, 0.39, 0.68, '343638')
          for (let m = -3; m <= 3; m++) surface(b, move(grate, m * 0.085), 0.029, 0.35, 0.025, '676963')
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
  // TD drawing line styles. Phase stays continuous across polyline vertices.
  for (const [code, coords] of path.street.marks) {
    const pts = (coords as number[][]).map(point)
    const yellow = code === 1040 || code === 1041 || code === 1043
    const strokes = lineStrokes(Number(code))
    let total = 0
    for (let i = 1; i < pts.length; i++) {
      const p = segment(pts[i - 1], pts[i]),
        len = dist(p, pts[i])
      for (const { on, period, width, offset } of strokes) {
        for (let start = -(total % period); start < len; start += period) {
          const a = Math.max(0, start),
            z = Math.min(len, start + on)
          if (z - a < 0.01) continue
          const mid = move(p, (a + z) / 2, offset)
          const boxGuide = c.van && mid.z > 1256 && mid.z < 1278 && mid.x > 144 && mid.x < 152
          surface(
            batch(mid),
            mid,
            boxGuide ? 0.093 : 0.038,
            width,
            z - a + 0.01,
            yellow ? 'f0c134' : 'efece0',
          )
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
  for (const [x, z] of geo.lamps) {
    const pos = { x, z },
      k = path.nearest(pos, undefined, undefined, true)
    const p = { x, z, a: k.seg.a },
      i = c.van && dist(pos, move(start, 11.2, 8.9)) < 0.5 ? -Math.sign(k.side) : Math.sign(k.side)
    if (inJunction(p) || cuts.some((c) => dist(p, c) < 1.2)) continue
    const b = batch(p),
      g = path.height(p)
    b.box(p, g, 0.175, 1.28, 0.175, '656e70')
    b.box(p, g + 1.2, 0.105, 6.5, 0.105, '969c9a')
    b.box(move(p, 0, -i * 0.94), g + 7.61, 1.97, 0.09, 0.1, '93999a')
    b.box(move(p, 0, -i * 2), g + 7.55, 0.91, 0.16, 0.4, '727c83')
    b.box(move(p, 0, -i * 2), g + 7.5, 0.78, 0.06, 0.32, 'edece1')
  }
  if (c.van) {
    caroline(path, batch)
    plant({ x: 146.4, z: 1348, a: 0.67 }, 17, true)
    plant({ x: 133, z: 1287, a: 0.18 }, 15, true)
  }
  for (const [x, z, height] of geo.trees)
    plant({ x, z, a: rand() * Math.PI }, Math.min(17, Math.max(5, height)), true)
  // Fill the background beyond the roadside inventories.
  for (const k of path.segs) {
    for (let j = 4; j < k.len; j += 11) {
      for (const i of [-1, 1]) {
        const p = move(k, j + rand() * 3, i * (10.4 + rand() * 10))
        if (rand() < 0.63 && !inJunction(p)) {
          const size = 9 + rand() * 8
          if (!(c.van && p.x > 153 && p.x < 211 && p.z > 1250 && p.z < 1348)) plant(p, size)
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
          return lit.mesh(scene, mat)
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
        for (let j = 0; j < 7; j++) {
          const z = move(center, sign * (span / 2 - 0.52), sign * (3.1 + j * 1.6))
          z.a += Math.PI / 2 + (j % 2 ? -0.31 : 0.31)
          surface(b, z, 0.062, 0.12, 1.69, 'faf8eb')
        }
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
        surface(b, move(k, -0.5, -left / 2), 0.052, left - 0.22, 0.2, 'ffffff')
        const a = (z: number, x: number) => xyz(move(k, z, lane + x), 0.07)
        b.quad(a(-6, -1.12), a(-6, 1.12), a(-2, 1.12), a(-2, -1.12), 'fffdf4', 48)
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
      const slip = k.line?.id === 980355,
        branch = k.line?.id === 980354
      const poles = slip
        ? [
            { x: 120.8, z: 1348.4, a: k.a },
            { x: 126.15, z: 1352.37, a: k.a },
          ]
        : branch
          ? [
              { x: 127.1, z: 1352.58, a: k.a },
              { x: 132.71, z: 1350.64, a: k.a },
            ]
          : [move(k, 1, -left - 0.39)]
      for (const p of poles) {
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
          return lamp.mesh(scene, mat)
        })
        lights.push({ s: k.signalKey ?? k.s, lamps })
      }
    }
  }
  // The ground also covers the space between the upper and lower roads.
  base.plane({ x: 100, z: 800, a: 0 }, -18, 4200, 4200, '7a887e')
  for (let x = -530; x < 890; x += 10)
    for (let z = c.van ? 300 : -235; z < (c.van ? 1730 : 1000); z += 10) {
      const b = batch({ x, z }),
        n = detailedCell({ x, z }) ? 10 : 1
      const vertex = (i: number, j: number): XYZ => {
        const u = x - 5 + (10 * i) / n,
          v = z - 5 + (10 * j) / n
        let h = path.height({ x: u, z: v })
        if (n > 1) {
          if ((i === 0 || i === n) && !detailedCell({ x: 2 * u - x, z })) {
            const below = path.height({ x: u, z: z - 5 })
            h = below + ((path.height({ x: u, z: z + 5 }) - below) * j) / n
          } else if ((j === 0 || j === n) && !detailedCell({ x, z: 2 * v - z })) {
            const left = path.height({ x: x - 5, z: v })
            h = left + ((path.height({ x: x + 5, z: v }) - left) * i) / n
          }
        }
        return [u, h - 0.8, v]
      }
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++)
          b.quad(vertex(i, j), vertex(i + 1, j), vertex(i + 1, j + 1), vertex(i, j + 1), 'ffffff', 44)
    }
  sunlight.bake()
  base.mesh(scene, mat)
  for (const [i, b] of lowDetail) detail.fallback.set(i, b.mesh(scene, mat))
  const staticMeshes = [...batches.values()].map((b) => b.mesh(scene, mat))
  if (!c.van) {
    // Scenery behind the centre fence, outside the traffic simulation.
    for (const [i, p] of [...centreVehicles, centreCone].entries()) {
      const a = actor(p === centreCone ? 'cone' : i === 0 ? 'van' : 'car', p)
      if (i === 1) a.style = 1
      const mesh = model(a).mesh(scene, mat)
      mesh.position.set(p.x, path.height(p) + (p === centreCone ? 0.13 : 0.096), p.z)
      mesh.rotation.y = p.a
      mesh.rotation.x = -Math.atan(path.grade(p, a.l * 0.64))
      mesh.rotation.z = Math.atan(path.grade({ ...p, a: p.a + Math.PI / 2 }, a.w))
      staticMeshes.push(mesh)
    }
  }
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
  const yardMesh = yard.mesh(scene, mat)
  const carMeshes = new Map<string, Mesh[]>()
  const ctxs = Object.values(screens).map((s) => s.getContext('2d')!)
  const live = study?.unity && unityWeb(scene, skyMesh, cams, study.unity, () => study.frame('Unity'))
  const babylon = !live || study?.split
  const detailLevel = new AdaptiveDetail(window.innerWidth < 640)
  let w = 0,
    h = 0,
    wasYard: boolean | undefined,
    views = 4
  // Test the complete body against every rendered view, even when only a
  // corner is visible. Pad the sphere for the next simulation/render interval.
  const sightLines = cams.map((camera) => Frustum.GetPlanes(camera.getTransformationMatrix()))
  const center = Vector3.Zero()
  function inView(a: Actor) {
    const height = a.kind === 'bus' ? 4.15 : 2.1
    center.set(a.x, path.height(a) + height / 2, a.z)
    const radius = Math.hypot(a.l, a.w, height) / 2 + 3
    return sightLines.some(
      (planes, i) => i < views && planes.every((p) => p.dotCoordinate(center) >= -radius),
    )
  }
  function draw(f: Frame, overhead = false, preview = false, settings: Config = c) {
    const front = screens.front,
      ratio = Math.max(0.8, front.clientWidth / Math.max(front.clientHeight, 1))
    const budget = detailLevel.sample(
      performance.now(),
      !preview && !overhead && !f.yard && !document.hidden,
      window.innerWidth < 640,
    )
    const cap =
      settings.resolutionCap && caps.includes(settings.resolutionCap)
        ? settings.resolutionCap
        : preview
          ? 1440
          : budget.width
    const count = overhead || preview ? 1 : 4
    if (count !== views) {
      scene.activeCameras = cams.slice(0, count)
      views = count
    }
    const target = Math.round(Math.min(cap, front.clientWidth * devicePixelRatio) / 3) * 3
    if (target < 1) return
    if (w !== target || Math.abs(w / h - ratio) > 0.015) {
      w = target
      h = Math.round(w / ratio / 4) * 4
      engine.setSize(w, h * 1.25, true)
      ctxs.forEach(({ canvas }, i) => {
        canvas.width = i ? w / 3 : w
        canvas.height = i ? h / 4 : h
      })
    }
    if (wasYard !== f.yard) {
      wasYard = f.yard
      yardMesh.setEnabled(f.yard)
      staticMeshes.forEach((m) => m.setEnabled(!f.yard))
    }
    for (const signal of pedestrianSignals) {
      const t = (f.time + signal.s * 0.068) % 29
      const walk = t >= 17.3 && t < 27
      signal.red.setEnabled(!f.yard && !walk)
      signal.green.setEnabled(!f.yard && walk && (t < 23.5 || Math.floor(t * 4) % 2 === 0))
    }
    for (const light of lights) {
      const ph = phase(light.s, f.time)
      light.lamps.forEach((l, i) =>
        l.setEnabled(
          !f.yard &&
            [ph === 'red' || ph === 'ready', ph === 'amber' || ph === 'ready', ph === 'green'][i],
        ),
      )
    }
    detail.update(f.p, f.yard, distanceBudget(settings.renderingDistance, budget))
    const pos = f.p,
      ground = (p: P) => (f.yard ? 0 : path.height(p))
    const grade = (p: Pose, span: number) => (f.yard ? 0 : path.grade(p, span))
    const crossGrade = (p: Pose, w: number) => grade({ ...p, a: p.a + Math.PI / 2 }, w)
    const used: Record<string, number> = {}
    for (const a of overhead ? [...f.actors, actor(c.van ? 'van' : 'car', pos)] : f.actors) {
      const human = a.kind === 'walker'
      const step =
        human && a.v > 0 ? Math.floor(((f.time * a.v) / 1.12 + (a.style ?? 0) * 0.19) * 16) % 16 : -1
      const key = human
        ? 'walker-' + a.style + '-' + step
        : a.kind === 'car' && a.style === 1
          ? 'silver-car'
          : a.kind === 'van' && a.style
            ? 'van-' + a.style
            : a.kind
      let list = carMeshes.get(key)
      if (!list) {
        list = []
        carMeshes.set(key, list)
      }
      const index = used[key] ?? 0
      used[key] = index + 1
      if (!list[index]) list.push(index ? list[0].clone(key) : model(a, step).mesh(scene, mat))
      const m = list[index]
      m.setEnabled(true)
      m.position.set(a.x, ground(a) + (a.lift ?? 0), a.z)
      m.rotation.y = a.a
      if (human) {
        const scale = [1, 0.925, 1.025, 0.95, 0.985, 0.94][a.style ?? 0]
        m.scaling.set(scale, scale, scale)
      } else {
        m.rotation.x = -Math.atan(grade(a, a.l * 0.64))
        m.rotation.z = Math.atan(crossGrade(a, a.w))
      }
    }
    for (const [type, arr] of carMeshes)
      for (let i = used[type] ?? 0; i < arr.length; i++) arr[i].setEnabled(false)
    // Rotate all sight lines with the chassis, including the reverse camera.
    const longitudinal = grade(pos, v.wheelbase),
      lateral = crossGrade(pos, v.width)
    cams.forEach((camera, i) => {
      const reverse = f.gear === 'R' && i === 3
      const point =
        i === 0
          ? move(pos, c.van ? 1.42 : 0.26, 0.34)
          : i === 3
            ? move(pos, -v.length / 2)
            : move(pos, 0.6, ((i === 1 ? -1 : 1) * v.width) / 2)
      const yaw = pos.a + (i === 0 ? f.look : Math.PI + (i === 1 ? 0.18 : i === 2 ? -0.18 : 0))
      const g = ground(point)
      const forward = Math.cos(yaw - pos.a),
        right = Math.sin(yaw - pos.a)
      const pitch = -Math.atan(longitudinal * forward + lateral * right)
      const roll = Math.atan(lateral * forward - longitudinal * right)
      camera.position.set(point.x, g + (reverse ? 1.35 : v.eye), point.z)
      camera.rotation.set(pitch + (reverse ? 0.37 : i ? 0.095 : 0.048), yaw, roll)
      camera.fov = i ? (reverse ? 0.98 : 0.53) : Math.max(0.82, Math.min(1.47, 1.5 / ratio))
      if (i === 0 && overhead) {
        const focus = preview ? move(pos, 10) : pos
        camera.position.set(focus.x, g + 27, focus.z)
        camera.rotation.set(Math.PI / 2, pos.a, 0)
        camera.fov = 1.25
      }
    })
    skyMesh.position.copyFrom(cams[0].position)
    const drawBabylon = babylon && (!live || live.ready())
    if (drawBabylon) scene.render()
    live?.push(w, h, views)
    for (let i = 0; i < views; i++) {
      // The Unity-only path skips scene.render(), which normally refreshes
      // these matrices before the traffic visibility check.
      if (!drawBabylon) {
        cams[i].getViewMatrix(true)
        cams[i].getProjectionMatrix(true)
      }
      Frustum.GetPlanesToRef(cams[i].getTransformationMatrix(), sightLines[i])
    }
    if (!drawBabylon) return
    ctxs.forEach((ctx, i) => {
      if (i >= views) return
      const a = ctx.canvas.width,
        b = ctx.canvas.height
      ctx.setTransform(i ? -1 : 1, 0, 0, 1, i ? a : 0, 0)
      ctx.drawImage(off, i ? (i - 1) * a : 0, i ? h : 0, a, b, 0, 0, a, b)
    })
    study?.frame('Babylon')
  }
  return {
    draw,
    presented: () => !live || live.ready(),
    inView,
    prepare: (f: Pick<Frame, 'p' | 'yard'>) => {
      detail.update(f.p, f.yard, distanceBudget(c.renderingDistance, detailLevel.budget))
      return detail.nearReady()
    },
    ready: sunlight.ready,
    rendered: () => detail.settled() && (mat.getEffect()?.isReady() ?? false),
    failed: () => sunlight.failed() || !!live?.failed(),
    dispose: () => {
      live?.dispose()
      scene.dispose()
      engine.dispose()
    },
  }
}
