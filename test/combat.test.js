import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ARENA, BOSS_HP, Battle } from '../src/combat.js'

function advance(battle, seconds, controls = {}, fps = 60) {
  const input = { x: 0, z: 0, ...controls }
  for (let frame = 0; frame < Math.round(seconds * fps); frame++) {
    battle.tick(1 / fps, input)
  }
}

test('dodging avoids a hit during the roll but leaves recovery vulnerable', () => {
  const battle = new Battle()
  battle.request('dodge')
  advance(battle, 0.2)
  battle.receive(20)
  assert.equal(battle.p.hp, 100)
  assert.ok(battle.p.stamina < 100)
  advance(battle, 0.33)
  battle.receive(20)
  assert.equal(battle.p.hp, 80)
  assert.equal(battle.p.action, 'hurt')
})

test('a timed guard parries, a sustained guard spends stamina, and low stamina breaks guard', () => {
  const battle = new Battle()
  advance(battle, 0.1, { guard: true })
  battle.receive(20)
  const parryTime = battle.time
  assert.equal(battle.p.parryAt, parryTime)
  assert.ok(battle.p.blockAt < 0)
  assert.equal(battle.parries, 1)
  assert.ok(battle.b.hp < BOSS_HP)
  assert.equal(battle.p.hp, 100)

  advance(battle, 0.5, { guard: true })
  battle.receive(20)
  assert.equal(battle.p.blockAt, battle.time)
  assert.equal(battle.p.parryAt, parryTime)
  assert.equal(battle.parries, 1)
  assert.ok(battle.p.stamina < 100)
  assert.equal(battle.p.hp, 100)
  battle.p.stamina = 1
  battle.receive(20)
  assert.equal(battle.p.hp, 80)
})

test('healing consumes one flask on completion and never exceeds full health', () => {
  const battle = new Battle()
  const flasks = battle.p.flasks
  battle.request('heal')
  advance(battle, 1.2)
  assert.equal(battle.p.flasks, flasks)
  battle.p.hp = 70
  battle.request('heal')
  advance(battle, 0.2)
  assert.equal(battle.p.flasks, flasks)
  advance(battle, 1)
  assert.equal(battle.p.hp, 100)
  assert.equal(battle.p.flasks, flasks - 1)
})

test('at half health the boss awakens, enters rage and sends one wave through guard', () => {
  const events = []
  const battle = new Battle((name) => events.push(name))
  battle.b.hp = BOSS_HP / 2
  battle.p.z = battle.b.z + 3
  advance(battle, 2.1, { guard: true })
  assert.equal(battle.b.enraged, true)
  assert.equal(battle.b.action, 'nova')
  advance(battle, 2.1, { guard: true })
  const phases = ['awaken', 'rage', 'nova', 'hurt']
  assert.deepEqual(
    events.filter((name) => phases.includes(name)),
    phases,
  )
  assert.ok(battle.p.hp < 100)
})

test('a lethal sword hit wins once and subsequent input cannot undo victory', () => {
  const battle = new Battle()
  battle.b.hp = 1
  battle.p.z = battle.b.z + 3
  battle.request('attack')
  advance(battle, 1)
  assert.equal(battle.end, 'victory')
  battle.request('attack')
  advance(battle, 3)
  assert.equal(battle.b.hp, 0)
  assert.equal(battle.b.action, 'death')
  assert.equal(battle.totalHits, 1)
})

test('the opening boss attack can end the fight at both 30 and 60 fps', () => {
  for (const fps of [30, 60]) {
    const battle = new Battle()
    battle.p.hp = 1
    battle.p.z = battle.b.z + 3
    advance(battle, 4, {}, fps)
    assert.equal(battle.end, 'defeat')
    assert.equal(battle.p.hp, 0)
    assert.equal(battle.p.action, 'death')
  }
})

test('retreat stays inside the arena and does not wake the boss', () => {
  const battle = new Battle()
  advance(battle, 3, { z: 1, sprint: true })
  assert.equal(battle.awake, false)
  assert.ok(Math.abs(battle.p.z - ARENA) < 1e-6)
})
