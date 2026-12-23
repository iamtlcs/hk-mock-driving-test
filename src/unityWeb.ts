import { NativePhysics, type NativeTick } from './nativePhysics'
import type { Geometry, Triple, Buffers } from './geometry'
import type { Cameras } from './scene'

type Player = { Quit(): Promise<void> }
declare const createUnityInstance: (canvas: HTMLCanvasElement, options: object) => Promise<Player>
const root = import.meta.env.BASE_URL + 'unity/Web'
let retiring = Promise.resolve()
let loading: Promise<void> | undefined
function loader() {
  return (loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = root + '.loader.js'
    script.onload = () => resolve()
    script.onerror = () => reject(Error('Unity Web build missing'))
    document.head.append(script)
  }))
}

export function unityWeb(
  scene: Geometry,
  atlas: HTMLCanvasElement,
  cams: { position: Triple; rotation: Triple; fov: number }[],
  screens: Cameras,
  onFrame: () => void,
) {
  const canvas = document.createElement('canvas')
  canvas.id = 'hodgson-web-' + Math.random().toString(36).slice(2)
  canvas.style.cssText = 'position:fixed;top:0;left:-5000px;pointer-events:none'
  document.body.append(canvas)
  const contexts = Object.values(screens).map((s) => s.getContext('2d')!)
  const scratch = document.createElement('canvas')
  const ctx = scratch.getContext('2d', { willReadFrequently: true })!
  const meshes = new Map<number, Buffers>()
  let physics: NativePhysics | undefined
  let player: Player | undefined,
    pending = false,
    disposed = false,
    views = 4,
    error = false,
    ready = false
  let width = 0,
    height = 0
  const bridge = {
    meshes,
    set physics(step: NativeTick) {
      physics = new NativePhysics(step)
    },
    image(id: number) {
      const img = id ? scene.parts.get(id)!.atlas! : atlas
      const size = img.width
      scratch.width = scratch.height = size
      ctx.setTransform(1, 0, 0, -1, 0, size)
      ctx.drawImage(img, 0, 0)
      return ctx.getImageData(0, 0, size, size).data
    },
    read(data: Float32Array) {
      if (!pending || disposed) return -1
      pending = false
      let at = 0
      data[at++] = views
      for (const cam of cams) {
        cam.position.toArray(data, at)
        cam.rotation.toArray(data, at + 3)
        at += 6
        data[at++] = cam.fov
      }
      meshes.clear()
      const eye = cams[0].position
      for (const m of scene.parts.values()) {
        if (!m.enabled || !m.buffers.indices.length) continue
        const [x, z, X, Z] = m.bounds
        const dx = m.position.x - eye.x,
          dz = m.position.z - eye.z
        const r = m.range
        if (x + dx > r || X + dx < -r || z + dz > r || Z + dz < -r) continue
        const id = m.id
        const size = m.atlas?.naturalWidth ?? 0
        if (at + 14 > data.length) {
          error = true
          return -1
        }
        meshes.set(id, m.buffers)
        data[at++] = id
        data[at++] = m.buffers.position.length / 3
        data[at++] = m.buffers.indices.length
        data[at++] = size
        data[at++] = size
        m.position.toArray(data, at)
        m.rotation.toArray(data, at + 3)
        m.scaling.toArray(data, at + 6)
        at += 9
      }
      return meshes.size
    },
    present() {
      if (disposed) return
      contexts.forEach((c, i) => {
        if (i >= views) return
        const w = i ? width / 3 : width,
          h = i ? height / 4 : height
        if (c.canvas.width !== w || c.canvas.height !== h) {
          c.canvas.width = w
          c.canvas.height = h
        }
        c.setTransform(i ? -1 : 1, 0, 0, 1, i ? w : 0, 0)
        c.drawImage(canvas, i ? (i - 1) * w : 0, i ? height : 0, w, h, 0, 0, w, h)
      })
      ready = true
      onFrame()
    },
  }
  Object.assign(canvas, { hodgson: bridge })
  loader()
    .then(async () => {
      await retiring
      if (disposed) return
      player = await createUnityInstance(canvas, {
        dataUrl: root + '.data',
        frameworkUrl: root + '.framework.js',
        codeUrl: root + '.wasm',
        companyName: 'Hodgson',
        productName: 'Route',
        productVersion: '1',
        matchWebGLToCanvasSize: false,
        devicePixelRatio: 1,
      })
      if (disposed) await player.Quit()
    })
    .catch((e) => {
      console.error(e)
      error = true
    })
  return {
    push(w: number, h: number, count: number) {
      if (width !== w || height !== h) {
        canvas.width = width = w
        height = h
        canvas.height = h * 1.25
      }
      views = count
      pending = true
    },
    physics: () => physics,
    ready: () => ready,
    failed: () => error,
    dispose() {
      disposed = true
      if (player) retiring = player.Quit().finally(() => canvas.remove())
      else canvas.remove()
    },
  }
}
