// Run against the packaged comparison. Set EDGE=1 on Windows to use Edge.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch(
  process.env.EDGE
    ? { channel: 'msedge', args: ['--enable-gpu'] }
    : { args: ['--enable-unsafe-swiftshader'] },
)
try {
  for (const mode of ['both', 'unity']) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (/Exception:|RuntimeError:/.test(m.text())) errors.push(m.text())
    })
    const notice = async () => {
      const dialog = page.getByRole('dialog')
      await dialog.locator('input[type=checkbox]:enabled').check()
      await dialog.locator('button.cta').click()
    }
    await page.goto((process.env.BASE_URL ?? 'http://localhost:5174') + '/?renderer=' + mode)
    await notice()
    if (mode === 'unity') await page.getByText('Private car', { exact: true }).first().click()
    await page.getByText('Automatic', { exact: true }).first().click()
    await page.getByText('Start driving', { exact: true }).first().click()
    await notice()
    await page.locator('.driveNav').waitFor({ timeout: 120000 })
    await page.waitForFunction(() =>
      document.querySelector('[data-fps=Unity]')?.textContent.includes('fps'),
    )
    const views = await page.locator('.cab canvas').evaluateAll((els) =>
      els
        .filter((el) => el.matches('.front,.mirror canvas,.secondFront,.secondMirrors canvas'))
        .map((el) => {
          const data = el.getContext('2d').getImageData(0, 0, el.width, el.height).data
          return new Set(data.filter((_, i) => i % 64 === 0)).size
        }),
    )
    assert.equal(views.length, mode === 'both' ? 8 : 4)
    assert.ok(
      views.every((n) => n > 10),
      'Expected populated camera canvases, got ' + views,
    )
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
