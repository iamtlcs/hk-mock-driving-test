import { type Mesh, type Geometry } from './geometry'
import index from './landmarks.json'
import type { Pose } from './world'
import { landmarkRange, type DetailBudget } from './landmarkRange'

const landmarksRoot = (import.meta.env?.BASE_URL ?? '/') + 'landmarks/'
type Page = (typeof index)[number]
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
  return {
    position: positions,
    uv: uvs,
    color: colors,
    indices: Uint32Array.from({ length: count }, (_, i) => i),
  }
}

function image(url: string) {
  const img = new Image()
  img.src = url
  return img
}
// Unity uploads an atlas once per resolution. A partial image may already
// have dimensions but drawImage would leave that entire upload transparent.
export function readyAtlas<T extends Pick<HTMLImageElement, 'complete' | 'naturalWidth'>>(
  preview: T,
  full?: T,
) {
  if (full?.complete && full.naturalWidth) return full
  if (preview.complete && preview.naturalWidth) return preview
}
type Resident = {
  mesh?: Mesh
  preview: HTMLImageElement
  full?: HTMLImageElement
  wantFull: boolean
  failed: boolean
  controller: AbortController
}
export function district(scene: Geometry, van: boolean) {
  const substitutes = new Map<number, number>()
  const fallback = new Map<number, Mesh>()
  index.forEach((page, i) => {
    for (const n of page.replace[van ? 'van' : 'car']) substitutes.set(n, i)
  })
  const loaded = new Map<number, Resident>()
  const release = (i: number, entry: Resident) => {
    entry.controller.abort()
    if (entry.mesh) scene.parts.delete(entry.mesh.id)
    loaded.delete(i)
  }
  function dispose() {
    for (const [i, e] of loaded) release(i, e)
  }
  async function load(i: number, entry: Resident) {
    const page = index[i],
      signal = entry.controller.signal
    try {
      const response = await fetch(landmarksRoot + page.id + '.bin', { signal })
      if (!response.ok) throw Error(page.id)
      const data = await response.arrayBuffer()
      if (signal.aborted) return
      entry.mesh = scene.add(geometry(page, data), page.bounds)
      entry.mesh.enabled = false
    } catch {
      entry.failed = true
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
      for (const m of fallback.values()) m.enabled = false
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
          entry = {
            controller: new AbortController(),
            preview: image(landmarksRoot + 'preview/' + index[i].id + '.webp'),
            failed: false,
            wantFull: full,
          }
          loaded.set(i, entry)
          void load(i, entry)
        }
        entry.wantFull = full
        if (full && !entry.full) entry.full = image(landmarksRoot + index[i].id + '.webp')
      }
      pending = true
    }
    if (!pending) return
    nearReady = true
    pending = false
    for (const entry of loaded.values()) {
      if (entry.failed) continue
      const { mesh, preview, full } = entry
      if (!entry.wantFull && readyAtlas(preview)) entry.full = undefined
      const texture = readyAtlas(preview, entry.full)
      if (mesh && texture) {
        mesh.atlas = texture
        mesh.enabled = true
      }
      if (!mesh || !preview.complete || (full && !full.complete)) {
        pending = true
        if (entry.wantFull && !mesh?.enabled) nearReady = false
      }
    }
    for (const [i, m] of fallback) m.enabled = !loaded.get(i)?.mesh?.enabled
  }
  return { substitutes, fallback, update, dispose, settled: () => !pending, nearReady: () => nearReady }
}
