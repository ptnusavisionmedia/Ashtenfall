import { attacks, playerStrike } from './strikes.js'

// The first two cuts travel in opposite directions. The overhead cuts and
// straight thrusts stay near centre, even when the camera is unlocked.
const light = [
  { pitch: 1, width: 0.52, weight: 1 },
  { pitch: 1.13, width: 0.56, weight: 0.96 },
  { pitch: 0.86, width: 0.18, weight: 1.19, overhead: true },
]
const heavy = { pitch: 0.73, width: 0, weight: 1.36, overhead: true }
const riposte = { pitch: 1.26, width: 0, weight: 1.08, thrust: true }
const enemy = {
  sweep: { pitch: 0.65, width: 0.45, weight: 1.2 },
  backhand: { pitch: 0.72, width: 0.42, weight: 1.13 },
  slam: { pitch: 0.53, width: 0, weight: 1.4 },
  thrust: { pitch: 0.82, width: 0, weight: 1.1, thrust: true },
}

export function attackProfile(actor, boss = false) {
  if (boss) return enemy[actor.action]
  if (actor.action === 'heavy') return heavy
  return actor.riposte ? riposte : light[actor.combo]
}

// One noise source drives the rush of displaced air, the cutting edge and
// a short, higher whistle. All three fade together when a swing is canceled.
export function bladePass(ctx, noise, actor, boss, cameraYaw) {
  const strike = boss ? attacks[actor.action] : playerStrike(actor)
  const shape = attackProfile(actor, boss)
  const lead = Math.max(0.02, (strike.contact - actor.progress) * actor.duration)
  const tail = shape.thrust ? 0.105 : 0.17 * shape.weight
  const pitch = shape.pitch * (0.965 + Math.random() * 0.07)
  const t = ctx.currentTime
  const source = ctx.createBufferSource()
  source.buffer = noise
  source.loop = true
  const mix = ctx.createGain()
  const output = ctx.createGain()
  const side = Math.sign(strike.slope) * shape.width * Math.cos(actor.yaw - cameraYaw)
  if (ctx.createStereoPanner) {
    const pan = ctx.createStereoPanner()
    pan.pan.setValueAtTime(side, t)
    pan.pan.setValueAtTime(side, t + lead * 0.57)
    pan.pan.linearRampToValueAtTime(0, t + lead * 0.91)
    pan.pan.linearRampToValueAtTime(-side, t + lead + tail * 0.19)
    mix.connect(pan)
    pan.connect(output)
  } else {
    mix.gain.value = Math.SQRT1_2
    mix.connect(output)
  }

  function band(start, crest, end, q, level, peak, decay) {
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = q
    const at = t + lead * peak
    const until = t + lead + tail * decay
    filter.frequency.setValueAtTime(start * pitch, t)
    filter.frequency.exponentialRampToValueAtTime(crest * pitch, at)
    filter.frequency.exponentialRampToValueAtTime(end * pitch, until)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(level * 0.18, t + lead * peak * 0.42)
    gain.gain.linearRampToValueAtTime(level, at)
    gain.gain.linearRampToValueAtTime(level * 0.42, t + lead + tail * decay * 0.28)
    gain.gain.exponentialRampToValueAtTime(0.0001, until)
    source.connect(filter)
    filter.connect(gain)
    gain.connect(mix)
  }
  const mass = shape.weight * Math.sqrt(ctx.sampleRate / (48000 * pitch))
  band(115, 295, 74, 1.35, 1.7 * mass, 0.68, 1)
  band(360, 1130, 148, 1.7, 0.62 * mass, 0.84, 0.85)
  band(1300, 5300, 1050, 1.2, shape.thrust ? 0.46 : 0.27, 0.93, 0.55)
  band(1750, 2880, 820, 13, shape.thrust ? 0.84 : 0.42, 0.91, 0.49)
  if (boss) band(720, 610, 98, 5, 1.2 * mass, 0.71, 1)
  return { source, output, duration: lead + tail }
}

// Render the short, inharmonic vibrations of armour once. The low modes
// carry the weight, the shorter upper modes give the contact its steel edge.
const modes = [
  // Hz, amplitude, decay in seconds
  [196, 0.15, 0.021], [371, 0.105, 0.021], [626, 0.085, 0.022],
  [948, 0.057, 0.031], [963, 0.05, 0.037], [1531, 0.062, 0.038],
  [2263, 0.067, 0.061], [3011, 0.053, 0.045], [4147, 0.064, 0.042],
  [5653, 0.05, 0.029], [7121, 0.034, 0.022],
]

export function armourContact(ctx, { thrust, overhead } = {}) {
  const rate = ctx.sampleRate
  const buffer = ctx.createBuffer(2, Math.ceil(0.44 * rate), rate)
  const data = new Float32Array(Math.ceil(0.32 * rate))
  const tau = Math.PI * 2
  // A glancing scrape rattles the plates a second time. A thrust catches
  // earlier and has a shorter, brighter ring.
  const rattle = Math.round(rate * (thrust ? 0.021 : overhead ? 0.062 : 0.042))
  for (const [hz, gain, decay] of modes) {
    if (hz > rate * 0.43) continue
    const step = (tau * hz * (thrust ? 1.08 : 1)) / rate
    const damping = Math.exp(-1 / (rate * decay * (thrust ? 0.72 : 1)))
    let level = gain
    const phase = Math.random() * tau
    for (let i = 0; i < data.length && level > 0.0001; i++) {
      const sample = level * Math.sin(step * i + phase)
      data[i] += sample
      if (i + rattle < data.length) data[i + rattle] += sample * Math.min(1, i / (rate * 0.002)) * 0.46
      level *= damping
    }
  }
  let low = 0, high = 0, phase = 0
  const soften = 1 - Math.exp((-tau * 7600) / rate)
  const body = 1 - Math.exp((-tau * 590) / rate)
  for (let i = 0; i < data.length; i++) {
    const t = i / rate
    const noise = Math.random() * 2 - 1
    high += (noise - high) * soften
    low += (noise - low) * body
    const crack = Math.exp(-t / 0.009)
    const scrape = Math.exp(-Math.abs(i - rattle) / (rate * (thrust ? 0.034 : 0.023)))
    phase += (tau * (70 + 113 * crack)) / rate
    const thud = (0.35 * Math.sin(phase) + low * 1.48) * Math.exp(-t / (overhead ? 0.064 : 0.043))
    const grit = (high - low) * (0.95 * crack + (overhead ? 0.36 : 0.48) * scrape)
    const fade = Math.min(1, t * 1600, (data.length - 1 - i) / (rate * 0.012))
    data[i] = fade * Math.tanh(1.56 * (data[i] + thud + grit))
  }
  // Bake the courtyard's short, asymmetric reflections into each channel.
  // The direct transient stays centred and survives a mono downmix.
  for (let channel = 0; channel < 2; channel++) {
    const out = buffer.getChannelData(channel)
    out.set(data)
    for (const ms of channel ? [13, 32, 53, 74, 102] : [19, 27, 47, 82, 97]) {
      const delay = Math.round((ms * rate) / 1000)
      const gain = 0.21 * Math.exp(-ms / 61)
      for (let i = 0; i < data.length; i++) out[i + delay] += data[i] * gain
    }
  }
  return buffer
}
