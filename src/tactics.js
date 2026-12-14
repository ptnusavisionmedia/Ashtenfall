import { aim, angle, clamp, ease, move } from './motion.js'

// Only sample visible movement and poses. A committed attack never polls the
// player's buttons or changes its target in the middle of the swing.
export class Tactics {
  constructor(duel) {
    this.seed = Math.imul(duel, 0x9e3779b1) || 1
    this.side = this.roll() < 0.5 ? -1 : 1
    this.nextRead = this.retreat = this.orbit = this.pressure = this.block = 0
    this.last = this.previous = ''
    this.depth = this.delay = 0
    this.nextWave = 8
    this.nextFeint = 5
    this.follow = ''
    this.footwork = 'advance'
  }

  // Independent stream per attempt. Particle count and render rate must
  // never affect decision making or the reproducibility of a replay.
  roll() {
    let x = this.seed
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    this.seed = x
    return (x >>> 0) / 4294967296
  }

  observe(time, p, b) {
    if (time < this.nextRead) return
    this.nextRead = time + 0.125
    const yaw = aim(b, p)
    const s = Math.sin(yaw),
      c = Math.cos(yaw)
    const away = -(s * p.vx + c * p.vz)
    this.orbit += (p.vx * c - p.vz * s - this.orbit) * 0.32
    this.retreat += (away - this.retreat) * 0.34
    this.block += ((p.action === 'guard' ? 1 : 0) - this.block) * 0.22
    const pressing = p.action === 'attack' || p.action === 'heavy'
    this.pressure += ((pressing ? 1 : 0) - this.pressure) * 0.17
  }

  choose(distance, time, rage) {
    if (!this.last) return distance > 4.2 ? 'thrust' : 'slam'
    const far = distance > 4.6
    const rushing = this.retreat < -1.6
    const circling = Math.abs(this.orbit) > 1.15
    const defending = this.block > 0.42
    const wave = time >= this.nextWave && distance < 13 && this.last !== 'nova'
    if (wave && (defending || distance > 7 || this.roll() < (rage ? 0.34 : 0.18))) return 'nova'
    if (distance > 5.65) return 'thrust'

    // Choose once per exchange. Prefer a cut across a circling opponent
    // and a fast return against repeated close attacks.
    const cuts = ['sweep', 'backhand', 'slam', 'thrust']
    const weights = [
      far ? 0.5 : circling ? (this.orbit > 0 ? 6 : 4) : rushing ? 3.8 : 2.3,
      far ? 0.25 : circling ? (this.orbit < 0 ? 6 : 4) : this.pressure > 0.34 ? 5 : 2,
      defending ? 5 : circling ? 0.8 : 2.6,
      far || this.retreat > 1 ? 6 : circling ? 0.45 : 1.65,
    ]
    let total = 0
    for (let i = 0; i < cuts.length; i++) {
      if (cuts[i] === this.last) weights[i] = 0
      else if (cuts[i] === this.previous) weights[i] *= 0.48
      total += weights[i]
    }
    let pick = this.roll() * total
    for (let i = 0; i < cuts.length; i++) {
      pick -= weights[i]
      if (pick < 0) return cuts[i]
    }
    return 'slam'
  }

  open(distance, time, rage) {
    const action = this.choose(distance, time, rage)
    this.depth = 0
    this.follow = ''
    this.delay = 0
    if (action === 'nova') return action
    if (distance < 4.8 && time >= this.nextFeint && action !== 'slam' && this.roll() < (rage ? 0.4 : 0.26)) {
      this.follow = action
      this.nextFeint = time + 7.5
      return 'feint'
    }
    if (this.last && (action === 'slam' || action === 'sweep') && this.roll() < 0.46)
      this.delay = 0.17 + 0.16 * this.roll()
    return action
  }

  commit(action, time, rage) {
    if (action === 'feint') return
    this.previous = this.last
    this.last = action
    if (action === 'nova') this.nextWave = time + (rage ? 8 : 11)
  }

  // Decide on the next cut once the previous edge is past the player.
  // Whiffs at range, turning too far, a parry or a stagger end the chain.
  link(b, p, distance) {
    if (this.depth >= (b.enraged ? 2 : 1) || distance > 5.5 || Math.abs(angle(aim(b, p) - b.yaw)) > 1.28)
      return ''
    const chance = (b.enraged ? 0.77 : 0.49) - this.depth * 0.22 + this.pressure * 0.12
    if (this.roll() > chance) return ''
    this.depth++
    this.delay = 0
    if (distance > 4.15 && b.action !== 'thrust') return 'thrust'
    if (this.depth === 2) return this.last === 'slam' ? 'backhand' : 'slam'
    if (b.action === 'sweep') return 'backhand'
    if (b.action === 'backhand') return this.roll() < 0.5 ? 'thrust' : 'sweep'
    return this.orbit < -0.8 || this.roll() < 0.5 ? 'backhand' : 'sweep'
  }

  recover(b, distance) {
    this.follow = ''
    this.delay = this.depth = 0
    if (this.roll() < 0.64) this.side *= -1
    const retreat = distance < 2.8 && (this.pressure > 0.3 || this.roll() < 0.45)
    this.footwork = retreat ? 'retreat' : distance > 5 ? 'advance' : 'circle'
    return (b.enraged ? 0.32 : 0.52) + this.roll() * 0.47
  }

  step(b, p, dt, distance, boundary) {
    const yaw = aim(b, p)
    const s = Math.sin(yaw),
      c = Math.cos(yaw)
    const speed = b.enraged ? 3.95 : 3.15
    // Move through an arc while recovering. At long range break into
    // pursuit, cutting diagonally toward the last observed lateral motion.
    const close = this.footwork === 'retreat' ? 4.15 : 3.6
    const pursuit = ease(distance, 4.1, 7.2)
    const forward = clamp((distance - close) * 1.68, -2.55, speed)
    let side = this.footwork === 'advance' ? 0 : this.side * (b.enraged ? 2.28 : 1.93)
    side += (clamp(this.orbit * 0.48, -1.7, 1.7) - side) * pursuit
    let vx = -s * forward + c * side,
      vz = -c * forward - s * side
    const radius = Math.hypot(b.x, b.z)
    if (radius > boundary - 2.1) {
      const outward = (vx * b.x + vz * b.z) / radius
      const inward = Math.max(0, outward + 1.15) * ease(radius, boundary - 2.1, boundary)
      vx -= (inward * b.x) / radius
      vz -= (inward * b.z) / radius
    }
    const scale = speed / Math.max(speed, Math.hypot(vx, vz))
    move(b, vx * scale, vz * scale, dt, 8.5)
  }
}
