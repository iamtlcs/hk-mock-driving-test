import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch()
try {
  for (const width of [390, 1280])
    for (const locale of ['en-HK', 'zh-HK']) {
      const page = await browser.newPage({ locale, viewport: { width, height: 844 } })
      page.setDefaultTimeout(12000)
      await page.goto(process.env.BASE_URL || 'http://localhost:5173')
      await page
        .locator('nav button')
        .filter({ hasText: /History|紀錄/ })
        .first()
        .click()
      const dialog = page.locator('dialog')
      const text = await dialog.innerText()
      const zh = locale === 'zh-HK'
      for (const phrase of zh
        ? ['成功儲存到雲端起計', '刪除最舊的一份', '刪除最舊的一段', '行程開始後 7 日內']
        : [
            'saved to the cloud',
            'removes the oldest report',
            'removes the oldest replay',
            'within 7 days of starting the drive',
          ])
        assert.ok(text.includes(phrase), phrase)
      for (const phrase of zh
        ? ['10 份', '不設期限', '15 日', '3 段', '7 日', '停止並儲存', '電郵', '相片', '通訊錄']
        : [
            '10 reports',
            'no time limit',
            '15 days',
            '3 replays',
            '7 days',
            'Stop & save',
            'email',
            'photo',
            'contacts',
          ])
        assert.ok(text.includes(phrase), phrase)
      assert.ok(
        text.indexOf('Supabase Auth') >= 0 &&
          text.indexOf('Supabase Auth') < text.indexOf(zh ? '使用 Google 登入' : 'Sign in with Google'),
      )
      assert.ok(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth))
      await dialog.getByRole('button', { name: /Google/ }).scrollIntoViewIfNeeded()
      await page.keyboard.press('Escape')
      await page
        .getByRole('button', { name: zh ? '開始駕駛' : 'Start driving', exact: true })
        .first()
        .click()
      const notice = await dialog.innerText()
      assert.ok(notice.includes('WebGL 2') && notice.includes(zh ? '硬件加速' : 'hardware acceleration'))
      assert.ok(notice.includes(zh ? '訪客紀錄' : 'Guest history'))
      assert.ok(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth))
      await dialog.locator('input[type=checkbox]').scrollIntoViewIfNeeded()
      console.log(width, locale, 'passed')
      await page.close()
    }
} finally {
  await browser.close()
}
