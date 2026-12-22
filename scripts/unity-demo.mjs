// Capture real Babylon mesh buffers without changing production code.
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { createServer } from 'vite'

const data = 'unity-demo/Assets/Resources'
const output = 'docs/unity'
if (process.argv.includes('--publish')) {
  for (const s of [488, 1567])
    await sharp('unity-demo/Build-' + s + '.png')
      .webp({ quality: 94 })
      .toFile(output + '/unity-' + s + '.webp')
  process.exit(0)
}
await mkdir(data, { recursive: true })
await mkdir(output, { recursive: true })
const server = await createServer({
  optimizeDeps: { entries: ['index.html'] },
  server: {
    host: '127.0.0.1',
    port: 5197,
    open: false,
    hmr: false,
    watch: { ignored: ['**/unity-demo/**'] },
  },
  cacheDir: 'node_modules/.vite-demo',
})
await server.listen()
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', console.error)
  await page.route('**/demo-export', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<body style="margin:0"><canvas style="width:1280px;height:720px"></canvas></body>',
    }),
  )
  await page.route('**/src/scene.ts', async (route) => {
    const res = await route.fetch()
    // Disable adaptive resolution only in the capture page for equal pixel counts.
    const body = (await res.text())
      .replace(/const target = Math.round.*;/, 'const target = 1280;')
      .replace(/return \{\s*draw,/, 'return {scene,cams,skyMesh,draw,')
    await route.fulfill({ response: res, body })
  })
  await page.goto(server.resolvedUrls.local[0] + 'demo-export')
  const textures = new Set(['tree', 'traffic', 'sides', 'blocks', 'asphalt', 'shops', 'concrete'])
  await page.exposeFunction('saveDemo', async (name, b64) => {
    const buf = Buffer.from(b64, 'base64')
    if (name.startsWith('babylon'))
      await sharp(buf)
        .webp({ quality: 94 })
        .toFile(output + '/' + name + '.webp')
    else await writeFile(data + '/' + name, buf)
  })
  const names = await page.evaluate(async () => {
    await import('/src/style.css')
    await document.fonts.load('bold 88px HK', '香港')
    const { createScene } = await import('/src/scene.ts')
    const { Session } = await import('/src/sim.ts')
    const { move, defaults, previewEye } = await import('/src/world.ts')
    const c = { ...defaults, van: true, yard: false }
    const front = document.querySelector('canvas')
    const view = createScene(c, { front })
    const {
      scene,
      cams: [cam],
    } = view
    const names = new Set()
    const save = (name, blob) =>
      new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => window.saveDemo(name, reader.result.split(',')[1]).then(resolve, reject)
        reader.readAsDataURL(blob)
      })
    const canvas = (name, el) =>
      new Promise((resolve) => el.toBlob(resolve)).then((blob) => save(name, blob))
    for (const s of [488, 1567]) {
      const frame = new Session(c, s).frame()
      frame.p = move(previewEye(true, s), -1.42, -0.34)
      frame.look = 0
      for (let n = 0; n < 900; n++) {
        await new Promise((resolve) => setTimeout(resolve, 80))
        if (view.failed()) throw Error('Texture failed')
        if (!view.ready()) continue
        view.draw(frame, false, true)
        if (view.rendered()) break
      }
      if (!view.rendered()) throw Error('Junction did not load')
      if (front.width !== 1280 || front.height !== 720) throw Error('Unexpected capture resolution')
      await canvas('babylon-' + s, front)
      const parts = [new Float32Array([...cam.position.asArray(), ...cam.rotation.asArray(), cam.fov])]
      const meshes = scene.meshes.filter(
        (m) =>
          m.isEnabled() &&
          m !== view.skyMesh &&
          m.getTotalVertices() &&
          m.getBoundingInfo().boundingBox.minimumWorld.z < cam.position.z + 280 &&
          m.getBoundingInfo().boundingBox.maximumWorld.z > cam.position.z - 105 &&
          Math.abs(m.getBoundingInfo().boundingSphere.centerWorld.x - cam.position.x) <
            240 + m.getBoundingInfo().boundingSphere.radiusWorld,
      )
      parts.push(new Int32Array([meshes.length]))
      for (const m of meshes) {
        const id = m.material.name === 'open3dhk' ? m.name : 'street'
        if (id !== 'street') names.add(id)
        const indices = new Uint32Array(m.getIndices())
        const pos = new Float32Array(m.getVerticesData('position'))
        const mat = m.computeWorldMatrix(true).m
        for (let j = 0; j < pos.length; j += 3) {
          const x = pos[j],
            y = pos[j + 1],
            z = pos[j + 2]
          for (let k = 0; k < 3; k++)
            pos[j + k] = mat[k] * x + mat[k + 4] * y + mat[k + 8] * z + mat[k + 12]
        }
        if (id.length >= 128) throw Error('Invalid texture name')
        parts.push(
          new Uint8Array([id.length]),
          new TextEncoder().encode(id),
          new Int32Array([pos.length / 3, indices.length]),
          pos,
          new Float32Array(m.getVerticesData('uv')),
          new Float32Array(m.getVerticesData('color')),
          indices,
        )
      }
      await save('view' + s + '.bytes', new Blob(parts))
    }
    await canvas('street.png', scene.getTextureByName('street').getContext().canvas)
    view.dispose()
    return [...names]
  })
  for (const name of [...textures, ...names]) {
    const folder = textures.has(name) ? 'scene' : 'landmarks'
    await sharp('public/' + folder + '/' + name + '.webp')
      .png()
      .toFile(data + '/' + name + '.png')
  }
  console.log('Exported both junctions and', names.length, 'landmark pages')
} finally {
  await browser.close()
  await server.close()
}
