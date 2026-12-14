// Exercise the offline build through its keyboard and UI without modifying game state.
// This replay uses a fixed 34 ms frame interval so that parries are reproducible.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ channel: process.env.BROWSER || 'msedge', headless: true })
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, offline: true })
  page.on('pageerror', (err) => errors.push(String(err)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push('External asset ' + r.url())
  })
  await page.addInitScript(() => {
    let queue = [],
      clock = 0
    window.requestAnimationFrame = (cb) => queue.push(cb)
    window.advanceFrames = (n) => {
      for (let i = 0; i < n; i++) {
        clock += 34
        const tasks = queue
        queue = []
        for (const fn of tasks) fn(clock)
      }
    }
  })
  await page.goto(new URL('../dist/Ashenfall.html', import.meta.url).href)
  await page.evaluate(() => document.fonts.ready)
  const advance = (n) => page.evaluate((count) => window.advanceFrames(count), n)
  const key = page.keyboard
  const snap = async (name) => {
    if (process.env.CAPTURE) await page.screenshot({ path: '.cache/' + name + '.jpg', quality: 93 })
  }
  await advance(2)
  await key.press('ArrowUp')
  await key.press('Enter')
  assert.ok(await page.isVisible('#settings'))
  await page.evaluate(() => {
    const el = document.getElementById('fps')
    el.value = '30'
    el.dispatchEvent(new Event('input'))
  })
  await key.press('Escape')
  await key.press('Enter')
  await advance(2)
  await advance(1)
  assert.ok(await page.isVisible('#hud'))
  const events = new Map([
    [1, '+w'],
    [106, '-w'],
    [115, '+f'],
    [119, '-f'],
    [122, 'k'],
    [153, 'k'],
    [184, 'k'],
    [243, '+f'],
    [248, '-f'],
    [251, 'k'],
    [291, 'k'],
    [375, '+w Space'],
    [376, '-w'],
    [394, 'k'],
    [434, '+f'],
    [439, '-f'],
    [451, 'k'],
  ])
  for (let frame = 1; frame <= 560; ) {
    const event = events.get(frame)
    if (event)
      for (const k of event.split(' ')) {
        if (k[0] === '+') await key.down(k.slice(1))
        else if (k[0] === '-') await key.up(k.slice(1))
        else await key.press(k)
      }
    let n = 1
    while (n < 8 && !events.has(frame + n)) n++
    await advance(n)
    frame += n
    if (frame === 106) await snap('duel')
    if (frame === 375) await snap('rage')
  }
  await page.waitForTimeout(400)
  await snap('victory')
  console.log(await page.textContent('#summary'))
  assert.deepEqual(errors, [])
  assert.ok(await page.isVisible('#result'))
  assert.equal(await page.textContent('#ending'), 'Sumpah Terpenuhi')
  assert.match(await page.textContent('#summary'), /3 tangkisan/)
  await key.press('Enter')
  await advance(2)
  await advance(1)
  assert.ok(await page.isVisible('#hud'))
  assert.equal(await page.textContent('#potions'), '3')
  await key.press('Escape')
  assert.ok(await page.isVisible('#pause'))
  await key.press('Escape')
  assert.ok(await page.isVisible('#hud'))
  console.log('Offline duel, retry and pause checks passed.')
} finally {
  await browser.close()
}
