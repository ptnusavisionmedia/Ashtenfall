import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Sound } from '../src/audio.js'
import { armourContact } from '../src/attackAudio.js'
import { Battle } from '../src/combat.js'
import { playerStrike } from '../src/strikes.js'

// Record Web Audio scheduling at simulation time, without a browser or speakers.
function duel() {
  const sources = []
  const pans = []
  function param() {
    const events = []
    const record = (value, time) => events.push({ value, time })
    return {
      events,
      setValueAtTime: record,
      linearRampToValueAtTime: record,
      exponentialRampToValueAtTime: record,
      setTargetAtTime: record,
    }
  }
  const node = () => ({ connect() {}, disconnect() {} })
  const sound = new Sound()
  sound.ctx = {
    currentTime: 0,
    sampleRate: 48000,
    createGain: () => ({ ...node(), gain: param() }),
    createBiquadFilter: () => ({ ...node(), frequency: param(), Q: {} }),
    createStereoPanner() {
      const pan = param()
      pans.push(pan.events)
      return { ...node(), pan }
    },
    createBufferSource() {
      const src = {
        ...node(),
        playbackRate: {},
        start(t, offset) {
          this.startAt = t
          this.offset = offset
        },
        stop(t) {
          this.stopAt = t
        },
      }
      sources.push(src)
      return src
    },
  }
  sound.noise = { duration: 2 }
  sound.clash = {}
  sound.crush = {}
  sound.pierce = {}
  const battle = new Battle((name) => {
    if (['swing', 'heavy', 'enemySwing', 'impact'].includes(name)) sound.play(name, battle)
  })
  battle.awake = true
  battle.b.z = 0
  battle.p.z = 2.5
  battle.rest = 10
  function step(n) {
    for (let i = 0; i < n; i++) {
      sound.ctx.currentTime += 1 / 120
      battle.tick(1 / 120, { x: 0, z: 0 })
      sound.syncSwings(battle)
    }
  }
  return { sound, battle, sources, pans, step }
}

test('the combo changes direction at each crossing and uses a heavier third impact', () => {
  const { sound, battle, sources, pans, step } = duel()
  for (const combo of [0, 1, 2]) {
    battle.request('attack')
    step(60)
    const [pass, hit] = sources.slice(combo * 2)
    assert.equal(pass.buffer, sound.noise)
    assert.equal(hit.buffer, combo === 2 ? sound.crush : sound.clash)
    assert.equal(hit.offset, 0)
    const pan = pans[combo]
    assert.equal(Math.sign(pan[0].value), Math.sign(playerStrike(battle.p).slope))
    assert.equal(pan.at(-1).value, -pan[0].value)
    assert.ok(Math.abs(pan.find(e => e.value === 0).time - hit.startAt) < 0.022)
  }
  assert.equal(sources.length, 6)
})

test('guard and roll fade the outgoing sound without canceling the next pass', () => {
  for (const action of ['guard', 'dodge']) {
    const { sound, battle, sources, step } = duel()
    battle.request('heavy')
    step(53)
    const pass = sound.swings.get('p')
    battle.request(action)
    step(1)
    assert.equal(pass.output.gain.events.at(-1).value, 0)
    assert.ok(pass.source.stopAt - sound.ctx.currentTime < 0.03)
    assert.equal(sound.swings.size, 0)
    step(79)
    assert.equal(sources.length, 1)
    battle.request('attack')
    step(20)
    pass.source.onended()
    assert.equal(sound.swings.get('p').source, sources[1])
    assert.equal(sound.voices.size, 1)
  }
})

test('misses play only air, and muting suppresses attack audio', () => {
  const { sound, battle, sources, step } = duel()
  battle.p.z = 10
  battle.request('attack')
  step(85)
  assert.equal(sources.length, 1)
  assert.equal(sources[0].buffer, sound.noise)
  sound.muted = true
  battle.p.z = 2.5
  battle.request('heavy')
  step(100)
  assert.equal(battle.totalHits, 1)
  assert.equal(sources.length, 1)
})

test('a riposte uses its own contact and a cancelled enemy swing cannot cut it off', () => {
  const { sound, battle, sources, step } = duel()
  battle.windup('thrust')
  step(94)
  assert.ok(sound.swings.has('b'))
  battle.request('guard')
  step(22)
  assert.equal(battle.parries, 1)
  assert.equal(sound.swings.size, 0)
  assert.equal(sources.length, 1)
  battle.request('attack')
  step(41)
  assert.equal(sources.length, 3)
  assert.equal(sources[2].buffer, sound.pierce)
})

test('armour sounds have a centred transient, stereo tail and silent endpoints', () => {
  const ctx = {
    sampleRate: 44100,
    createBuffer(channels, size) {
      const data = Array.from({ length: channels }, () => new Float32Array(size))
      return { getChannelData: (i) => data[i] }
    },
  }
  for (const profile of [{}, { overhead: true }, { thrust: true }]) {
    const clip = armourContact(ctx, profile)
    const left = clip.getChannelData(0)
    const right = clip.getChannelData(1)
    assert.deepEqual(left.slice(0, 440), right.slice(0, 440))
    assert.notDeepEqual(left, right)
    for (const samples of [left, right]) {
      assert.ok(samples.every(Number.isFinite))
      assert.ok(samples[0] === 0 && samples.at(-1) === 0)
      assert.ok(samples.some(x => Math.abs(x) > 0.25))
    }
  }
})
