import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const base = process.env.BASE_URL ?? 'http://localhost:4173/'
  await page.goto(new URL('/learner.svg', base).href)
  await page.evaluate(async () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({
      when: 20 - i,
      c: { van: false, manual: false, mode: 'guided' },
      time: 30,
      metres: 40,
      events: [],
      frames: [],
    }))
    localStorage.setItem('history', JSON.stringify(rows))
    await new Promise((resolve, reject) => {
      const request = indexedDB.open('hodgson', 1)
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore('replays')
        for (const row of rows) store.put([], row.when)
      }
      request.onsuccess = () => {
        request.result.close()
        resolve()
      }
      request.onerror = reject
    })
  })
  await page.goto(base)
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('history')).length === 10)
  const expected = Array.from({ length: 10 }, (_, i) => 20 - i)
  assert.deepEqual(
    await page.evaluate(() => JSON.parse(localStorage.getItem('history')).map((x) => x.when)),
    expected,
  )
  await page.waitForFunction(
    () =>
      new Promise((resolve) => {
        const request = indexedDB.open('hodgson')
        request.onsuccess = () => {
          const keys = request.result.transaction('replays').objectStore('replays').getAllKeys()
          keys.onsuccess = () => resolve(keys.result.join(',') === '11,12,13,14,15,16,17,18,19,20')
          request.result.close()
        }
      }),
  )
  console.log('Guest history and replay retention passed')
} finally {
  await browser.close()
}
