import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'
const dir = 'unity-project/Assets/Resources'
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
  await sharp('unity-project/Textures/' + name + '.webp')
    .png()
    .toFile(dir + '/' + name + '.png')
}
