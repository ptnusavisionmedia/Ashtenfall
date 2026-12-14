import * as T from 'three'
import { createKnight } from './knight.js'
import { createWarden } from './warden.js'
import { createCitadel } from './citadel.js'
import { createSky } from './sky.js'
import { createArena } from './arena.js'
import { createFX } from './fx.js'
import { clamp } from './motion.js'
import { CameraRig } from './camera.js'
import { createLighting } from './lighting.js'
import { attacks, contactPoint, inReach } from './strikes.js'

function shadow(size) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')
  const g = ctx.createRadialGradient(64, 64, 3, 64, 64, 64)
  g.addColorStop(0, '#060301ee')
  g.addColorStop(0.48, '#080506ae')
  g.addColorStop(1, '#09070700')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const mat = new T.MeshBasicMaterial({ transparent: true, map: new T.CanvasTexture(c), depthWrite: false })
  const mesh = new T.Mesh(new T.PlaneGeometry(size, size * 1.32), mat)
  mesh.rotation.x = -Math.PI / 2
  mesh.renderOrder = 1
  return mesh
}

export class World {
  constructor(canvas, settings) {
    this.settings = settings
    const renderer = (this.renderer = new T.WebGLRenderer({
      canvas,
      alpha: false,
      antialias:
        settings.quality === 'high' ||
        (settings.quality === 'auto' && !matchMedia('(pointer: coarse)').matches),
      powerPreference: 'default',
    }))
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.07
    const scene = (this.scene = new T.Scene())
    scene.fog = new T.FogExp2(0xc9ab85, 0.009)
    this.camera = new T.PerspectiveCamera(55, 1, 0.08, 550)
    this.rig = new CameraRig()
    this.sky = createSky()
    this.lighting = createLighting(scene, renderer)
    scene.add(this.sky, createCitadel(this.sky.material.uniforms))
    this.arena = createArena(scene)
    this.knight = createKnight()
    this.warden = createWarden()
    this.ps = shadow(2.24)
    this.bs = shadow(4.16)
    scene.add(this.knight.root, this.warden.root, this.ps, this.bs)
    this.fx = createFX(scene, this.knight, this.warden, this.sky.material.uniforms.clouds)
    this.projection = new T.Vector3()
    this.intercept = new T.Vector3()
    this.guardLocal = new T.Vector3()
    this.swordTip = new T.Vector3()
    this.configure()
    this.reset()
  }
  reset() {
    this.rig.reset()
    this.eclipse = 0
    this.lastTime = 0
    this.clash = null
    this.fx.reset()
  }
  configure() {
    this.seen = 0
    this.cost = 0
    this.scale = 1
    this.lighting.quality(this.settings.quality === 'low')
    this.arena.quality(this.settings.quality === 'low')
    this.resize()
  }
  resize() {
    const w = innerWidth,
      h = innerHeight
    const budget = { low: 460800, auto: 1120000, high: 2150000 }[this.settings.quality]
    const scale = Math.min(devicePixelRatio || 1, Math.sqrt(budget / (w * h))) * this.scale
    this.renderer.setSize(Math.round(w * scale), Math.round(h * scale), false)
    this.camera.aspect = w / h
    this.camera.fov = 55 + clamp(1.22 - w / h, 0, 1) * 22
    this.camera.updateProjectionMatrix()
  }
  adapt(frameTime) {
    if (this.settings.quality !== 'auto') return
    // Measure over several frames to avoid resizing during brief GC pauses.
    this.cost += Math.min(frameTime, 150)
    if (++this.seen < 60) return
    const avg = this.cost / this.seen,
      old = this.scale
    if (avg > (1000 / this.settings.fps) * 1.17) this.scale = Math.max(0.57, old - 0.105)
    else if (avg < (1000 / this.settings.fps) * 1.04) this.scale = Math.min(1, old + 0.035)
    if (this.scale !== old) this.resize()
    this.cost = this.seen = 0
  }
  effect(name, battle) {
    if (name === 'parry' || name === 'block') {
      // Wait for the actual guard pose before placing these effects.
      this.clash = name
    } else {
      this.fx.burst(name, battle)
      this.lighting.flash(name, battle)
    }
    if (this.settings.shake) this.rig.impact(name, battle.p)
  }
  guardTarget(battle) {
    const { p, b, time } = battle
    const swing = attacks[b.action]
    const recoil = time - Math.max(p.parryAt, p.blockAt) < 0.19
    if (!recoil && !(p.action === 'guard' && swing?.step && inReach(b, p, swing))) return null
    if (!recoil || this.clash) {
      // During a cancel the hand can still be overhead or behind the player.
      // Keep the incoming strike and its sparks near the normal guard stance.
      this.knight.base.getWorldPosition(this.intercept)
      this.knight.tip.getWorldPosition(this.swordTip)
      this.intercept.lerp(this.swordTip, 0.21)
      const stance = contactPoint('parry', p, b, this.guardLocal)
      if (this.intercept.y < 1.22 || this.intercept.distanceToSquared(stance) > 0.8 ** 2)
        this.intercept.copy(stance)
    }
    if (this.clash) {
      this.fx.burst(this.clash, battle, this.intercept)
      this.lighting.flash(this.clash, battle, this.intercept)
      this.clash = null
    }
    return this.warden.root.worldToLocal(this.guardLocal.copy(this.intercept))
  }
  orbit(dx, dy) {
    const gain = this.settings.sensitivity / 100
    this.rig.orbit(dx * 0.005 * gain, dy * 0.003 * gain)
  }
  draw(dt, battle) {
    const { p, b, time } = battle
    const cam = this.camera
    this.rig.follow(cam, battle, dt, this.settings.shake)
    const animationDt = Math.max(0, time - this.lastTime)
    this.lastTime = time
    this.sky.position.copy(cam.position)
    this.eclipse = T.MathUtils.damp(this.eclipse, b.enraged && b.hp > 0 ? 1 : 0, 1.8, dt)
    this.sky.material.uniforms.eclipse.value = this.eclipse
    this.sky.material.uniforms.time.value = time
    this.lighting.update(dt, this.eclipse)
    this.arena.update(time, dt, cam.position)
    this.knight.root.position.set(p.x, 0, p.z)
    this.warden.root.position.set(b.x, 0, b.z)
    this.knight.root.rotation.y = p.yaw
    this.warden.root.rotation.y = b.yaw
    this.ps.position.set(p.x - 0.055, 0.019, p.z + 0.19)
    this.bs.position.set(b.x - 0.15, 0.022, b.z + 0.37)
    this.knight.update(time, animationDt, p)
    this.warden.update(
      time,
      animationDt,
      battle.awake ? b : { ...b, action: 'awaken' },
      this.guardTarget(battle),
    )
    // Particles and light keep moving during the brief pause on contact.
    this.fx.update(dt, battle)
    this.renderer.render(this.scene, cam)
    return this.projection.set(b.x, b.action === 'awaken' ? 2.1 : 2.62, b.z).project(cam)
  }
}
