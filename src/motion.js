// Character motion is integrated in world space. Presentation reads back the
// distance actually travelled after collisions, instead of animating key presses.
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
export const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export const aim = (a, b) => Math.atan2(a.x - b.x, a.z - b.z)
export const damp = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt)
export function ease(x, start = 0, end = 1) {
  const t = clamp((x - start) / (end - start), 0, 1)
  return t * t * (3 - 2 * t)
}

export const SPRINT = 7.6
export function gaitRate(speed) {
  return 2 * Math.PI * (1.04 + 0.14 * Math.min(SPRINT, speed)) * Math.min(1, speed)
}

export function steer(actor, target, dt, response = 21, maxTurn = 15) {
  const diff = angle(target - actor.yaw)
  actor.yaw += clamp(diff * (1 - Math.exp(-dt * response)), -maxTurn * dt, maxTurn * dt)
}

// Closed-form integration keeps acceleration and stop distance the same at
// different render rates. A quick reversal gets a shorter braking phase.
export function move(actor, vx, vz, dt, rate) {
  const k = 1 - Math.exp(-rate * dt)
  const dx = vx - actor.vx,
    dz = vz - actor.vz
  actor.x += vx * dt - (dx * k) / rate
  actor.z += vz * dt - (dz * k) / rate
  actor.vx += dx * k
  actor.vz += dz * k
  if (!vx && Math.abs(actor.vx) < 0.01) actor.vx = 0
  if (!vz && Math.abs(actor.vz) < 0.01) actor.vz = 0
}

export function bound(actor, limit) {
  const distance = Math.hypot(actor.x, actor.z)
  if (distance <= limit) return
  const x = actor.x / distance,
    z = actor.z / distance
  actor.x = x * limit
  actor.z = z * limit
  // Remove the component pushing through the wall, but keep tangential movement.
  const into = Math.max(0, actor.vx * x + actor.vz * z)
  actor.vx -= into * x
  actor.vz -= into * z
}

export function syncStride(p, dx, dz, oldYaw, dt, emit) {
  const speed = Math.min(SPRINT, Math.hypot(dx, dz) / dt)
  const s = Math.sin(p.yaw),
    c = Math.cos(p.yaw)
  p.turn = damp(p.turn, angle(p.yaw - oldYaw) / dt, 17, dt)
  p.forward = clamp((-dx * s - dz * c) / dt, -SPRINT, SPRINT)
  p.strafe = clamp((dx * c - dz * s) / dt, -SPRINT, SPRINT)
  p.speed = speed / SPRINT
  const phase = p.gait
  p.gait += dt * gaitRate(speed)
  if (speed > 0.35 && Math.floor(phase / Math.PI) !== Math.floor(p.gait / Math.PI)) emit('step')
}
