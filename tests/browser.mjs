// Run against "npm run preview". Set BASE_URL to use a dev server.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch(
  process.env.EDGE
    ? { channel: 'msedge', args: ['--enable-gpu'] }
    : { args: ['--enable-unsafe-swiftshader'] },
)
try {
  const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error' || /Using geometric/.test(msg.text())) errors.push(msg.text())
  })
  page.setDefaultTimeout(60000)
  await page.goto(process.env.BASE_URL || 'http://localhost:4173/', { waitUntil: 'networkidle' })
  const click = async (label) => page.getByText(label, { exact: true }).first().click()
  const verifyHome = async () => {
    await page.getByRole('button', { name: 'Start driving', exact: true }).waitFor()
    assert.equal(await page.getByRole('dialog').count(), 0)
    assert.equal(await page.locator('.driveNav').count(), 0)
  }
  const acknowledge = async () => {
    const dialog = page.getByRole('dialog', { name: 'Before you drive' })
    await dialog.waitFor()
    assert.equal(await page.locator('.driveNav').count(), 0)
    assert.equal(await dialog.locator('time').getAttribute('datetime'), '2026-12-21')
    const text = await dialog.innerText()
    assert.match(text, /techniques shown may differ from those your driving instructor teaches/)
    assert.match(text, /scoring criteria may differ from those your examiner applies/)
    assert.match(text, /cannot predict or guarantee a pass/)
    assert.match(
      text,
      /To the extent permitted by law, we accept no responsibility for your test result/,
    )
    const box = dialog.getByRole('checkbox')
    const button = dialog.locator('button.cta')
    assert.ok(await box.isDisabled())
    assert.ok(!(await box.isChecked()))
    assert.ok(await button.isDisabled())
    await dialog.locator('input[type=checkbox]:enabled').waitFor()
    assert.ok(await button.isDisabled())
    await box.check()
    assert.ok(await button.isEnabled())
    await box.uncheck()
    assert.ok(await button.isDisabled())
    await box.check()
    await dialog.getByRole('button', { name: 'Start driving', exact: true }).click()
    await dialog.waitFor({ state: 'hidden' })
  }
  await verifyHome()
  await click('繁中')
  await page.getByText('開始駕駛').waitFor()
  await click('開始駕駛')
  const notice = page.getByRole('dialog', { name: '開始駕駛前' })
  const zhText = await notice.innerText()
  assert.match(zhText, /駕駛教師所教的不同/)
  assert.match(zhText, /模擬評分準則亦可能與考牌主任/)
  assert.match(zhText, /不能預測或保證/)
  assert.match(zhText, /在法律許可的範圍內，.*概不負責/)
  assert.ok(await notice.getByRole('checkbox').isDisabled())
  await page.keyboard.press('Escape')
  await notice.waitFor({ state: 'hidden' })
  assert.ok(
    await page.evaluate(async () => !!(await document.fonts.load('bold 14px HK', '駕駛')).length),
  )
  const traffic = page.locator('.trafficChoice')
  assert.equal(await traffic.locator('[aria-pressed=true]').innerText(), '低')
  await traffic.getByRole('button', { name: '高' }).click()
  await click('EN')
  assert.equal(await traffic.locator('[aria-pressed=true]').innerText(), 'High')
  await traffic.getByRole('button', { name: 'Low' }).click()
  assert.equal(await traffic.locator('[aria-pressed=true]').innerText(), 'Low')
  await traffic.getByRole('button', { name: 'Medium' }).click()
  await click('Manual')
  const assist = page.getByRole('checkbox', { name: 'Clutch assist' })
  assert.ok(await assist.isChecked())
  await assist.uncheck()
  await click('Mock test')
  assert.equal(await assist.count(), 0)
  await click('Guided practice')
  assert.ok(!(await assist.isChecked()))
  await assist.check()
  await page.locator('.heroLink').click()
  const profile = page.getByRole('slider', { name: 'Route elevation' })
  await profile.focus()
  await page.keyboard.press('End')
  assert.match(await profile.getAttribute('aria-valuetext'), /2051 m/)
  await click('Next yellow box')
  assert.match(await profile.getAttribute('aria-valuetext'), /402 m/)
  const streetLink = page.locator('.referenceTools a')
  if (await streetLink.count()) assert.match(await streetLink.getAttribute('href'), /map_action=pano/)
  await click('Driver view')
  await page.locator('.approach canvas').waitFor()
  await click('Overhead')
  await page.locator('.approach button').getByText('Driver view').waitFor()
  await click('Next crossing')
  assert.match(await profile.getAttribute('aria-valuetext'), /Caroline Hill Road · 491 m/)
  await click('Next crossing')
  assert.match(await profile.getAttribute('aria-valuetext'), /Leighton Road · 623 m/)
  const places = page.getByRole('combobox', { name: 'Street landmarks' })
  for (const [value, heading] of [
    ['488', '24'],
    ['1567', '23'],
  ]) {
    await places.selectOption(value)
    await page.locator('.turnPractice').waitFor()
    if (await streetLink.count()) {
      const href = await streetLink.getAttribute('href')
      assert.equal(new URL(href).searchParams.get('heading'), heading)
    }
  }
  await places.selectOption({ label: 'Pedestrian hazard · Caroline Hill Road' })
  await page.getByText('Practise spotting pedestrians · Guided').waitFor()
  await places.selectOption('779')
  assert.match(await profile.getAttribute('aria-valuetext'), /Leighton Road · 779 m/)
  await page.locator('.approach button').getByText('Overhead').waitFor()
  await places.selectOption('1318')
  assert.match(await profile.getAttribute('aria-valuetext'), /Broadwood Road · 1318 m/)
  // Terrain materials now ship inside Web.data. Check a live route mesh and
  // a single player even after changing camera and preview locations.
  await page.waitForFunction(() => {
    const players = document.querySelectorAll('canvas[id^="hodgson-web-"]')
    return players.length === 1 && players[0].hodgson?.presented
  })
  await places.selectOption('1939')
  assert.match(await profile.getAttribute('aria-valuetext'), /Eastern Hospital Road · 1939 m/)
  // Buildings now use in-memory footprint edges. Changing views must never
  // request a photo atlas or substitute a streamed model for a neighbouring block.
  assert.equal(
    await page.evaluate(() =>
      performance.getEntriesByType('resource').some((r) => r.name.includes('/landmarks/')),
    ),
    false,
  )
  await click('Route map')
  await click('Confirm route')
  for (const [car, manual] of [
    [true, false],
    [true, true],
    [false, false],
    [false, true],
  ]) {
    await click(car ? 'Private car' : 'Light goods')
    await click(manual ? 'Manual' : 'Automatic')
    assert.equal(await assist.count(), Number(manual))
    const model = car ? (manual ? 'Toyota Echo' : 'Toyota Prius C') : 'Toyota Hiace'
    assert.ok((await page.locator('.summary').innerText()).includes(model))
    await click('Start driving')
    await acknowledge()
    await page.locator('.driveNav').waitFor()
    await page.waitForTimeout(450)
    assert.equal(await page.locator('.speed strong').innerText(), '0')
    assert.ok(
      await page.locator('canvas.front').evaluate((c) =>
        c
          .getContext('2d')
          .getImageData(0, 0, c.width, c.height)
          .data.some((v) => v > 0),
      ),
    )
    const left = await page.locator('.checkButtons.left .wingCheck').boundingBox()
    const right = await page.locator('.checkButtons.right .wingCheck').boundingBox()
    assert.ok(left.width > 40 && right.width > 40)
    assert.equal(left.height, right.height)
    assert.equal(left.y, right.y)
    assert.equal(await page.locator('.cockpit,.dash,.wheel').count(), 0)
    const instruments = await page.locator('.speed').boundingBox()
    const signals = await page.locator('.dashControls').boundingBox()
    assert.ok(instruments.x > signals.x + signals.width)
    assert.ok(instruments.x + instruments.width < page.viewportSize().width * 0.57)
    assert.equal(await page.getByRole('meter').count(), Number(manual))
    assert.equal(await page.locator('.rearCheck kbd').innerText(), 'X')
    if (!car && !manual) {
      await page.keyboard.down('x')
      await page.getByText('Checking rear-view mirror').waitFor()
      await page.waitForFunction(
        () => Number(document.querySelector('canvas.front').dataset.yaw) < -0.045,
      )
      await page.keyboard.up('x')
      await page.waitForFunction(() => Number(document.querySelector('canvas.front').dataset.yaw) === 0)
    }
    if (car && !manual) {
      await page.keyboard.press('m')
      await profile.waitFor()
      assert.match(await profile.getAttribute('aria-valuetext'), /Hawthorn Road/)
      await click('Resume')
      await page.keyboard.press('g')
      await page.locator('.cab.overhead').waitFor()
      await page.keyboard.press('Shift+e', { delay: 60 })
      await page.waitForFunction(() =>
        document.querySelector('.guide')?.textContent.includes('✓ Blind spot'),
      )
      assert.ok(await page.locator('.cab.overhead').isVisible())
      await page.keyboard.press('g')
      await page.waitForFunction(() => Number(document.querySelector('canvas.front').dataset.yaw) === 0)
    }
    await page.keyboard.press('c')
    await page.keyboard.down('e')
    await page.waitForTimeout(550)
    await page.waitForFunction(() => Number(document.querySelector('canvas.front').dataset.yaw) > 0.37)
    await page.keyboard.up('e')
    await page.waitForFunction(() => Number(document.querySelector('canvas.front').dataset.yaw) === 0)
    await page.keyboard.down('Shift')
    await page.waitForTimeout(450)
    await page.keyboard.press('r')
    await page.locator('.cab.reverse').waitFor()
    await page.getByText('R · CAM').waitFor()
    await page.keyboard.up('Shift')
    if (manual) await page.keyboard.down('b')
    await page.keyboard.down('w')
    if (manual) {
      await page.getByText('Bite hold', { exact: true }).waitFor()
      await page.locator('[role=meter][aria-valuenow="' + (car ? 55 : 64) + '"]').waitFor()
      await page.keyboard.up('b')
    }
    await page.waitForTimeout(1400)
    await page.keyboard.up('w')
    await page.keyboard.press('Escape')
    await click('End drive & view report')
    await click('Retry')
    const retry = page.getByRole('dialog', { name: 'Before you drive' })
    await retry.waitFor()
    assert.ok(await retry.getByRole('checkbox').isEnabled())
    assert.ok(await retry.locator('button.cta').isDisabled())
    await page.keyboard.press('Escape')
    await click('Replay')
    await page.locator('.playbar').waitFor()
    await click('Cockpit')
    await page.getByLabel('Close replay').click()
    await page.locator('dialog .icon').click()
    console.log('Verified', model, manual ? 'manual' : 'automatic')
  }
  await page.reload({ waitUntil: 'networkidle' })
  await verifyHome()
  await click('History')
  assert.equal(await page.locator('.hist').count(), 4)
  await page.locator('.hist').first().click()
  await page.getByText('Replay', { exact: true }).waitFor()
  await page.locator('dialog .icon').click()
  await page.locator('.heroLink').click()
  await page.locator('.yard input').check()
  await click('Confirm route')
  await click('Start driving')
  await acknowledge()
  await page.locator('.driveNav').waitFor()
  assert.ok((await page.locator('.driveNav').innerText()).includes('Practice yard'))
  await page.keyboard.press('Escape')
  await click('Practise left L-parking')
  await page.getByText('Drive past the bay on your left').waitFor()
  assert.ok((await page.locator('.yardMap svg').boundingBox()).width > 100)
  assert.match(await page.locator('.yardMap').innerText(), /Stop in .* m/)
  const approach = await page.locator('.yardMap').innerText()
  await page.keyboard.press('Shift+r')
  await page.getByText('Select 1st gear', { exact: true }).waitFor()
  await page.locator('.reverse .parkingCamera').waitFor()
  const desktop = page.viewportSize()
  for (const size of [desktop, { width: 844, height: 390 }, { width: 568, height: 320 }]) {
    await page.setViewportSize(size)
    await page.waitForTimeout(250) // camera expansion transition
    const camera = await page.locator('.parkingCamera').boundingBox()
    const yard = await page.locator('.yardMap').boundingBox()
    assert.ok(camera.x + camera.width < yard.x, 'parking camera should leave the yard visible')
    assert.equal(await page.locator('.yardMap').innerText(), approach)
    assert.equal(await page.locator('.yardMap polyline').getAttribute('stroke-dasharray'), null)
    if (size.width <= 844) {
      const gears = page.locator('.gearbox button')
      assert.equal(await gears.count(), 4)
      assert.ok((await gears.first().boundingBox()).width >= 44)
      const guide = await page.locator('.guide').boundingBox()
      assert.ok(guide.x + guide.width < (await page.locator('.gearbox').boundingBox()).x)
    }
  }
  await page.setViewportSize(desktop)
  await page.keyboard.press('Escape')
  await click('Restart three-point turn')
  await page.getByText('Drive straight past the dashed line').waitFor()
  await page.keyboard.press('Escape')
  await page.getByText('Skip to road', { exact: false }).click()
  await page.getByText('Turn left onto Caroline Hill Road').waitFor()
  console.log('Verified history, saved replay and yard')
  await page.reload({ waitUntil: 'networkidle' })
  await verifyHome()
  await click('Private car')
  await page.locator('.heroLink').click()
  await places.selectOption({ label: 'Uphill left · Hawthorn Road' })
  await page.locator('.approach button').waitFor()
  await click('Practise this turn · Guided')
  await acknowledge()
  await page.getByText('Turn left onto Hawthorn Road').waitFor()
  assert.match(await page.locator('.driveNav').innerText(), /Holly Road/)
  await page.keyboard.press('Space')
  await page.keyboard.press('z')
  await page.keyboard.down('w')
  await page.waitForTimeout(1600)
  await page.keyboard.up('w')
  await page.keyboard.press('Escape')
  await click('Retry this turn')
  await page.getByText('Turn left onto Hawthorn Road').waitFor()
  console.log('Verified guided uphill left and retry')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
