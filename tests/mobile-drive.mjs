import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser = await chromium.launch(
  process.env.EDGE
    ? { channel: 'msedge', args: ['--enable-gpu'] }
    : { args: ['--enable-unsafe-swiftshader'] },
)
try {
  const zh = process.env.LOCALE === 'zh-HK'
  const portrait = { width: 390, height: 844 }
  const page = await browser.newPage({
    viewport: portrait,
    isMobile: true,
    hasTouch: true,
    locale: zh ? 'zh-HK' : 'en-HK',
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
  await page
    .getByText(zh ? '輕型貨車' : 'Light goods', { exact: true })
    .first()
    .tap()
  await page
    .getByRole('button', {
      name: process.env.MANUAL ? (zh ? '棍波' : 'Manual') : zh ? '自動波' : 'Automatic',
      exact: true,
    })
    .first()
    .tap()
  await page
    .getByRole('button', { name: zh ? '開始駕駛' : 'Start driving', exact: true })
    .first()
    .tap()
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
          '.touch > button,.gearbox button,.dashControls button,.checkButtons button,.tools button,.speed > button',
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
  // Page.screenshot would restore the original portrait viewport in this CDP test.
  const screenshot = await cdp.send('Page.captureScreenshot', { format: 'png' })
  await mkdir('test-results', { recursive: true })
  await writeFile(
    zh ? 'test-results/mobile-manual.png' : 'test-results/mobile-auto.png',
    Buffer.from(screenshot.data, 'base64'),
  )
  // Keep the vehicle stationary through full-pressure and full-lock input tests.
  await page.locator('.speed > button').tap()
  await page.locator('.gearbox').getByText('N', { exact: true }).tap()
  assert.equal(await page.locator('.gearbox .on').innerText(), 'N')
  const steer = await page.locator('.steering').boundingBox()
  const gas = await page.locator('.pedal.throttle').boundingBox()
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  // Both thumbs can modulate input independently, even if they drift off the controls.
  await send('touchStart', [
    { id: 1, x: steer.x + steer.width * 0.75, y: steer.y + steer.height / 2 },
    { id: 2, x: gas.x + gas.width / 2, y: gas.y + gas.height / 2 },
  ])
  await page.waitForFunction(() => {
    const position = parseFloat(document.querySelector('.steeringTrack i').style.left)
    const pressure = parseFloat(document.querySelector('.throttle i').style.height)
    return position > 50 && position < 100 && pressure > 0 && pressure < 100
  })
  await send('touchMove', [
    { id: 1, x: steer.x + 2, y: steer.y - 10 },
    { id: 2, x: gas.x + gas.width / 2, y: gas.y - 10 },
  ])
  await page.waitForFunction(
    () =>
      document.querySelector('.steeringTrack i').style.left === '0%' &&
      document.querySelector('.throttle i').style.height === '100%',
  )
  await send('touchCancel', [])
  await page.waitForFunction(
    () =>
      document.querySelector('.steeringTrack i').style.left === '50%' &&
      document.querySelector('.throttle i').style.height === '0%',
  )
  console.log('Simultaneous steering, throttle and cancellation passed')
  for (const [selector, view] of [
    ['.checkButtons.left .wingCheck', 'left'],
    ['.checkButtons.right .wingCheck', 'right'],
    ['.rearCheck', 'back'],
  ]) {
    await page.locator(selector).tap()
    await page.locator('.cab.' + view).waitFor()
    await page.waitForFunction(
      (view) =>
        Math.abs(Number(document.querySelector('canvas.front').dataset.yaw)) >
        (view === 'back' ? 0.04 : 0.3),
      view,
    )
    await page.waitForFunction(() => Number(document.querySelector('canvas.front').dataset.yaw) === 0)
  }
  console.log('Three mirror taps and automatic return passed')
  const left = page.locator('.checkButtons.left .blindCheck')
  assert.equal(await left.evaluate((el) => getComputedStyle(el).userSelect), 'none')
  // Observe before tapping so even a short glance is captured on slow renderers.
  await page.locator('canvas.front').evaluate((cab) => {
    const observer = new MutationObserver(() => {
      if (Number(cab.dataset.yaw) < -1.9) {
        cab.dataset.leftChecked = 'true'
        observer.disconnect()
      }
    })
    observer.observe(cab, { attributes: true, attributeFilter: ['data-yaw'] })
  })
  await left.tap()
  await page.locator('canvas.front[data-left-checked]').waitFor({ state: 'attached', timeout: 20000 })
  await page.waitForFunction(() => Number(document.querySelector('canvas.front').dataset.yaw) === 0)
  console.log('Left tap and centre passed')
  const right = await page.locator('.checkButtons.right .blindCheck').boundingBox()
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: right.x + right.width / 2, y: right.y + right.height / 2 }],
  })
  await page.locator('.cab.rightBlind').waitFor()
  await page.waitForFunction(() => Number(document.querySelector('canvas.front').dataset.yaw) > 1.9)
  await page.waitForTimeout(750)
  assert.equal(await page.locator('.cab.rightBlind').count(), 1)
  assert.equal(await page.evaluate(() => getSelection().toString()), '')
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForFunction(() => Number(document.querySelector('canvas.front').dataset.yaw) === 0)
  console.log('Right hold and release passed')
  await rotateTo(portrait)
  await rotate.waitFor()
  await rotate.locator('button').tap()
  await page.getByText(zh ? '結束並查看報告' : 'End drive & view report', { exact: true }).tap()
  await page.waitForFunction(() => !document.fullscreenElement && !document.querySelector('.cab'))
  console.log('Portrait exit passed')
} finally {
  await browser.close()
}
