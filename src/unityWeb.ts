import type { Scene } from '@babylonjs/core/scene'
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import type { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import type { Cameras } from './scene'

type Player = { Quit(): Promise<void> }
declare const createUnityInstance: (canvas: HTMLCanvasElement, options: object) => Promise<Player>
const root = '/unity-demo/Build/Web/Build/Web'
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

// Only the renderer changes. Session, NPC visibility, road geometry, camera
// poses and mirror crops all come from the same simulation frame.
export function unityWeb(
  scene: Scene,
  sky: AbstractMesh,
  cams: FreeCamera[],
  screens: Cameras,
  onFrame: () => void,
) {
  const canvas = document.createElement('canvas')
  canvas.id = 'drivehk-web-' + Math.random().toString(36).slice(2)
  canvas.style.cssText = 'position:fixed;top:0;left:-5000px;pointer-events:none'
  document.body.append(canvas)
  const contexts = Object.values(screens).map((s) => s.getContext('2d')!)
  const scratch = document.createElement('canvas')
  const ctx = scratch.getContext('2d', { willReadFrequently: true })!
  const meshes = new Map<number, AbstractMesh>()
  const images = new Map<number, { url: string; image: HTMLImageElement; previous?: HTMLImageElement }>()
  let player: Player | undefined,
    pending = false,
    disposed = false,
    views = 4,
    error = false,
    ready = false
  let width = 0,
    height = 0
  const source = (id: number) => {
    const entry = images.get(id)!
    return entry.image.naturalWidth ? entry.image : entry.previous
  }
  const bridge = {
    meshes,
    image(id: number) {
      const img = id
        ? source(id)!
        : ((scene.getTextureByName('street') as DynamicTexture).getContext().canvas as HTMLCanvasElement)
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
      for (const m of scene.meshes) {
        if (m === sky || !m.isEnabled() || !m.getTotalVertices() || !m.getTotalIndices()) continue
        // Cull whole cells outside the far clip distance before transferring buffers.
        m.computeWorldMatrix()
        const box = m.getBoundingInfo().boundingBox
        if (
          box.minimumWorld.x > eye.x + 495 ||
          box.maximumWorld.x < eye.x - 495 ||
          box.minimumWorld.z > eye.z + 495 ||
          box.maximumWorld.z < eye.z - 495
        )
          continue
        const id = m.uniqueId
        let size = 0,
          revision = 0
        if (m.material?.name === 'open3dhk') {
          const url = m.metadata?.driveAtlas as string
          if (!url) continue
          const old = images.get(id)
          if (old?.url !== url) {
            const image = new Image()
            image.src = url
            images.set(id, { url, image, previous: old && source(id) })
          }
          const img = source(id)
          if (!img) continue
          size = img.naturalWidth
          revision = size
          if (img === images.get(id)!.image) images.get(id)!.previous = undefined
        }
        if (at + 14 > data.length) {
          error = true
          return -1
        }
        meshes.set(id, m)
        data[at++] = id
        data[at++] = m.getTotalVertices()
        data[at++] = m.getTotalIndices()
        data[at++] = size
        data[at++] = revision
        m.position.toArray(data, at)
        m.rotation.toArray(data, at + 3)
        m.scaling.toArray(data, at + 6)
        at += 9
      }
      for (const id of images.keys())
        if (!meshes.has(id) && !scene.meshes.some((m) => m.uniqueId === id)) images.delete(id)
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
  Object.assign(canvas, { driveHK: bridge })
  loader()
    .then(async () => {
      if (disposed) return
      player = await createUnityInstance(canvas, {
        dataUrl: root + '.data',
        frameworkUrl: root + '.framework.js',
        codeUrl: root + '.wasm',
        companyName: 'DriveHK',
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
    ready: () => ready,
    failed: () => error,
    dispose() {
      disposed = true
      canvas.remove()
      void player?.Quit()
    },
  }
}
