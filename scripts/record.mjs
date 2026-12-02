// Deterministic page recorder: virtual clock + frame-by-frame screenshots -> smooth 30 fps H.264.
// Usage: node scripts/record.mjs <url> <out.mp4> <width> <height> [seconds]
//   width/height = output pixels; the page is laid out at half size with deviceScaleFactor 2.
//   seconds omitted -> window.__tourDuration (set by the page) + 0.5 s.
// Pages may expose window.__startTour() (called at t=0) and window.__onFrame(t) (async, e.g. seek videos).
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'

const [url, out, w, h, secsArg] = process.argv.slice(2)
const FPS = 30
const W = +w
const H = +h

const clock = () => {
  let now = 0
  const start = Date.now()
  let queue = []
  let id = 0
  performance.now = () => now
  Date.now = () => start + now
  window.requestAnimationFrame = (cb) => (queue.push({ id: ++id, cb }), id)
  window.cancelAnimationFrame = (i) => (queue = queue.filter((q) => q.id !== i))
  window.__advance = async (ms) => {
    now += ms
    const run = queue
    queue = []
    for (const q of run) {
      try {
        q.cb(now)
      } catch (e) {
        console.error(e)
      }
    }
    if (window.__onFrame) await window.__onFrame(now / 1000)
  }
}

const browser = await chromium.launch({
  channel: 'chrome',
  headless: process.env.HEADLESS === '1',
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling'],
})
const page = await browser.newPage({ viewport: { width: W / 2, height: H / 2 }, deviceScaleFactor: 2 })
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
await page.addInitScript(clock)
await page.goto(url, { waitUntil: 'load' })
const log = (m) => process.env.DEBUG && console.log(m)
log('loaded')

// Let the page boot on virtual time until it reports ready.
for (let i = 0; i < 900; i++) {
  if (await page.evaluate(() => window.__ready === true)) break
  await page.evaluate((ms) => window.__advance(ms), 1000 / FPS)
  await page.waitForTimeout(15)
}
log('boot done')
const secs = secsArg ? +secsArg : ((await page.evaluate(() => window.__tourDuration)) ?? 20) + 0.5
await page.evaluate(() => window.__startTour?.())
const cdp = await page.context().newCDPSession(page)

const ff = spawn('ffmpeg', [
  '-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
  '-vf', `scale=${W}:${H}:flags=lanczos,format=yuv420p`,
  '-c:v', 'libx264', '-g', process.env.GOP ?? '60', '-preset', 'medium', '-crf', process.env.CRF ?? '18', '-movflags', '+faststart', out,
], { stdio: ['pipe', 'inherit', 'inherit'] })

const total = Math.round(secs * FPS)
const T0 = Date.now()
for (let f = 0; f < total; f++) {
  await page.evaluate((ms) => window.__advance(ms), 1000 / FPS)
  log('adv ' + f + ' ' + (Date.now() - T0))
  // CDP capture: page.screenshot() waits on requestAnimationFrame, which the virtual clock owns.
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 })
  const buf = Buffer.from(data, 'base64')
  log('cap ' + f + ' ' + (Date.now() - T0))
  if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r))
  if (f % 150 === 0) process.stdout.write(`frame ${f}/${total}\n`)
}
ff.stdin.end()
await new Promise((r) => ff.on('close', r))
await browser.close()
console.log(`${out}: ${total} frames (${secs}s)${errors.length ? '\nERRORS:\n' + errors.join('\n') : ''}`)
