// Offline Blender exports. Preserve the original survey origin and absolute
// elevations, including the raised church entrance and terraced school wings.
import { readFileSync } from 'node:fs'
import catalog from '../survey/architecture/catalog.json'
import pages from './landmarks.json'
import buildings from './buildings.json'
import type { Batch, XYZ } from './surveyBake'
import type { P } from './world'

export function landmarkModels(key: 'car' | 'van', batch: (p: P) => Batch) {
  const replaced = new Set<number>()
  for (const asset of catalog) {
    if (asset.route !== key) continue
    const page = asset.page === null ? undefined : pages[asset.page]
    for (const id of asset.replace) {
      if (!buildings[key][id] || (page && !page.replace[key].includes(id)) || replaced.has(id))
        throw new Error('Conflicting landmark footprint for ' + asset.name)
      replaced.add(id)
    }
    const data = readFileSync(new URL('../survey/architecture/' + asset.name + '.bin', import.meta.url))
    // Centimetre offsets in Blender east/north/up order, then four uint16
    // indices, RGB and a pane count (high bit for entrance doors).
    // Triangles repeat the last index.
    const count = data.readUInt32LE(0)
    const start = 4 + 6 * count
    if (!count || data.length <= start || (data.length - start) % 12)
      throw new Error('Invalid Blender export for ' + asset.name)
    const [x, y, z] = asset.page === null ? asset.origin : pages[asset.page].origin
    const points = Array.from({ length: count }, (_, i): XYZ => [
      x + data.readInt16LE(4 + 6 * i) / 100,
      y + data.readInt16LE(8 + 6 * i) / 100,
      z + data.readInt16LE(6 + 6 * i) / 100,
    ])
    // A whole building enters the existing Unity street batch together.
    const b = batch({ x, z })
    for (let offset = start; offset < data.length; offset += 12) {
      const vertex = (i: number) => points[data.readUInt16LE(offset + 2 * i)]
      const glazing = data[offset + 11]
      const panes = glazing & 127
      const tile = glazing & 128 ? 68 : panes ? 67 : 0
      const tint = data.toString('hex', offset + 8, offset + 11)
      b.quad(vertex(0), vertex(1), vertex(2), vertex(3), tint, tile, 1, panes, 1)
    }
  }
  return replaced
}
