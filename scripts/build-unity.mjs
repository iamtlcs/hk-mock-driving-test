// Package an opt-in two-entry Vite build without adding WebAssembly to the
// regular site. The Unity editor generates the player before this step.
import { access, copyFile, mkdir, readFile } from 'node:fs/promises'
import { build } from 'vite'
const dir = 'unity-demo/Build/Web/Build'
const files = ['Web.data', 'Web.wasm', 'Web.framework.js', 'Web.loader.js']
for (const file of files) await access(dir + '/' + file)
if (!(await readFile(dir + '/Web.framework.js', 'utf8')).includes('driveHK'))
  throw Error('Rebuild the live player in Unity using DriveHK → Build Web.')
const outDir = 'dist-unity'
await build({
  build: {
    outDir,
    rollupOptions: { input: ['index.html', 'compare/index.html'] },
  },
})
for (const folder of [dir, 'docs/unity']) await mkdir(outDir + '/' + folder, { recursive: true })
for (const path of [
  ...files.map((f) => dir + '/' + f),
  'docs/unity/babylon-488.webp',
  'docs/unity/base-488.webp',
])
  await copyFile(path, outDir + '/' + path)
