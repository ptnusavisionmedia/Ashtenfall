import './style.css'
import { Battle, BOSS_HP, clamp } from './combat.js'
import { Sound } from './audio.js'
import { World } from './world.js'
import { aim } from './motion.js'
import { GamepadInput } from './gamepad.js'

const $ = (id) => document.getElementById(id)
const all = (selector) => Array.from(document.querySelectorAll(selector))
const sound = new Sound()
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const settings = {
  quality: 'auto',
  fps: matchMedia('(pointer: coarse)').matches ? 30 : 60,
  shake: !reduced,
  sensitivity: 100,
  music: 45,
  sfx: 73,
  muted: false,
}
try {
  const saved = JSON.parse(localStorage.getItem('ashenfall') || '{}')
  for (const k of Object.keys(settings)) if (typeof settings[k] === typeof saved[k]) settings[k] = saved[k]
  if (!['auto', 'low', 'high'].includes(settings.quality)) settings.quality = 'auto'
  if (![30, 60].includes(settings.fps)) settings.fps = 30
  settings.sensitivity = clamp(settings.sensitivity, 40, 180)
} catch {}
const save = () => {
  try {
    localStorage.setItem('ashenfall', JSON.stringify(settings))
  } catch {}
}
let screen = 'titleScreen',
  world,
  battle,
  selected = 0,
  nav = []
let lastFrame = 0,
  duel = 0,
  renderAt = 0,
  returnTo = 'titleScreen',
  endTime = 0
const keys = new Set()
const joy = { x: 0, y: 0, id: null, sprint: false }
const controller = new GamepadInput()
let drag = null,
  guardPointer = null
const input = { x: 0, z: 0, guard: false, sprint: false }

// Fine radial engraving on the menu and HUD seal.
for (let i = 0; i < 72; i++) {
  if (i % 18 === 0 || (i > 23 && i < 49 && i % 3)) continue
  const ray = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  const l = i % 9 === 0 ? 64 : i % 3 === 0 ? 54 : 39 + (i % 4)
  ray.setAttribute('d', 'M-.64 -35L0 -' + l + 'L.64 -35Z')
  ray.setAttribute('transform', 'rotate(' + i * 5 + ')')
  ray.setAttribute('fill', '#e4bb71')
  ray.setAttribute('stroke', 'none')
  $('rays').appendChild(ray)
}
const jewel =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 24"><path stroke="#efd397" fill="none" d="M0 12h15l9-9 9 9h15M15 12l9 9 9-9"/><path fill="#f3d494" d="M18 12l6-6 6 6-6 6z"/></svg>'
document.documentElement.style.setProperty(
  '--jewel',
  'url("data:image/svg+xml,' + encodeURIComponent(jewel) + '")',
)

const ctx = $('embers').getContext('2d')
const motes = Array.from({ length: 95 }, () => ({
  x: Math.random(),
  y: Math.random(),
  size: Math.random() ** 2,
  phase: Math.random() * 8,
}))
function size() {
  $('embers').width = Math.min(innerWidth, 1440)
  $('embers').height = Math.round(($('embers').width * innerHeight) / innerWidth)
  world?.resize()
}
function embers(t) {
  const { width: w, height: h } = ctx.canvas
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = '#ffae55'
  ctx.shadowColor = '#ff5910'
  ctx.shadowBlur = 6
  for (const m of motes) {
    const u = reduced ? 0 : t
    const x = ((10 + m.x - ((u * (0.009 + 0.013 * m.size)) % 1)) % 1) * w
    const y = ((10 + m.y + Math.sin(m.phase + u) * 0.011 - ((u * 0.033) % 1)) % 1) * h
    ctx.globalAlpha = (0.37 + 0.29 * Math.sin(m.phase + u * 2)) * (0.35 + 0.92 * m.size)
    ctx.beginPath()
    ctx.ellipse(x, y, 0.55 + 2 * m.size, 0.38 + m.size, -0.68, 0, Math.PI * 2)
    ctx.fill()
  }
}

function syncSound() {
  sound.configure(settings)
  all('[data-go=sound]').forEach((button) => {
    button.querySelector('use').setAttribute('href', settings.muted ? '#silent' : '#sound')
    button.title = settings.muted ? 'Unmute sound' : 'Mute sound'
    button.setAttribute('aria-label', button.title)
  })
}
syncSound()
function qualityNote() {
  $('qualityNote').textContent = {
    auto: 'Resolution adjusts during play to keep movement smooth. Dynamic shadows stay on.',
    low: 'Simpler shadows and fewer particles. Choose 30 FPS to save power.',
    high: 'Detailed reflections and dynamic shadows at up to 2.15 megapixels.',
  }[settings.quality]
}
for (const k of ['quality', 'fps', 'music', 'sfx', 'sensitivity', 'shake']) {
  const el = $(k)
  if (k === 'shake') el.checked = settings[k]
  else el.value = settings[k]
  el.oninput = () => {
    settings[k] = k === 'shake' ? el.checked : k === 'quality' ? el.value : +el.value
    if (k === 'music' || k === 'sfx') {
      settings.muted = false
      syncSound()
    }
    if (k === 'quality' || k === 'fps') {
      world?.configure()
      qualityNote()
    }
    save()
  }
}
qualityNote()
function select(n, beep = true) {
  if (!nav.length) return
  const pos = (n + nav.length) % nav.length
  if (selected !== pos && beep) sound.play('hover')
  selected = pos
  nav.forEach((el, i) => el.classList.toggle('selected', i === pos))
}
function clearInput() {
  keys.clear()
  controller.clearGuard()
  guardPointer = null
  drag = null
  resetJoy()
  battle?.clearInput()
}
function show(next) {
  clearInput()
  document.activeElement?.blur()
  screen = next
  const overlay = !['titleScreen', 'hud', 'loading'].includes(next)
  $('loading').hidden = next !== 'loading'
  $('titleScreen').hidden = next !== 'titleScreen' && !(overlay && !battle)
  $('titleScreen').inert = next !== 'titleScreen'
  $('hud').hidden = next !== 'hud'
  $('overlay').hidden = !overlay
  all('.panel').forEach((el) => (el.hidden = el.id !== next))
  nav = all('#' + next + ' .choices button')
  select(0, false)
  lastFrame = 0
  if (next === 'hud') sound.scene(!battle.awake ? 'play' : battle.b.enraged ? 'rage' : 'battle')
  else if (next === 'pause') sound.scene('paused')
  else if (next === 'titleScreen') sound.scene('title')
}
let feedbackTime = 0,
  announceStart = 0
function note(message, seconds = 1.25) {
  $('feedback').textContent = message
  feedbackTime = battle.time + seconds
}
function announce(title) {
  $('announcement').textContent = title
  announceStart = battle.time
}
function emit(name, value) {
  world.effect(name, battle)
  switch (name) {
    case 'message':
      note(value)
      break
    case 'awaken':
      sound.scene('battle')
      sound.play('roar')
      announceStart = -10
      break
    case 'rage':
      sound.scene('rage')
      sound.play('roar')
      note('Burning eclipse · Roll through the flames!', 1.85)
      break
    case 'tell':
      if (value === 'nova') note('Flame wave incoming', 1.6)
      break
    case 'defeat':
    case 'victory':
      sound.scene(name)
      sound.play(name)
      endTime = battle.time
      break
    default:
      sound.play(name, battle, world.rig.yaw)
      if (name === 'stagger') note('Vael staggered · Strike now!', 1.65)
      if (name === 'parry') note('Perfect parry · Counter!', 0.55)
      if (name === 'impact' && battle.p.riposte) note('Riposte', 0.74)
      if (name === 'break') note('Guard broken')
  }
}
async function start() {
  show('loading')
  sound.play('start')
  // Let the loading frame paint before setting up WebGL for the first time.
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  try {
    if (!world) world = new World($('world'), settings)
    world.reset()
    battle = new Battle(emit, ++duel)
    feedbackTime = 0
    announce('Court of Dusk')
    const pos = world.draw(0, battle)
    hud(pos)
    show('hud')
  } catch (e) {
    console.error(e)
    $('reason').textContent = e.message?.includes('WebGL')
      ? 'Ashenfall needs WebGL 2. Enable hardware acceleration in your browser, then reopen the game.'
      : 'The arena could not load. Reload the game to try again.'
    battle = null
    show('error')
  }
}
const full = document.documentElement
if (!document.fullscreenEnabled) {
  document.querySelector('[data-go=fullscreen]').hidden = true
  document.querySelector('.actions i').hidden = true
}
document.addEventListener('fullscreenchange', () => {
  const button = document.querySelector('[data-go=fullscreen]')
  button.title = document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen'
  button.setAttribute('aria-label', button.title)
  button.querySelector('use').setAttribute('href', document.fullscreenElement ? '#shrink' : '#expand')
})
function go(to) {
  if (screen === 'loading') return
  sound.unlock()
  if (to !== 'sound') sound.play('choose')
  switch (to) {
    case 'start':
    case 'retry':
      start()
      break
    case 'resume':
      show('hud')
      break
    case 'pause':
      if (!battle.end) show('pause')
      break
    case 'home':
      battle = null
      show('titleScreen')
      break
    case 'guide':
    case 'settings':
      returnTo = screen
      show(to)
      break
    case 'back':
      show(returnTo)
      break
    case 'sound':
      settings.muted = !settings.muted
      syncSound()
      save()
      sound.play('choose')
      break
    case 'fullscreen':
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
      else full.requestFullscreen().catch(() => {})
      break
  }
}
for (const button of all('[data-go]')) {
  button.onclick = () => go(button.dataset.go)
  const highlight = () => {
    const n = nav.indexOf(button)
    if (n >= 0) select(n)
  }
  button.addEventListener('pointerenter', highlight)
  button.addEventListener('focus', highlight)
}
const actions = { KeyJ: 'attack', KeyK: 'heavy', KeyF: 'guard', KeyR: 'heal', Space: 'dodge', KeyQ: 'lock' }
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  const code = e.code
  if (code === 'Escape' && !e.repeat) {
    if (screen === 'hud') go('pause')
    else if (screen === 'pause') go('resume')
    else if (screen === 'guide' || screen === 'settings') go('back')
    return
  }
  if (screen === 'hud') {
    if (code === 'Tab') {
      e.preventDefault()
      return
    }
    // A key held through pause can send repeats without a new press.
    if (code === 'KeyF' && e.repeat) return
    keys.add(code)
    if (actions[code]) {
      e.preventDefault()
      if (!e.repeat) requestAction(actions[code])
    }
  } else if (nav.length && !e.target.matches('input,select')) {
    if (['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(code)) {
      e.preventDefault()
      sound.unlock()
      select(selected + (['ArrowUp', 'KeyW'].includes(code) ? -1 : 1))
      if (nav.includes(document.activeElement)) nav[selected].focus()
    } else if ((code === 'Enter' || code === 'Space') && !e.repeat) {
      if (e.target.matches('.actions button')) return
      e.preventDefault()
      nav[selected].click()
    }
  }
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('contextmenu', (e) => {
  // Some browsers dispatch this on release, after Esc has opened pause.
  if (battle) e.preventDefault()
})
addEventListener('resize', size)
function interrupt() {
  clearInput()
  if (screen === 'hud' && !battle.end) show('pause')
}
addEventListener('blur', interrupt)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) interrupt()
})

function resetJoy() {
  joy.id = null
  joy.x = joy.y = 0
  joy.sprint = false
  const stick = $('stick')
  stick.style.transform = stick.firstElementChild.style.transform = ''
  stick.classList.remove('sprinting')
}
function beginJoy(e) {
  const stick = $('stick')
  const r = stick.getBoundingClientRect()
  joy.id = e.pointerId
  joy.radius = Math.max(31, r.width * 0.37)
  const x = r.x + r.width / 2,
    y = r.y + r.height / 2
  const floating = Math.hypot(x - e.clientX, y - e.clientY) > r.width * 0.56
  joy.cx = floating ? e.clientX : x
  joy.cy = floating ? e.clientY : y
  stick.style.transform = 'translate(' + (joy.cx - x) + 'px,' + (joy.cy - y) + 'px)'
  moveJoy(e)
}
function moveJoy(e) {
  const x = (e.clientX - joy.cx) / joy.radius,
    y = (e.clientY - joy.cy) / joy.radius
  const length = Math.hypot(x, y)
  const gain = clamp((length - 0.12) / 0.88, 0, 1) / Math.max(0.001, length)
  joy.x = x * gain
  joy.y = y * gain
  joy.sprint = length > (joy.sprint ? 1.23 : 1.53)
  const stick = $('stick')
  stick.classList.toggle('sprinting', joy.sprint)
  stick.firstElementChild.style.transform =
    'translate(' + joy.x * joy.radius + 'px,' + joy.y * joy.radius + 'px)'
}
function raiseGuard(e) {
  guardPointer = e.pointerId
  requestAction('guard')
}
function beginDrag(e) {
  drag = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    moved: false,
    attackOnRelease: e.pointerType !== 'touch',
  }
}
function endDrag(e, released) {
  if (drag?.id !== e.pointerId) return
  if (released && drag.attackOnRelease && !drag.moved && screen === 'hud') requestAction('attack')
  drag = null
}
addEventListener('pointerdown', (e) => {
  if (screen !== 'hud' || battle.end) return
  const button = e.target.closest('button')
  if (button && !button.dataset.act) return
  e.preventDefault()
  e.target.setPointerCapture(e.pointerId)
  if (e.button === 2 || button?.dataset.act === 'guard') {
    raiseGuard(e)
  } else if (e.button === 1) {
    requestAction('heavy')
  } else if (button) {
    requestAction(button.dataset.act)
  } else if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.45) {
    if (joy.id === null) beginJoy(e)
  } else if (e.button === 0) beginDrag(e)
})
addEventListener('pointermove', (e) => {
  if (screen !== 'hud' || battle.end) return
  // With one mouse button already down, further button changes arrive as
  // pointermove. A counter can start before the player lets go of guard.
  if (e.pointerType === 'mouse' && e.button !== -1 && e.target.hasPointerCapture?.(e.pointerId)) {
    if (e.button === 2) {
      if (e.buttons & 2) raiseGuard(e)
      else guardPointer = null
    } else if (e.button === 0) {
      if (e.buttons & 1) beginDrag(e)
      else endDrag(e, true)
    } else if (e.button === 1 && e.buttons & 4) requestAction('heavy')
  }
  if (joy.id === e.pointerId) moveJoy(e)
  if (drag?.id === e.pointerId) {
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (drag.moved || Math.hypot(dx, dy) > 9) {
      drag.moved = true
      if (battle.lock) battle.request('lock')
      world.orbit(dx, dy)
      drag.x = e.clientX
      drag.y = e.clientY
    }
  }
})
function pointerEnd(e) {
  if (guardPointer === e.pointerId) guardPointer = null
  if (joy.id === e.pointerId) resetJoy()
  endDrag(e, e.type === 'pointerup' && e.button === 0)
}
addEventListener('pointerup', pointerEnd)
addEventListener('pointercancel', pointerEnd)
addEventListener('lostpointercapture', pointerEnd)

function readMovement() {
  const pad = controller.state
  const x = keys.has('KeyD') - keys.has('KeyA') + joy.x + pad.x
  const z = keys.has('KeyS') - keys.has('KeyW') + joy.y + pad.z
  // The locked movement basis follows the duel, independent of camera lag.
  const yaw = battle.lock ? aim(battle.p, battle.b) : world.rig.yaw
  const f = Math.max(Math.hypot(x, z), 1),
    s = Math.sin(yaw),
    c = Math.cos(yaw)
  input.x = (c * x + s * z) / f
  input.z = (c * z - s * x) / f
}
function requestAction(action) {
  // A click begun before a defensive input may still orbit the camera.
  // Its later release must not enqueue the old swing as a counterattack.
  if (drag && (action === 'guard' || action === 'dodge')) drag.attackOnRelease = false
  readMovement()
  const moving = Math.hypot(input.x, input.z) > 0.035
  battle.request(action, moving ? Math.atan2(-input.x, -input.z) : undefined)
}
function pollController(dt) {
  const lastPad = controller.index
  const pad = controller.poll(dt)
  if (lastPad !== controller.index) {
    $('padHint').hidden = controller.index < 0
    $('standardHint').hidden = controller.index >= 0
    if (lastPad >= 0 && screen === 'hud' && !battle.end) {
      show('pause')
      return
    }
  }
  const mode = screen
  for (const action of pad.pressed) {
    if (mode !== screen) return
    if (mode === 'hud') {
      if (action === 'pause') go('pause')
      else if (['lock', 'attack', 'heavy', 'guard', 'heal', 'dodge'].includes(action)) requestAction(action)
    } else if (action === 'down' || action === 'up') {
      select(selected + (action === 'down' ? 1 : -1))
    } else if (action === 'accept') nav[selected]?.click()
    else if ((action === 'pause' || action === 'back') && mode === 'pause') go('resume')
    else if (action === 'back' && (mode === 'guide' || mode === 'settings')) go('back')
  }
}
function getInput(dt) {
  const pad = controller.state
  const horizontal = keys.has('ArrowRight') - keys.has('ArrowLeft')
  const vertical = keys.has('ArrowDown') - keys.has('ArrowUp')
  if (battle.lock && (horizontal || vertical)) battle.request('lock')
  if (!battle.lock) world.orbit((horizontal + pad.lookX) * dt * 470, (vertical + pad.lookY) * dt * 390)
  input.guard = keys.has('KeyF') || guardPointer !== null || pad.guard
  input.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight') || joy.sprint || pad.sprint
}
function meter(id, val) {
  $(id).style.transform = 'scaleX(' + val + ')'
}
function hud(pos) {
  const { p, b, time, awake } = battle
  meter('life', p.hp / 100)
  meter('lifeDelay', p.hp / 100)
  meter('stamina', p.stamina / 100)
  $('hurt').style.opacity = p.flash
  if ($('potions').textContent !== String(p.flasks)) $('potions').textContent = p.flasks
  $('enemy').hidden = !awake
  $('lesson').hidden = awake
  $('target').hidden =
    !battle.lock || !awake || battle.end || Math.max(Math.abs(pos.x), Math.abs(pos.y), Math.abs(pos.z)) > 1
  if (!$('target').hidden) {
    $('target').style.left = (pos.x + 1) * 50 + '%'
    $('target').style.top = (1 - pos.y) * 50 + '%'
  }
  if (awake) {
    meter('enemyLife', b.hp / BOSS_HP)
    meter('enemyDelay', b.hp / BOSS_HP)
    meter('posture', b.poise / 100)
    if ($('enemyHp').textContent !== String(b.hp)) $('enemyHp').textContent = b.hp
  }
  $('feedback').style.opacity = clamp((feedbackTime - time) * 4, 0, 1)
  $('announcement').style.opacity = clamp(
    Math.min((time - announceStart) * 2, (announceStart + 3.1 - time) * 1.2),
    0,
    1,
  )
}
function results() {
  const win = battle.end === 'victory'
  $('ending').textContent = win ? 'Oath Fulfilled' : 'You Have Fallen'
  $('result').classList.toggle('defeat', !win)
  const m = Math.floor(battle.elapsed / 60)
  const s = String(Math.floor(battle.elapsed) % 60).padStart(2, '0')
  const duration = m + ':' + s
  let heading = 'Vael’s health  ·  ' + battle.b.hp + ' / ' + BOSS_HP
  if (win) {
    heading = 'Vael has fallen.'
    try {
      const key = 'ashenfall.best'
      const best = Number(localStorage.getItem(key))
      if (!best || battle.elapsed < best) {
        localStorage.setItem(key, String(battle.elapsed))
        heading = 'New personal best'
      } else {
        heading =
          'Personal best  ·  ' + Math.floor(best / 60) + ':' + String(Math.floor(best) % 60).padStart(2, '0')
      }
    } catch {}
  }
  $('summary').textContent =
    heading +
    '\n' +
    duration +
    '   ·   ' +
    battle.totalHits +
    (battle.totalHits === 1 ? ' hit' : ' hits') +
    '   ·   ' +
    battle.parries +
    (battle.parries === 1 ? ' perfect parry' : ' perfect parries')
  document.querySelector('[data-go=retry]').textContent = win ? 'Fight Again' : 'Try Again'
  show('result')
}
function frame(now) {
  requestAnimationFrame(frame)
  if (screen !== 'hud') {
    pollController(0)
    if (screen === 'hud') return
  }
  if (screen === 'titleScreen') {
    if (now - renderAt >= 1000 / 24) {
      renderAt = now
      embers(now / 1000)
    }
    return
  }
  if (screen !== 'hud') return
  const target = 1000 / settings.fps
  if (lastFrame && now < renderAt - 1.1) return
  const elapsed = lastFrame ? now - lastFrame : target
  renderAt = lastFrame ? Math.max(now + target * 0.45, renderAt + target) : now + target
  lastFrame = now
  const dt = Math.min(0.1, elapsed / 1000)
  pollController(dt)
  if (screen !== 'hud') return
  getInput(dt)
  const steps = Math.max(1, Math.ceil(dt * 120))
  for (let i = 0; i < steps; i++) {
    readMovement()
    battle.tick(dt / steps, input)
  }
  sound.syncSwings(battle)
  world.adapt(elapsed)
  hud(world.draw(dt, battle))
  if (battle.end && battle.time - endTime > 2.36) results()
}
size()
show('titleScreen')
requestAnimationFrame(frame)
