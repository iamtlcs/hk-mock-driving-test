// Run against the production Unity build. Set EDGE=1 on Windows to use Edge.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch(
  process.env.EDGE
    ? { channel: 'msedge', args: ['--enable-gpu'] }
    : { args: ['--enable-unsafe-swiftshader'] },
)
try {
  for (const mode of ['van', 'car']) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error' || /Exception:|RuntimeError:/.test(m.text())) errors.push(m.text())
    })
    const notice = async () => {
      const dialog = page.getByRole('dialog')
      await dialog.locator('input[type=checkbox]:enabled').check()
      await dialog.locator('button.cta').click()
    }
    await page.goto((process.env.BASE_URL ?? 'http://localhost:5173') + '/')
    if (mode === 'car') await page.getByText('Private car', { exact: true }).first().click()
    await page.getByText('Automatic', { exact: true }).first().click()
    await page.getByText('Start driving', { exact: true }).first().click()
    await notice()
    await page.locator('.driveNav').waitFor({ timeout: 120000 })
    await page.waitForFunction(
      () => !!document.querySelector('canvas[id^=drivehk-]')?.driveHK?.meshes.size,
    )
    const views = await page.locator('.cab canvas').evaluateAll((els) =>
      els
        .filter((el) => el.matches('.front,.mirror canvas'))
        .map((el) => {
          const data = el.getContext('2d').getImageData(0, 0, el.width, el.height).data
          return new Set(data.filter((_, i) => i % 64 === 0)).size
        }),
    )
    assert.equal(views.length, 4)
    assert.ok(
      views.every((n) => n > 10),
      'Expected populated camera canvases, got ' + views,
    )
    // Observe the four actual Unity camera transforms while the handbrake is on.
    await page.evaluate(() => {
      const bridge = document.querySelector('canvas[id^=drivehk-]').driveHK
      const read = bridge.read.bind(bridge)
      bridge.read = (data) => {
        const count = read(data)
        if (count > 0) window.cameras = Array.from(data.slice(1, 29))
        return count
      }
    })
    await page.waitForFunction(() => window.cameras)
    const initial = await page.evaluate(() => window.cameras)
    await page.mouse.move(620, 330)
    await page.mouse.down()
    await page.mouse.move(690, 205)
    await page.waitForFunction(
      (start) => window.cameras[3] < start[3] - 0.4 && window.cameras[4] > start[4] + 0.2,
      initial,
    )
    assert.deepEqual(await page.evaluate(() => window.cameras.slice(7)), initial.slice(7))
    await page.mouse.up()
    await page.waitForFunction(
      (start) => window.cameras[3] === start[3] && window.cameras[4] === start[4],
      initial,
    )
    await page.keyboard.down('PageUp')
    await page.waitForFunction((pitch) => window.cameras[3] < pitch - 0.5, initial[3])
    await page.keyboard.up('PageUp')
    await page.waitForFunction((pitch) => window.cameras[3] === pitch, initial[3])
    if (await page.locator('.speed button.red').count()) await page.keyboard.press('Space')
    await page.keyboard.down('w')
    await page.waitForFunction(() => Number(document.querySelector('.speed strong')?.textContent) > 3)
    await page.keyboard.up('w')
    await page.screenshot({ path: 'test-results/drive-' + mode + '.png' })
    await page.keyboard.down('s')
    await page.waitForFunction(() => document.querySelector('.speed strong')?.textContent === '0')
    await page.keyboard.up('s')
    await page.keyboard.press('r')
    await page.locator('.reverse .mback').waitFor()
    await page.keyboard.press('Escape')
    await page.locator('button').filter({ hasText: 'End drive' }).first().click()
    await page.locator('canvas[id^=drivehk-]').waitFor({ state: 'detached' })
    assert.deepEqual(errors, [])
    console.log(mode, 'passed', views.length, 'views, throttle, brake, reverse, exit')
    await page.close()
  }
} finally {
  await browser.close()
}
