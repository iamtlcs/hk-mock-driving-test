import { NativePhysics, type NativeTick } from './nativePhysics'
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
  loadRoute: (signal: AbortSignal) => Promise<{ survey: Uint8Array; atlas: HTMLCanvasElement }>,
  screens: Cameras,
  onFrame: () => void,
) {
  const canvas = document.createElement('canvas')
  canvas.id = 'hodgson-web-' + Math.random().toString(36).slice(2)
  canvas.style.cssText = 'position:fixed;top:0;left:-5000px;pointer-events:none'
  document.body.append(canvas)
  // LiveRoute writes one forward view, then left, right and rear across the bottom.
  const contexts = [screens.front, screens.left, screens.right, screens.back].map((s) =>
    s.getContext('2d')!,
  )
  const scratch = document.createElement('canvas')
  const ctx = scratch.getContext('2d', { willReadFrequently: true })!
  const request = new AbortController()
  let atlas: HTMLCanvasElement
  let physics: NativePhysics | undefined
  let player: Player | undefined,
    pending = false,
    disposed = false,
    views = 4,
    error = false,
    ready = false
  let width = 0,
    height = 0
  let driver: number[] = []
  const bridge = {
    survey: null as Uint8Array | null,
    get presented() {
      return ready
    },
    set physics(step: NativeTick) {
      physics = new NativePhysics(step)
    },
    image() {
      const img = atlas
      const size = img.width
      scratch.width = scratch.height = size
      ctx.setTransform(1, 0, 0, -1, 0, size)
      ctx.drawImage(img, 0, 0)
      const pixels = ctx.getImageData(0, 0, size, size).data
      // Unity uploads the labels once. Release both 2048-square backing stores.
      scratch.width = img.width = 0
      return pixels
    },
    read(data: Float32Array) {
      if (!pending || disposed) return -1
      pending = false
      // Frame layout is shared with DriverRig.Draw and LiveRoute.Update.
      const actors = (driver.length - 23) / 9
      if (driver.length + 1 > data.length || actors < 0 || !Number.isInteger(actors)) {
        error = true
        return -1
      }
      data[0] = views
      data.set(driver, 1)
      return actors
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
        // Unity cameras face the scene directly. Reflect their rear-facing
        // feeds once here, including the parking camera. CSS only sizes them.
        c.setTransform(i ? -1 : 1, 0, 0, 1, i ? w : 0, 0)
        c.drawImage(canvas, i ? (i - 1) * w : 0, i ? height : 0, w, h, 0, 0, w, h)
      })
      ready = true
      onFrame()
    },
  }
  Object.assign(canvas, { hodgson: bridge })
  Promise.all([loader(), loadRoute(request.signal)])
    .then(async ([, route]) => {
      await retiring
      if (disposed) return
      bridge.survey = route.survey
      atlas = route.atlas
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
      if (disposed) return
      console.error(e)
      error = true
    })
  return {
    push(w: number, h: number, count: number, header: number[]) {
      driver = header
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
      request.abort()
      if (player) retiring = player.Quit().finally(() => canvas.remove())
      else canvas.remove()
    },
  }
}
