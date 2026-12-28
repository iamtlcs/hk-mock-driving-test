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
  const stress = process.argv.includes('--stress')
  const results = await page.evaluate(async (stress) => {
    const { driveRoute, stressRoutes } = await import('/tests/drive-route.mjs')
    const { unityWeb } = await import('/src/unityWeb.ts')
    const canvas = () => document.createElement('canvas')
    const atlas = canvas()
    atlas.width = atlas.height = 2048
    const player = unityWeb(
      async () => ({ survey: new Uint8Array(), atlas }),
      { front: canvas() },
      () => {},
    )
    try {
      const start = performance.now()
      while (!player.physics()) {
        if (player.failed() || performance.now() - start > 120000)
          throw Error('Unity physics did not load')
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      if (stress) return stressRoutes(player.physics())
      return [false, true].map((van) => driveRoute(van, player.physics()))
    } finally {
      player.dispose()
    }
  }, stress)
  if (stress) {
    console.table(results)
    if (results.some((run) => !run.ok)) process.exitCode = 1
  } else {
    for (const result of results) console.log('Unity', result)
  }
} finally {
  await browser.close()
}
