import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Scene } from '@babylonjs/core/scene'
import { retainingWall } from './hills'
import index from './landmarks.json'
import type { P } from './world'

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
  texture?: Texture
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
    entry.texture?.dispose()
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
      const texture = new Texture(
        prefix + '.webp',
        scene,
        false,
        false,
        Texture.TRILINEAR_SAMPLINGMODE,
        null,
        fail,
      )
      texture.anisotropicFilteringLevel = 2
      entry.texture = texture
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
      material.setTexture('atlas', texture)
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

  let settled = true
  let last: P | undefined
  let previousLimit = -1
  function update(pos: P, yard: boolean) {
    const limit = yard ? 0 : window.innerWidth < 640 ? 4 : 7
    if (settled && last && limit === previousLimit && Math.hypot(pos.x - last.x, pos.z - last.z) < 2)
      return
    previousLimit = limit
    last = { x: pos.x, z: pos.z }
    // A small retention margin keeps the boundary stable while manoeuvring.
    const nearby = yard
      ? []
      : index
          .map(({ bounds: [x, z, X, Z] }, i) => ({
            i,
            d:
              Math.hypot(Math.max(x - pos.x, 0, pos.x - X), Math.max(z - pos.z, 0, pos.z - Z)) -
              (loaded.has(i) ? 10 : 0),
          }))
          .filter((p) => p.d < 142)
          .sort((a, b) => a.d - b.d)
          .slice(0, limit)
    settled = true
    for (const [i, e] of loaded) if (!nearby.some((p) => p.i === i)) release(i, e)
    for (const { i } of nearby)
      if (!loaded.has(i)) {
        const entry = { controller: new AbortController(), failed: false }
        loaded.set(i, entry)
        void load(i, entry)
      }
    for (const [i, m] of fallback) m.setEnabled(!yard && !loaded.get(i)?.mesh?.isEnabled())
    for (const [i, entry] of loaded) {
      const { mesh, material, texture } = entry
      if (entry.failed) continue
      if (mesh && material && texture?.isReady() && material.isReady(mesh)) {
        mesh.setEnabled(true)
        fallback.get(i)?.setEnabled(false)
      } else settled = false
    }
  }
  return { substitutes, fallback, update, settled: () => settled }
}
