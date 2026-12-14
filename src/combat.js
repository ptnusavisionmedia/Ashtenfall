// Simulation lives outside the renderer so timing is consistent at 30 and 60 fps.
import { SPRINT, aim, angle, bound, clamp, ease, move, steer, syncStride } from './motion.js'
import { Tactics } from './tactics.js'
import { attacks, intersects, playerStrike, rollDistance, strikeDistance } from './strikes.js'
export { aim, clamp } from './motion.js'

export const BOSS_HP = 1450
export const ARENA = 18.45
const heroTime = { attack: 0.55, heavy: 0.98, heal: 1.08, dodge: 0.61, hurt: 0.43, death: 1.65 }
const costs = { attack: 14, heavy: 27, dodge: 19, heal: 0 }
const buffer = { attack: 0.255, heavy: 0.255, dodge: 0.29, heal: 0.21, guard: 0.165 }
const parryWindow = 0.235
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const advance = (a, d) => {
  a.x -= Math.sin(a.yaw) * d
  a.z -= Math.cos(a.yaw) * d
}
const free = (s) => ['idle', 'walk', 'run', 'guard'].includes(s)
const striking = (action) => action === 'attack' || action === 'heavy'
function canTransition(p, next, freshPress = true) {
  if (free(p.action)) return true
  const t = p.progress
  const light = p.action === 'attack'
  if (striking(p.action)) {
    if (next === 'dodge') return true
    // A held block waits until the blade passes the target, even on the
    // far side of a sweep. A new press interrupts at any point.
    if (next === 'guard') return freshPress || (p.hit && t >= (light ? 0.56 : 0.695))
    if (next === 'attack') return t >= (light && p.combo < 2 ? 0.73 : 0.86)
    if (light && next === 'heavy') return t >= 0.79
  }
  if (p.action === 'dodge') {
    if (next === 'guard') return t >= 0.8
    if (next === 'attack' || next === 'heavy') return t >= 0.84
    if (next === 'dodge') return t >= 0.92
  }
  if (next === 'guard' || next === 'dodge') {
    if (p.action === 'heal') return t >= 0.73
    if (p.action === 'hurt') return t >= 0.74
  }
  return false
}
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
  if (a.riposte && action !== 'attack') a.riposte = false
  a.action = action
  a.progress = 0
  a.hit = false
  a.duration = duration
}
export class Battle {
  constructor(emit = () => {}, duel = 1) {
    this.emit = emit
    this.p = {
      ...actor(13, 0, 100),
      stamina: 100,
      flasks: 3,
      combo: 0,
      guard: 0,
      guardAt: -10,
      riposte: false,
      impactAt: -10,
      blockAt: -10,
      parryAt: -10,
      gait: 0,
      forward: 0,
      strafe: 0,
      turn: 0,
      rollForward: 1,
      rollRight: 0,
      rollYaw: 0,
      rollMomentum: 0,
      exhausted: false,
      pushX: 0,
      pushZ: 0,
    }
    this.b = { ...actor(-7, Math.PI, BOSS_HP), enraged: false, poise: 0, parryAt: -10, blockAt: -10 }
    this.awake = false
    this.time = 0
    this.elapsed = 0
    this.end = ''
    this.lock = true
    this.freeze = this.regenDelay = this.rest = this.comboTimer = 0
    this.pending = null
    this.guardDown = false
    this.parryUntil = -1
    this.counterUntil = -1
    this.wave = null
    this.ai = new Tactics(duel)
    this.parries = 0
    this.totalHits = 0
  }
  request(action, direction) {
    if (this.end) return
    if (action === 'lock') {
      this.lock = !this.lock
      this.emit('message', this.lock ? 'Target locked' : 'Free camera')
    } else if (Object.hasOwn(buffer, action)) {
      if (action === 'guard') this.guardDown = true
      const queued = this.pending
      if (queued && queued.action !== action) {
        const canRoll = this.p.stamina >= costs.dodge
        if (action === 'dodge' && !canRoll) {
          if (queued.action !== 'guard') this.emit('message', 'Out of stamina')
          return
        }
        // Resolve simultaneous presses in order: roll, guard, follow-up.
        // Hit-stop freezes time, but a later step can replace an early tap.
        if (queued.at === this.time) {
          if (queued.action === 'dodge' && canRoll) return
          if (queued.action === 'guard' && action !== 'dodge') return
        }
      }
      // A neutral back roll is also a direction. A late stick movement
      // after the button was pressed must not turn it into a forward roll.
      if (action === 'dodge' && direction === undefined) {
        direction = (this.lock ? aim(this.p, this.b) : this.p.yaw) + Math.PI
      }
      this.pending = { action, direction, at: this.time, until: this.time + buffer[action] }
    }
  }
  clearInput() {
    this.pending = null
    this.guardDown = false
    this.parryUntil = -1
  }
  spend(amount) {
    this.p.stamina = Math.max(0, this.p.stamina - amount)
    this.regenDelay = 0.68
  }
  activate(action, direction) {
    const { p, b } = this
    if (costs[action] > p.stamina) {
      this.emit('message', 'Out of stamina')
      return
    }
    if (action === 'heal' && (!p.flasks || p.hp >= 100)) {
      this.emit('message', p.flasks ? 'Health full' : 'No flasks left')
      return
    }
    this.parryUntil = -1
    p.guard = 0
    p.riposte = action === 'attack' && this.time <= this.counterUntil
    this.counterUntil = -1
    if (action === 'dodge') {
      p.rollYaw = direction
      p.rollForward = Math.cos(p.rollYaw - p.yaw)
      p.rollRight = -Math.sin(p.rollYaw - p.yaw)
      const approach = -p.vx * Math.sin(p.rollYaw) - p.vz * Math.cos(p.rollYaw)
      p.rollMomentum = 0.88 * clamp(approach / SPRINT, 0, 1)
      p.vx = p.vz = 0
    } else if (action !== 'heal') {
      p.impactAt = -10
      p.attackYaw = this.lock ? aim(p, b) : (direction ?? p.yaw)
    }
    if (action === 'attack') {
      p.combo = this.comboTimer > 0 ? (p.combo + 1) % 3 : 0
      this.comboTimer = 0.98
    } else this.comboTimer = 0
    const duration = p.riposte ? 0.51 : heroTime[action] + (action === 'attack' && p.combo === 2 ? 0.12 : 0)
    act(p, action, duration)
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
    if (!free(p.action) && p.progress >= 1) act(p, 'idle')
    // Capture a quick tap between renders as well as a held gamepad button.
    // The parry timer starts when the arms can actually move into guard.
    if (this.pending?.until < this.time) this.pending = null
    const queued = this.pending?.action
    let guardPressed = false
    const deflecting = this.time - p.parryAt < 0.068 && (queued === 'attack' || queued === 'heavy')
    if (queued && !deflecting && canTransition(p, queued)) {
      const yawAtPress = this.pending.direction ?? (moving ? yaw : undefined)
      this.pending = null
      if (queued === 'guard') {
        if (p.stamina <= 0) this.emit('message', 'Out of stamina')
        else {
          guardPressed = true
          this.comboTimer = 0
          if (this.time - p.guardAt >= 0.34) {
            p.guardAt = this.time
            this.parryUntil = this.time + parryWindow
            this.emit('raiseGuard')
          }
        }
      } else this.activate(queued, yawAtPress)
    }
    // A tap released between frames can still interrupt a cut on cooldown.
    // Only the timer above can grant a new perfect parry.
    const guarding = guardPressed || (p.stamina > 0 && (input.guard || this.time < this.parryUntil))
    if (guarding && !this.pending && !free(p.action) && canTransition(p, 'guard', guardPressed)) {
      act(p, 'guard')
    }
    p.guard = guarding && free(p.action) ? p.guard + dt : 0

    const prev = p.progress
    p.progress = clamp(prev + dt / p.duration, 0, 1)
    const t = p.progress
    let speed = 0
    if (free(p.action)) {
      if (!input.sprint || p.stamina >= 32) p.exhausted = false
      if (p.stamina <= 1) p.exhausted = true
      const running = moving && input.sprint && !guarding && !p.exhausted
      p.action = guarding ? 'guard' : moving ? (running ? 'run' : 'walk') : 'idle'
      if (guarding || (this.lock && !running)) steer(p, target, dt)
      else if (moving) steer(p, yaw, dt, 23, 17)
      speed = guarding ? 2.35 : running ? SPRINT : 4.85
      if (running && this.awake) this.spend(dt * 9)
      if (this.regenDelay <= 0) p.stamina = Math.min(100, p.stamina + dt * (guarding ? 12 : 29))
    } else if (p.action === 'dodge') {
      const travel = rollDistance(t, p.rollMomentum) - rollDistance(prev, p.rollMomentum)
      p.x -= Math.sin(p.rollYaw) * travel
      p.z -= Math.cos(p.rollYaw) * travel
      if (prev < 0.66 && t >= 0.66) this.emit('land')
      if (t > 0.76 && this.lock) steer(p, target, dt, 14 * ease(t, 0.76, 0.94), 8)
      speed = 4.85 * ease(t, 0.73, 0.99)
    } else if (p.action === 'heal') {
      if (this.lock) steer(p, target, dt, 14)
      speed = 1.65
      if (!p.hit && t >= 0.53) {
        p.hit = true
        p.flasks--
        p.hp = Math.min(100, p.hp + 55)
        this.emit('heal')
      }
    } else if (striking(p.action)) {
      const heavy = p.action === 'heavy'
      const swing = playerStrike(p)
      const { contact, trailIn } = swing
      const tracking = 1 - ease(t, trailIn - 0.08, contact - 0.055)
      if (tracking > 0) steer(p, this.lock ? target : p.attackYaw, dt, 28 * tracking, 19 * tracking)
      if (t >= trailIn && prev < trailIn) this.emit(heavy ? 'heavy' : 'swing')
      const lunge = strikeDistance(t, swing) - strikeDistance(prev, swing)
      const approach = Math.cos(target - p.yaw)
      advance(p, approach > 0.5 ? Math.min(lunge, Math.max(0, distance - 1.83)) : lunge)
      speed = 4.3 * ease(t, contact + 0.12, 1)
      if (intersects(p, b, swing)) {
        p.impactAt = this.time
        this.strike(swing.damage, heavy ? 44 : p.riposte ? 32 : 17)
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
  strike(amount, poise, parried = false) {
    const { b } = this
    const bonus = b.action === 'stagger'
    b.hp = Math.max(0, b.hp - Math.round(amount * (bonus ? 1.35 : 1)))
    this.totalHits++
    b.flash = 1
    // A deflection is one clash, not a clash followed by a second sword hit.
    if (!parried) this.emit('impact', amount)
    this.freeze = parried ? 0.056 : this.p.action === 'heavy' ? 0.049 : 0.032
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
      if (this.time < this.parryUntil) {
        this.parries++
        this.parryUntil = -1
        this.counterUntil = this.time + 0.55
        this.comboTimer = 0
        p.parryAt = b.parryAt = this.time
        this.emit('parry')
        this.strike(45, 58, true)
        if (b.action !== 'stagger' && !this.end) {
          act(b, 'idle')
          this.ai.recover(b, dist(p, b))
          this.rest = 0.96
        }
        return
      }
      if (p.stamina >= 23) {
        this.spend(23)
        p.blockAt = b.blockAt = this.time
        this.emit('block')
        this.repel(0.52)
        return
      }
      this.emit('break')
    }
    p.hp = Math.max(0, p.hp - Math.round(damage * (b.enraged ? 1.12 : 1)))
    p.flash = 1
    this.freeze = 0.052
    this.parryUntil = -1
    this.counterUntil = -1
    this.comboTimer = 0
    this.pending = null
    this.repel(0.69)
    this.emit('hurt')
    if (!p.hp) {
      this.finish('defeat')
      return
    }
    act(p, 'hurt', heroTime.hurt)
  }
  windup(action) {
    const { ai, b } = this
    ai.commit(action, this.elapsed, b.enraged)
    const duration = action === 'feint' ? 0.7 : attacks[action].duration * (b.enraged ? 0.86 : 1)
    act(b, action, duration)
    this.emit('tell', action)
  }
  enemy(dt) {
    const { p, b, ai } = this
    const distance = dist(p, b)
    if (!this.awake) {
      if (distance > 14.5) return
      this.awake = true
      act(b, 'awaken', 1.86)
      this.emit('awaken')
    }
    this.elapsed += dt
    ai.observe(this.elapsed, p, b)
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
    // Stretch the windup only, leaving the release, sound and blade crossing
    // on the same animation frames as a regular swing.
    const hold =
      ai.delay && attacks[b.action]?.step
        ? ai.delay * 10 * ease(old, 0.21, 0.25) * (1 - ease(old, 0.31, 0.35))
        : 0
    b.progress = clamp(old + dt / (b.duration + hold), 0, 1)
    const t = b.progress
    if (!free(b.action)) {
      const swing = attacks[b.action]
      if (swing) {
        const commitAt = b.action === 'backhand' ? 0.34 : 0.39
        if (t < commitAt) steer(b, aim(b, p), dt, 7, 3.8)
        const travel = swing.step * (ease(t, 0.27, 0.59) - ease(old, 0.27, 0.59))
        if (travel > 0 && distance > 2.15) advance(b, Math.min(travel, distance - 2.15))
        const cue = swing.contact - 0.21 / b.duration
        if (t >= cue && old < cue && swing.step) this.emit('enemySwing')
        if (!b.hit) {
          if (b.action === 'nova' && t >= swing.contact) {
            b.hit = true
            this.wave = { x: b.x, z: b.z, r: 0, hit: false }
            this.emit('nova')
          } else if (b.action !== 'nova') {
            if (intersects(b, p, swing)) {
              this.receive(swing.damage)
              if (this.end || attacks[b.action] !== swing) return
            }
            if (b.action === 'slam' && b.hit && p.blockAt !== this.time) this.emit('ground')
          }
        }
        const linkAt = b.action === 'slam' ? 0.835 : 0.77
        if (swing.step && old < linkAt && t >= linkAt && (b.enraged || b.hp > BOSS_HP * 0.5)) {
          const next = ai.link(b, p, distance)
          if (next) return this.windup(next)
        }
      } else if (b.action === 'feint') {
        steer(b, aim(b, p), dt, 5.5, 3.1)
        if (t >= 1 && distance < 6.5) {
          const next = distance > 5.2 ? 'thrust' : ai.follow
          ai.follow = ''
          return this.windup(next)
        }
      } else if (b.action === 'awaken') steer(b, aim(b, p), dt, 5)
      if (b.progress >= 1 && !this.end) {
        this.rest = b.action === 'awaken' ? 0.06 : ai.recover(b, distance)
        act(b, 'idle')
      }
      return
    }
    if (this.time - b.parryAt < 0.58) {
      this.rest -= dt
      return
    }
    if (!b.enraged && b.hp <= BOSS_HP * 0.5) {
      b.enraged = true
      b.poise = 0
      ai.commit('nova', this.elapsed, true)
      act(b, 'nova', 2.35)
      this.emit('rage')
      return
    }
    this.rest -= dt
    const facing = aim(b, p)
    steer(b, facing, dt, 6, 3.9)
    const chase = ai.retreat > 1.6 || b.enraged
    const inRange = distance <= (chase ? 6.55 : 5.75)
    const canCast = ai.last && this.elapsed >= ai.nextWave && distance > 7 && distance < 13
    if (this.rest <= 0 && (inRange || canCast) && Math.abs(angle(facing - b.yaw)) < 0.65)
      this.windup(ai.open(distance, this.elapsed, b.enraged))
    else b.action = 'walk'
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
    // Even a single gamepad sample during hit-stop must reach the buffer.
    if (input.guard && !this.guardDown) this.request('guard')
    this.guardDown = !!input.guard
    if (this.freeze > 0) {
      const held = Math.min(dt, this.freeze)
      this.freeze -= held
      dt -= held
      if (dt < 1e-8) return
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
    if (b.action === 'walk') this.ai.step(b, p, dt, dist(b, p), ARENA - 1.7)
    else move(b, 0, 0, dt, 16)
    bound(b, ARENA - 1.7)
    b.speed = Math.hypot(b.vx, b.vz) / 3.95
    const gap = dist(p, b)
    if (gap < 1.68) {
      // Preserve sideways velocity without shoving Vael across the arena.
      let dir = aim(p, b)
      // Carry part of a glancing roll along the contact surface. Preserve
      // the chosen side and avoid the camera flip of passing through Vael.
      if (p.action === 'dodge') {
        const side = Math.sin(dir - p.rollYaw)
        const slide = clamp(side * 2.2, -1, 1) * (1 - Math.abs(side))
        dir += (slide * (1.68 - gap)) / 1.68
      }
      const x = Math.sin(dir),
        z = Math.cos(dir)
      p.x = b.x + 1.68 * x
      p.z = b.z + 1.68 * z
      const into = Math.min(0, p.vx * x + p.vz * z)
      p.vx -= into * x
      p.vz -= into * z
    }
    bound(p, ARENA)
    const stride = free(p.action) || p.action === 'heal' || p.progress > (p.action === 'dodge' ? 0.81 : 0.76)
    syncStride(p, stride ? p.x - oldX : 0, stride ? p.z - oldZ : 0, oldYaw, dt, this.emit)
  }
}
