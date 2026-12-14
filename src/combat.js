// Simulation lives outside the renderer so timing is consistent at 30 and 60 fps.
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
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export const aim = (a, b) => Math.atan2(a.x - b.x, a.z - b.z)
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const face = (a, b, amount = 1) => {
  a.yaw += angle(aim(a, b) - a.yaw) * amount
}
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
function bound(a, limit) {
  const r = Math.hypot(a.x, a.z)
  if (r > limit) {
    a.x *= limit / r
    a.z *= limit / r
  }
}

export class Battle {
  constructor(emit = () => {}) {
    this.emit = emit
    this.p = { ...actor(13, 0, 100), stamina: 100, flasks: 3, combo: 0, guard: 0 }
    this.b = { ...actor(-7, Math.PI, BOSS_HP), enraged: false, poise: 0 }
    this.awake = false
    this.time = 0
    this.elapsed = 0
    this.end = ''
    this.lock = true
    this.freeze = this.regenDelay = this.stepTime = this.rest = this.comboTimer = 0
    this.pending = null
    this.wave = null
    this.round = 0
    this.parries = 0
    this.totalHits = 0
  }
  request(action) {
    if (this.end) return
    if (action === 'lock') {
      this.lock = !this.lock
      this.emit('message', this.lock ? 'Target terkunci' : 'Kamera bebas')
    } else if (action in costs) {
      this.pending = { action, until: this.time + 0.32 }
    }
  }
  spend(amount) {
    this.p.stamina = Math.max(0, this.p.stamina - amount)
    this.regenDelay = 0.68
  }
  activate(action, moving, yaw) {
    const { p, b } = this
    if (costs[action] > p.stamina) {
      this.emit('message', 'Stamina habis')
      return
    }
    if (action === 'heal' && (!p.flasks || p.hp >= 100)) {
      this.emit('message', p.flasks ? 'Nyawa penuh' : 'Ramuan habis')
      return
    }
    if (action === 'dodge') p.yaw = moving ? yaw : aim(p, b) + Math.PI
    else if (this.lock || dist(p, b) < 4.5) face(p, b)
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
    const moving = Math.hypot(input.x, input.z) > 0.05
    const yaw = Math.atan2(-input.x, -input.z)
    this.comboTimer -= dt
    this.regenDelay -= dt
    p.guard = input.guard ? p.guard + dt : 0
    if (!free(p.action) && p.progress >= 1) act(p, 'idle')
    if (this.pending?.until < this.time) this.pending = null
    const queued = this.pending?.action
    const cancel = queued === 'dodge' && p.progress > 0.61 && (p.action === 'attack' || p.action === 'heavy')
    if (queued && (free(p.action) || cancel)) {
      this.pending = null
      this.activate(queued, moving, yaw)
    }
    const prev = p.progress
    p.progress = clamp(prev + dt / p.duration, 0, 1)
    const t = p.progress
    if (free(p.action)) {
      const guarding = input.guard && p.stamina > 0
      const running = moving && input.sprint && !guarding && p.stamina > (p.action === 'run' ? 1 : 12)
      p.action = guarding ? 'guard' : moving ? (running ? 'run' : 'walk') : 'idle'
      p.speed = moving ? (running ? 1 : 0.69) : 0
      if (this.lock || guarding) face(p, b, 1 - Math.exp(-dt * 18))
      else if (moving) p.yaw += angle(yaw - p.yaw) * (1 - Math.exp(-dt * 16))
      if (moving) {
        const speed = guarding ? 2.35 : running ? 7.6 : 4.85
        p.x += input.x * dt * speed
        p.z += input.z * dt * speed
        this.stepTime -= dt
        if (this.stepTime < 0) {
          this.stepTime = running ? 0.31 : 0.43
          this.emit('step')
        }
        if (running && this.awake) this.spend(dt * 9)
      }
      if (this.regenDelay <= 0) p.stamina = Math.min(100, p.stamina + dt * (guarding ? 12 : 29))
    } else if (p.action === 'dodge') {
      advance(p, 4.45 * (Math.sin(Math.PI * 0.5 * t) - Math.sin(Math.PI * 0.5 * prev)))
    } else if (p.action === 'heal') {
      if (!p.hit && t >= 0.53) {
        p.hit = true
        p.flasks--
        p.hp = Math.min(100, p.hp + 55)
        this.emit('heal')
      }
    } else if (p.action === 'attack' || p.action === 'heavy') {
      const heavy = p.action === 'heavy'
      const contact = heavy ? 0.57 : 0.44
      if (!p.hit && t < contact - 0.13 && this.lock) face(p, b, 0.26)
      if (t >= contact - 0.18 && prev < contact - 0.18) this.emit(heavy ? 'heavy' : 'swing')
      if (t < contact + 0.05 && dist(p, b) > 1.75) advance(p, (heavy ? 2.3 : 2.8) * dt)
      if (!p.hit && t >= contact) {
        p.hit = true
        if (dist(p, b) < (heavy ? 3.95 : 3.5) && Math.abs(angle(aim(p, b) - p.yaw)) < 1.52) {
          this.strike(heavy ? 157 : [78, 84, 108][p.combo], heavy ? 44 : 17)
        }
      }
    } else if (p.action === 'hurt' && t < 0.34) advance(p, -5 * dt)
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
        this.emit('block')
        advance(p, -0.63)
        return
      }
      this.emit('break')
    }
    p.hp = Math.max(0, p.hp - Math.round(damage * (b.enraged ? 1.12 : 1)))
    p.flash = 1
    this.freeze = 0.07
    this.pending = null
    face(p, b)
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
        if (t < 0.39) face(b, p, 1 - Math.exp(-dt * 6))
        if (t > 0.31 && t < 0.58 && distance > 2.15) advance(b, (dt * swing.step) / (0.27 * b.duration))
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
      }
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
    face(b, p, 1 - Math.exp(-dt * 5))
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
      b.speed = b.enraged ? 1 : 0.78
      advance(b, (b.enraged ? 3.95 : 3.15) * dt)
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
    this.hero(dt, input)
    if (!this.end) this.enemy(dt)
    bound(b, ARENA - 1.35)
    const gap = dist(p, b)
    if (gap < 1.42) {
      const dir = aim(p, b)
      const push = 1.42 - gap
      p.x += Math.sin(dir) * push * 0.85
      p.z += Math.cos(dir) * push * 0.85
      b.x -= Math.sin(dir) * push * 0.15
      b.z -= Math.cos(dir) * push * 0.15
    }
    bound(p, ARENA)
  }
}
