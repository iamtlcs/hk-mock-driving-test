import { readFile, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

export const files = ['Web.data', 'Web.wasm', 'Web.framework.js', 'Web.loader.js']

export async function verify(dir) {
  for (const file of files) {
    const path = join(dir, file)
    const info = await stat(path)
    if (!info.isFile() || !info.size) throw Error('Missing or empty player file ' + path)
  }
  if (!WebAssembly.validate(await readFile(join(dir, 'Web.wasm'))))
    throw Error('Invalid Unity WebAssembly module')
  const framework = await readFile(join(dir, 'Web.framework.js'), 'utf8')
  if (!framework.includes('hodgson.survey')) throw Error('Rebuild Unity with the route survey bridge')
  if (!framework.includes('hodgson.physics'))
    throw Error('Unity player lacks the Hodgson physics bridge')
  if (!(await readFile(join(dir, 'Web.loader.js'), 'utf8')).includes('createUnityInstance'))
    throw Error('Invalid Unity loader')
}

// Exercise the complete packed route, including cells a short smoke drive misses.
async function verifyRoute(name) {
  const files = (await readdir('dist/assets')).filter(
    (f) => f.startsWith(name + '-') && f.endsWith('.bytes'),
  )
  if (files.length !== 1) throw Error('Expected one survey for ' + name)
  const bytes = await readFile(join('dist/assets', files[0]))
  let offset = 4 + bytes.readUInt32LE(0)
  const labels = JSON.parse(bytes.toString('utf8', 4, offset))
  if (!labels.length || bytes.readUInt32LE(offset) !== 1) throw Error('Invalid street survey header')
  const count = bytes.readUInt32LE(offset + 4)
  offset += 8
  const kinds = new Set()
  for (let i = 0; i < count; i++) {
    const kind = bytes.readUInt32LE(offset)
    const n = bytes.readUInt32LE(offset + 24)
    const size = bytes.readUInt32LE(offset + 28)
    offset += 32
    const raw = gunzipSync(bytes.subarray(offset, offset + size))
    if (!n || n % 4 || raw.length !== n * 36 || kind > 9) throw Error('Invalid ' + name + ' cell ' + i)
    kinds.add(kind)
    offset += size
  }
  if (offset !== bytes.length || ![0, 1, 3, 4, 5, 6, 7].every((k) => kinds.has(k)))
    throw Error('Incomplete street survey for ' + name)
  console.log('Verified', count, 'Unity survey cells for', name)
}

if (import.meta.main) {
  await verify('dist/unity')
  await stat('dist/index.html')
  for (const name of ['car', 'van']) await verifyRoute(name)
}
