import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = process.env.BASE_URL || 'http://localhost:4173/'
const browser = await chromium.launch()
try {
  // Social crawlers should see the card before the app loads.
  const crawler = await browser.newPage({ javaScriptEnabled: false })
  await crawler.goto(url)
  const image = await crawler.locator('meta[property="og:image"]').getAttribute('content')
  assert.equal(new URL(image).protocol, 'https:')
  const response = await crawler.request.get(new URL(new URL(image).pathname, url).href)
  assert.equal(response.headers()['content-type'], 'image/jpeg')
  await crawler.close()

  for (const locale of ['zh-HK', 'zh-TW', 'zh-Hant', 'zh-Hant-HK', 'en-HK', 'en-US', 'zh-CN']) {
    const page = await browser.newPage({ locale })
    const zh = !['en-HK', 'en-US', 'zh-CN'].includes(locale)
    await page.goto(url)
    await page.getByRole('button', { name: zh ? 'EN' : '繁中', exact: true }).waitFor()
    assert.equal(await page.locator('html').getAttribute('lang'), zh ? 'zh-HK' : 'en', locale)
    if (locale === 'zh-HK' || locale === 'en-HK') {
      await page.getByRole('button', { name: zh ? 'EN' : '繁中', exact: true }).click()
      await page.reload()
      await page.getByRole('button', { name: zh ? '繁中' : 'EN', exact: true }).waitFor()
    }
    console.log(locale, 'passed')
    await page.close()
  }
} finally {
  await browser.close()
}
