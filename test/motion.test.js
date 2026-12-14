import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/combat.js'
import { CameraRig } from '../src/camera.js'
import { aim } from '../src/motion.js'

function frames(battle, seconds, input = {}, fps = 60) {
  for (let i = 0; i < Math.round(seconds * fps); i++) {
    const steps = Math.ceil(120 / fps)
    for (let n = 0; n < steps; n++) battle.tick(1 / (steps * fps), { x: 0, z: 0, ...input })
  }
}

test('jog engages on the first frame, reverses quickly and stops within a short step', () => {
  for (const fps of [30, 60, 120]) {
    const battle = new Battle()
    const { p } = battle
    frames(battle, 1 / fps, { z: -1 }, fps)
    assert.ok(p.z < 13 && p.forward > 0 && p.forward < 4)
    frames(battle, 0.3, { z: -1 }, fps)
    assert.ok(p.forward > 4.8)
    frames(battle, 0.1, { z: 1 }, fps)
    assert.ok(p.forward < -3)
    const z = p.z
    frames(battle, 0.25, {}, fps)
    assert.ok(p.z > z && p.z - z < 0.18)
    assert.equal(p.speed, 0)
  }
})

test('sprint, steering and gait track real motion even at the boundary', () => {
  const sounds = []
  const battle = new Battle((name) => sounds.push(name))
  frames(battle, 0.6, { z: 1, sprint: true })
  assert.ok(battle.p.speed > 0.98 && battle.p.speed <= 1)
  assert.ok(Math.abs(battle.p.yaw) > 3)
  frames(battle, 0.7, { z: 1, sprint: true })
  const phase = battle.p.gait
  assert.equal(battle.p.speed, 0)
  assert.ok(sounds.includes('step'))
  frames(battle, 0.5, { z: 1, sprint: true })
  assert.equal(battle.p.gait, phase)
  assert.equal(sounds.filter((x) => x === 'step').length, Math.floor(phase / Math.PI))
})

test('lock-on strafing keeps the attack distance through a complete circle', () => {
  const battle = new Battle()
  const { p, b } = battle
  battle.awake = true
  b.action = 'stagger'
  b.duration = 10
  p.z = b.z + 2.5
  for (let i = 0; i < 600; i++) {
    const yaw = aim(p, b)
    battle.tick(1 / 120, { x: Math.cos(yaw), z: -Math.sin(yaw) })
    assert.ok(Math.abs(Math.hypot(p.x - b.x, p.z - b.z) - 2.5) < 0.001)
  }
  assert.ok(p.yaw > 2 * Math.PI && p.strafe > 3.9)
  assert.ok(Math.abs(p.forward) < 0.45)
})

test('a buffered evasive input keeps its direction during a combo', () => {
  const battle = new Battle()
  battle.request('attack')
  frames(battle, 0.2)
  battle.request('dodge', -Math.PI / 2)
  battle.request('attack')
  frames(battle, 0.31)
  const { p } = battle
  assert.equal(p.action, 'dodge')
  assert.ok(p.x > 0.65 && Math.abs(p.rollRight - 1) < 0.01)
  assert.ok(Math.abs(p.yaw) < 0.1)
  frames(battle, 0.41)
  assert.ok(Math.abs(p.x - 4.45) < 0.01)
})

test('smooth reversal into a back roll never flips the locked character', () => {
  const battle = new Battle()
  battle.request('dodge')
  frames(battle, 0.3)
  assert.equal(battle.p.rollForward, -1)
  assert.equal(battle.p.yaw, 0)
  assert.ok(battle.p.z > 15)
})

test('camera lock takes the short path, with bounded spin and no roll wobble', () => {
  const battle = new Battle()
  const rig = new CameraRig()
  const camera = { aspect: 16 / 9, position: { set() {} }, rotation: { set() {} } }
  rig.yaw = Math.PI - 0.01
  battle.b.z = 18
  battle.b.x = 0.2
  rig.follow(camera, battle, 1 / 30, false)
  assert.ok(rig.yaw > Math.PI - 0.01)
  battle.b.z = -7
  for (let i = 0; i < 50; i++) {
    const prev = rig.yaw
    rig.follow(camera, battle, 1 / 30, false)
    assert.ok(Math.abs(rig.yaw - prev) <= 5.5 / 30 + 0.0001)
  }
  assert.ok(Math.cos(rig.yaw) > 0.999)
})
