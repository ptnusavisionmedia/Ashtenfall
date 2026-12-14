// Exercise the offline build through the mouse, keyboard and UI without modifying game state.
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
  assert.equal(await page.getAttribute('html', 'lang'), 'en')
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
  const mouse = page.mouse
  const right = { button: 'right' }
  await mouse.move(640, 360)
  await page.evaluate(() => {
    window.addEventListener('contextmenu', (e) => {
      if (!e.defaultPrevented) console.error('Browser menu opened over duel')
    })
  })
  const events = new Map([
    [1, '+w'],
    [108, '-w'],
    [116, '+f'],
    [121, '-f'],
    [124, 'middle'],
    [155, 'k'],
    [186, 'k'],
    [269, 'right'],
    [275, 'left'],
    [291, 'k'],
    [337, '+a Space'],
    [338, '-a'],
    [360, '+w'],
    [378, '-w k'],
    [415, 'right'],
    [421, 'left'],
    [458, 'k'],
  ])
  for (let frame = 1; frame <= 560; ) {
    const event = events.get(frame)
    if (event)
      for (const k of event.split(' ')) {
        if (['left', 'right', 'middle'].includes(k)) await mouse.click(640, 360, { button: k })
        else if (k[0] === '+') await key.down(k.slice(1))
        else if (k[0] === '-') await key.up(k.slice(1))
        else await key.press(k)
      }
    let n = 1
    while (n < 8 && !events.has(frame + n)) n++
    await advance(n)
    frame += n
    if (frame === 108) await snap('duel')
    if (frame === 337) await snap('rage')
  }
  await page.waitForTimeout(400)
  await snap('victory')
  console.log(await page.textContent('#summary'))
  assert.deepEqual(errors, [])
  assert.ok(await page.isVisible('#result'))
  assert.equal(await page.textContent('#ending'), 'Oath Fulfilled')
  assert.match(await page.textContent('#summary'), /3 perfect parries/)
  assert.equal(await page.evaluate(() => document.getElementById('life').style.transform), 'scaleX(1)')
  await key.press('Enter')
  await advance(2)
  await advance(1)
  assert.ok(await page.isVisible('#hud'))
  assert.equal(await page.textContent('#potions'), '3')
  await key.press('Escape')
  assert.ok(await page.isVisible('#pause'))
  await key.press('Escape')
  assert.ok(await page.isVisible('#hud'))

  // Press and release the left button while still holding the right one.
  await key.down('w')
  await advance(107)
  await key.up('w')
  await advance(8)
  await mouse.down(right)
  await advance(8)
  await mouse.down()
  await mouse.up()
  await mouse.up(right)
  await advance(10)
  assert.equal(await page.textContent('#enemyHp'), '1290')

  // Holding early blocks the first thrust. Releasing during pause must
  // clear the held button and leave the player vulnerable on resume.
  for (const pause of [false, true]) {
    await key.press('Escape')
    await page.click('#pause [data-go=home]')
    await key.press('Enter')
    await advance(2)
    await advance(1)
    await key.down('w')
    await advance(107)
    await key.up('w')
    await mouse.move(640, 360)
    await mouse.down(right)
    await advance(9)
    if (pause) {
      await key.press('Escape')
      await mouse.up(right)
      await key.press('Escape')
    }
    await advance(7)
    if (!pause) await mouse.up(right)
    const bar = (id) => page.locator(id).evaluate((el) => el.style.transform)
    assert.equal(await bar('#life'), pause ? 'scaleX(0.73)' : 'scaleX(1)')
    assert.equal(await bar('#stamina'), pause ? 'scaleX(1)' : 'scaleX(0.77)')
    assert.equal(await page.textContent('#enemyHp'), '1450')
  }

  // Release an old mouse click after a defensive cancel. Only a click
  // that starts after the cancel should spend stamina on another swing.
  await key.press('Escape')
  await page.click('#pause [data-go=home]')
  await key.press('Enter')
  await advance(2)
  await advance(1)
  const stamina = () => page.locator('#stamina').evaluate((el) => el.style.transform)
  await key.press('k')
  await advance(2)
  await mouse.move(640, 360)
  await mouse.down()
  await key.press('f')
  await advance(1)
  await mouse.up()
  await advance(1)
  assert.equal(await stamina(), 'scaleX(0.73)')
  await mouse.click(640, 360)
  await advance(1)
  assert.equal(await stamina(), 'scaleX(0.59)')

  await mouse.down()
  await key.press('Space')
  await advance(12)
  await mouse.up()
  await advance(4)
  assert.equal(await stamina(), 'scaleX(0.4)')

  // The right-button chord must also interrupt a still-held middle-button heavy.
  await advance(90)
  const middle = { button: 'middle' }
  await mouse.down(middle)
  await advance(1)
  await mouse.down(right)
  await advance(1)
  await mouse.up(middle)
  await mouse.up(right)
  await mouse.click(640, 360)
  await advance(1)
  assert.equal(await stamina(), 'scaleX(0.59)')
  assert.deepEqual(errors, [])
  console.log('Offline duel, retry, pause, mouse parry, counter, block and guard release checks passed.')
} finally {
  await browser.close()
}
