// Manual release review. Run against a local build with a fresh browser context per fault.
// Save evidence for each scenario, then fail at the end if any expectation was missed.
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const base = process.env.BASE_URL ?? 'http://127.0.0.1:4174/'
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname))
const out = 'test-results/chaos'
await mkdir(out, { recursive: true })
const browser = await chromium.launch(
  process.env.EDGE
    ? { channel: 'msedge', args: ['--enable-gpu'] }
    : { args: ['--enable-unsafe-swiftshader'] },
)
const results = []
const shot = (p, name) => p.screenshot({ path: out + '/' + name + '.jpg', quality: 90 })
const click = (p, label) => p.getByText(label, { exact: true }).first().click()
async function scenario(name, task) {
  const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 720 } })
  const p = await context.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('dialog', (d) => {
    console.log(name, 'browser dialog:', d.message().slice(0, 180))
    return d.dismiss()
  })
  p.setDefaultTimeout(20000)
  const check = (label, ok, details) => {
    console.log(ok ? 'PASS' : 'FAIL', label, details ?? '')
    results.push({ name, label, ok, details })
  }
  try {
    await p.goto(base)
    await p.getByText('Start driving', { exact: true }).first().waitFor()
    await task(p, check)
  } catch (e) {
    check('Scenario completed', false, e.message.slice(0, 300))
    await shot(p, name + '-error').catch(() => {})
  } finally {
    if (errors.length) check('No uncaught page errors', false, errors)
    await p.context().close()
  }
}
async function start(p, van = false) {
  await click(p, van ? 'Light goods' : 'Private car')
  await click(p, 'Automatic')
  await click(p, 'Start driving')
  const box = p.locator('dialog input[type=checkbox]')
  await box.check()
  await p.locator('dialog button.cta').click()
  await p.locator('.driveNav,.loading .cta,.screenUnavailable').first().waitFor({ timeout: 60000 })
  return p.locator('.driveNav').isVisible()
}
async function state(p) {
  return p.evaluate(() => ({
    speed: document.querySelector('.speed strong')?.textContent,
    gear: document.querySelector('.gearbox .on')?.textContent,
    time: document.querySelector('.mini')?.innerText,
    yaw: document.querySelector('canvas.front')?.dataset.yaw,
    prompt: document.querySelector('.driveNav')?.innerText,
    players: document.querySelectorAll('canvas[id^=hodgson-]').length,
  }))
}
try {
  for (const chunk of ['DriveScreen', 'Approach']) {
    await scenario(chunk, async (p, check) => {
      const pattern = '**/assets/' + chunk + '-*.js'
      await p.route(pattern, (r) => r.abort('internetdisconnected'))
      const open = async () => {
        if (chunk === 'DriveScreen') await start(p)
        else {
          await p.locator('.heroLink').click()
          await click(p, 'Driver view')
        }
      }
      await open()
      await p.locator('.screenUnavailable[role=alert]').waitFor()
      await p.unroute(pattern)
      await click(p, 'Reload page')
      await p.locator('.heroLink').waitFor()
      await open()
      await p
        .locator(chunk === 'DriveScreen' ? '.driveNav' : '.approach button')
        .first()
        .waitFor()
      check('Reload recovers a missing ' + chunk + ' module', true)
    })
  }
  await scenario('guest-tabs', async (p, check) => {
    const other = await p.context().newPage()
    // Simulate a suspended tab that missed the first change notification.
    await other.addInitScript(() =>
      window.addEventListener('storage', (e) => e.stopImmediatePropagation()),
    )
    await other.goto(base)
    await other.locator('.heroLink').waitFor()
    for (const tab of [p, other]) {
      await tab.bringToFront()
      assert.ok(await start(tab, tab === other))
      if (tab === other) {
        await tab.evaluate(() => {
          window.maxYaw = 0
          const observer = new MutationObserver(() => {
            window.maxYaw = Math.max(
              window.maxYaw,
              Number(document.querySelector('canvas.front')?.dataset.yaw || 0),
            )
            if (document.querySelector('.guide')?.textContent.includes('✓ Blind spot')) {
              window.yawAtCredit = window.maxYaw
              observer.disconnect()
            }
          })
          observer.observe(document.querySelector('.cab'), {
            attributes: true,
            childList: true,
            characterData: true,
            subtree: true,
          })
        })
        await tab.keyboard.press('Shift+e', { delay: 60 })
        await tab.waitForFunction(() => window.yawAtCredit !== undefined)
        const yaw = await tab.evaluate(() => window.yawAtCredit)
        check('Brief blind spot tap reaches the shoulder before credit', yaw >= 1.8, { yaw })
        await tab.keyboard.down('w')
        await tab.waitForFunction(() => document.querySelector('.mini').innerText.startsWith('1%'))
        await tab.keyboard.up('w')
        await tab.keyboard.press('Escape')
        const before = await tab.locator('.driveNav').innerText()
        await click(tab, 'Practise left L-parking')
        await tab.locator('.yardMap').waitFor()
        await tab.keyboard.press('Escape')
        await click(tab, 'Return to road checkpoint · assisted')
        await tab.locator('.yardMap').waitFor({ state: 'detached' })
        const after = await tab.locator('.driveNav').innerText()
        check('Parking detour preserves distance to the next junction', before === after, {
          before,
          after,
        })
      }
      await tab.keyboard.press('Escape')
      await click(tab, 'End drive & view report')
      await tab.getByText('Saved on this device').waitFor()
    }
    await other.close()
    await p.reload()
    await click(p, 'History')
    const rows = await p.locator('.hist').allInnerTexts()
    check(
      'Both guest reports survive a stale tab save',
      rows.length === 2 &&
        rows.some((row) => row.includes('1A')) &&
        rows.some((row) => row.includes('2A')),
      rows,
    )
  })
  for (const [name, pattern] of [
    ['loader', '**/Web.loader.js*'],
    ['framework', '**/Web.framework.js*'],
    ['survey', '**/assets/car-*.bytes'],
  ]) {
    await scenario(name, async (p, check) => {
      let attempts = 0
      await p.route(pattern, (r) => (++attempts === 1 ? r.abort('failed') : r.continue()))
      const first = await start(p)
      check(
        'One failed request gives an actionable error',
        !first && attempts === 1,
        await p.locator('body').innerText(),
      )
      if (first) return
      await shot(p, name + '-error')
      await click(p, 'Retry')
      await p.locator('.driveNav,.loading .cta').first().waitFor({ timeout: 60000 })
      const ok = await p.locator('.driveNav').isVisible()
      check('Start again after connection returns', ok, { attempts })
      if (!ok) {
        await p.reload()
        check('Full page reload recovers', await start(p), { attempts })
      }
    })
  }
  await scenario('interruptions', async (p, check) => {
    await shot(p, 'setup')
    const button = await p.getByText('Start driving', { exact: true }).first().boundingBox()
    check(
      'Start driving fits at 1280 × 720 without scrolling',
      button && button.y + button.height <= 720,
      button,
    )
    await click(p, 'Manual')
    const manual = await p.getByText('Start driving', { exact: true }).first().boundingBox()
    check('Manual setup fits without scrolling', !!manual && manual.y + manual.height <= 720, manual)
    assert.ok(await start(p))
    await shot(p, 'first-drive')
    // A car can gain speed downhill with no throttle. Read the commands
    // handed to the Unity powertrain, without changing the simulation.
    await p.evaluate(() => {
      const set = Float64Array.prototype.set
      Float64Array.prototype.set = function (values, ...args) {
        if (this.length === 33 && values[0] === 1 / 120)
          window.commands = { throttle: values[2], steer: values[4] }
        return set.call(this, values, ...args)
      }
    })
    await p.context().setOffline(true)
    if (await p.locator('.speed button.red').count()) await p.keyboard.press('Space')
    await p.keyboard.down('w')
    await p.waitForFunction(() => Number(document.querySelector('.speed strong')?.textContent) > 5)
    await p.keyboard.press('r')
    await p.waitForTimeout(120)
    const moving = await state(p)
    check(
      'Reject reverse at speed while offline',
      moving.gear === 'D' && Number(moving.speed) > 0,
      moving,
    )
    await p.keyboard.down('a')
    await p.keyboard.down('q')
    await p.evaluate(() => window.dispatchEvent(new Event('blur')))
    await p.getByText('Resume drive').waitFor()
    const paused = await state(p)
    await p.waitForTimeout(1550)
    check(
      'Pause on blur freezes the clock and vehicle',
      JSON.stringify(paused) === JSON.stringify(await state(p)),
      paused,
    )
    await click(p, 'Resume drive')
    await p.waitForTimeout(850)
    const resumed = await state(p)
    const commands = await p.evaluate(() => window.commands)
    check(
      'Throttle and steering clear on blur and the glance recentres',
      Number(resumed.yaw) === 0 && commands?.throttle === 0 && commands?.steer === 0,
      { commands, resumed },
    )
    for (const k of ['q', 'a', 'w']) await p.keyboard.up(k)
    await p.keyboard.down('s')
    await p.waitForFunction(() => document.querySelector('.speed strong')?.textContent === '0')
    await p.keyboard.up('s')
    await p.keyboard.press('Space')
    for (let i = 0; i < 4; i++) {
      await p.keyboard.press('m')
      await p.locator('dialog').waitFor()
      await click(p, 'Resume')
      await p.locator('dialog').waitFor({ state: 'detached' })
    }
    for (let i = 0; i < 5; i++)
      for (const k of ['q', 'e', 'x', 'Shift+e', 'Shift+q', 'z', 'c', 'v']) await p.keyboard.press(k)
    await p.waitForTimeout(1200)
    const stop = await state(p)
    check(
      'Four map cycles and 40 rapid keys return to one centred cockpit',
      Number(stop.yaw) === 0 && stop.players === 1 && stop.speed === '0',
      stop,
    )
    await p.keyboard.press('Escape')
    await click(p, 'End drive & view report')
    await p.getByText('Saved on this device').waitFor()
    await shot(p, 'report')
    await click(p, 'Replay')
    await p.locator('.playbar,.loading .cta').first().waitFor()
    const playable = await p.locator('.playbar').isVisible()
    check(
      'Locally saved replay can open offline',
      playable,
      await p.locator('.loading').allTextContents(),
    )
    if (!playable) await shot(p, 'offline-replay')
    await p.context().setOffline(false)
    await p.reload()
    await click(p, 'History')
    await p.locator('.hist').first().click()
    await click(p, 'Replay')
    await p.locator('.playbar').waitFor()
    check('Guest replay survives reload', true)
  })
  // Compare the same actions with and without a pause to read the controls.
  // A fresh observation can be required. Explain why in the report or prompt.
  for (const delay of [0, 6]) {
    await scenario('departure-' + delay, async (p, check) => {
      assert.ok(await start(p))
      await p.keyboard.press('e')
      await p.waitForTimeout(550)
      await p.keyboard.down('Shift')
      await p.keyboard.down('e')
      await p.waitForTimeout(500)
      await p.keyboard.up('e')
      await p.keyboard.up('Shift')
      await p.keyboard.press('c')
      await p.waitForTimeout(delay * 1000)
      if (delay)
        check(
          'Guide asks for a fresh check',
          (await p.locator('.guide').innerText()).includes('Recheck'),
        )
      if (!delay) {
        await p.getByText('Press W or ↑ to move off').waitFor()
        check('Departure guide explains how to move off', true)
      }
      await shot(p, 'ready-' + delay)
      if (await p.locator('.speed button.red').count()) await p.keyboard.press('Space')
      await p.keyboard.down('w')
      await p.waitForFunction(() => Number(document.querySelector('.speed strong')?.textContent) > 5)
      await p.keyboard.up('w')
      await p.keyboard.press('Escape')
      await click(p, 'End drive & view report')
      await p.getByText('Saved on this device').waitFor()
      const report = await p.locator('dialog').innerText()
      await shot(p, 'departure-' + delay)
      check('Correct signal on departure', report.includes('Moving off · Correct signal'))
      check(
        delay ? 'Distinguish stale observations from missing checks' : 'Credit recent observations',
        delay ? report.includes('Moving off · Check expired') : !/Moving off · Check/.test(report),
        report,
      )
    })
  }
  await scenario('graphics', async (p, check) => {
    assert.ok(await start(p, true))
    if (await p.locator('.speed button.red').count()) await p.keyboard.press('Space')
    await p.keyboard.down('w')
    await p.waitForFunction(() => Number(document.querySelector('.speed strong')?.textContent) > 6)
    await shot(p, 'context-before')
    const supported = await p.evaluate(() => {
      const canvas = document.querySelector('canvas[id^=hodgson-]')
      const gl = canvas.getContext('webgl2')
      const loss = gl?.getExtension('WEBGL_lose_context')
      if (!loss) return false
      window.loss = loss
      window.lose = () => loss.loseContext()
      window.framesPresented = 0
      const present = canvas.hodgson.present.bind(canvas.hodgson)
      canvas.hodgson.present = () => {
        window.framesPresented++
        present()
      }
      return true
    })
    assert.ok(supported, 'Missing WebGL loss extension')
    await p.keyboard.up('w')
    await p.waitForFunction(() => window.framesPresented > 0)
    const before = await state(p)
    await p.evaluate(() => window.lose())
    await p.waitForTimeout(600)
    const a = await state(p)
    await p.waitForTimeout(2600)
    const b = await state(p)
    await shot(p, 'context-lost')
    check(
      'Graphics loss suspends the drive or displays recovery',
      (await p.locator('.loading .cta').isVisible()) && !b.time && !a.time,
      { a, b },
    )
    await p.evaluate(() => {
      window.framesPresented = 0
      window.loss.restoreContext()
    })
    await p.waitForTimeout(5000)
    await shot(p, 'context-restored')
    const frames = await p.evaluate(() => window.framesPresented)
    check(
      'After graphics recovery, frames resume or player sees instructions',
      frames > 0 || (await p.locator('.loading,dialog').count()) > 0,
      { frames },
    )
    await click(p, 'Retry')
    await p.getByText('Resume drive').waitFor({ timeout: 60000 })
    const recovered = await state(p)
    check(
      'Recovery restores the paused drive without advancing the clock',
      recovered.players === 1 &&
        recovered.gear === before.gear &&
        Number(recovered.speed) > 0 &&
        Math.abs(Number(recovered.time.split(':').pop()) - Number(before.time.split(':').pop())) <= 1,
      { before, recovered },
    )
    await click(p, 'Resume drive')
    await p.waitForFunction(
      (time) => document.querySelector('.mini')?.innerText !== time,
      recovered.time,
    )
    check('Drive resumes after graphics recovery', true)
  })
  await scenario('storage', async (p, check) => {
    await p.evaluate(() => localStorage.setItem('history', '{"version":0}'))
    await p.reload()
    await p.waitForLoadState('networkidle')
    check(
      'Unexpected saved history shape still allows starting',
      await p.getByText('Start driving', { exact: true }).first().isVisible(),
    )
    await p.evaluate(() =>
      localStorage.setItem(
        'history',
        JSON.stringify([
          null,
          { when: 4 },
          {
            when: 1,
            c: { van: false, manual: false, mode: 'guided' },
            metres: 100,
            time: 20,
            events: [],
            frames: [],
          },
        ]),
      ),
    )
    await p.reload()
    await click(p, 'History')
    check('Mixed guest history retains the usable report', (await p.locator('.hist').count()) === 1)
  })
} finally {
  await writeFile(out + '/outcomes.json', JSON.stringify(results, null, 2))
  await browser.close()
}
if (results.some((r) => !r.ok)) process.exitCode = 1
