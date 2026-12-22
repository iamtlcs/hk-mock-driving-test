// Pack the materials referenced by the LandsD glTFs into mipmapped WebGL pages.
import sharp from 'sharp'
import { mkdir, readFile } from 'node:fs/promises'
const previewsOnly = process.argv[2] === '--previews'
const jobs = previewsOnly
  ? JSON.parse(await readFile('src/landmarks.json', 'utf8')).map(({ id }) => [
      'public/landmarks/' + id + '.webp',
    ])
  : JSON.parse(await readFile(process.argv[2], 'utf8'))
await mkdir('public/landmarks/preview', { recursive: true })
sharp.cache(false)
sharp.concurrency(3)
async function work() {
  while (jobs.length) {
    const [path, items] = jobs.shift()
    if (!previewsOnly) {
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
    await sharp(path)
      .resize(512, 512)
      .webp({ quality: 78 })
      .toFile(path.replace(/([^/]+)$/, 'preview/$1'))
  }
}
await Promise.all([work(), work(), work()])
