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
    [108, '-w'],
    [116, '+f'],
    [121, '-f'],
    [124, 'k'],
    [155, 'k'],
    [186, 'k'],
    [245, '+f'],
    [250, '-f'],
    [253, 'k'],
    [293, 'k'],
    [377, '+w Space'],
    [378, '-w'],
    [396, 'k'],
    [436, '+f'],
    [441, '-f'],
    [453, 'k'],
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
    if (frame === 108) await snap('duel')
    if (frame === 377) await snap('rage')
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

  // Release guard between rendered frames, then follow the parry with a light attack.
  await key.down('w')
  await advance(107)
  await key.up('w')
  await advance(8)
  await key.press('f')
  await advance(8)
  await key.press('j')
  await advance(10)
  assert.equal(await page.textContent('#enemyHp'), '1290')
  assert.deepEqual(errors, [])
  console.log('Offline duel, retry, pause and tap-parry counter checks passed.')
} finally {
  await browser.close()
}
