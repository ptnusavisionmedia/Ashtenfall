import { aim, angle, clamp, damp, ease } from './motion.js'

// Track a point on the ground, never the animated skeleton. The camera should
// follow the direction of a dodge, but never inherit the knight's rotation.
export class CameraRig {
  constructor() {
    this.reset()
  }

  reset() {
    this.yaw = this.pitch = this.orbitYaw = this.orbitPitch = 0
    this.focus = this.sprint = this.turn = this.shake = this.clock = 0
    this.x = this.z = undefined
  }

  orbit(x, y) {
    this.orbitYaw -= x
    this.orbitPitch = clamp(this.orbitPitch - y, -0.36, 0.28)
  }

  follow(camera, battle, dt, shake) {
    const { p, b, lock } = battle
    const zoom = 1 - ease(Math.hypot(p.x - b.x, p.z - b.z), 4.5, 20)
    if (this.x === undefined) {
      this.x = p.x
      this.z = p.z
      this.focus = zoom
    }
    this.focus = damp(this.focus, zoom, 7.7, dt)
    this.sprint = damp(this.sprint, p.action === 'run' ? p.speed : 0, 7, dt)
    if (lock) {
      const diff = angle(aim(p, b) - this.yaw)
      // Cap spin when re-locking from the opposite direction or rolling past Vael.
      const wanted = clamp(diff * 14, -5.5, 5.5)
      this.turn = damp(this.turn, wanted, 38, dt)
      const step = this.turn * dt
      this.yaw += step * diff >= 0 && Math.abs(step) > Math.abs(diff) ? diff : step
      this.orbitYaw = this.yaw
      this.orbitPitch = 0
    } else {
      this.turn = 0
      this.yaw += angle(this.orbitYaw - this.yaw) * (1 - Math.exp(-32 * dt))
    }
    this.pitch = damp(this.pitch, this.orbitPitch, lock ? 8 : 26, dt)
    this.x = damp(this.x, p.x, 21, dt)
    this.z = damp(this.z, p.z, 21, dt)
    this.clock += dt
    this.shake = shake ? this.shake * Math.exp(-dt * 14) : 0
    const jx = Math.sin(this.clock * 71) * this.shake
    const jy = Math.cos(this.clock * 52) * this.shake
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw)
    const narrow = clamp((1.07 - camera.aspect) * 2.1, 0, 1)
    const boom = 3.86 + 1.64 * this.focus + 0.38 * narrow + 0.28 * this.sprint
    const shoulder = (0.99 + 0.69 * this.focus) * (1 - 0.19 * narrow)
    camera.position.set(
      this.x + boom * s + c * (shoulder + jx),
      1.43 + 1.44 * this.focus + jy - this.pitch * 3.65,
      this.z + boom * c - s * (shoulder + jx),
    )
    camera.rotation.set(
      0.01 - 0.155 * this.focus + this.pitch + jy * 0.035,
      this.yaw + 0.034 + 0.11 * this.focus + 0.058 * narrow,
      0,
      'YXZ',
    )
  }
}
