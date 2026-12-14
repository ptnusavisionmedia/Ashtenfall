import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Line3, Scene, Triangle, Vector3 } from 'three'
import { createKnight } from '../src/knight.js'
import { createWarden } from '../src/warden.js'
import { createFX } from '../src/fx.js'
import { attacks, playerStrike } from '../src/strikes.js'
import { World } from '../src/world.js'

// Exercise the actual articulated meshes. Textures do not affect joint positions.
const knight = createKnight({ grain: null, mantle: null })
const warden = createWarden()

function toContact(actor, action, combo, duration, contact, fps, riposte = false) {
  actor.update(0, 0, { action: 'idle' })
  let previous = 0
  while (previous < contact) {
    const progress = Math.min(previous + 1 / (duration * fps), contact)
    actor.update(progress * duration, (progress - previous) * duration, { action, progress, combo, riposte })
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

test('the rendered edge follows the same side crossings as the hit checks', () => {
  for (const fps of [30, 60]) {
    for (const side of [-Math.PI / 4, Math.PI / 4]) {
      for (const combo of [0, 1, 2]) {
        const swing = playerStrike({ action: 'attack', combo })
        const t = swing.contact + swing.slope * side
        const tip = toContact(knight, 'attack', combo, combo === 2 ? 0.67 : 0.55, t, fps)
        assert.ok(Math.abs(Math.atan2(-tip.x, -tip.z) - side) < 0.06)
      }
      for (const name of ['sweep', 'backhand']) {
        const cut = attacks[name]
        const t = cut.contact + cut.slope * side
        const tip = toContact(warden, name, 0, cut.duration, t, fps)
        assert.ok(Math.abs(Math.atan2(-tip.x, -tip.z) - side) < 0.06)
      }
    }
    const thrust = toContact(knight, 'attack', 0, 0.51, 0.44, fps, true)
    assert.ok(Math.abs(thrust.x) < 0.18 && thrust.z < -2.55 && thrust.y > 1 && thrust.y < 1.9)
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

test('the incoming blade meets a raised guard on the parry frame', () => {
  const edge = new Line3()
  const nearest = new Vector3()
  for (const fps of [30, 60]) {
    for (const action of ['slam', 'sweep', 'thrust', 'backhand']) {
      const { duration, contact } = attacks[action]
      const hitTime = duration * contact
      const guard = new Vector3(0.18, 1.55, -1.85)
      warden.update(0, 0, { action: 'idle' })
      let time = 0
      while (time < hitTime) {
        const dt = Math.min(1 / fps, hitTime - time)
        time += dt
        const pose =
          time >= hitTime
            ? { action: 'idle', parryAt: hitTime }
            : { action, duration, progress: time / duration }
        warden.update(time, dt, pose, time >= hitTime - 0.16 ? guard : null)
      }
      warden.base.getWorldPosition(edge.start)
      warden.tip.getWorldPosition(edge.end)
      edge.closestPointToPoint(guard, true, nearest)
      assert.ok(nearest.distanceTo(guard) < 0.1, `${action} at ${fps} fps`)
    }
  }
})

test('both gauntlets hold the same hilt through a sustained guard and a heavy windup', () => {
  const sword = knight.root.getObjectByName('Dawnblade')
  const hands = []
  knight.root.traverse((obj) => {
    if (obj.name === 'Fingers') hands.push(obj)
  })
  assert.equal(hands.length, 2)
  const rear = hands.find((hand) => hand.parent !== sword.parent)
  for (const fps of [30, 60]) {
    for (const action of ['guard', 'heavy']) {
      knight.update(0, 0, { action: 'idle' })
      for (let i = 1; i <= fps * 0.45; i++) {
        const time = i / fps
        knight.update(time, 1 / fps, {
          action,
          guardAt: action === 'guard' ? 0 : -10,
          progress: time / 0.98,
        })
        if (time < 0.32) continue
        const hand = sword.worldToLocal(rear.getWorldPosition(new Vector3()))
        assert.ok(Math.hypot(hand.x, hand.z) < 0.01)
        assert.ok(hand.y < -0.1 && hand.y > -0.22)
      }
    }
  }
})

test('the pommel clears the upper arm plates when drawing back from a riposte', () => {
  const sword = knight.root.getObjectByName('Dawnblade')
  const plates = []
  knight.root.traverse((obj) => {
    if (obj.isMesh && obj.parent.name === 'Rerebrace') plates.push(obj)
  })
  assert.ok(plates.length >= 2)
  const pommel = new Vector3(),
    nearest = new Vector3()
  const face = new Triangle()
  for (const fps of [30, 60]) {
    knight.update(0, 0, { action: 'idle' })
    for (let i = 1; i <= 0.51 * fps; i++) {
      const time = i / fps
      knight.update(time, 1 / fps, { action: 'attack', riposte: true, progress: time / 0.51 })
      for (const plate of plates) {
        // Enclose the widest ring of the pommel, then check against the
        // actual triangles. Axis-aligned bounds overestimate bent elbows.
        plate.worldToLocal(sword.localToWorld(pommel.set(0, -0.223, 0)))
        const { index, attributes } = plate.geometry
        for (let j = 0; j < index.count; j += 3) {
          face.a.fromBufferAttribute(attributes.position, index.getX(j))
          face.b.fromBufferAttribute(attributes.position, index.getX(j + 1))
          face.c.fromBufferAttribute(attributes.position, index.getX(j + 2))
          if (face.getArea() === 0) continue // Collapsed vertices at the poles of rounded details.
          face.closestPointToPoint(pommel, nearest)
          assert.ok(pommel.distanceToSquared(nearest) >= 0.034 ** 2, `frame ${i} at ${fps} FPS`)
        }
      }
    }
  }
})

test('a parry during the overhead windup keeps the clash in front of the knight', () => {
  const world = {
    knight,
    warden,
    intercept: new Vector3(),
    swordTip: new Vector3(),
    guardLocal: new Vector3(),
  }
  const b = { action: 'thrust', x: 0, z: -2.5, yaw: Math.PI }
  for (const fps of [30, 60, 120]) {
    toContact(knight, 'heavy', 0, 0.98, 0.4, fps)
    const time = 0.4 * 0.98 + 1 / fps
    const p = { action: 'guard', x: 0, z: 0, guardAt: time, parryAt: -10, blockAt: -10 }
    knight.update(time, 1 / fps, p)
    World.prototype.guardTarget.call(world, { p, b, time })
    const { y, z } = world.intercept
    assert.ok(z < -0.4 && y >= 1.22 && y < 2, `contact at ${fps} fps`)
  }
})

test('a cancel clears the swing trail before drawing the new parry or roll pose', () => {
  const scene = new Scene()
  const fx = createFX(scene, knight, warden, { value: null })
  for (const action of ['guard', 'dodge']) {
    fx.reset()
    knight.update(0, 0, { action: 'idle' })
    const step = (time, pose) => {
      const p = { combo: 0, parryAt: -10, ...pose }
      knight.update(time, 1 / 60, p)
      fx.update(1 / 60, { time, p, b: { action: 'idle' } })
    }
    step(10 / 60, { action: 'attack', progress: 0.3 })
    step(11 / 60, { action: 'attack', progress: 0.33 })
    const trail = scene.children.find((obj) => obj.visible)
    assert.ok(trail)
    const defense = { action, parryAt: action === 'guard' ? 12 / 60 : -10 }
    step(12 / 60, { ...defense, progress: 0.03 })
    assert.ok(!trail.visible)
    step(13 / 60, { ...defense, progress: 0.06 })
    assert.equal(trail.visible, action === 'guard')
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
