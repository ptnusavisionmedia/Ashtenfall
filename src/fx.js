import * as THREE from 'three'

const glow = {
  transparent: true,
  depthWrite: false,
  toneMapped: false,
  blending: THREE.AdditiveBlending,
  vertexColors: true,
}

// All three ribbons use the same unlit, fading strip geometry.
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

function bladeTrail(scene, actor, tint, lifetime) {
  const count = 14
  const { mesh, pos, rgba } = strip(scene, 4, count - 1, tint)
  const rows = Array.from({ length: count }, () => ({
    base: new THREE.Vector3(),
    tip: new THREE.Vector3(),
    t: -1,
  }))
  const spans = [0, 0.57, 0.94, 0.992, 1.04],
    brightness = [0, 0.22, 0.49, 1, 0]
  const v = new THREE.Vector3()
  return (t, active) => {
    if (t < 0) for (const row of rows) row.t = -1
    if (active && rows[0].t !== t) {
      const row = rows.pop()
      actor.base.getWorldPosition(row.base)
      actor.tip.getWorldPosition(row.tip)
      row.t = t
      rows.unshift(row)
    }
    let n = 0
    for (const row of rows) {
      const fade = 1 - (t - row.t) / lifetime
      if (row.t < 0 || fade <= 0) break
      for (let j = 0; j < spans.length; j++) {
        v.lerpVectors(row.base, row.tip, spans[j])
        pos.setXYZ(n, v.x, v.y, v.z)
        rgba.setXYZW(n++, 1, 1, 1, fade * fade * brightness[j])
      }
    }
    mesh.visible = n >= 10
    if (mesh.visible) {
      mesh.geometry.setDrawRange(0, (n / 5 - 1) * 24)
      pos.needsUpdate = rgba.needsUpdate = true
    }
  }
}

function novaRing(scene) {
  const { mesh, pos, rgba } = strip(scene, 96, 5, 0xffffff)
  const offset = [-1.4, -0.42, -0.13, 0, 0.1, 0.43]
  const opacity = [0, 0.27, 0.45, 1, 0.72, 0]
  const height = [0.06, 0.11, 0.2, 0.14, 0.07, 0.05]
  return (t, wave) => {
    mesh.visible = Boolean(wave)
    if (!wave) return
    mesh.position.set(wave.x, 0, wave.z)
    mesh.material.opacity = Math.min(1, (20 - wave.r) / 2)
    for (let i = 0; i <= 96; i++) {
      const a = (i * Math.PI) / 48
      const flicker = Math.sin(29 * a + 12 * t) * 0.5 + 0.5
      for (let j = 0; j < 6; j++) {
        const r = Math.max(0, wave.r + offset[j]),
          k = j * 97 + i
        pos.setXYZ(k, r * Math.sin(a), height[j] + (j === 2 ? flicker * 0.34 : 0), r * Math.cos(a))
        rgba.setXYZW(k, 1, j === 3 ? 0.62 : 0.082, 0.014, opacity[j])
      }
    }
    pos.needsUpdate = rgba.needsUpdate = true
  }
}

// World-space streaks and luminous heads share a fixed pool, even in combos.
function sparks(scene) {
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
    parry: 0xfff5c6,
    ground: 0xff702d,
    nova: 0xff5723,
    stagger: 0xffbe52,
    break: 0xffab3d,
  }
  function burst(name, { p, b }) {
    if (!Object.hasOwn(colors, name)) return
    const heal = name === 'heal',
      floor = name === 'ground' || name === 'nova'
    const enemy = floor || name === 'impact' || name === 'stagger'
    const source = enemy ? b : p
    const distance = name === 'ground' ? 4.7 : floor || heal ? 0 : enemy ? 1 : 0.45
    const x = source.x - Math.sin(source.yaw) * distance
    const z = source.z - Math.cos(source.yaw) * distance
    const count = name === 'parry' || floor ? 72 : heal ? 51 : 33
    for (let i = 0; i < count; i++) {
      const s = pool[cursor++ % pool.length]
      const angle = Math.random() * 2 * Math.PI
      const speed = heal ? 0.42 : (2 + Math.random() * 6) * (floor ? 1.38 : 1)
      const radius = heal ? 0.42 : 0.12
      const y = floor ? 0.13 : heal ? Math.random() : enemy ? 1.62 : 1.27
      s.position.set(x + Math.cos(angle) * radius, y, z + Math.sin(angle) * radius)
      s.velocity.set(
        Math.cos(angle) * speed,
        heal ? 1.8 : speed * (Math.random() * 1.5 - (floor ? 0 : 0.41)),
        Math.sin(angle) * speed,
      )
      s.color.setHex(i % 5 ? colors[name] : 0xfff6d7)
      s.life = s.duration = (heal ? 0.85 : 0.22) + Math.random() * 0.34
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

export function createFX(scene, knight, warden) {
  const hero = bladeTrail(scene, knight, 0xffe5a8, 0.123)
  const boss = bladeTrail(scene, warden, 0xff6728, 0.189)
  const ring = novaRing(scene)
  const { burst, tick } = sparks(scene)
  function update(time, dt, { p, b, wave, time: t }) {
    const contact = p.action === 'heavy' ? 0.57 : 0.44
    hero(t, (p.action === 'attack' || p.action === 'heavy') && Math.abs(p.progress - contact) <= 0.185)
    boss(
      t,
      (b.action === 'sweep' || b.action === 'slam' || b.action === 'thrust') &&
        b.progress > 0.428 &&
        b.progress < 0.71,
    )
    ring(time, wave)
    tick(dt)
  }
  function reset() {
    hero(-1, false)
    boss(-1, false)
    ring(0, null)
    tick(2)
  }
  return { update, burst, reset }
}
