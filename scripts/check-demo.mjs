// Usage: node scripts/check-demo.mjs <url> <out.png> [width] [height]
// Opens the page in system Chrome with WebGL, waits for window.__ready (or 12 s),
// saves a screenshot and prints console errors / page errors.
import { chromium } from 'playwright'

const [url, out, w = '1440', h = '900'] = process.argv.slice(2)
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: +w, height: +h } })
const errors = []
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('pageerror', (e) => errors.push(String(e)))
await page.goto(url, { waitUntil: 'load' })
await page.waitForFunction(() => window.__ready === true, null, { timeout: +(process.env.READY_MS ?? 45000) }).catch(() => errors.push('window.__ready not set in time'))
await page.waitForTimeout(2500)
await page.screenshot({ path: out })
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'OK: no console errors')
await browser.close()
