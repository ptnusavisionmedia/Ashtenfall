import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ARENA, Battle } from '../src/combat.js'
import { attacks } from '../src/strikes.js'
import { Tactics } from '../src/tactics.js'

const still = { x: 0, z: 0 }

function closeDuel(seed, emit) {
  const duel = new Battle(emit, seed)
  duel.p.z = duel.b.z + 3.1
  duel.awake = true
  return duel
}

function sequence(seed, fps, rage) {
  const actions = []
  const duel = closeDuel(seed, (event, action) => {
    if (event === 'tell') actions.push([action, duel.ai.depth, duel.ai.delay, duel.elapsed])
  })
  duel.b.enraged = rage
  // Allow enough exchanges to exercise the cooldowns without a retry.
  duel.p.hp = 3000
  for (let frame = 0; frame < fps * 45; frame++) {
    for (let n = 0; n < 120 / fps; n++) duel.tick(1 / 120, still)
    const { b } = duel
    assert.ok(Math.hypot(b.x, b.z) <= ARENA - 1.7 + 1e-6)
    assert.ok(Math.hypot(b.vx, b.vz) <= 3.951)
  }
  return actions
}

test('each retry varies the fight while the same attempt replays identically at 30 and 60 fps', () => {
  for (const rage of [false, true]) {
    const actions = sequence(1, 30, rage)
    assert.deepEqual(sequence(1, 60, rage), actions)
    const names = actions.map(([name]) => name)
    assert.notDeepEqual(
      sequence(2, 30, rage).map(([name]) => name),
      names,
    )
    assert.ok(new Set(names).size >= 4)
    assert.ok(actions.some(([, depth]) => depth > 0))
    let lastWave = -Infinity
    for (const [name, depth, , time] of actions) {
      assert.ok(depth <= (rage ? 2 : 1))
      if (name === 'nova') {
        assert.ok(time - lastWave >= (rage ? 8 : 11))
        lastWave = time
      }
    }
  }
})

test('Vael closes distance, backs out under pressure and circles without crossing the arena edge', () => {
  const duel = closeDuel(3)
  const { b, p, ai } = duel
  duel.rest = 5
  p.z = b.z + 10
  for (let i = 0; i < 60; i++) duel.tick(1 / 120, still)
  assert.ok(b.vz > 2.9)
  p.z = b.z + 2
  ai.pressure = 1
  ai.recover(b, 2)
  for (let i = 0; i < 60; i++) duel.tick(1 / 120, still)
  assert.ok(b.vz < -0.7)
  assert.ok(Math.abs(b.x) > 0.45)
  b.z = -(ARENA - 1.7)
  b.x = 0
  p.z = b.z + 2
  for (let i = 0; i < 60; i++) duel.tick(1 / 120, still)
  assert.ok(Math.hypot(b.x, b.z) < ARENA - 1.7)
})

test('a feint cannot hit, and a parry interrupts the follow-up before another link', () => {
  const sounds = []
  const duel = closeDuel(5, (event) => sounds.push(event))
  duel.ai.follow = 'backhand'
  duel.windup('feint')
  for (let i = 0; i < 88; i++) duel.tick(1 / 120, still)
  assert.equal(duel.b.action, 'backhand')
  assert.equal(duel.p.hp, 100)
  assert.equal(sounds.includes('enemySwing'), false)
  while (duel.b.progress < 0.45) duel.tick(1 / 120, still)
  duel.request('guard')
  for (let i = 0; i < 65; i++) duel.tick(1 / 120, still)
  assert.equal(duel.parries, 1)
  assert.equal(duel.b.action, 'idle')
  assert.equal(sounds.filter((e) => e === 'tell').length, 2)
  assert.equal(duel.p.hp, 100)
})

test('late sidesteps can escape an already committed thrust', () => {
  const duel = closeDuel(2)
  duel.windup('thrust')
  while (duel.b.progress < 0.4) duel.tick(1 / 120, still)
  const yaw = duel.b.yaw
  for (let i = 0; i < 48; i++) duel.tick(1 / 120, { x: 1, z: 0, sprint: true })
  assert.ok(duel.b.progress > attacks.thrust.contact)
  assert.equal(duel.b.yaw, yaw)
  assert.equal(duel.p.hp, 100)
})

test('distance and prolonged guarding bias the next choice, without reading pending input', () => {
  const ai = new Tactics(7)
  ai.commit('sweep', 0, false)
  assert.equal(ai.choose(6.2, 3, false), 'thrust')
  const { p, b } = closeDuel(7)
  p.action = 'guard'
  for (let i = 0; i < 8; i++) ai.observe(i * 0.13, p, b)
  assert.equal(ai.choose(3, 10, false), 'nova')
  ai.commit('nova', 10, false)
  assert.notEqual(ai.choose(3, 11, false), 'nova')
})
