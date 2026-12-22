import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'
const dir = 'unity-demo/Assets/Resources'
await mkdir(dir, { recursive: true })
for (const name of [
  'tree',
  'traffic',
  'fleet',
  'sides',
  'blocks',
  'asphalt',
  'shops',
  'concrete',
  'grass',
  'stone',
]) {
  await sharp('unity-demo/Textures/' + name + '.webp')
    .png()
    .toFile(dir + '/' + name + '.png')
}
