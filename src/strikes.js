import { aim, angle, clamp, ease } from './motion.js'

// Normalized animation time. A positive slope goes from the fighter's right
// to their left. The centre and side crossings are measured on the posed rig.
const lights = [
  {
    contact: 0.44,
    slope: 0.108,
    arc: 1.36,
    reach: 3.22,
    step: 0.76,
    damage: 78,
    trailIn: 0.26,
    trailOut: 0.64,
  },
  {
    contact: 0.44,
    slope: -0.108,
    arc: 1.36,
    reach: 3.22,
    step: 0.8,
    damage: 84,
    trailIn: 0.26,
    trailOut: 0.64,
  },
  {
    contact: 0.44,
    slope: 0.127,
    arc: 0.91,
    reach: 3.3,
    step: 0.94,
    damage: 108,
    trailIn: 0.255,
    trailOut: 0.635,
  },
]
const heavy = {
  contact: 0.57,
  slope: 0,
  arc: 0.59,
  reach: 3.55,
  step: 1.35,
  damage: 157,
  trailIn: 0.408,
  trailOut: 0.715,
}
const counter = {
  contact: 0.44,
  slope: 0,
  arc: 0.55,
  reach: 3.65,
  step: 1.42,
  damage: 115,
  trailIn: 0.254,
  trailOut: 0.568,
}
export function playerStrike(p) {
  if (p.action === 'heavy') return heavy
  if (p.action !== 'attack') return null
  return p.riposte ? counter : lights[p.combo]
}
export const attacks = {
  sweep: { duration: 1.78, contact: 0.58, slope: 0.045, reach: 4.8, arc: 1.88, damage: 24, step: 0.7 },
  backhand: { duration: 1.43, contact: 0.55, slope: -0.052, reach: 4.65, arc: 1.7, damage: 21, step: 0.66 },
  slam: {
    duration: 2.12,
    contact: 0.58,
    slope: 0,
    reach: 5.2,
    arc: 0.58,
    halfWidth: 1.14,
    damage: 35,
    step: 1.15,
  },
  thrust: {
    duration: 1.62,
    contact: 0.58,
    slope: 0,
    reach: 6,
    arc: 0.43,
    halfWidth: 0.76,
    damage: 27,
    step: 1.5,
  },
  nova: { duration: 2.5, contact: 0.66, slope: 0, reach: 0, arc: 0, damage: 32, step: 0 },
}

// Resolve a sweep only once, even if the target rolls through it. The target
// may leave the arc during windup, so do not consume its hit before it starts.
export function intersects(attacker, target, swing) {
  if (attacker.hit || attacker.progress < swing.contact - Math.abs(swing.slope) * swing.arc) return false
  const offset = angle(aim(attacker, target) - attacker.yaw)
  const crossing = swing.contact + swing.slope * clamp(offset, -swing.arc, swing.arc)
  if (attacker.progress < crossing) return false
  attacker.hit = true
  return inReach(attacker, target, swing, offset)
}

export function inReach(attacker, target, swing, offset = angle(aim(attacker, target) - attacker.yaw)) {
  if (Math.abs(offset) > swing.arc) return false
  const distance = Math.hypot(target.x - attacker.x, target.z - attacker.z)
  // A straight attack does not become wider at the tip. Include the
  // player's radius and the small shock of the slam in the contact lane.
  return (
    distance <= swing.reach && (!swing.halfWidth || Math.abs(Math.sin(offset) * distance) <= swing.halfWidth)
  )
}

// Distance curves, evaluated as position differences so the step length
// stays constant at 30 Hz, 60 Hz and on a variable frame rate.
export function rollDistance(t, momentum) {
  const phase = t + 0.415 * t * (1 - t)
  return 4.45 * (ease(phase) + (0.09 + momentum) * t * (1 - t) ** 4)
}
export function strikeDistance(t, swing) {
  const plant = ease(t, 0.065, swing.contact + 0.06)
  const drive = ease(t, swing.trailIn - 0.075, swing.contact + 0.035)
  return swing.step * (0.39 * plant + 0.61 * drive)
}

// The light, glint and sparks must agree, even on a side hit. Work from
// actor positions here because the renderer has not posed this frame yet.
export function contactPoint(name, p, b, out) {
  if (name === 'ground') return out.set(b.x - 5.04 * Math.sin(b.yaw), 0.13, b.z - 5.04 * Math.cos(b.yaw))
  if (name === 'nova') return out.set(b.x, 0.13, b.z)
  if (name === 'heal') return out.set(p.x, 1.25, p.z)
  const enemy = name === 'impact' || name === 'stagger'
  const guarding = name === 'block' || name === 'parry'
  const origin = enemy ? b : p
  const toward = aim(origin, enemy ? p : b)
  const reach = enemy ? 0.85 : guarding ? 0.81 : 0.31
  const y = enemy && (p.action === 'heavy' || p.combo === 2) ? 1.67 : guarding ? 1.54 : 1.28
  return out.set(origin.x - Math.sin(toward) * reach, y, origin.z - Math.cos(toward) * reach)
}
