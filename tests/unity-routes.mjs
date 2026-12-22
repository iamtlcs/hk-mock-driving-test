// Run the same full-route controller as test:routes against the compiled C#
// vehicle, clearance and NPC braking functions. Vite serves the test modules.
import { chromium } from 'playwright'
const browser = await chromium.launch(
  process.env.EDGE
    ? { channel: 'msedge', args: ['--enable-gpu'] }
    : { args: ['--enable-unsafe-swiftshader'] },
)
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error(e))
  await page.route('**/native-test', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<html><body></body></html>' }),
  )
  await page.goto(new URL('/native-test', process.env.BASE_URL ?? 'http://localhost:5173').href)
  const results = await page.evaluate(async () => {
    const { driveRoute } = await import('/tests/drive-route.mjs')
    const { unityWeb } = await import('/src/unityWeb.ts')
    const { Geometry } = await import('/src/geometry.ts')
    const canvas = () => document.createElement('canvas')
    const atlas = canvas()
    atlas.width = atlas.height = 2048
    const player = unityWeb(
      new Geometry(),
      atlas,
      [],
      { front: canvas(), left: canvas(), right: canvas(), back: canvas() },
      () => {},
    )
    try {
      const start = performance.now()
      while (!player.physics()) {
        if (player.failed() || performance.now() - start > 120000)
          throw Error('Unity physics did not load')
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      return [false, true].map((van) => driveRoute(van, player.physics()))
    } finally {
      player.dispose()
    }
  })
  for (const result of results) console.log('Unity', result)
} finally {
  await browser.close()
}
