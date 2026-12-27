// Optional offline measurement from the last archived survey. No image or
// texture is needed to build or run the game. Run from a full checkout.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import pages from '../src/landmarks.json'
import buildings from '../src/buildings.json'
import { routes } from '../src/world'

const output: Record<string, Record<number, [string, number, number]>> = { car: {}, van: {} }
const size = 512
for (const page of pages) {
  const webp = execFileSync('git', ['show', '9726dc8:public/landmarks/' + page.id + '.webp'], {
    maxBuffer: 8e6,
  })
  const pixels = await sharp(webp).resize(size, size).removeAlpha().raw().toBuffer()
  const mesh = readFileSync('survey/landmarks/' + page.id + '.bin')
  for (const key of ['car', 'van'] as const) {
    const path = routes[key === 'car' ? 0 : 1]
    const sites = page.replace[key].map((index) => ({
      index,
      ring: buildings[key][index][1] as number[][],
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
        let nearest,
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
              nearest = site
            }
          }
        }
        if (!nearest) continue
        const height = y - path.height({ x, z })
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
    for (const { index, weight, upper, accent, area } of sites) {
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
      output[key][index] = [finish, style, hue]
    }
  }
}
writeFileSync('src/facadeSurvey.json', JSON.stringify(output) + '\n')
