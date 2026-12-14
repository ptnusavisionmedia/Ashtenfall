import { armourContact, attackProfile, bladePass } from './attackAudio.js'

// The score uses eighth-note positions. Each row holds a bass note, a third
// and two notes of the bell melody, all in MIDI pitches.
const score = [
  [38, 53, 69, 65],
  [34, 50, 64, 62],
  [36, 52, 67, 0],
  [33, 49, 64, 61],
  [38, 53, 62, 69],
  [41, 57, 72, 69],
  [39, 55, 70, 67],
  [33, 49, 64, 0],
]
const hz = (n) => 440 * 2 ** ((n - 69) / 12)
const volume = (v) => (Number.isFinite(+v) ? Math.min(100, Math.max(0, +v)) : 0)
const cooldown = {
  step: 0.165,
  hover: 0.076,
  choose: 0.081,
  start: 1,
  dodge: 0.28,
  land: 0.22,
  parry: 0.17,
  block: 0.14,
  ground: 0.26,
  nova: 0.62,
  roar: 1,
  heal: 0.5,
  victory: 2,
  defeat: 2,
  stagger: 0.32,
  break: 0.28,
}

export class Sound {
  constructor() {
    this.music = 53
    this.sfx = 75
    this.muted = false
    this.mode = 'title'
    this.voices = new Map()
    this.swings = new Map()
    this.last = new Map()
    this.tick = this.tick.bind(this)
  }

  // Construct the graph only as a result of a gesture. Audio is optional
  // on browsers with autoplay restrictions or no working output device.
  unlock() {
    if (this.disabled) return
    try {
      if (!this.ctx) {
        const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
        if (!Audio) return
        this.ctx = new Audio({ latencyHint: 'interactive' })
        this.init()
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
    } catch {
      this.disabled = true
      this.ctx?.close().catch(() => {})
      this.ctx = null
    }
  }

  init() {
    const c = this.ctx
    this.master = c.createGain()
    this.master.gain.value = 0
    this.master.connect(c.destination)
    const limiter = c.createDynamicsCompressor()
    limiter.threshold.value = -11
    limiter.knee.value = 8
    limiter.ratio.value = 6
    limiter.attack.value = 0.003
    limiter.release.value = 0.219
    limiter.connect(this.master)
    this.effects = c.createGain()
    this.attacks = c.createGain()
    this.musicBus = c.createGain()
    this.musicBus.connect(limiter)
    this.effects.connect(limiter)
    this.attacks.connect(limiter)

    // Two short, damped reflections in place of a large convolution buffer.
    const echo = c.createBiquadFilter()
    echo.type = 'lowpass'
    echo.frequency.value = 1970
    this.musicBus.connect(echo)
    // Leave the score spacious without repeating every footfall and clash.
    const room = c.createGain()
    room.gain.value = 0.46
    this.effects.connect(room)
    room.connect(echo)
    // Keep successive cuts clear of the score's long, rhythmic echoes.
    const reflection = c.createGain()
    reflection.gain.value = 0.12
    this.attacks.connect(reflection)
    reflection.connect(echo)
    for (const side of [-1, 1]) {
      const delay = c.createDelay(0.42)
      delay.delayTime.value = side < 0 ? 0.194 : 0.283
      const wet = c.createGain()
      wet.gain.value = 0.166
      echo.connect(delay)
      delay.connect(wet)
      wet.connect(echo)
      if (c.createStereoPanner) {
        const pan = c.createStereoPanner()
        pan.pan.value = side * 0.67
        wet.connect(pan)
        pan.connect(limiter)
      } else wet.connect(limiter)
    }
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
    const samples = this.noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    this.clash = armourContact(c)
    this.crush = armourContact(c, { overhead: true })
    this.pierce = armourContact(c, { thrust: true })
    const timbre = (levels) =>
      c.createPeriodicWave(new Float32Array(levels.length), Float32Array.from(levels))
    this.bow = timbre([0, 1, 0.49, 0.29, 0.14, 0.205, 0.082, 0.029, 0.021, 0.043, 0.017])
    this.choir = timbre([0, 1, 0.1, 0.044, 0.206, 0.092, 0.03, 0.019])
    this.beat = 0
    this.track = c.createGain()
    this.track.connect(this.musicBus)
    this.next = c.currentTime + 0.05
    this.configure()
    c.onstatechange = () => this.tick()
    globalThis.document?.addEventListener('visibilitychange', () => this.configure())
  }

  configure({ music = this.music, sfx = this.sfx, muted = this.muted } = {}) {
    this.music = volume(music)
    this.sfx = volume(sfx)
    this.muted = !!muted
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.master.gain.setTargetAtTime(this.silent ? 0 : 0.78, t, 0.024)
    this.effects.gain.setTargetAtTime(this.sfx / 100, t, 0.025)
    this.attacks.gain.setTargetAtTime(this.sfx / 100, t, 0.025)
    if (this.silent || !this.sfx) this.syncSwings()
    this.musicBus.gain.setTargetAtTime(this.music / 100, t, 0.062)
    this.tick()
  }

  get silent() {
    return this.muted || !!globalThis.document?.hidden
  }

  scene(name) {
    if (name === this.mode) return
    this.mode = name
    if (!this.ctx) return
    if (name !== 'battle' && name !== 'rage') this.syncSwings()
    const t = this.ctx.currentTime
    const old = this.track
    old.gain.setTargetAtTime(0, t, 0.093)
    for (const [source, bus] of this.voices) {
      if (bus === old) source.stop(t + 0.53)
    }
    this.track = this.ctx.createGain()
    this.track.connect(this.musicBus)
    this.beat = 0
    this.next = t + (name === 'defeat' || name === 'victory' ? 1.96 : 0.064)
    this.tick()
  }

  // The audio clock runs independently of the render loop. Skip missed
  // notes instead of playing them all together after a background tab wakes.
  tick() {
    clearTimeout(this.timer)
    const c = this.ctx
    if (!c || c.state !== 'running' || this.silent || !this.music || this.mode === 'paused') return
    const step = this.mode === 'rage' ? 0.294 : this.mode === 'battle' ? 0.371 : 0.514
    if (this.next < c.currentTime) this.next = c.currentTime + 0.026
    while (this.next < c.currentTime + 0.36) {
      this.note(this.beat++, this.next, step)
      this.next += step
    }
    this.timer = setTimeout(this.tick, 180)
  }

  note(n, t, step) {
    const rage = this.mode === 'rage'
    const drums = rage || this.mode === 'battle'
    const bar = Math.floor(n / 8)
    const beat = n % 8
    const victory = this.mode === 'victory'
    const defeat = this.mode === 'defeat'
    const [low, mid, melody, second] = victory
      ? [
          [38, 54, 69, 66],
          [31, 47, 67, 62],
        ][bar % 2]
      : score[bar % score.length]
    const span = 8 * step
    const m = this.track
    const root = hz(low)
    if (!beat) {
      this.tone(m, t, this.bow, root, root * 0.994, 0.154, span + 0.89, 0.64)
      this.tone(m, t, 'sine', root / 2, root / 2, 0.137, span + 0.62, 0.494)
      this.wind(m, t, 414, 197, 0.112, span, 1.2)
      if (!defeat) {
        this.tone(m, t + 0.148, this.choir, hz(mid) * 0.997, hz(mid), 0.071, span + 0.9, 0.92)
        this.tone(m, t, this.choir, hz(low + 7), hz(low + 7) * 1.005, 0.064, span + 0.66, 0.72)
      }
    }
    if (defeat) return
    if (drums) {
      if (!beat || beat === 3 || beat === 6 || (rage && beat === 7)) {
        const v = beat ? 0.129 : 0.242
        this.tone(m, t, 'sine', 112, 43, v, 0.62, 0.01)
        this.wind(m, t, 760, 128, v, 0.414, 0.008)
      }
      if (rage || beat % 2 === 0) {
        const f = hz(low + (beat === 6 ? 7 : 12))
        this.tone(m, t, this.bow, f * 1.012, f, 0.107, step * 1.36, 0.047)
      }
    }
    if (beat !== 2 && beat !== 5) return
    const pitch = beat === 2 ? melody : second
    if (pitch && (this.mode !== 'play' || beat === 2)) {
      this.tone(m, t, this.choir, hz(pitch) * 0.997, hz(pitch), 0.063, 3.4, drums ? 0.11 : 0.48)
      this.tone(m, t, 'sine', hz(pitch) * 2.008, hz(pitch) * 2, 0.021, 1.62, 0.008)
    }
  }

  voice(bus, src, out, t, gain, duration, attack) {
    const envelope = this.ctx.createGain()
    const p = envelope.gain
    p.setValueAtTime(0, t)
    p.linearRampToValueAtTime(gain, t + attack)
    if (bus === this.track && attack > 0.2) {
      p.linearRampToValueAtTime(gain * 0.68, t + duration * 0.67)
      p.linearRampToValueAtTime(0, t + duration)
    } else {
      p.exponentialRampToValueAtTime(0.0001, t + duration)
    }
    out.connect(envelope)
    envelope.connect(bus)
    this.voices.set(src, bus)
    src.onended = () => {
      this.voices.delete(src)
      src.disconnect()
      if (src !== out) out.disconnect()
      envelope.disconnect()
    }
    // Offset each burst so overlapping swishes do not play identical noise.
    if (src.buffer) src.start(t, Math.random() * src.buffer.duration)
    else src.start(t)
    src.stop(t + duration + 0.01)
  }

  tone(bus, t, type, from, to, gain, duration, attack = 0.005) {
    if (this.voices.size >= 42) return
    const src = this.ctx.createOscillator()
    if (typeof type === 'string') src.type = type
    else src.setPeriodicWave(type)
    src.frequency.setValueAtTime(from, t)
    src.frequency.exponentialRampToValueAtTime(to, t + duration * 0.76)
    this.voice(bus, src, src, t, gain, duration, attack)
  }

  wind(bus, t, from, to, gain, duration, attack = 0.01) {
    if (this.voices.size >= 42) return
    const c = this.ctx
    const src = c.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    src.playbackRate.value = 0.89 + Math.random() * 0.23
    const filter = c.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 0.69
    filter.frequency.setValueAtTime(from, t)
    filter.frequency.exponentialRampToValueAtTime(to, t + duration * 0.7)
    src.connect(filter)
    this.voice(bus, src, filter, t, gain, duration, attack)
  }

  stopSwing(key) {
    const pass = this.swings.get(key)
    if (!pass) return
    this.swings.delete(key)
    const t = this.ctx.currentTime
    pass.output.gain.setTargetAtTime(0, t, 0.005)
    pass.source.stop(t + 0.026)
  }

  // Guard can interrupt even during parry cooldown, with no raiseGuard
  // sound. Observe the actual action change, including hits and staggers.
  syncSwings(battle) {
    for (const [key, pass] of this.swings) {
      if (battle?.[key].action !== pass.action) this.stopSwing(key)
    }
  }

  attack(name, battle, cameraYaw) {
    const c = this.ctx
    const key = name === 'enemySwing' ? 'b' : 'p'
    const actor = battle[key]
    this.stopSwing(key)
    if (this.voices.size >= 42) return
    const hit = name === 'impact'
    const clip = hit
      ? { source: c.createBufferSource(), output: c.createGain() }
      : bladePass(c, this.noise, actor, key === 'b', cameraYaw ?? battle.p.yaw)
    const { source, output } = clip
    if (hit) {
      const shape = attackProfile(actor)
      source.buffer = shape.thrust ? this.pierce : shape.overhead ? this.crush : this.clash
      source.playbackRate.value = (0.96 + Math.random() * 0.08) * Math.sqrt(shape.pitch)
      output.gain.value = 0.71 * shape.weight
      source.connect(output)
    } else {
      clip.action = actor.action
      this.swings.set(key, clip)
    }
    output.connect(this.attacks)
    this.voices.set(source, this.attacks)
    source.onended = () => {
      if (this.swings.get(key) === clip) this.swings.delete(key)
      this.voices.delete(source)
      source.disconnect()
      output.disconnect()
    }
    const t = c.currentTime
    source.start(t, hit ? 0 : Math.random() * this.noise.duration)
    if (!hit) source.stop(t + clip.duration)
  }

  play(name, battle, cameraYaw) {
    const c = this.ctx
    if (!c || c.state === 'closed' || this.silent || !this.sfx) return
    if (name === 'swing' || name === 'heavy' || name === 'enemySwing' || name === 'impact') {
      if (battle) this.attack(name, battle, cameraYaw)
      return
    }
    if (name === 'parry' || name === 'block' || name === 'hurt') this.stopSwing('b')
    const t = c.currentTime
    if (t - (this.last.get(name) ?? -10) < (cooldown[name] ?? 0.087)) return
    this.last.set(name, t)
    const bus = this.effects
    const bend = 0.93 + Math.random() * 0.14
    const hit = (gain, pitch = 135, len = 0.32, offset = 0) =>
      this.tone(bus, t + offset, 'sine', pitch * bend, 34, gain, len)
    const ring = (f, gain, len, offset = 0) => this.tone(bus, t + offset, 'sine', f * 1.002, f, gain, len)
    const air = (f, end, gain, len, attack = 0.006, offset = 0) =>
      this.wind(bus, t + offset, f * bend, end, gain, len, attack)
    switch (name) {
      case 'hover':
        ring(698, 0.061, 0.134)
        air(2800, 680, 0.05, 0.115)
        break
      case 'choose':
        hit(0.12, 176)
        ring(587, 0.099, 0.52)
        ring(878, 0.049, 0.43, 0.03)
        break
      case 'start':
        hit(0.4, 97, 1.68)
        air(1140, 209, 0.262, 1.44, 0.17)
        ring(293.66, 0.17, 2.1)
        ring(440, 0.101, 2.5, 0.16)
        break
      case 'step':
        hit(0.112, 131, 0.185)
        air(833, 175, 0.214, 0.239, 0.004)
        air(2400, 738, 0.084, 0.153, 0.012, 0.034 * bend)
        ring(1137 * bend, 0.017, 0.137, 0.057 * bend)
        break
      case 'ground':
        // A slam can share a frame with a parry. Keep its debris low and brief.
        hit(0.223, 89, 0.538)
        air(803, 113, 0.344, 0.374, 0.014)
        air(1370, 516, 0.166, 0.239, 0.017, 0.078)
        break
      case 'hurt':
        hit(0.395, 143, 0.381)
        air(1230, 215, 0.511, 0.33, 0.004)
        air(2570, 563, 0.18, 0.177, 0.008)
        this.tone(bus, t, this.bow, 158 * bend, 60, 0.192, 0.436, 0.038)
        break
      case 'raiseGuard':
        air(630, 2360, 0.143, 0.132, 0.043)
        ring(1483 * bend, 0.021, 0.104, 0.042)
        break
      case 'parry':
        // Long, inharmonic steel resonance marks a clean deflection. The
        // higher modes die first, leaving the lower pitch through hit-stop.
        hit(0.252, 188, 0.29)
        air(2970, 719, 0.401, 0.222, 0.003)
        ring(822 * bend, 0.169, 1.07)
        ring(1427 * bend, 0.085, 0.701, 0.004)
        ring(2231 * bend, 0.042, 0.387, 0.011)
        break
      case 'block':
        hit(0.303, 143, 0.302)
        air(1350, 267, 0.384, 0.239, 0.003)
        ring(382 * bend, 0.093, 0.294)
        ring(938 * bend, 0.043, 0.219, 0.012)
        break
      case 'break':
        // Hurt already supplies the primary impact on guard failure.
        air(2050, 422, 0.23, 0.336, 0.022, 0.035)
        ring(1011 * bend, 0.067, 0.312, 0.067)
        ring(615 * bend, 0.066, 0.386, 0.138)
        break
      case 'heal':
        air(585, 2317, 0.174, 1.2, 0.261)
        for (const [i, n] of [62, 69, 74, 77].entries()) ring(hz(n), 0.109, 1.34, i * 0.112)
        break
      case 'dodge':
        // Push off and cloth across stone. Contact is timed by the roll.
        air(1730, 482, 0.224, 0.201, 0.006)
        air(308, 1260, 0.349, 0.388, 0.116)
        air(921, 181, 0.276, 0.336, 0.039, 0.183)
        break
      case 'land':
        hit(0.149, 124, 0.238)
        air(882, 263, 0.208, 0.224, 0.006)
        air(1960, 569, 0.09, 0.165, 0.009, 0.033)
        break
      case 'nova':
        hit(0.627, 124, 1.61)
        air(3194, 162, 0.95, 1.53, 0.039)
        this.tone(bus, t, this.choir, 312, 73, 0.256, 1.65, 0.113)
        ring(587, 0.119, 1.72, 0.072)
        break
      case 'roar':
        air(1326, 289, 0.453, 1.987, 0.207)
        this.tone(bus, t, this.bow, 96, 40, 0.463, 2.171, 0.19)
        this.tone(bus, t, this.bow, 141, 49, 0.292, 1.746, 0.24)
        break
      case 'stagger':
        hit(0.369, 162, 0.934)
        air(2064, 332, 0.521, 0.873)
        this.tone(bus, t, this.bow, 441, 81, 0.191, 0.943, 0.059)
        break
      case 'victory':
        for (const [i, n] of [38, 50, 57, 62, 66, 69, 74].entries()) {
          this.tone(bus, t + i * 0.205, this.choir, hz(n), hz(n), 0.172, 3.6, 0.134)
        }
        break
      case 'defeat':
        hit(0.533, 93, 2.983)
        air(780, 146, 0.424, 2.319, 0.18)
        this.tone(bus, t, this.bow, 149, 67, 0.237, 3.281, 0.04)
        ring(221, 0.21, 3.457)
        break
    }
  }
}
