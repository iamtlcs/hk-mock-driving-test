import { NativePhysics, type NativeTick } from './nativePhysics'
import type { Cameras } from './scene'

type Player = { Quit(): Promise<void> }
declare const createUnityInstance: (canvas: HTMLCanvasElement, options: object) => Promise<Player>
const root = import.meta.env.BASE_URL + 'unity/Web'
let retiring = Promise.resolve()
let loading: Promise<void> | undefined
// Unity fetches all three files again for each new player. Keep a single
// build in this tab so a local replay or graphics retry can run offline.
const runtime = new Map<string, Promise<string>>()
function runtimeUrl(suffix: string) {
  const cached = runtime.get(suffix)
  if (cached) return cached
  const url = fetch(root + suffix, { mode: 'same-origin' })
    .then(async (response) => {
      if (!response.ok) throw Error('Missing Unity file ' + suffix)
      const file = await response.blob()
      if (!file.size || file.type.startsWith('text/html')) throw Error('Invalid Unity file ' + suffix)
      return URL.createObjectURL(file)
    })
    .catch((e) => {
      runtime.delete(suffix)
      throw e
    })
  runtime.set(suffix, url)
  return url
}
function loader() {
  return (loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = root + '.loader.js'
    script.onload = () => resolve()
    script.onerror = () => {
      script.remove()
      loading = undefined
      reject(Error('Unity Web build missing'))
    }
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
  // The three mirrors are rendered directly onto Unity meshes. Only the
  // optional reversing aid has its own tile below the main view.
  const contexts = [screens.front, screens.parking].map((s) => s?.getContext('2d'))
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
  // Restoring the WebGL context does not restore Unity's render targets.
  // Discard this instance and let the user reload the scene at the same pose.
  canvas.addEventListener(
    'webglcontextlost',
    (event) => {
      event.preventDefault()
      error = true
      pending = false
    },
    { signal: request.signal },
  )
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
      const actors = (driver.length - 24) / 9
      if (driver.length + 1 > data.length || actors < 0 || !Number.isInteger(actors)) {
        error = true
        return -1
      }
      data[0] = views
      data.set(driver, 1)
      return actors
    },
    present() {
      if (disposed || error) return
      contexts.forEach((c, i) => {
        if (!c || (i && views !== 5)) return
        const w = i ? width / 3 : width,
          h = i ? height / 4 : height
        if (c.canvas.width !== w || c.canvas.height !== h) {
          c.canvas.width = w
          c.canvas.height = h
        }
        // The bumper camera is the only rearward view copied by the browser.
        c.setTransform(i ? -1 : 1, 0, 0, 1, i ? w : 0, 0)
        c.drawImage(canvas, 0, i ? height : 0, w, h, 0, 0, w, h)
      })
      ready = true
      onFrame()
    },
  }
  Object.assign(canvas, { hodgson: bridge })
  Promise.all([
    loader(),
    loadRoute(request.signal),
    runtimeUrl('.data'),
    runtimeUrl('.framework.js'),
    runtimeUrl('.wasm'),
  ])
    .then(async ([, route, dataUrl, frameworkUrl, codeUrl]) => {
      await retiring
      if (disposed) return
      bridge.survey = route.survey
      atlas = route.atlas
      player = await createUnityInstance(canvas, {
        dataUrl,
        frameworkUrl,
        codeUrl,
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
      if (player)
        retiring = player
          .Quit()
          .catch(console.error)
          .finally(() => canvas.remove())
      else canvas.remove()
    },
  }
}
