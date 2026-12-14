import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/combat.js'
import { SPRINT } from '../src/motion.js'
import { attacks } from '../src/strikes.js'

function duel(fps) {
  const events = []
  const battle = new Battle((name) => events.push(name))
  const { p, b } = battle
  battle.awake = true
  battle.rest = 10
  b.z = 0
  p.z = 2.5
  const advance = (seconds, input = {}) => {
    const controls = { x: 0, z: 0, ...input }
    const steps = 120 / fps
    for (let i = 0; i < Math.round(seconds * fps); i++)
      for (let j = 0; j < steps; j++) battle.tick(1 / 120, controls)
  }
  return { battle, advance, p, b, events }
}

test('a short guard tap cancels a swing immediately and gives one counter on parry', () => {
  for (const fps of [30, 60]) {
    const { battle, advance, p, b, events } = duel(fps)
    battle.request('attack')
    advance(0.2)
    battle.request('guard')
    advance(1 / fps)
    assert.equal(p.action, 'guard')
    assert.ok(p.guardAt > 0.2 && p.guardAt <= battle.time)
    assert.equal(battle.totalHits, 0)
    events.length = 0
    battle.receive(25)
    assert.equal(p.parryAt, b.parryAt)
    assert.deepEqual(events, ['parry'])
    assert.equal(p.hp, 100)
    const hp = b.hp
    battle.request('attack')
    advance(0.2)
    assert.equal(p.action, 'attack')
    assert.ok(p.riposte)
    advance(0.2)
    assert.equal(hp - b.hp, 115)
    battle.request('attack')
    advance(0.2)
    assert.equal(p.combo, 1)
    assert.ok(!p.riposte)
  }
})

test('guard and roll interrupt light and heavy windups without a late hit or a queued follow-up', () => {
  for (const fps of [30, 60]) {
    for (const attack of ['attack', 'heavy']) {
      for (const defense of ['guard', 'dodge']) {
        const { battle, advance, p, b, events } = duel(fps)
        const enemyHP = b.hp
        battle.request(attack)
        advance(attack === 'attack' ? 0.2 : 0.5)
        const stamina = p.stamina
        battle.request('attack')
        battle.request(defense, Math.PI / 2)
        battle.request('heavy')
        advance(1 / fps)
        assert.equal(p.action, defense)
        assert.equal(p.stamina, stamina - (defense === 'dodge' ? 19 : 0))
        if (defense === 'dodge') assert.ok(p.x < 0)
        advance(defense === 'dodge' ? 0.65 : 0.3)
        assert.equal(p.action, 'idle')
        assert.equal(b.hp, enemyHP)
        assert.equal(battle.totalHits, 0)
        assert.ok(!events.includes('impact'))
        battle.request('attack')
        advance(1 / fps)
        assert.equal(p.action, 'attack')
        assert.equal(p.combo, 0)
      }
    }
  }
})

test('a defense buffered during impact keeps the original hit and runs when hit-stop ends', () => {
  for (const defense of ['guard', 'dodge']) {
    const { battle, advance, p, b, events } = duel(120)
    battle.request('heavy')
    for (let frame = 0; frame < 120 && !battle.freeze; frame++) advance(1 / 120)
    assert.ok(battle.freeze > 0)
    assert.equal(battle.totalHits, 1)
    const enemyHP = b.hp
    battle.request(defense)
    advance(1 / 120)
    assert.equal(p.action, 'heavy')
    advance(0.05)
    assert.equal(p.action, defense)
    advance(1)
    assert.equal(b.hp, enemyHP)
    assert.equal(events.filter((name) => name === 'impact').length, 1)
  }
})

test('a last-tick parry beats simultaneous contact, while a roll keeps its normal startup', () => {
  for (const [defense, leadTicks, expected] of [
    ['guard', 1, 'parry'],
    ['dodge', 1, 'hurt'],
    ['dodge', 6, 'evade'],
  ]) {
    const { battle, p, b, advance, events } = duel(120)
    battle.request('attack')
    // Both fighters would connect on tick 30. No direct calls to receive().
    advance((30 - leadTicks) / 120)
    const { duration, contact } = attacks.thrust
    Object.assign(b, { action: 'thrust', duration, progress: contact - (leadTicks - 0.5) / (120 * duration) })
    battle.request(defense)
    advance(leadTicks / 120)
    assert.equal(events.includes('impact'), false)
    assert.equal(p.hp, expected === 'hurt' ? 73 : 100)
    assert.equal(battle.parries, expected === 'parry' ? 1 : 0)
    assert.equal(battle.totalHits, battle.parries)
    assert.equal(p.action, expected === 'hurt' ? 'hurt' : defense)
    if (expected === 'evade') assert.ok(b.hit)
  }
})

test('a failed roll cancel cannot discard an affordable follow-up', () => {
  for (const order of [['dodge', 'attack'], ['attack', 'dodge']]) {
    const { battle, p, advance } = duel(120)
    p.stamina = 30
    battle.request('attack')
    advance(0.2)
    for (const action of order) battle.request(action)
    advance(0.3)
    assert.equal(p.action, 'attack')
    assert.equal(p.combo, 1)
    assert.equal(p.stamina, 2)
  }
})

test('defense at zero stamina leaves the current swing and its hit intact', () => {
  for (const defense of ['guard', 'dodge']) {
    const { battle, advance, p, events } = duel(60)
    p.stamina = 27
    battle.request('heavy')
    advance(0.1)
    assert.equal(p.stamina, 0)
    battle.request(defense)
    advance(1 / 60)
    assert.equal(p.action, 'heavy')
    assert.deepEqual(events, ['message'])
    advance(0.6)
    assert.equal(battle.totalHits, 1)
  }
})

test('holding guard permits an attack, while pressing it again cancels without renewing a parry on cooldown', () => {
  for (const pressAgain of [false, true]) {
    const { battle, advance, p, events } = duel(60)
    advance(1 / 60, { guard: true })
    battle.request('attack')
    advance(0.1, { guard: true })
    assert.equal(p.action, 'attack')
    if (pressAgain) {
      advance(1 / 60)
      advance(1 / 60, { guard: true })
      assert.equal(p.action, 'guard')
      battle.receive(20)
      assert.ok(events.includes('block'))
      assert.equal(battle.parries, 0)
    }
    advance(0.5, { guard: true })
    assert.equal(battle.totalHits, pressAgain ? 0 : 1)
    assert.equal(p.action, 'guard')
  }
})

test('returning to a held block after contact preserves the next combo step', () => {
  for (const fps of [30, 60]) {
    const { battle, advance, p } = duel(fps)
    const held = { guard: true }
    advance(1 / fps, held)
    for (const combo of [0, 1, 2]) {
      battle.request('attack')
      advance(1 / fps, held)
      assert.equal(p.action, 'attack')
      assert.equal(p.combo, combo)
      advance(0.45, held)
      assert.equal(p.action, 'guard')
      assert.equal(battle.totalHits, combo + 1)
    }
  }
})

test('holding block lets the far side of the swing connect, a fresh tap still cancels it', () => {
  for (const fps of [30, 60]) {
    for (const cancel of [false, true]) {
      const { battle, p, b, advance } = duel(fps)
      battle.lock = false
      Object.assign(b, { x: -2.5, z: 0.8, action: 'stagger', duration: 2 })
      advance(1 / fps, { guard: true })
      battle.request('attack', 0)
      advance(0.3, { guard: !cancel, z: -1 })
      assert.equal(battle.totalHits, 0)
      advance(0.1, { guard: true, z: -1 })
      assert.equal(p.action, 'guard')
      assert.equal(battle.totalHits, cancel ? 0 : 1)
    }
  }
})

test('a guard tap between frames cancels a riposte even while parry is on cooldown', () => {
  for (const fps of [30, 60]) {
    const { battle, advance, p, b, events } = duel(fps)
    battle.request('guard')
    advance(1 / fps)
    battle.receive(25)
    const hp = b.hp
    battle.request('attack')
    advance(0.2)
    assert.ok(p.riposte)
    // The button is up by the next simulation step.
    battle.request('guard')
    advance(1 / fps)
    assert.equal(p.riposte, false)
    assert.equal(p.action, 'idle')
    assert.ok(battle.comboTimer <= 0)
    assert.equal(events.filter((name) => name === 'raiseGuard').length, 1)
    advance(0.5)
    assert.equal(b.hp, hp)
    assert.equal(battle.parries, 1)
    assert.ok(!events.includes('impact'))
  }
})

test('leaving a riposte on its last tick clears the counter without losing the hit', () => {
  for (const defense of ['guard', 'dodge']) {
    const { battle, p, advance } = duel(120)
    battle.request('guard')
    advance(1 / 120)
    battle.receive(25)
    battle.request('attack')
    advance(0.2)
    assert.ok(p.riposte)
    for (let i = 0; i < 60 && p.progress < 1; i++) advance(1 / 120)
    assert.equal(p.progress, 1)
    battle.request(defense)
    advance(1 / 120)
    assert.equal(p.action, defense)
    assert.equal(p.riposte, false)
    assert.equal(battle.totalHits, 2) // Parry and counter.
  }
})

test('simultaneous defensive inputs use the roll only if stamina covers it', () => {
  for (const inputs of [['guard', 'dodge'], ['dodge', 'guard']]) {
    for (const stamina of [18, 19]) {
      const { battle, advance, p } = duel(60)
      p.stamina = 14 + stamina
      battle.request('attack')
      advance(0.1)
      for (const action of inputs) battle.request(action)
      advance(1 / 60)
      assert.equal(p.action, stamina === 19 ? 'dodge' : 'guard')
      assert.equal(p.stamina, stamina === 19 ? 0 : stamina)
      advance(0.6)
      assert.equal(battle.totalHits, 0)
    }
  }
})

test('holding guard or tapping too often cannot chain perfect parries', () => {
  const { battle, advance, p } = duel(60)
  advance(0.1, { guard: true })
  battle.receive(25)
  advance(0.15)
  advance(0.05, { guard: true })
  battle.receive(25)
  assert.equal(battle.parries, 1)
  assert.equal(p.hp, 100)
  assert.equal(p.stamina, 77)
  advance(0.6, { guard: true })
  battle.request('attack')
  advance(0.05)
  assert.equal(p.riposte, false)
})

test('a fresh input during hit-stop survives, but pause cancels pending defenses', () => {
  const { battle, advance, p } = duel(30)
  battle.freeze = 0.05
  advance(1 / 30, { guard: true })
  advance(0.1)
  assert.equal(p.action, 'guard')
  battle.clearInput()
  advance(0.1)
  assert.equal(p.action, 'idle')
  battle.receive(10)
  assert.equal(p.hp, 90)
})

test('a roll lands once, then hands off to a queued slash or guard before full recovery', () => {
  for (const fps of [30, 60])
    for (const next of ['attack', 'guard']) {
      const { battle, advance, p, events } = duel(fps)
      battle.request('dodge', Math.PI / 2)
      advance(0.4)
      battle.request(next)
      advance(0.15)
      assert.equal(p.action, next)
      assert.equal(events.filter((n) => n === 'land').length, 1)
      assert.ok(p.x < -4.15)
      if (next === 'guard') {
        battle.receive(20)
        assert.equal(battle.parries, 1)
      }
    }
})

test('an early defense during a roll cannot swallow a later landing input', () => {
  for (const early of ['guard', 'dodge']) {
    const { battle, p, advance } = duel(120)
    battle.request('dodge')
    advance(0.2)
    battle.request(early)
    advance(0.14)
    battle.request('attack')
    advance(0.25)
    assert.equal(p.action, 'attack')
    assert.equal(p.stamina, 100 - 19 - 14)
  }
})

test('direction and momentum come from the roll entrance, even at sprint speed', () => {
  const { battle, advance, p } = duel(60)
  p.z = 13
  p.vz = -SPRINT
  battle.request('dodge', 0)
  advance(1 / 60)
  assert.ok(13 - p.z > 0.1)
  advance(0.6)
  assert.ok(Math.abs(p.z - 8.55) < 0.001)
  battle.request('attack')
  advance(0.2)
  battle.request('dodge')
  advance(0.2, { x: 1 })
  assert.equal(p.action, 'dodge')
  assert.ok(p.rollForward < -0.99)
})

test('a sweep checks the two flanks at different times and never hits twice', () => {
  for (const fps of [30, 60]) {
    const hits = []
    for (const offset of [-Math.PI / 4, 0, Math.PI / 4]) {
      const { battle, advance, p, b } = duel(fps)
      b.yaw = 0
      b.action = 'sweep'
      b.duration = 1.78
      b.progress = 0.47
      p.x = -Math.sin(offset) * 3
      p.z = -Math.cos(offset) * 3
      for (let i = 0; i < fps && p.hp === 100; i++) advance(1 / fps)
      assert.equal(p.hp, 76)
      hits.push(b.progress)
      advance(0.45)
      assert.equal(p.hp, 76)
    }
    assert.ok(hits[0] < hits[1] && hits[1] < hits[2])
    assert.ok(hits[0] < 0.56 && hits[2] > 0.61)
  }
})
