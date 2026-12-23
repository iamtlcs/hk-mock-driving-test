import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const portrait = { width: 390, height: 844 }
  const page = await browser.newPage({
    viewport: portrait,
    isMobile: true,
    hasTouch: true,
    locale: 'en-HK',
  })
  page.setDefaultTimeout(90000)
  // Exercise the fallback even on browsers that support automatic rotation.
  await page.addInitScript(() => {
    window.locks = []
    screen.orientation.lock = async (mode) => {
      window.locks.push(mode)
      throw new Error('Unsupported')
    }
  })
  await page.goto(process.env.BASE_URL || 'http://127.0.0.1:5173')
  await page.getByText('Light goods', { exact: true }).first().tap()
  await page
    .getByRole('button', { name: process.env.MANUAL ? 'Manual' : 'Automatic', exact: true })
    .first()
    .tap()
  await page.getByRole('button', { name: 'Start driving', exact: true }).first().tap()
  await page.locator('dialog input[type=checkbox]').check()
  await page.locator('dialog button.cta').tap()
  const rotate = page.locator('.rotatePhone')
  await rotate.waitFor()
  assert.deepEqual(await page.evaluate(() => window.locks), ['landscape'])
  assert.match(await page.locator('.mini').innerText(), /0:00/)
  console.log('Portrait paused')
  const cdp = await page.context().newCDPSession(page)
  const rotateTo = (size) =>
    cdp.send('Emulation.setDeviceMetricsOverride', { ...size, mobile: true, deviceScaleFactor: 1 })
  await rotateTo({ width: 844, height: 390 })
  await rotate.waitFor({ state: 'hidden' })
  for (const [width, height] of [
    [568, 320],
    [667, 375],
    [844, 390],
  ]) {
    await rotateTo({ width, height })
    await page.waitForFunction((w) => innerWidth === w, width)
    const problems = await page.evaluate(() => {
      const controls = [
        ...document.querySelectorAll(
          '.touch button,.gearbox button,.dashControls button,.checkButtons button,.tools button,.speed > button',
        ),
      ]
      return controls
        .filter((el) => {
          const r = el.getBoundingClientRect()
          return (
            r.height < 40 ||
            r.width < 32 ||
            r.right > innerWidth ||
            r.bottom > innerHeight ||
            !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
          )
        })
        .map((el) => el.outerHTML.slice(0, 90))
    })
    assert.deepEqual(problems, [], String(width) + JSON.stringify(problems))
  }
  const left = page.locator('.checkButtons.left button')
  assert.equal(await left.evaluate((el) => getComputedStyle(el).userSelect), 'none')
  // Observe before tapping so even a short glance is captured on slow renderers.
  await page.locator('.cockpit').evaluate((cab) => {
    const observer = new MutationObserver(() => {
      const yaw = cab.style.transform.match(/rotateY\(([-.0-9]+)rad/)
      if (yaw && Number(yaw[1]) < -1.9) {
        cab.dataset.leftChecked = 'true'
        observer.disconnect()
      }
    })
    observer.observe(cab, { attributes: true, attributeFilter: ['style'] })
  })
  await left.tap()
  await page.locator('.cockpit[data-left-checked]').waitFor({ state: 'attached', timeout: 20000 })
  await page.waitForFunction(() => document.querySelector('.cockpit').style.transform === '')
  console.log('Left tap and centre passed')
  const right = await page.locator('.checkButtons.right button').boundingBox()
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: right.x + right.width / 2, y: right.y + right.height / 2 }],
  })
  await page.locator('.cab.rightBlind').waitFor()
  await page.waitForFunction(() => document.querySelector('.cockpit').style.opacity === '0')
  await page.waitForTimeout(750)
  assert.equal(await page.locator('.cab.rightBlind').count(), 1)
  assert.equal(await page.evaluate(() => getSelection().toString()), '')
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForFunction(() => document.querySelector('.cockpit').style.transform === '')
  console.log('Right hold and release passed')
  await rotateTo(portrait)
  await rotate.waitFor()
  await rotate.locator('button').tap()
  await page.getByText('End drive & view report', { exact: true }).tap()
  await page.waitForFunction(() => !document.fullscreenElement && !document.querySelector('.cab'))
  console.log('Portrait exit passed')
} finally {
  await browser.close()
}
