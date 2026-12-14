import * as THREE from 'three'
import { attacks, contactPoint, playerStrike } from './strikes.js'

const glow = {
  transparent: true,
  depthWrite: false,
  toneMapped: false,
  blending: THREE.AdditiveBlending,
  vertexColors: true,
}

// Both trails use the same unlit, fading strip geometry.
function strip(scene, w, h, tint) {
  const geo = new THREE.PlaneGeometry(1, 1, w, h)
  const pos = geo.attributes.position.setUsage(THREE.DynamicDrawUsage)
  const rgba = new THREE.BufferAttribute(new Float32Array(pos.count * 4), 4)
  rgba.setUsage(THREE.DynamicDrawUsage)
  geo.setAttribute('color', rgba)
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ ...glow, side: THREE.DoubleSide, color: tint }),
  )
  mesh.material.forceSinglePass = true
  mesh.visible = mesh.frustumCulled = false
  scene.add(mesh)
  return { mesh, pos, rgba }
}

// Interpolate between actual wrist positions, keeping the blade at its full
// length around bends. At 30 Hz the tip can travel a metre in a single frame.
function bladeTrail(scene, actor, tint, lifetime) {
  const count = 14,
    subdivisions = 5
  const { mesh, pos, rgba } = strip(scene, 4, (count - 1) * subdivisions, tint)
  const rows = Array.from({ length: count }, () => ({
    base: new THREE.Vector3(),
    tip: new THREE.Vector3(),
    t: -1,
  }))
  const spans = [0, 0.57, 0.934, 0.989, 1.035],
    brightness = [0, 0.135, 0.48, 1, 0]
  const base = new THREE.Vector3(),
    tip = new THREE.Vector3(),
    v = new THREE.Vector3()
  function sample(target, a, b, c, d, f) {
    const u = 1 - f,
      bend = 0.5 * f * u,
      mix = f * f * (3 - 2 * f)
    target
      .copy(b)
      .multiplyScalar(1 - mix + bend * f)
      .addScaledVector(c, mix + bend * u)
      .addScaledVector(a, -bend * u)
      .addScaledVector(d, -bend * f)
  }
  return (t, active, gain = 1) => {
    if (t < 0) for (const row of rows) row.t = -1
    if (active && rows[0].t !== t) {
      mesh.material.opacity = gain
      const row = rows.pop()
      actor.base.getWorldPosition(row.base)
      actor.tip.getWorldPosition(row.tip)
      row.t = t
      rows.unshift(row)
    }
    let n = 0
    const length = rows[0].tip.distanceTo(rows[0].base)
    for (let i = 0; i < count - 1; i++) {
      const b = rows[i],
        c = rows[i + 1]
      if (c.t < 0 || t - b.t >= lifetime || b.t - c.t > 0.105) break
      const a = rows[i - 1] ?? b
      const d = rows[i + 2]?.t >= 0 ? rows[i + 2] : c
      const steps = THREE.MathUtils.clamp(Math.ceil(b.tip.distanceTo(c.tip) * 4), 1, subdivisions)
      for (let k = i ? 1 : 0; k <= steps; k++) {
        const f = k / steps
        const fade = Math.max(0, 1 - (t - b.t + (b.t - c.t) * f) / lifetime)
        sample(base, a.base, b.base, c.base, d.base, f)
        sample(tip, a.tip, b.tip, c.tip, d.tip, f)
        tip.sub(base).setLength(length).add(base)
        for (let j = 0; j < spans.length; j++) {
          v.lerpVectors(base, tip, spans[j])
          pos.setXYZ(n, v.x, v.y, v.z)
          rgba.setXYZW(n++, 1, 1, 1, fade * fade * brightness[j])
        }
      }
    }
    mesh.visible = n >= 10
    if (mesh.visible) {
      mesh.geometry.setDrawRange(0, (n / 5 - 1) * 24)
      pos.needsUpdate = rgba.needsUpdate = true
    }
  }
}

// The crest tracks the simulation radius. A pair of scrolling noise samples
// pulls wisps off it without changing the visible leading edge of the dodge.
function novaRing(scene, clouds) {
  const sections = 192
  const profile = [
    [-1.72, 0.026],
    [-0.51, 0.073],
    [-0.19, 0.132],
    [-0.48, 0.94],
    [-0.04, 0.081],
    [0.09, 0.045],
    [0.58, 0.026],
  ]
  const geo = new THREE.PlaneGeometry(1, 1, sections, profile.length - 1)
  for (let j = 0; j < profile.length; j++) {
    const [offset, height] = profile[j]
    for (let i = 0; i <= sections; i++) {
      const a = (i * Math.PI * 2) / sections,
        k = j * (sections + 1) + i
      geo.attributes.position.setXYZ(k, Math.sin(a), height, Math.cos(a))
      geo.attributes.uv.setXY(k, i / sections, offset)
    }
  }
  const material = new THREE.ShaderMaterial({
    uniforms: { clouds, time: { value: 0 }, radius: { value: 0 } },
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float radius;
      varying vec3 field;
      void main(){
        vec3 p=position;
        p.xz *= max(0.,radius+uv.y);
        field=vec3(uv,p.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D clouds;
      uniform float time, radius;
      varying vec3 field;
      void main(){
        float h=field.z, x=field.y;
        vec2 flow=vec2(field.x*11.,h*.37-time*.77);
        vec4 curl=texture2D(clouds,flow+vec2(time*.13,0.));
        vec4 fire=texture2D(clouds,flow*2. + .21*curl.rb);
        float fuel=.47*curl.r + .36*fire.g + .17*fire.b;
        float flame=smoothstep(.21,.43,fuel-h*.65) * (1.-smoothstep(.5,.9,h));
        float glow=exp(-abs(x)*2.85);
        float base=exp(-abs(x)*6.7)*exp(-h*4.5);
        float fade=smoothstep(-1.72,-.45,x)*(1.-smoothstep(.10,.58,x));
        float heat=glow*(.14+flame*.87)+base;
        vec3 rgb=vec3(1.,.12,.009)*heat + vec3(.76,.62,.16)*base*flame;
        gl_FragColor=vec4(rgb,fade*(1.-smoothstep(18.,20.,radius)));
      }
    `,
  })
  material.forceSinglePass = true
  const mesh = new THREE.Mesh(geo, material)
  mesh.frustumCulled = mesh.visible = false
  scene.add(mesh)
  return (time, wave) => {
    mesh.visible = Boolean(wave)
    if (!wave) return
    mesh.position.set(wave.x, 0, wave.z)
    material.uniforms.time.value = time
    material.uniforms.radius.value = wave.r
  }
}

// World-space streaks and luminous heads share a fixed pool, even in combos.
function sparks(scene) {
  const point = new THREE.Vector3()
  const pool = Array.from({ length: 180 }, () => ({
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    color: new THREE.Color(),
    life: 0,
  }))
  let cursor = 0
  const geo = new THREE.BufferGeometry()
  const pos = new THREE.BufferAttribute(new Float32Array(pool.length * 6), 3)
  const rgba = new THREE.BufferAttribute(new Float32Array(pool.length * 8), 4)
  geo.setAttribute('position', pos.setUsage(THREE.DynamicDrawUsage))
  geo.setAttribute('color', rgba.setUsage(THREE.DynamicDrawUsage))
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial(glow))
  const dots = new THREE.Points(geo, new THREE.PointsMaterial({ ...glow, size: 0.048 }))
  lines.visible = dots.visible = lines.frustumCulled = dots.frustumCulled = false
  scene.add(lines, dots)
  const colors = {
    impact: 0xffa548,
    hurt: 0xff4725,
    heal: 0xffdf74,
    block: 0xffb451,
    parry: 0xb9e4ff,
    ground: 0xff702d,
    nova: 0xff5723,
    stagger: 0xffbe52,
    break: 0xffab3d,
  }
  function burst(name, { p, b }, intercept) {
    if (!Object.hasOwn(colors, name)) return
    const heal = name === 'heal',
      floor = name === 'ground' || name === 'nova'
    if (intercept) point.copy(intercept)
    else contactPoint(name, p, b, point)
    const { x, z } = point
    const parry = name === 'parry'
    const count = parry || floor ? 64 : heal ? 51 : 30
    for (let i = 0; i < count; i++) {
      const s = pool[cursor++ % pool.length]
      const angle = parry
        ? (i % 2) * Math.PI - p.yaw + (Math.random() - 0.5) * 1.27
        : Math.random() * 2 * Math.PI
      const speed = heal ? 0.42 : (2 + Math.random() * 6) * (floor ? 1.38 : 1)
      const radius = heal ? 0.42 : 0.12
      const y = heal ? Math.random() : point.y
      s.position.set(x + Math.cos(angle) * radius, y, z + Math.sin(angle) * radius)
      s.velocity.set(
        Math.cos(angle) * speed,
        heal ? 1.8 : speed * (Math.random() * 1.5 - (floor ? 0 : 0.41)),
        Math.sin(angle) * speed,
      )
      s.color.setHex(i % 5 ? colors[name] : 0xfff6d7)
      s.life = s.duration = (heal ? 0.85 : parry ? 0.12 : 0.22) + Math.random() * (parry ? 0.22 : 0.34)
      s.gravity = heal ? 0 : 13
    }
  }
  function tick(dt) {
    let n = 0
    for (const s of pool) {
      if (s.life <= 0 || (s.life -= dt) <= 0) continue
      const { position: p, velocity: v, color: c } = s
      v.y -= dt * s.gravity
      p.addScaledVector(v, dt)
      if (p.y < 0) {
        s.life = 0
        continue
      }
      pos.setXYZ(n, p.x, p.y, p.z)
      rgba.setXYZW(n++, c.r, c.g, c.b, s.life / s.duration)
      pos.setXYZ(n, p.x - v.x * 0.044, p.y - v.y * 0.044, p.z - v.z * 0.044)
      rgba.setXYZW(n++, c.r, c.g, c.b, 0)
    }
    lines.visible = dots.visible = n > 0
    geo.setDrawRange(0, n)
    if (n) pos.needsUpdate = rgba.needsUpdate = true
  }
  return { burst, tick }
}

// Small plumes of ash mark weight transfers. Every puff drifts away from
// its original contact point in world space, including during a camera turn.
function floorDust(scene, clouds) {
  const pool = Array.from({ length: 36 }, () => ({ x: 0, z: 0, dx: 0, dz: 0, age: 1, duration: 0, size: 0 }))
  let cursor = 0
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1))
  const loc = new THREE.InstancedBufferAttribute(new Float32Array(pool.length * 4), 4)
  const tint = new THREE.InstancedBufferAttribute(new Float32Array(pool.length * 2), 2)
  geo.setAttribute('particle', loc.setUsage(THREE.DynamicDrawUsage))
  geo.setAttribute('life', tint.setUsage(THREE.DynamicDrawUsage))
  const material = new THREE.ShaderMaterial({
    uniforms: { clouds },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec4 particle;
      attribute vec2 life;
      varying vec2 vUv, progress;
      void main() {
        vec4 p = modelViewMatrix * vec4(particle.xyz,1.);
        p.xy += position.xy * particle.w * vec2(1.,.61);
        vUv = uv;
        progress = life;
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: `
      uniform sampler2D clouds;
      varying vec2 vUv, progress;
      void main() {
        vec2 p = vUv*2.-1.;
        vec2 uv = vUv * .31 + vec2(progress.y, -.1 * progress.x);
        float curl = texture2D(clouds, uv).a;
        float falloff = max(0.,1. - dot(p,p));
        float opacity = smoothstep(0.,.09,progress.x) * (1.-progress.x);
        gl_FragColor = vec4(.34,.227,.132, .52 * curl * falloff * opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new THREE.Mesh(geo, material)
  mesh.visible = mesh.frustumCulled = false
  scene.add(mesh)
  function burst(name, { p, b }) {
    const step = name === 'step',
      dodge = name === 'dodge' || name === 'land',
      slam = name === 'ground'
    if (!step && !dodge && !slam && name !== 'nova') return
    if (step && p.speed < 0.31) return
    const actor = step || dodge ? p : b
    const size = step ? 0.21 + 0.31 * p.speed : dodge ? (name === 'land' ? 0.78 : 0.51) : 1.36
    const foot = step ? (Math.floor(p.gait / Math.PI) % 2 ? -0.17 : 0.17) : 0
    const distance = slam ? 5.04 : 0
    const x = actor.x + Math.cos(actor.yaw) * foot - Math.sin(actor.yaw) * distance
    const z = actor.z - Math.sin(actor.yaw) * foot - Math.cos(actor.yaw) * distance
    const n = step ? 3 : dodge ? 6 : 18
    for (let i = 0; i < n; i++) {
      const s = pool[cursor++ % pool.length]
      const a = ((i + Math.random()) * Math.PI * 2) / n
      s.dx = Math.cos(a) * size * (step ? 0.38 : 0.81)
      s.dz = Math.sin(a) * size * (step ? 0.38 : 0.81)
      s.x = x + s.dx * 0.26
      s.z = z + s.dz * 0.26
      s.size = size * (0.7 + Math.random() * 0.6)
      s.age = 0
      s.duration = 0.26 + s.size * 0.32
    }
  }
  function tick(dt) {
    let n = 0
    for (const s of pool) {
      if (s.age >= s.duration || (s.age += dt) >= s.duration) continue
      const f = s.age / s.duration,
        r = f * (2 - f)
      const w = s.size * (0.42 + 0.84 * r)
      loc.setXYZW(n, s.x + s.dx * r - s.age * 0.25, 0.024 + w * (0.08 + 0.28 * f), s.z + s.dz * r, w)
      tint.setXY(n++, f, s.x + s.z)
    }
    geo.instanceCount = n
    mesh.visible = n > 0
    if (n) loc.needsUpdate = tint.needsUpdate = true
  }
  return { burst, tick }
}

// A brief glint at the crossing point is readable behind both the player
// and Vael. A small additive sprite needs no full-screen bloom pass.
function deflection(scene) {
  const size = 96,
    pixels = new Uint8Array(size * size * 4)
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (2 * (i + 0.5)) / size - 1,
        y = (2 * (j + 0.5)) / size - 1
      const r = Math.hypot(x, y),
        fade = Math.max(0, 1 - r)
      const shine = Math.exp(-Math.abs(y) * 64) + 0.65 * Math.exp(-Math.abs(x) * 96)
      const alpha = Math.min(1, fade * (shine + 1.8 * Math.exp(-r * 10)))
      pixels.set([203, 235, 255, 255 * alpha], 4 * (j * size + i))
    }
  const map = new THREE.DataTexture(pixels, size, size)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  const glint = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map,
      depthWrite: false,
      transparent: true,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  )
  glint.visible = false
  scene.add(glint)
  let age = 1
  function burst(intercept) {
    glint.position.copy(intercept)
    age = 0
    glint.visible = true
  }
  function tick(dt) {
    if (!glint.visible) return
    age += dt
    const f = Math.min(1, age / 0.215)
    glint.material.rotation = 0.32 - f * 0.51
    glint.material.opacity = (1 - f) ** 2
    glint.scale.set(1.38 + 2.5 * f, 1.04 + f, 1)
    glint.visible = f < 1
  }
  return { burst, tick }
}

export function createFX(scene, knight, warden, clouds) {
  const hero = bladeTrail(scene, knight, 0xffe5a8, 0.103)
  const boss = bladeTrail(scene, warden, 0xff6728, 0.157)
  const clash = deflection(scene)
  const ring = novaRing(scene, clouds)
  const fire = sparks(scene),
    dust = floorDust(scene, clouds)
  let wasSwinging = false
  function burst(name, battle, intercept) {
    if (name === 'parry') clash.burst(intercept)
    fire.burst(name, battle, intercept)
    dust.burst(name, battle)
  }
  function tick(dt) {
    clash.tick(dt)
    fire.tick(dt)
    dust.tick(dt)
  }
  function update(dt, { p, b, wave, time: t }) {
    const swing = playerStrike(p)
    // End the outgoing ribbon before sampling a deflection from the guard pose.
    if (wasSwinging && !swing) hero(-1, false)
    wasSwinging = !!swing
    const parry = t - p.parryAt
    const deflect = !swing && p.action !== 'dodge' && parry >= 0 && parry < 0.152
    const attack = swing && p.progress >= swing.trailIn && p.progress <= swing.trailOut
    hero(t, attack || deflect, deflect ? 0.57 : p.riposte ? 0.8 : 1)
    const cut = attacks[b.action]
    boss(t, cut?.step && b.progress > cut.contact - 0.152 && b.progress < cut.contact + 0.13)
    ring(t, wave)
    tick(dt)
  }
  function reset() {
    wasSwinging = false
    hero(-1, false)
    boss(-1, false)
    ring(0, null)
    tick(2)
  }
  return { update, burst, reset }
}
