import * as T from 'three'
import { createKnight } from './knight.js'
import { createWarden } from './warden.js'
import { createCitadel } from './citadel.js'
import { createSky } from './sky.js'
import { createArena } from './arena.js'
import { createFX } from './fx.js'
import { aim, clamp } from './combat.js'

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
      antialias: false,
      powerPreference: 'default',
    }))
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.07
    const scene = (this.scene = new T.Scene())
    scene.fog = new T.FogExp2(0xc9ab85, 0.009)
    this.camera = new T.PerspectiveCamera(55, 1, 0.08, 550)
    this.sky = createSky()
    const sun = new T.DirectionalLight(0xffd597, 3.25)
    this.sun = sun
    this.daylight = sun.color.clone()
    this.twilight = new T.Color(0xff703c)
    sun.position.set(0.16, 0.27, -1)
    const fill = new T.DirectionalLight(0xc4daff, 1.15)
    fill.position.set(-0.77, 0.56, 0.74)
    const bounce = new T.DirectionalLight(0xffbf81, 0.92)
    bounce.position.set(0.91, 0.2, 0.2)
    scene.add(sun, fill, bounce, new T.HemisphereLight(0xd5e3ff, 0x675045, 1.35), this.sky, createCitadel())
    this.arena = createArena(scene)
    this.knight = createKnight()
    this.warden = createWarden()
    this.ps = shadow(2.24)
    this.bs = shadow(4.16)
    scene.add(this.knight.root, this.warden.root, this.ps, this.bs)
    this.fx = createFX(scene, this.knight, this.warden)
    this.projection = new T.Vector3()
    this.configure()
    this.reset()
  }
  reset() {
    this.yaw = 0
    this.pitch = 0
    this.eclipse = 0
    this.shake = 0
    this.fx.reset()
  }
  configure() {
    this.seen = 0
    this.cost = 0
    this.scale = 1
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
    if (avg > (1000 / this.settings.fps) * 1.35) this.scale = Math.max(0.57, old - 0.14)
    else if (avg < (1000 / this.settings.fps) * 1.07) this.scale = Math.min(1, old + 0.035)
    if (this.scale !== old) this.resize()
    this.cost = this.seen = 0
  }
  effect(name, battle) {
    this.fx.burst(name, battle)
    const hit = { hurt: 0.135, parry: 0.093, ground: 0.086, impact: 0.059, nova: 0.11, stagger: 0.056 }[name]
    if (hit && this.settings.shake) this.shake = hit
  }
  orbit(dx, dy) {
    this.yaw -= dx * 0.005
    this.pitch = clamp(this.pitch - dy * 0.003, -0.35, 0.32)
  }
  draw(dt, battle) {
    const { p, b, lock, time } = battle
    const cam = this.camera
    if (lock) {
      const diff = aim(p, b) - this.yaw
      this.yaw += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-dt * 12))
      this.pitch *= Math.exp(-dt * 7)
    }
    const yaw = this.yaw,
      s = Math.sin(yaw),
      c = Math.cos(yaw)
    const combat = 1 - T.MathUtils.smoothstep(Math.hypot(b.x - p.x, b.z - p.z), 5, 20)
    const narrow = clamp((1.07 - cam.aspect) * 2.1, 0, 1)
    const boom = 3.86 + 1.64 * combat + narrow * 0.38
    // Move to the knight's right on portrait screens to keep Vael in view.
    const offset = (0.99 + 0.33 * combat) * (1 - narrow * 0.19)
    this.shake *= Math.exp(-dt * 13)
    const jitter = () => this.shake * (Math.random() - 0.5)
    cam.position.set(
      p.x + boom * s + c * offset + jitter(),
      1.43 + 1.34 * combat + jitter() - this.pitch * 3.7,
      p.z + boom * c - s * offset,
    )
    cam.rotation.set(
      0.01 - 0.15 * combat + this.pitch + jitter() * 0.045,
      yaw + 0.034 + 0.036 * combat + 0.058 * narrow,
      0,
      'YXZ',
    )
    this.sky.position.copy(cam.position)
    this.eclipse = T.MathUtils.damp(this.eclipse, b.enraged && b.hp > 0 ? 1 : 0, 1.8, dt)
    this.sky.material.uniforms.eclipse.value = this.eclipse
    this.sun.color.lerpColors(this.daylight, this.twilight, this.eclipse)
    this.arena.update(time, dt, cam.position)
    this.knight.root.position.set(p.x, 0, p.z)
    this.warden.root.position.set(b.x, 0, b.z)
    this.knight.root.rotation.y = p.yaw
    this.warden.root.rotation.y = b.yaw
    this.ps.position.set(p.x - 0.055, 0.019, p.z + 0.19)
    this.bs.position.set(b.x - 0.15, 0.022, b.z + 0.37)
    this.knight.update(time, dt, p)
    this.warden.update(time, dt, battle.awake ? b : { ...b, action: 'awaken' })
    this.fx.update(time, dt, battle)
    this.renderer.render(this.scene, cam)
    return this.projection.set(b.x, b.action === 'awaken' ? 2.1 : 2.62, b.z).project(cam)
  }
}
