// Optional offline measurement from the last archived survey. No image or
// texture is needed to build or run the game. Run from a full checkout.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import pages from '../src/landmarks.json'
import buildings from '../src/buildings.json'
import { routes } from '../src/world'

type Face = [wall: string, shade: string, columns: number, floor: number, treatment: number]
// Reproject the UV triangles back onto a vertical wall grid, at four
// samples/metre. A row/column profile retains the spacing of repeated
// windows without keeping the imagery. Ignore unobserved sample cells.
class Wall {
  readonly street = new Map<number, number>()
  readonly pixels = new Map<number, number>()
  constructor(readonly width: number) {}
  measure(): Face | undefined {
    if (this.pixels.size < 96) return
    const columns = new Map<number, number[]>(),
      rows = new Map<number, number[]>()
    const samples = [...this.pixels.values()].sort((a, b) => light(a) - light(b))
    function light(c: number) {
      return ((c >> 16) + ((c >> 8) & 255) * 2 + (c & 255)) / 4
    }
    for (const [key, rgb] of this.pixels) {
      const x = key % 2048,
        y = Math.floor(key / 2048)
      const l = light(rgb)
      if (!columns.has(x)) columns.set(x, [])
      if (!rows.has(y)) rows.set(y, [])
      columns.get(x)!.push(l)
      rows.get(y)!.push(l)
    }
    function cycle(grid: Map<number, number[]>, lo: number, hi: number) {
      const means = new Map<number, number>()
      for (const [k, v] of grid) if (v.length >= 4) means.set(k, v.reduce((a, b) => a + b) / v.length)
      let period = 0,
        best = 0.17
      for (let lag = lo; lag <= hi; lag++) {
        let pairs = 0,
          match = 0,
          opposite = 0
        for (const [k, l] of means) {
          const next = means.get(k + lag),
            half = means.get(k + Math.floor(lag / 2))
          if (next === undefined || half === undefined) continue
          pairs++
          match += Math.abs(next - l)
          opposite += Math.abs(half - l)
        }
        const score = (opposite - match) / (opposite + pairs * 5)
        if (pairs >= lag && score > best) {
          best = score
          period = lag / 4
        }
      }
      return period
    }
    const width = cycle(columns, 6, 17),
      floor = cycle(rows, 11, 16)
    function palette(lo: number, hi: number, neutral: number[]) {
      const subset = samples.slice(Math.floor(lo * samples.length), Math.floor(hi * samples.length))
      return neutral
        .map((n, i) => {
          const mean = subset.reduce((v, c) => v + ((c >> (16 - i * 8)) & 255), 0) / subset.length
          return Math.round(0.68 * mean + 0.32 * n)
            .toString(16)
            .padStart(2, '0')
        })
        .join('')
    }
    const wall = palette(0.7, 0.94, [230, 221, 209]),
      shade = palette(0.08, 0.29, [40, 65, 80])
    const contrast =
      light(samples[Math.floor(samples.length * 0.85)]) -
      light(samples[Math.floor(samples.length * 0.15)])
    // Interpret repetitive dark ribbons as balconies, interrupted high
    // contrast windows as older casements with compressor shelves.
    const treatment = contrast < 21 ? 1 : floor && !width ? 2 : contrast > 62 ? 3 : 4
    return [wall, shade, width ? Math.max(1, Math.round(this.width / width)) : 0, floor, treatment]
  }
}

// Street-level samples are relative to the pavement at each column.
// Keep two tints and an opening pattern, never a crop of the source image.
type Podium = [trim: string, base: string, bays: number, openings: number, vivid: boolean]
function podium(wall: Wall): Podium | undefined {
  const bays = Math.min(16, Math.max(1, Math.round(wall.width / 2.9)))
  const panels = Array.from({ length: bays }, () => [] as number[])
  const fascia: number[] = [],
    base: number[] = []
  const light = (c: number) => ((c >> 16) + ((c >> 8) & 255) * 2 + (c & 255)) / 4
  for (const [key, c] of wall.street) {
    const h = Math.floor(key / 2048)
    if (h >= 10) fascia.push(c)
    else {
      base.push(c)
      panels[Math.min(bays - 1, Math.floor(((key % 2048) * bays) / (wall.width * 4)))].push(light(c))
    }
  }
  if (base.length < 18 * bays || fascia.length < 9 * bays) return
  // Some side walls have a uniform placeholder instead of photographed detail.
  const values = base.concat(fascia).map(light)
  if (Math.max(...values) - Math.min(...values) < 14) return
  const saturated = fascia.filter((c) => {
    const r = c >> 16,
      g = (c >> 8) & 255,
      b = c & 255
    // Exclude foliage, sky and the flat grey atlas background.
    return Math.max(r, g, b) > 95 && Math.max(r, g, b) - Math.min(r, g, b) > 48 && !(g > r && g > b + 18)
  })
  const vivid = saturated.length >= Math.max(9, fascia.length * 0.15)
  const mean = (a: number[]) => a.reduce((sum, v) => sum + v, 0) / a.length
  const tint = (a: number[]) =>
    [16, 8, 0]
      .map((shift) =>
        Math.round(mean(a.map((c) => (c >> shift) & 255)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  const mid = mean(base.map(light))
  let openings = 0
  panels.forEach((panel, i) => {
    if (panel.length < 10) return
    const l = mean(panel)
    // Dark bays and high local contrast suggest recessed glazing.
    const contrast = mean(panel.map((v) => Math.abs(v - l)))
    if (l < mid - 13 || (l < 112 && contrast > 12) || contrast > 33) openings |= 1 << i
  })
  return [tint(vivid ? saturated : fascia), tint(base), bays, openings, vivid]
}

const podiums: Record<string, Record<number, Record<number, Podium>>> = { car: {}, van: {} }

const output: Record<string, Record<number, [string, number, number, Record<number, Face>]>> = {
  car: {},
  van: {},
}
const size = 512
for (const page of pages) {
  const webp = execFileSync('git', ['show', '9726dc8:public/landmarks/' + page.id + '.webp'], {
    maxBuffer: 8e6,
  })
  const full = await sharp(webp).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const pixels = await sharp(webp).resize(size, size).removeAlpha().raw().toBuffer()
  const mesh = readFileSync('survey/landmarks/' + page.id + '.bin')
  for (const key of ['car', 'van'] as const) {
    const path = routes[key === 'car' ? 0 : 1]
    const sites = page.replace[key].map((index) => ({
      index,
      ring: buildings[key][index][1] as number[][],
      faces: new Map<number, Wall>(),
      upper: [0, 0, 0],
      weight: 0,
      accent: [0, 0, 0],
      area: 0,
    }))
    let pos = 0
    for (const [u, v, scale, count, repeat] of page.parts) {
      // The final untextured group is an underground skirt.
      if (!scale) break
      for (let vertex = 0; vertex < count; vertex += 3, pos += 30) {
        const point = (start: number) =>
          page.origin.map((n, i) => n + mesh.readInt16LE(start + i * 2) * 0.01)
        const a = point(pos),
          b = point(pos + 10),
          c = point(pos + 20)
        const ab = b.map((n, i) => n - a[i]),
          ac = c.map((n, i) => n - a[i])
        // Project the triangle onto the vertical plane. Skip roofs, steps and yards.
        const area = Math.hypot(ab[1] * ac[2] - ab[2] * ac[1], ab[0] * ac[1] - ab[1] * ac[0]) * 0.5
        if (area < 0.04) continue
        const [x, y, z] = a.map((n, i) => (n + b[i] + c[i]) / 3)
        let edge = 0,
          nearest: (typeof sites)[number] | undefined,
          distance = 3
        for (const site of sites) {
          const { ring } = site
          for (let i = 1; i < ring.length; i++) {
            const [ox, oz] = ring[i - 1],
              dx = ring[i][0] - ox,
              dz = ring[i][1] - oz
            const t = Math.max(0, Math.min(1, ((x - ox) * dx + (z - oz) * dz) / (dx * dx + dz * dz)))
            const d = Math.hypot(x - ox - dx * t, z - oz - dz * t)
            if (d < distance) {
              distance = d
              edge = i
              nearest = site
            }
          }
        }
        if (!nearest) continue
        const height = y - path.height({ x, z })
        if (area > 0.12) {
          const [ox, oz] = nearest.ring[edge - 1],
            dx = nearest.ring[edge][0] - ox,
            dz = nearest.ring[edge][1] - oz
          const span = Math.hypot(dx, dz)
          if (span > 2.4 && span < 450 && distance < 1.9) {
            const [ax, bx, cx] = [a, b, c].map(
              ([px, , pz]) => (4 * ((px - ox) * dx + (pz - oz) * dz)) / span,
            )
            const [ay, by, cy] = [a, b, c].map((p) => p[1] * 4)
            const det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
            if (Math.abs(det) > 1) {
              if (!nearest.faces.has(edge)) nearest.faces.set(edge, new Wall(span))
              const wall = nearest.faces.get(edge)!
              const read = (k: number) =>
                repeat ? mesh.readInt16LE(pos + k) / 1024 : mesh.readUInt16LE(pos + k) / 65535
              const U = [read(6), read(16), read(26)],
                V = [read(8), read(18), read(28)]
              const start = Math.max(0, Math.ceil(Math.min(ax, bx, cx))),
                end = Math.min(span * 4, Math.max(ax, bx, cx))
              const upperBase = Math.ceil((y - height + 4) * 4)
              const low = path.height({ x: ox, z: oz }),
                slope = (path.height({ x: ox + dx, z: oz + dz }) - low) / span
              const base = Math.ceil(Math.min(ay, by, cy)),
                top = Math.max(ay, by, cy)
              for (let j = base; j <= top; j++)
                for (let i = start; i <= end; i++) {
                  const t = ((i - ax) * (cy - ay) - (j - ay) * (cx - ax)) / det,
                    w = ((j - ay) * (bx - ax) - (i - ax) * (by - ay)) / det
                  if (t < 0 || w < 0 || t + w > 1) continue
                  const sample = (q: number[], offset: number, resolution: number) => {
                    const f = q[0] * (1 - t - w) + q[1] * t + q[2] * w
                    return Math.floor(
                      ((offset +
                        Math.min(0.99999, repeat ? f - Math.floor(f) : Math.max(0, f)) * scale) *
                        resolution) /
                        4,
                    )
                  }
                  const h = j - Math.round(4 * low + i * slope)
                  if (h >= 2 && h <= 15) {
                    const n = full.info.width
                    const rgb = full.data.readUIntBE(3 * (sample(U, u, n) + n * sample(V, v, n)), 3)
                    if (rgb !== 0x404040 && rgb !== 0x3f3f3f) wall.street.set(i + h * 2048, rgb)
                  }
                  if (height > 3 && j >= upperBase) {
                    const offset = 3 * (sample(U, u, size) + sample(V, v, size) * size)
                    wall.pixels.set(i + j * 2048, pixels.readUIntBE(offset, 3))
                  }
                }
            }
          }
        }
        const coord = (offset: number, tile: number) => {
          const uv =
            [0, 10, 20].reduce(
              (sum, start) =>
                sum +
                (repeat
                  ? mesh.readInt16LE(pos + start + offset) / 1024
                  : mesh.readUInt16LE(pos + start + offset) / 65535),
              0,
            ) / 3
          const local = repeat ? uv - Math.floor(uv) : Math.min(0.99999, uv)
          return Math.floor(((tile + local * scale) * size) / 4)
        }
        const pixel = (coord(6, u) + size * coord(8, v)) * 3
        const rgb = [pixels[pixel], pixels[pixel + 1], pixels[pixel + 2]]
        const bright = Math.max(...rgb),
          dark = Math.min(...rgb)
        if (height > 5 && dark > 65 && bright < 249) {
          const weight = Math.min(area, 30)
          nearest.weight += weight
          rgb.forEach((channel, i) => (nearest.upper[i] += weight * channel))
        } else if (height > 0.5 && height < 5) {
          nearest.area += area
          if (bright > 105 && bright - dark > 48) nearest.accent[rgb.indexOf(bright)] += area
        }
      }
    }
    for (const { index, weight, upper, accent, area, faces } of sites) {
      for (const [i, wall] of faces) {
        const row = podium(wall)
        if (row) (podiums[key][index] ??= {})[i] = row
      }
      if (weight < 2) continue
      const [r, g, b] = upper.map((n) => n / weight)
      // Compress the survey's daylight and shadow range to the model palette.
      const finish = [r, g, b]
        .map((n, i) =>
          Math.round(0.57 * n + 0.43 * [226, 218, 205][i])
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')
      const style = b > r + 6 || g > r + 5 ? 3 : r > b + 25 ? 4 : r < 146 ? 2 : 1
      const peak = Math.max(...accent)
      const hue = peak > Math.max(0.4, area * 0.025) ? 1 + accent.indexOf(peak) : 0
      const measured: Record<number, Face> = {}
      for (const [i, wall] of faces) {
        const row = wall.measure()
        if (row) measured[i] = row
      }
      output[key][index] = [finish, style, hue, measured]
    }
  }
}
writeFileSync('src/facadeSurvey.json', JSON.stringify(output) + '\n')
writeFileSync('src/podiumSurvey.json', JSON.stringify(podiums) + '\n')
