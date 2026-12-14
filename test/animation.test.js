import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { createKnight } from '../src/knight.js'
import { createWarden } from '../src/warden.js'

// Exercise the actual articulated meshes. Textures do not affect joint positions.
const knight = createKnight({ grain: null, mantle: null })
const warden = createWarden()

function toContact(actor, action, combo, duration, contact, fps) {
  actor.update(0, 0, { action: 'idle' })
  let previous = 0
  while (previous < contact) {
    const progress = Math.min(previous + 1 / (duration * fps), contact)
    actor.update(progress * duration, (progress - previous) * duration, { action, progress, combo })
    previous = progress
  }
  return actor.tip.getWorldPosition(new Vector3())
}

test('all three slashes and the heavy attack cross the target on the hit frame', () => {
  for (const fps of [30, 60]) {
    for (const combo of [0, 1, 2]) {
      const tip = toContact(knight, 'attack', combo, 0.55, 0.44, fps)
      assert.ok(Math.abs(tip.x) < 0.28 && tip.z < -2 && tip.y > 0.8 && tip.y < 2)
    }
    const heavy = toContact(knight, 'heavy', 0, 0.98, 0.57, fps)
    assert.ok(Math.abs(heavy.x) < 0.28 && heavy.z < -2 && heavy.y > 1.4)
  }
})

test('Vael reaches the attack lane and the slam lands on the floor', () => {
  for (const fps of [30, 60]) {
    const sweep = toContact(warden, 'sweep', 0, 1.78, 0.58, fps)
    const thrust = toContact(warden, 'thrust', 0, 1.62, 0.58, fps)
    const slam = toContact(warden, 'slam', 0, 2.12, 0.58, fps)
    assert.ok(Math.abs(sweep.x) < 0.15 && sweep.z < -4.45 && sweep.y > 0.5 && sweep.y < 1.5)
    assert.ok(Math.abs(thrust.x) < 0.15 && thrust.z < -5.6 && thrust.y > 0.5 && thrust.y < 1.5)
    assert.ok(Math.abs(slam.x) < 0.15 && slam.z < -4.9 && Math.abs(slam.y) < 0.04)
  }
})

test('the cape stays above the ground during rolls in eight directions', () => {
  const cape = knight.root.getObjectByName('Crimson mantle')
  const points = cape.geometry.attributes.position
  const v = new Vector3()
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4
    knight.update(0, 0, { action: 'idle' })
    for (let frame = 1; frame <= 19; frame++) {
      const time = frame / 30
      knight.update(time, 1 / 30, {
        action: 'dodge',
        progress: Math.min(1, time / 0.61),
        rollRight: Math.sin(angle),
        rollForward: Math.cos(angle),
      })
      cape.updateWorldMatrix(true, false)
      let minY = Infinity
      for (let k = 0; k < points.count; k++) {
        v.fromBufferAttribute(points, k).applyMatrix4(cape.matrixWorld)
        minY = Math.min(minY, v.y)
      }
      assert.ok(minY >= 0, `roll ${i}, frame ${frame}, hem height ${minY}`)
    }
  }
})
