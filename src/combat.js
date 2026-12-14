// Simulation lives outside the renderer so timing is consistent at 30 and 60 fps.
import { SPRINT, aim, angle, bound, clamp, ease, move, steer, syncStride } from './motion.js'
export { aim, clamp } from './motion.js'

export const BOSS_HP = 1450
export const ARENA = 18.45
const heroTime = { attack: 0.55, heavy: 0.98, heal: 1.08, dodge: 0.61, hurt: 0.43, death: 1.65 }
const costs = { attack: 14, heavy: 27, dodge: 19, heal: 0 }
const attacks = {
  sweep: { duration: 1.78, reach: 4.8, arc: 1.88, damage: 24, step: 0.7 },
  slam: { duration: 2.12, reach: 5.2, arc: 0.58, damage: 35, step: 1.15 },
  thrust: { duration: 1.62, reach: 6, arc: 0.43, damage: 27, step: 1.5 },
  nova: { duration: 2.5, reach: 0, arc: Math.PI, damage: 32, step: 0 },
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const advance = (a, d) => {
  a.x -= Math.sin(a.yaw) * d
  a.z -= Math.cos(a.yaw) * d
}
const free = (s) => ['idle', 'walk', 'run', 'guard'].includes(s)
const actor = (z, yaw, hp) => ({
  x: 0,
  z,
  yaw,
  hp,
  action: 'idle',
  progress: 0,
  speed: 0,
  vx: 0,
  vz: 0,
  duration: 1,
  flash: 0,
  hit: false,
})
function act(a, action, duration = 1) {
  a.action = action
  a.progress = 0
  a.hit = false
  a.duration = duration
}
export class Battle {
  constructor(emit = () => {}) {
    this.emit = emit
    this.p = {
      ...actor(13, 0, 100),
      stamina: 100,
      flasks: 3,
      combo: 0,
      guard: 0,
      blockAt: -10,
      parryAt: -10,
      gait: 0,
      forward: 0,
      strafe: 0,
      turn: 0,
      rollForward: 1,
      rollRight: 0,
      rollYaw: 0,
      exhausted: false,
      pushX: 0,
      pushZ: 0,
    }
    this.b = { ...actor(-7, Math.PI, BOSS_HP), enraged: false, poise: 0 }
    this.awake = false
    this.time = 0
    this.elapsed = 0
    this.end = ''
    this.lock = true
    this.freeze = this.regenDelay = this.rest = this.comboTimer = 0
    this.pending = null
    this.wave = null
    this.round = 0
    this.parries = 0
    this.totalHits = 0
  }
  request(action, direction) {
    if (this.end) return
    if (action === 'lock') {
      this.lock = !this.lock
      this.emit('message', this.lock ? 'Target terkunci' : 'Kamera bebas')
    } else if (action in costs) {
      if (this.pending?.action === 'dodge' && action !== 'dodge') return
      this.pending = { action, direction, until: this.time + (action === 'dodge' ? 0.29 : 0.24) }
    }
  }
  spend(amount) {
    this.p.stamina = Math.max(0, this.p.stamina - amount)
    this.regenDelay = 0.68
  }
  activate(action, direction) {
    const { p, b } = this
    if (costs[action] > p.stamina) {
      this.emit('message', 'Stamina habis')
      return
    }
    if (action === 'heal' && (!p.flasks || p.hp >= 100)) {
      this.emit('message', p.flasks ? 'Nyawa penuh' : 'Ramuan habis')
      return
    }
    if (action === 'dodge') {
      p.rollYaw = direction ?? (this.lock ? aim(p, b) : p.yaw) + Math.PI
      p.rollForward = Math.cos(p.rollYaw - p.yaw)
      p.rollRight = -Math.sin(p.rollYaw - p.yaw)
      p.vx = p.vz = 0
    } else {
      p.attackYaw = this.lock ? aim(p, b) : (direction ?? p.yaw)
    }
    if (action === 'attack') {
      p.combo = this.comboTimer > 0 ? (p.combo + 1) % 3 : 0
      this.comboTimer = 0.98
    } else this.comboTimer = 0
    act(p, action, heroTime[action] + (action === 'attack' && p.combo === 2 ? 0.12 : 0))
    if (costs[action]) this.spend(costs[action])
    if (action === 'dodge') this.emit('dodge')
  }
  hero(dt, input) {
    const { p, b } = this
    const magnitude = Math.hypot(input.x, input.z)
    const moving = magnitude > 0.035
    const yaw = moving ? Math.atan2(-input.x, -input.z) : p.yaw
    const target = aim(p, b)
    const distance = dist(p, b)
    this.comboTimer -= dt
    this.regenDelay -= dt
    p.guard = input.guard ? p.guard + dt : 0
    if (!free(p.action) && p.progress >= 1) act(p, 'idle')
    if (this.pending?.until < this.time) this.pending = null

    // Let the player buffer a follow-up without losing control to an old click.
    const queued = this.pending?.action
    const light = p.action === 'attack'
    const striking = light || p.action === 'heavy'
    if (striking && input.guard && !queued && p.progress > (light ? 0.69 : 0.78)) act(p, 'idle')
    const evade =
      queued === 'dodge' &&
      ((striking && p.progress >= (light ? 0.55 : 0.67)) ||
        (p.action === 'heal' && p.progress > 0.71) ||
        (p.action === 'hurt' && p.progress > 0.73))
    const chain = queued === 'attack' && light && p.combo < 2 && p.progress >= 0.83
    if (queued && (free(p.action) || evade || chain)) {
      const yawAtPress = this.pending.direction ?? (moving ? yaw : undefined)
      this.pending = null
      this.activate(queued, yawAtPress)
    }

    const prev = p.progress
    p.progress = clamp(prev + dt / p.duration, 0, 1)
    const t = p.progress
    let speed = 0
    if (free(p.action)) {
      if (!input.sprint || p.stamina >= 32) p.exhausted = false
      if (p.stamina <= 1) p.exhausted = true
      const guarding = input.guard && p.stamina > 0
      const running = moving && input.sprint && !guarding && !p.exhausted
      p.action = guarding ? 'guard' : moving ? (running ? 'run' : 'walk') : 'idle'
      if (guarding || (this.lock && !running)) steer(p, target, dt)
      else if (moving) steer(p, yaw, dt, 23, 17)
      speed = guarding ? 2.35 : running ? SPRINT : 4.85
      if (running && this.awake) this.spend(dt * 9)
      if (this.regenDelay <= 0) p.stamina = Math.min(100, p.stamina + dt * (guarding ? 12 : 29))
    } else if (p.action === 'dodge') {
      // The direction is sampled once. Camera follow cannot bend the roll.
      const arc = (u) => 0.17 * u + 0.83 * ease(u, 0, 0.91)
      const travel = 4.45 * (arc(t) - arc(prev))
      p.x -= Math.sin(p.rollYaw) * travel
      p.z -= Math.cos(p.rollYaw) * travel
      if (t > 0.84 && this.lock) steer(p, target, dt, 14, 8)
      speed = 3.7 * ease(t, 0.83, 1)
    } else if (p.action === 'heal') {
      if (this.lock) steer(p, target, dt, 14)
      speed = 1.65
      if (!p.hit && t >= 0.53) {
        p.hit = true
        p.flasks--
        p.hp = Math.min(100, p.hp + 55)
        this.emit('heal')
      }
    } else if (p.action === 'attack' || p.action === 'heavy') {
      const heavy = p.action === 'heavy'
      const contact = heavy ? 0.57 : 0.44
      if (t < contact - 0.06) steer(p, this.lock ? target : p.attackYaw, dt, 28, 19)
      if (t >= contact - 0.18 && prev < contact - 0.18) this.emit(heavy ? 'heavy' : 'swing')
      const lunge =
        (heavy ? 1.35 : 0.76) * (ease(t, 0.09, contact + 0.055) - ease(prev, 0.09, contact + 0.055))
      const approach = Math.cos(target - p.yaw)
      advance(p, approach > 0.5 ? Math.min(lunge, Math.max(0, distance - 1.83)) : lunge)
      speed = 4.3 * ease(t, contact + 0.12, 1)
      if (!p.hit && t >= contact) {
        p.hit = true
        if (dist(p, b) < (heavy ? 3.95 : 3.5) && Math.abs(angle(aim(p, b) - p.yaw)) < 1.52)
          this.strike(heavy ? 157 : [78, 84, 108][p.combo], heavy ? 44 : 17)
      }
    } else if (p.action === 'hurt') {
      if (this.lock) steer(p, target, dt, 15)
      speed = 3.5 * ease(t, 0.65, 1)
    }

    const scale = moving ? speed / Math.max(1, magnitude) : 0
    let vx = input.x * scale,
      vz = input.z * scale
    if (this.lock && distance < 4.5) {
      // Keep the lock-on orbit controllable even when standing against the boss.
      const c = Math.cos(target),
        s = Math.sin(target)
      const side = vx * c - vz * s
      const excess = side - clamp(side, -distance * 1.68, distance * 1.68)
      vx -= c * excess
      vz += s * excess
    }
    const startX = p.x,
      startZ = p.z
    const braking = !moving || speed === 0 || vx * p.vx + vz * p.vz < 0
    move(p, vx, vz, dt, braking ? 29 : p.action === 'run' ? 14 : 20)
    if (this.lock && free(p.action) && distance > 0) {
      // Transport momentum along the orbit. Integrating a tangent in world
      // space would slowly spiral away from a target even with pure side input.
      const dx = p.x - startX,
        dz = p.z - startZ
      const s = Math.sin(target),
        c = Math.cos(target)
      const radius = distance + s * dx + c * dz
      const arc = (c * dx - s * dz) / distance
      const oldVX = p.vx
      p.x = b.x + radius * Math.sin(target + arc)
      p.z = b.z + radius * Math.cos(target + arc)
      p.vx = Math.cos(arc) * oldVX + Math.sin(arc) * p.vz
      p.vz = Math.cos(arc) * p.vz - Math.sin(arc) * oldVX
    }
    const recoil = 1 - Math.exp(-dt * 15)
    p.x += p.pushX * recoil
    p.z += p.pushZ * recoil
    p.pushX *= 1 - recoil
    p.pushZ *= 1 - recoil
  }
  repel(distance) {
    const { p, b } = this
    const away = aim(p, b)
    p.pushX = distance * Math.sin(away)
    p.pushZ = distance * Math.cos(away)
  }
  strike(amount, poise) {
    const { b } = this
    const bonus = b.action === 'stagger'
    b.hp = Math.max(0, b.hp - Math.round(amount * (bonus ? 1.35 : 1)))
    this.totalHits++
    b.flash = 1
    this.emit('impact', amount)
    this.freeze = 0.048
    if (!b.hp) {
      this.finish('victory')
      return
    }
    if (!bonus && b.action !== 'awaken' && b.action !== 'nova') {
      b.poise = Math.min(100, b.poise + poise)
      if (b.poise >= 100) {
        b.poise = 0
        act(b, 'stagger', 2.05)
        this.emit('stagger')
      }
    }
  }
  receive(damage, nova = false) {
    const { p, b } = this
    if (this.end || (p.action === 'dodge' && p.progress >= 0.055 && p.progress < 0.77)) return
    if (p.action === 'guard' && !nova) {
      if (p.guard <= 0.235) {
        this.parries++
        p.parryAt = this.time
        this.emit('parry')
        this.strike(45, 58)
        if (b.action !== 'stagger' && !this.end) {
          act(b, 'idle')
          this.rest = 0.96
        }
        this.freeze = 0.095
        return
      }
      if (p.stamina >= 23) {
        this.spend(23)
        p.blockAt = this.time
        this.emit('block')
        this.repel(0.52)
        return
      }
      this.emit('break')
    }
    p.hp = Math.max(0, p.hp - Math.round(damage * (b.enraged ? 1.12 : 1)))
    p.flash = 1
    this.freeze = 0.07
    this.pending = null
    this.repel(0.69)
    this.emit('hurt')
    if (!p.hp) {
      this.finish('defeat')
      return
    }
    act(p, 'hurt', heroTime.hurt)
  }
  enemy(dt) {
    const { p, b } = this
    const distance = dist(p, b)
    if (!this.awake) {
      if (distance > 14.5) return
      this.awake = true
      act(b, 'awaken', 1.86)
      this.emit('awaken')
    }
    this.elapsed += dt
    if (this.wave) {
      const w = this.wave
      w.r += dt * 12.2
      if (!w.hit && Math.hypot(p.x - w.x, p.z - w.z) <= w.r + 0.38) {
        w.hit = true
        this.receive(attacks.nova.damage, true)
      }
      if (w.r > 20) this.wave = null
      if (this.end) return
    }
    const old = b.progress
    b.progress = clamp(old + dt / b.duration, 0, 1)
    const t = b.progress
    if (!free(b.action)) {
      const swing = attacks[b.action]
      if (swing) {
        if (t < 0.39) steer(b, aim(b, p), dt, 6)
        const travel = swing.step * (ease(t, 0.27, 0.59) - ease(old, 0.27, 0.59))
        if (travel > 0 && distance > 2.15) advance(b, Math.min(travel, distance - 2.15))
        if (t >= 0.45 && old < 0.45 && swing.step) this.emit('enemySwing')
        if (!b.hit && t >= (b.action === 'nova' ? 0.66 : 0.58)) {
          b.hit = true
          if (b.action === 'nova') {
            this.wave = { x: b.x, z: b.z, r: 0, hit: false }
            this.emit('nova')
          } else {
            if (b.action === 'slam') this.emit('ground')
            if (dist(p, b) < swing.reach && Math.abs(angle(aim(b, p) - b.yaw)) < swing.arc)
              this.receive(swing.damage)
          }
        }
      } else if (b.action === 'awaken') steer(b, aim(b, p), dt, 5)
      if (b.progress >= 1 && !this.end) {
        this.rest = b.action === 'awaken' ? 0.06 : b.enraged ? 0.19 : 0.46
        act(b, 'idle')
      }
      return
    }
    if (!b.enraged && b.hp <= BOSS_HP * 0.5) {
      b.enraged = true
      b.poise = 0
      act(b, 'nova', 2.35)
      this.emit('rage')
      return
    }
    this.rest -= dt
    steer(b, aim(b, p), dt, 5)
    const far = distance > 4.2
    if (this.rest <= 0 && (distance <= 5.75 || (b.enraged && this.round % 5 === 3))) {
      const plan = b.enraged
        ? ['sweep', 'thrust', 'slam', 'nova', 'sweep']
        : ['slam', 'sweep', 'thrust', 'sweep', 'nova']
      let choice = plan[this.round++ % plan.length]
      if (far && choice !== 'nova') choice = 'thrust'
      act(b, choice, attacks[choice].duration * (b.enraged ? 0.86 : 1))
      this.emit('tell', choice)
    } else if (distance > 3.1) {
      b.action = 'walk'
    } else b.action = 'idle'
  }
  finish(end) {
    this.end = end
    this.wave = null
    this.freeze = 0.08
    act(this.p, end === 'defeat' ? 'death' : 'idle', end === 'defeat' ? 1.65 : 1)
    act(this.b, end === 'victory' ? 'death' : 'idle', end === 'victory' ? 2.2 : 1)
    this.emit(end)
  }
  tick(dt, input) {
    if (this.freeze > 0) {
      this.freeze -= dt
      return
    }
    this.time += dt
    const { p, b } = this
    b.flash = Math.max(0, b.flash - dt * 5)
    p.flash = Math.max(0, p.flash - dt * 2)
    if (this.end) {
      for (const a of [p, b]) a.progress = Math.min(1, a.progress + dt / a.duration)
      return
    }
    const oldX = p.x,
      oldZ = p.z,
      oldYaw = p.yaw
    this.hero(dt, input)
    if (!this.end) this.enemy(dt)
    const chase = b.action === 'walk' ? (b.enraged ? 3.95 : 3.15) : 0
    move(b, -Math.sin(b.yaw) * chase, -Math.cos(b.yaw) * chase, dt, chase ? 9 : 16)
    b.speed = Math.hypot(b.vx, b.vz) / 3.95
    bound(b, ARENA - 1.7)
    const gap = dist(p, b)
    if (gap < 1.68) {
      // Preserve sideways velocity without shoving Vael across the arena.
      const dir = aim(p, b),
        x = Math.sin(dir),
        z = Math.cos(dir)
      p.x = b.x + 1.68 * x
      p.z = b.z + 1.68 * z
      const into = Math.min(0, p.vx * x + p.vz * z)
      p.vx -= into * x
      p.vz -= into * z
    }
    bound(p, ARENA)
    const stride = free(p.action) || p.action === 'heal' || (p.progress > 0.76 && p.action !== 'dodge')
    syncStride(p, stride ? p.x - oldX : 0, stride ? p.z - oldZ : 0, oldYaw, dt, this.emit)
  }
}
