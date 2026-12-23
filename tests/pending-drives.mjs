// Against Vite. Replace only the simulator and Auth; exercise the actual
// Supabase HTTP client against intercepted endpoints, never a live project.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ locale: 'en-US' })
  page.setDefaultTimeout(12000)
  const base = process.env.BASE_URL || 'http://127.0.0.1:5173'
  let user = 'first',
    status = 503,
    uploads = 0,
    committed = false
  await page.route('**/src/cloud.ts*', async (r) => {
    const src = await (await r.fetch()).text()
    await r.fulfill({
      contentType: 'application/javascript',
      body:
        src
          .replace('import.meta.env.VITE_SUPABASE_URL', "'https://hodgson-test.supabase.co'")
          .replace('import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY', "'sb_publishable_mock'") +
        `\ncloud.auth.onAuthStateChange = callback => {
      callback('INITIAL_SESSION',${user ? JSON.stringify({ user: { id: user, email: user + '@example.com' } }) : 'null'})
      return {data:{subscription:{unsubscribe(){}}}}
    }`,
    })
  })
  await page.route('**/src/DriveScreen.tsx*', (r) =>
    r.fulfill({
      contentType: 'application/javascript',
      body: `
 import React from '/node_modules/.vite/deps/react.js'
 export default function Screen({finish,c}) {
 return React.createElement('button',{onClick:()=>finish({when:Date.now(),frames:[{time:0}],c,time:1,metres:12,events:[]})},'Finish test')
 }`,
    }),
  )
  await page.route('https://hodgson-test.supabase.co/**', (r) => {
    const url = new URL(r.request().url())
    if (url.pathname.includes('/rest/'))
      return r.fulfill({
        json: committed && url.searchParams.has('started_ms') ? [{ started_ms: 1 }] : [],
      })
    uploads++
    return r.fulfill({ status, json: { ok: status === 200 } })
  })
  const text = (s) => page.getByText(s, { exact: true }).first()
  const start = async () => {
    await text('Start driving').click()
    const dialog = page.locator('dialog')
    await dialog.getByRole('checkbox').check()
    await dialog.locator('button.cta').click()
    await text('Finish test').click()
  }
  const history = () =>
    page
      .locator('nav button')
      .filter({ hasText: /History/ })
      .click()
  const keys = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          const req = indexedDB.open('hodgson-pending')
          req.onsuccess = () => {
            const q = req.result.transaction('uploads').objectStore('uploads').count()
            q.onsuccess = () => resolve(q.result)
            req.result.close()
          }
        }),
    )
  await page.goto(base)
  await start()
  await page.getByText(/Retrying automatically/).waitFor()
  assert.equal(await keys(), 1)
  status = 200
  await text('Saved to cloud').waitFor()
  assert.equal(uploads, 2)
  assert.equal(await keys(), 0)
  await page.keyboard.press('Escape')
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true }),
  )
  await start()
  await page.getByText(/Waiting for connection/).waitFor()
  assert.equal(await keys(), 1)
  assert.equal(
    await page.evaluate(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))),
    true,
  )
  await text('Sync later').click()
  await text('Resume sync').waitFor()
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
    window.dispatchEvent(new Event('online'))
  })
  await page.waitForTimeout(250)
  assert.equal(uploads, 2)
  user = 'second'
  await page.reload()
  await history()
  await page.getByText('second@example.com').waitFor()
  assert.equal(uploads, 2)
  assert.equal(await keys(), 1)
  user = 'first'
  status = 403
  await page.reload()
  await history()
  await page.getByText(/Sign back in/).waitFor()
  await text('View pending report').click()
  await text('Replay').waitFor()
  status = 200
  committed = true
  await text('Retry now').click()
  await text('Saved to cloud').waitFor()
  assert.equal(uploads, 3)
  assert.equal(await keys(), 0)
  assert.equal(
    await page.evaluate(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))),
    true,
  )
  await page.keyboard.press('Escape')
  committed = false
  status = 413
  await start()
  await page.getByText(/could not be uploaded/).waitFor()
  assert.equal(await text('Retry save').count(), 0)
  assert.equal(await keys(), 1)
  page.once('dialog', (dialog) => dialog.accept())
  await text('Discard pending save').click()
  await text('Discard pending save').waitFor({ state: 'detached' })
  assert.equal(await keys(), 0)
  await page.keyboard.press('Escape')
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true })
    const original = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      IDBObjectStore.prototype.put = original
      throw new DOMException('Full', 'QuotaExceededError')
    }
  })
  await start()
  await page.getByText(/Drive not saved/).waitFor()
  assert.equal(await text('Sync later').count(), 0)
  assert.equal(await keys(), 0)
  assert.equal(
    await page.evaluate(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))),
    false,
  )
  await text('Retry save').click()
  await text('Sync later').waitFor()
  assert.equal(await keys(), 1)
  await text('Sync later').click()
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true }),
  )
  status = 200
  await text('Resume sync').click()
  await text('Saved to cloud').waitFor()
  assert.equal(await keys(), 0)
  user = ''
  await page.reload()
  await start()
  await text('Saved on this device').waitFor()
  await page.keyboard.press('Escape')
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      IDBObjectStore.prototype.put = original
      throw new DOMException('Full', 'QuotaExceededError')
    }
  })
  await start()
  await page.getByText(/Local save incomplete/).waitFor()
  await text('Retry save').click()
  await text('Saved on this device').waitFor()
  console.log(
    'Upload rejection, discard, quota recovery passed. Automatic retry, offline backup, reload, isolation, auth recovery, acknowledgement and guest save passed',
  )
} finally {
  await browser.close()
}
