// Usage: node scripts/shot.mjs <url> <outPrefix> <sectionId,...> [w] [h]
// Screenshots the portfolio at each listed section (skips the intro gate) and prints console errors.
import { chromium } from 'playwright'

const [url, out, ids, w = '1440', h = '900'] = process.argv.slice(2)
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: +w, height: +h } })
const errors = []
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('pageerror', (e) => errors.push(String(e)))
await page.goto(url, { waitUntil: 'load' })
await page.waitForTimeout(1500)
await page.locator('.gate-skip').click().catch(() => {})
for (const id of ids.split(',')) {
  await page.evaluate((id) => {
    document.documentElement.style.scrollBehavior = 'auto'
    const el = document.getElementById(id)
    scrollTo(0, el.offsetTop + el.offsetHeight / 2 - innerHeight / 2)
  }, id)
  await page.waitForTimeout(+(process.env.WAIT ?? 3200))
  await page.mouse.move(+w * 0.72, +h * 0.45)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${out}-${id}.png` })
}
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'OK: no console errors')
await browser.close()
