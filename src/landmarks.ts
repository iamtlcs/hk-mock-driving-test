import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Scene } from '@babylonjs/core/scene'
import { retainingWall } from './hills'
import index from './landmarks.json'
import type { Pose } from './world'
import { landmarkRange, type DetailBudget } from './landmarkRange'

type Page = (typeof index)[number]
const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
varying vec3 facadeNormal;
attribute vec2 uv;
attribute vec4 color;
uniform mat4 worldViewProjection;
varying vec2 coords;
varying vec4 tile;
varying vec3 pos;
void main(){
  coords=uv;
  facadeNormal=normal;
  tile=color;
  pos=position;
  gl_Position=worldViewProjection*vec4(position,1.);
}`
const fragmentSource = `
precision highp float;
uniform vec3 cameraPosition;
uniform sampler2D atlas;
varying vec3 facadeNormal;
${retainingWall}
varying vec2 coords;
varying vec4 tile;
varying vec3 pos;
void main(){
  vec2 dx=dFdx(coords),dy=dFdy(coords);
  vec3 colour;
  if(tile.z>0.){
    vec2 unit=tile.w>.5?fract(coords):clamp(coords,0.,1.);
    vec2 uv=tile.xy+clamp(unit*tile.z,vec2(.001),vec2(tile.z-.001));
    vec4 texel=textureGrad(atlas,uv,dx*tile.z,dy*tile.z);
    if(texel.a<.45)discard;
    // Open3Dhk surfaces have baked lighting. Lift recessed façades slightly.
    colour=pow(texel.rgb,vec3(.86))*vec3(1.10,1.06,1.015);
  }else{
    // Retaining walls fill the height difference between survey surfaces.
    vec3 normal=normalize(cross(dFdx(pos),dFdy(pos)));
    colour=wallFinish(pos,normal)*.92;
  }
  vec3 ray=pos-cameraPosition;
  // Preserve the surveyed shop fronts and silhouettes. Add glazing above
  // the podiums where the survey texture blurs out individual window bays.
  if(pos.x>104. && pos.x<168. && pos.z>1374. && pos.z<1410. && pos.y>12.8){
    vec3 n=facadeNormal;
    if(abs(n.y)<.25){
      vec3 r=reflect(normalize(ray),n);
      vec2 uv=vec2(dot(pos.xz,vec2(n.z,-n.x)),pos.y)/vec2(1.56,2.05);
      float window=fract(sin(dot(floor(uv),vec2(13.16,78.23)))*2371.54);
      float skyline=.17+.1*sin(floor(15.*atan(r.x,r.z))*7.4);
      float reflection=smoothstep(skyline-.018,skyline+.018,r.y);
      vec3 glass=mix(vec3(.07,.14,.19)*(.8+.5*window),vec3(.26,.38,.49),reflection);
      vec2 edge=.5-abs(fract(uv)-.5);
      vec2 aa=max(fwidth(uv),vec2(.001));
      vec2 joint=smoothstep(vec2(.013)-aa*.55,vec2(.016)+aa*.55,edge);
      vec3 frame=mix(vec3(.39,.44,.49),glass,min(joint.x,joint.y));
      colour=mix(colour,frame,.81);
    }
  }
  float d=length(ray);
  vec3 sky=mix(vec3(.94,.95,.95),vec3(.34,.63,.87),smoothstep(-.12,.67,normalize(ray).y));
  gl_FragColor=vec4(mix(colour,sky,1.-exp(-.0032*d-.000005*d*d)),1.);
}`

function geometry(page: Page, buffer: ArrayBuffer) {
  const count = page.parts.reduce((n, p) => n + p[3], 0)
  if (buffer.byteLength !== count * 10) throw Error('Invalid building data')
  const raw = new Int16Array(buffer),
    u = new Uint16Array(buffer)
  const positions = new Float32Array(count * 3),
    uvs = new Float32Array(count * 2),
    colors = new Float32Array(count * 4)
  let i = 0
  for (const [x, y, size, n, wrap] of page.parts) {
    const end = i + n
    for (; i < end; i++) {
      for (let k = 0; k < 3; k++) positions[i * 3 + k] = page.origin[k] + raw[i * 5 + k] / 100
      for (let k = 0; k < 2; k++)
        uvs[i * 2 + k] = wrap ? raw[i * 5 + 3 + k] / 1024 : u[i * 5 + 3 + k] / 65535
      colors[i * 4] = x / 4
      colors[i * 4 + 1] = y / 4
      colors[i * 4 + 2] = size / 4
      colors[i * 4 + 3] = wrap
    }
  }
  const data = new VertexData()
  data.positions = positions
  data.uvs = uvs
  data.colors = colors
  data.indices = Uint32Array.from({ length: count }, (_, i) => i)
  // These meshes use independent triangle vertices, giving flat normals
  // even at a crease. Stable normals keep the reflection grid from swimming.
  data.normals = new Float32Array(positions.length)
  VertexData.ComputeNormals(positions, data.indices, data.normals)
  return data
}

type Resident = {
  mesh?: Mesh
  preview?: Texture
  full?: Texture
  wantFull: boolean
  fullFailed?: boolean
  previewFailed?: boolean
  material?: ShaderMaterial
  failed: boolean
  controller: AbortController
}
export function district(scene: Scene, van: boolean, concrete: Texture) {
  const substitutes = new Map<number, number>()
  const fallback = new Map<number, Mesh>()
  index.forEach((page, i) => {
    for (const n of page.replace[van ? 'van' : 'car']) substitutes.set(n, i)
  })
  const loaded = new Map<number, Resident>()
  const release = (i: number, entry: Resident) => {
    entry.controller.abort()
    entry.mesh?.dispose()
    entry.material?.dispose()
    entry.preview?.dispose()
    entry.full?.dispose()
    loaded.delete(i)
  }
  scene.onDisposeObservable.add(() => {
    for (const e of loaded.values()) e.controller.abort()
  })
  async function load(i: number, entry: Resident) {
    const { signal } = entry.controller
    const page = index[i],
      prefix = '/landmarks/' + page.id
    const fail = () => {
      entry.failed = true
    }
    try {
      entry.preview = new Texture(
        '/landmarks/preview/' + page.id + '.webp',
        scene,
        false,
        false,
        Texture.TRILINEAR_SAMPLINGMODE,
        null,
        () => {
          entry.previewFailed = true
        },
      )
      const response = await fetch(prefix + '.bin', { signal })
      if (!response.ok) throw Error('Building mesh unavailable')
      const data = await response.arrayBuffer()
      if (signal.aborted) return
      const material = new ShaderMaterial(
        'open3dhk',
        scene,
        { vertexSource, fragmentSource },
        {
          attributes: ['position', 'uv', 'color', 'normal'],
          uniforms: ['worldViewProjection', 'cameraPosition'],
          samplers: ['atlas', 'concrete'],
        },
      )
      material.backFaceCulling = false
      material.setTexture('atlas', entry.preview)
      material.setTexture('concrete', concrete)
      entry.material = material
      const mesh = new Mesh(page.id, scene)
      entry.mesh = mesh
      mesh.setEnabled(false)
      geometry(page, data).applyToMesh(mesh)
      mesh.material = material
    } catch {
      fail()
    }
  }

  let nearReady = true
  let last: Pose | undefined
  let previousBudget: DetailBudget | undefined
  let pending = false
  function update(pos: Pose, yard: boolean, budget: DetailBudget) {
    if (yard) {
      if (last) {
        for (const [i, e] of loaded) release(i, e)
        last = undefined
      }
      for (const m of fallback.values()) if (m.isEnabled()) m.setEnabled(false)
      nearReady = true
      pending = false
      return
    }
    if (
      !last ||
      budget !== previousBudget ||
      Math.hypot(pos.x - last.x, pos.z - last.z) >= 2 ||
      Math.abs(pos.a - last.a) > 0.22
    ) {
      previousBudget = budget
      last = { ...pos }
      const selected = landmarkRange(
        pos,
        budget,
        (i) => loaded.has(i),
        (i) => !!loaded.get(i)?.full,
      )
      for (const [i, e] of loaded) if (!selected.some((p) => p.i === i)) release(i, e)
      for (const { i, full } of selected) {
        let entry = loaded.get(i)
        if (!entry) {
          entry = { controller: new AbortController(), failed: false, wantFull: full }
          loaded.set(i, entry)
          void load(i, entry)
        }
        entry.wantFull = full
        if (full && !entry.full) {
          const e = entry
          e.fullFailed = false
          e.full = new Texture(
            '/landmarks/' + index[i].id + '.webp',
            scene,
            false,
            false,
            Texture.TRILINEAR_SAMPLINGMODE,
            null,
            () => {
              e.fullFailed = true
            },
          )
          e.full.anisotropicFilteringLevel = 2
        }
      }
      pending = true
    }
    if (!pending) return
    pending = false
    nearReady = true
    for (const entry of loaded.values()) {
      const { mesh, material, preview } = entry
      // Keep displaying the sharp page until its lighter replacement is usable.
      if (!entry.wantFull && entry.full && (preview?.isReady() || entry.previewFailed)) {
        if (preview?.isReady()) material?.setTexture('atlas', preview)
        else mesh?.setEnabled(false)
        entry.full.dispose()
        entry.full = undefined
      }
      const full = entry.full
      if (entry.failed) continue
      const texture = full?.isReady() ? full : preview
      const waitingFull = full && !entry.fullFailed && texture !== full
      if (waitingFull || (!entry.wantFull && full)) pending = true
      if (mesh && material && texture?.isReady()) {
        mesh.metadata = {driveAtlas: texture.url}
        material.setTexture('atlas', texture)
        if (material.isReady(mesh)) {
          mesh.setEnabled(true)
          continue
        }
      }
      if (entry.previewFailed && !waitingFull && texture === preview) continue
      pending = true
      if (entry.wantFull) nearReady = false
    }
    for (const [i, m] of fallback) m.setEnabled(!loaded.get(i)?.mesh?.isEnabled())
  }
  return { substitutes, fallback, update, settled: () => !pending, nearReady: () => nearReady }
}
