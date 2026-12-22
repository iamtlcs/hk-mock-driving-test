// Publish only the four loader/runtime files. Vite supplies the HTML shell.
import { copyFile, mkdir, readFile } from 'node:fs/promises'
const dir = 'unity-demo/Build/Web/Build'
if (!(await readFile(dir + '/Web.framework.js', 'utf8')).includes('driveHK.physics'))
  throw Error('Rebuild the Unity player with DriveHK → Build Web.')
await mkdir('public/unity', { recursive: true })
for (const file of ['Web.data', 'Web.wasm', 'Web.framework.js', 'Web.loader.js'])
  await copyFile(dir + '/' + file, 'public/unity/' + file)
