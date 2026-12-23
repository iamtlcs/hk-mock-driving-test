// Convert Poly Haven CC0 diffuse maps to local, repeatable WebGL textures.
// See ARTWORK.md for asset links. An optional cache avoids repeat downloads.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
const dir = process.argv[2] ?? '.cache/hill-textures'
await mkdir(dir, { recursive: true })
for (const [name, id] of Object.entries({
  grass: 'leafy_grass',
  stone: 'mossy_rock',
  concrete: 'concrete_wall_006',
})) {
  const file = join(dir, id + '.jpg')
  let data
  try {
    data = await readFile(file)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
    const response = await fetch(
      `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${id}/${id}_diff_1k.jpg`,
    )
    if (!response.ok) throw Error('Texture download failed for ' + id)
    data = Buffer.from(await response.arrayBuffer())
    await writeFile(file, data)
  }
  await sharp(data)
    .webp({ quality: 86 })
    .toFile('unity-project/Textures/' + name + '.webp')
}
