import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'

export const files = ['Web.data', 'Web.wasm', 'Web.framework.js', 'Web.loader.js']

export async function verify(dir) {
  for (const file of files) {
    const path = join(dir, file)
    const info = await stat(path)
    if (!info.isFile() || !info.size) throw Error('Missing or empty player file ' + path)
  }
  if (!WebAssembly.validate(await readFile(join(dir, 'Web.wasm'))))
    throw Error('Invalid Unity WebAssembly module')
  if (!(await readFile(join(dir, 'Web.framework.js'), 'utf8')).includes('hodgson.physics'))
    throw Error('Unity player lacks the Hodgson physics bridge')
  if (!(await readFile(join(dir, 'Web.loader.js'), 'utf8')).includes('createUnityInstance'))
    throw Error('Invalid Unity loader')
}

if (import.meta.main) {
  await verify('dist/unity')
  await stat('dist/index.html')
}
