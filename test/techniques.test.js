import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/combat.js'
import { SPRINT } from '../src/motion.js'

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

test('a short guard tap in attack recovery starts its window on entry and gives one counter', () => {
  for (const fps of [30, 60]) {
    const { battle, advance, p, b, events } = duel(fps)
    battle.request('attack')
    advance(0.2)
    battle.request('guard')
    advance(0.2)
    assert.equal(p.action, 'guard')
    assert.ok(p.guardAt > 0.3 && p.guardAt < 0.34)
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
