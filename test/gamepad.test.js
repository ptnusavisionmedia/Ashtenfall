import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GamepadInput } from '../src/gamepad.js'

function setup() {
  const pad = {
    mapping: 'standard',
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  }
  const input = new GamepadInput(() => [null, pad])
  return { input, pad, poll: () => input.poll(1 / 60) }
}

test('resuming with LB down requires a release before it can cancel another attack', () => {
  const { input, pad, poll } = setup()
  poll()
  pad.buttons[4].pressed = true
  assert.deepEqual(poll().pressed, ['guard'])
  input.clearGuard()
  assert.ok(!input.state.guard)
  assert.ok(!poll().guard)
  assert.deepEqual(poll().pressed, [])
  pad.buttons[4].pressed = false
  poll()
  pad.buttons[4].pressed = true
  assert.deepEqual(poll().pressed, ['guard'])
  assert.ok(poll().guard)
})

test('a fresh connection ignores held buttons until release, then emits edges only once', () => {
  const { pad, poll } = setup()
  const hold = (pressed) =>
    pad.buttons.forEach((b) => {
      b.pressed = pressed
    })
  hold(true)
  const state = poll()
  assert.deepEqual(state.pressed, [])
  assert.ok(!state.sprint && !state.guard)
  hold(false)
  poll()
  hold(true)
  assert.deepEqual(poll().pressed, [
    'accept',
    'dodge',
    'heal',
    'attack',
    'heavy',
    'pause',
    'lock',
    'up',
    'down',
    'guard',
    'back',
  ])
  assert.equal(poll(), state)
  assert.deepEqual(state.pressed, [])
  assert.ok(state.sprint && state.guard)
  hold(false)
  pad.buttons[10].pressed = true
  assert.ok(poll().sprint)
  pad.buttons[10].pressed = false
  pad.buttons[0].pressed = true
  pad.buttons[7].value = 0.8
  assert.deepEqual(poll().pressed, ['accept', 'heavy'])
  assert.ok(state.sprint && !state.guard)
})

test('sticks apply a circular dead zone, diagonal limit and menu hysteresis', () => {
  const { pad, poll } = setup()
  pad.axes = [0.1, -0.1, -1, 1]
  const state = poll()
  assert.equal(state.x, 0)
  assert.equal(state.z, 0)
  assert.ok(Math.abs(state.lookX + Math.SQRT1_2) < 1e-6)
  assert.ok(Math.abs(state.lookY - Math.SQRT1_2) < 1e-6)
  pad.axes[1] = -1
  assert.deepEqual(poll().pressed, ['up'])
  pad.axes[1] = -0.55
  poll()
  pad.axes[1] = -0.9
  assert.deepEqual(poll().pressed, [])
  pad.axes[1] = 0.9
  assert.deepEqual(poll().pressed, ['down'])
})

test('disconnection and denied Gamepad API access clear all inputs', () => {
  const { pad, poll } = setup()
  poll()
  pad.axes[0] = 1
  pad.buttons[4].pressed = true
  assert.ok(poll().guard)
  pad.connected = false
  const neutral = { x: 0, z: 0, lookX: 0, lookY: 0, sprint: false, guard: false, pressed: [] }
  assert.deepEqual(poll(), neutral)
  pad.connected = true
  assert.ok(!poll().guard)
  const denied = new GamepadInput(() => {
    throw new Error('Denied')
  })
  assert.deepEqual(denied.poll(0), neutral)
})
