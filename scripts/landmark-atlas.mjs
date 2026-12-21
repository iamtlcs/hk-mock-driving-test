// Pack the materials referenced by the LandsD glTFs into mipmapped WebGL pages.
import sharp from 'sharp'
import { readFile } from 'node:fs/promises'
const jobs = JSON.parse(await readFile(process.argv[2], 'utf8'))
sharp.cache(false)
sharp.concurrency(3)
async function work() {
  while (jobs.length) {
    const [path, items] = jobs.shift()
    const tiles = []
    for (const { input, x: left, y: top, size } of items) {
      const pixels = await sharp(input)
        .resize(size, size, { fit: 'fill' })
        .ensureAlpha()
        .raw()
        .toBuffer()
      tiles.push({ input: pixels, left, top, raw: { width: size, height: size, channels: 4 } })
    }
    await sharp({ create: { width: 2048, height: 2048, channels: 4, background: '#777777' } })
      .composite(tiles)
      .webp({ quality: 82, effort: 2 })
      .toFile(path)
  }
}
await Promise.all([work(), work(), work()])
