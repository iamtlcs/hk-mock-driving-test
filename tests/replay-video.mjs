import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { stat } from 'node:fs/promises'
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.route('**/video-test', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<canvas></canvas>' }),
  )
  await page.goto(new URL('/video-test', process.env.BASE_URL ?? 'http://localhost:5173').href)
  const download = page.waitForEvent('download', { timeout: 10000 })
  await page.evaluate(async () => {
    const { recordVideo } = await import('/src/replayVideo.ts')
    const canvas = document.querySelector('canvas')
    const ctx = canvas.getContext('2d')
    const stop = recordVideo(canvas, () => {
      throw Error('Recording failed')
    })
    for (let i = 0; i < 30; i++) {
      ctx.fillRect(i * 5, 0, 5, 100)
      await new Promise((resolve) => setTimeout(resolve, 40))
    }
    stop()
  })
  const file = await download
  assert.match(file.suggestedFilename(), /\.(mp4|webm)$/)
  assert.ok((await stat(await file.path())).size > 500)
  console.log('Replay canvas video downloaded', file.suggestedFilename())
} finally {
  await browser.close()
}
