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
    page.setDefaultTimeout(90000)
    const errors = []
    const surveys = []
    page.on('response', (r) => {
      if (r.request().resourceType() === 'fetch' && r.url().split('?')[0].endsWith('.bytes'))
        surveys.push(r.url())
    })
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error' || /Exception:|RuntimeError:/.test(m.text())) {
        errors.push(m.text())
        console.error(m.text().slice(0, 450))
      }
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
      () => !!document.querySelector('canvas[id^=hodgson-]')?.hodgson?.presented,
    )
    assert.equal(surveys.length, 1)
    assert.ok(surveys[0].includes('/' + mode))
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
    // The tile blit is the only reflection. Resizing a mirror should
    // preserve DriverRig's lens proportions and full field of view.
    const mirrors = await page.locator('.mirror canvas').evaluateAll((items) =>
      items.map((c) => {
        const box = c.getBoundingClientRect()
        const transform = c.getContext('2d').getTransform()
        return {
          rear: c.classList.contains('back'),
          aspect: box.width / box.height,
          reflected: transform.a === -1 && transform.e === c.width,
          fit: getComputedStyle(c).objectFit,
          css: getComputedStyle(c).transform,
        }
      }),
    )
    for (const mirror of mirrors) {
      assert.ok(mirror.reflected)
      assert.equal(mirror.css, 'none')
      assert.equal(mirror.fit, 'fill')
      assert.ok(Math.abs(mirror.aspect - (mirror.rear ? 3.35 : 1.75)) < 0.01)
    }
    // Unity derives all cameras from the chassis and head pose. Check the actual
    // driver header consumed by the Web player, not an intermediate HUD state.
    await page.evaluate(() => {
      const bridge = document.querySelector('canvas[id^=hodgson-]').hodgson
      const read = bridge.read.bind(bridge)
      bridge.read = (data) => {
        const count = read(data)
        if (count >= 0) window.rig = Array.from(data.slice(1, 22))
        return count
      }
    })
    await page.waitForFunction(() => window.rig)
    const initial = await page.evaluate(() => window.rig)
    await page.screenshot({ path: 'test-results/rig-' + mode + '.png' })
    await page.mouse.move(620, 330)
    await page.mouse.down()
    await page.mouse.move(690, 205)
    await page.waitForFunction(
      (start) => window.rig[14] > start[14] + 0.4 && window.rig[13] > start[13] + 0.2,
      initial,
    )
    assert.deepEqual(await page.evaluate(() => window.rig.slice(0, 13)), initial.slice(0, 13))
    await page.mouse.up()
    await page.waitForFunction(
      (start) => window.rig[14] === start[14] && window.rig[13] === start[13],
      initial,
    )
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.waitForFunction(() => window.rig[19] === 1)
    await page.keyboard.down('Shift')
    await page.keyboard.down('q')
    await page.waitForFunction(() => window.rig[13] < -1.9)
    await page.screenshot({ path: 'test-results/shoulder-left-' + mode + '.png' })
    await page.keyboard.up('q')
    await page.keyboard.down('e')
    await page.waitForFunction(() => window.rig[13] > 1.9)
    assert.deepEqual(await page.evaluate(() => window.rig.slice(0, 13)), initial.slice(0, 13))
    await page.screenshot({ path: 'test-results/shoulder-' + mode + '.png' })
    await page.keyboard.up('e')
    await page.keyboard.up('Shift')
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.waitForFunction(() => window.rig[13] === 0 && window.rig[19] === 0)
    await page.keyboard.down('PageUp')
    await page.waitForFunction((pitch) => window.rig[14] > pitch + 0.5, initial[14])
    await page.keyboard.up('PageUp')
    await page.waitForFunction((pitch) => window.rig[14] === pitch, initial[14])
    if (await page.locator('.speed button.red').count()) await page.keyboard.press('Space')
    await page.keyboard.down('w')
    await page.waitForFunction(() => Number(document.querySelector('.speed strong')?.textContent) > 3)
    await page.keyboard.up('w')
    await page.screenshot({ path: 'test-results/drive-' + mode + '.png' })
    if (mode === 'car') await page.screenshot({ path: 'test-results/cockpit.jpg', quality: 92 })
    await page.keyboard.down('s')
    await page.waitForFunction(() => document.querySelector('.speed strong')?.textContent === '0')
    await page.keyboard.up('s')
    await page.keyboard.press('r')
    await page.locator('.reverse .mback').waitFor()
    await page.keyboard.press('Escape')
    await page.locator('button').filter({ hasText: 'End drive' }).first().click()
    await page.locator('canvas[id^=hodgson-]').waitFor({ state: 'detached' })
    assert.deepEqual(errors, [])
    console.log(mode, 'passed', views.length, 'views, throttle, brake, reverse, exit')
    await page.close()
  }
} finally {
  await browser.close()
}
