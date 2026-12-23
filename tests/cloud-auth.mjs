import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(12000)
  await page.route('**/src/cloud.ts*', async (r) => {
    const response = await r.fetch()
    const source = (await response.text())
      .replace('import.meta.env.VITE_SUPABASE_URL', "'https://hodgson-test.supabase.co'")
      .replace('import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY', "'sb_publishable_mock'")
    await r.fulfill({ response, body: source })
  })
  await page.route('https://hodgson-test.supabase.co/**', (r) => r.fulfill({ body: 'mock' }))
  await page.goto(process.env.BASE_URL ?? 'http://127.0.0.1:5173')
  await page
    .locator('nav button')
    .filter({ hasText: /History|紀錄/ })
    .first()
    .click()
  const urlPromise = page.waitForRequest('**/auth/v1/authorize?**')
  await page.getByRole('button', { name: /Google/ }).click()
  const params = new URL((await urlPromise).url()).searchParams
  assert.equal(params.get('provider'), 'google')
  assert.equal(params.get('code_challenge_method')?.toLowerCase(), 's256')
  assert.ok(params.get('code_challenge'))
  console.log('Google OAuth PKCE redirect passed')
} finally {
  await browser.close()
}
