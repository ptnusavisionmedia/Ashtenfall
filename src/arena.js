import * as T from 'three'
const { sin, cos, PI } = Math
const TAU = PI * 2

function texture(size, draw) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  draw(c.getContext('2d'), size)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 2
  return t
}

// A seamless tile shared by the flagstones, masonry and pillars.
function granite(random) {
  const tex = texture(512, (ctx, size) => {
    const img = ctx.createImageData(size, size),
      data = img.data
    const noise = new Float32Array(size * size)
    for (let n = 4; n <= 256; n *= 2) {
      const field = Float32Array.from({ length: n * n }, () => random() - 0.5)
      for (let y = 0, k = 0; y < size; y++) {
        const iy = ((y * n) / size) | 0,
          y1 = iy * n,
          y2 = ((iy + 1) % n) * n,
          v = (y * n) / size - iy
        for (let x = 0; x < size; x++, k++) {
          const ix = ((x * n) / size) | 0,
            j = (ix + 1) % n,
            u = (x * n) / size - ix
          noise[k] +=
            ((field[y1 + ix] * (1 - u) + field[y1 + j] * u) * (1 - v) +
              (field[y2 + ix] * (1 - u) + field[y2 + j] * u) * v) *
            0.32
        }
      }
    }
    for (let i = 0; i < noise.length; i++) {
      const n = noise[i],
        seam = Math.min(1, Math.abs(n + 0.11) * 20)
      const val = 126 + 70 * n + 22 * (random() - 0.5) + 20 * seam - (random() < 0.018 ? 44 : 0)
      data[i * 4] = val
      data[i * 4 + 1] = val - 1 - n * 7
      data[i * 4 + 2] = val + 3 - n * 12
      data[i * 4 + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
    for (let j = 0; j < 22; j++) {
      let x = random() * size,
        y = random() * size
      const a = random() * TAU
      ctx.strokeStyle = 'rgba(25,23,24,' + (0.15 + 0.32 * random()) + ')'
      ctx.lineWidth = 0.2 + random()
      ctx.beginPath()
      ctx.moveTo(x, y)
      for (let k = 0; k < 4 + random() * 12; k++) {
        x += cos(a) * 6 + random() * 14 - 7
        y += sin(a) * 6 + random() * 14 - 7
        ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
  })
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  return tex
}

function seal(random) {
  return texture(1024, (c, size) => {
    c.translate(size / 2, size / 2)
    c.strokeStyle = '#b0884b'
    c.fillStyle = '#a97940'
    for (const r of [62, 71, 94, 190, 197, 356, 363, 427, 438, 476, 480, 501]) {
      c.beginPath()
      c.arc(0, 0, r, 0, TAU)
      c.lineWidth = r === 438 ? 6 : 2
      c.stroke()
    }
    for (let j = 0; j < 48; j++) {
      c.rotate(TAU / 48)
      const tip = j % 6 === 0 ? 425 : j % 3 === 0 ? 353 : 234
      c.beginPath()
      c.moveTo(-13, 99)
      c.lineTo(0, tip)
      c.lineTo(13, 99)
      c.lineTo(0, 144)
      c.closePath()
      if (j % 3 === 0) c.fill()
      else c.stroke()
      c.beginPath()
      c.moveTo(-21, 452)
      c.lineTo(0, 470)
      c.lineTo(21, 452)
      c.lineTo(0, 441)
      c.closePath()
      c.stroke()
      c.beginPath()
      c.moveTo(-8, 378)
      c.lineTo(0, 412)
      c.lineTo(8, 378)
      c.stroke()
    }
    c.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 16000; i++) {
      c.globalAlpha = random() * 0.95
      c.fillRect(random() * size - 512, random() * size - 512, random() * 8, random() * 8)
    }
  })
}

// Emit indexed flat surfaces directly into one buffer per chunk.
class Stonework {
  constructor() {
    this.p = []
    this.c = []
    this.uv = []
    this.i = []
  }
  quad(a, b, c, d, tint, shade = 1, scale = 0.26) {
    const start = this.p.length / 3
    const color = new T.Color(tint).multiplyScalar(shade)
    const u = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * scale
    const v = Math.hypot(a[0] - d[0], a[1] - d[1], a[2] - d[2]) * scale
    const x = a[0] * 0.35,
      y = a[2] * 0.35
    for (const p of [a, b, c, d]) {
      this.p.push(...p)
      this.c.push(color.r, color.g, color.b)
    }
    this.uv.push(x, y, x + u, y, x + u, y + v, x, y + v)
    this.i.push(start, start + 1, start + 2, start, start + 2, start + 3)
  }
  column(x, z, y, h, r, rt, n, tint, angle = 0) {
    const points = (width, level) =>
      Array.from({ length: n }, (_, i) => [
        x + width * cos(angle + (i * TAU) / n),
        level,
        z + width * sin(angle + (i * TAU) / n),
      ])
    const b = points(r, y),
      t = points(rt, y + h)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      this.quad(b[j], b[i], t[i], t[j], tint)
      this.quad(t[j], t[i], [x, y + h, z], [x, y + h, z], tint, 1.16)
    }
  }
  build(material) {
    const g = new T.BufferGeometry()
    for (const [key, array, n] of [
      ['position', this.p, 3],
      ['color', this.c, 3],
      ['uv', this.uv, 2],
    ])
      g.setAttribute(key, new T.Float32BufferAttribute(array, n))
    g.setIndex(this.i)
    g.computeVertexNormals()
    return new T.Mesh(g, material)
  }
}

export function createArena(scene) {
  let s = 729
  const random = () => (s = (1664525 * s + 1013904223) >>> 0) / 4294967296
  const stone = granite(random)
  const mat = new T.MeshLambertMaterial({ map: stone, vertexColors: true, side: T.DoubleSide })
  const pavement = new T.MeshPhongMaterial({
    map: stone,
    vertexColors: true,
    specular: 0x514637,
    shininess: 12,
    bumpMap: stone,
    bumpScale: 0.017,
  })
  const ground = new Stonework()
  const polar = (a, r, y = 0) => [sin(a) * r, y, -cos(a) * r]
  const basalt = 0x79777b,
    wall = 0xb3ada5,
    aged = 0xaba59d,
    gold = 0xe5a457
  const disk = new T.Mesh(
    new T.CylinderGeometry(21.1, 18, 9, 72),
    new T.MeshLambertMaterial({ color: 0x37302b }),
  )
  disk.position.y = -4.516
  scene.add(disk)
  for (let ring = 0; ring < 24; ring++) {
    const count = Math.max(20, 4 * (ring + 1))
    const start = random() * TAU
    const r = ring * 0.86 + 0.012,
      outer = r + 0.838
    for (let i = 0; i < count; i++) {
      const a = start + (i * TAU) / count,
        b = a + TAU / count - 0.014 / outer
      const tint = ring === 21 || ring === 11 || ring === 6 ? 0x938478 : 0xb0a9a1
      const mul = (0.71 + 0.56 * random()) * (1 - 0.45 * (ring / 24) ** 6)
      const pa = polar(a, r),
        pb = polar(b, r),
        pc = polar(b, outer),
        pd = polar(a, outer)
      ground.quad(pa, pb, pc, pd, tint, mul, 0.41)
    }
  }
  scene.add(ground.build(pavement))
  const etching = new T.Mesh(
    new T.PlaneGeometry(20.4, 20.4),
    new T.MeshBasicMaterial({
      map: seal(random),
      transparent: true,
      opacity: 0.63,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  )
  etching.rotation.x = -PI / 2
  etching.position.y = 0.004
  scene.add(etching)
  // Long penumbras on the ground are static, so no depth pass is necessary.
  const shade = texture(512, (ctx) => {
    ctx.translate(256, 256)
    ctx.scale(12, 12)
    ctx.beginPath()
    ctx.arc(0, 0, 20.65, 0, TAU)
    ctx.clip()
    for (let j = 0; j < 16; j++) {
      const a = ((j + 0.5) * TAU) / 16
      const [x, , z] = polar(a, 20.55)
      const falloff = ctx.createRadialGradient(x, z, 0.55, x, z, 3.1)
      falloff.addColorStop(0, '#0d0b0ed9')
      falloff.addColorStop(1, '#0d0b0e00')
      ctx.fillStyle = falloff
      ctx.fillRect(x - 4, z - 4, 8, 8)
      if (z > 0) continue
      const length = j === 0 || j === 15 ? 4.6 : 21
      const cast = ctx.createLinearGradient(x, z, x - length * 0.16, z + length)
      cast.addColorStop(0, '#090812bc')
      cast.addColorStop(0.68, '#09091255')
      cast.addColorStop(1, '#08071200')
      ctx.fillStyle = cast
      ctx.save()
      ctx.translate(x, z)
      ctx.transform(1, 0, -0.16, 1, 0, 0)
      ctx.fillRect(-0.92, 0, 1.84, length)
      ctx.restore()
    }
  })
  const penumbra = new T.Mesh(
    new T.PlaneGeometry(512 / 12, 512 / 12),
    new T.MeshBasicMaterial({
      map: shade,
      transparent: true,
      opacity: 0.69,
      depthWrite: false,
    }),
  )
  penumbra.rotation.x = -PI / 2
  penumbra.position.y = 0.012
  scene.add(penumbra)

  const debris = new Stonework(),
    weeds = new Stonework()
  for (let i = 0; i < 1000; i++) {
    const a = TAU * random(),
      r = i < 700 ? 17 + random() * 3.45 : Math.sqrt(random()) * 18
    const size = (0.018 + random() ** 3 * 0.115) * (r > 18 ? 2.7 : 0.76)
    const [x, , z] = polar(a, r)
    if (i < 310)
      debris.column(
        x,
        z,
        -0.018,
        size * 0.95,
        size * 1.37,
        size * 0.51,
        4,
        random() > 0.42 ? aged : basalt,
        a,
      )
    else
      debris.quad(
        [x - size, 0.015, z],
        [x, 0.015, z + size],
        [x + size * 0.87, 0.019, z],
        [x, 0.015, z - size * 0.3],
        random() > 0.38 ? 0x574c3a : 0xe0a453,
      )
    if (r < 18.15) continue
    for (let j = 0; j < 8; j++) {
      const gx = x + random() * 0.65 - 0.33,
        gz = z + random() * 0.59 - 0.29,
        h = 0.08 + random() * 0.52
      const p = [gx - h * 0.36, h, gz + h * 0.2]
      weeds.quad([gx - 0.035, 0, gz], [gx + 0.035, 0, gz + 0.02], p, p, random() < 0.54 ? 0xbb8a48 : 0x997643)
    }
  }
  scene.add(debris.build(mat), weeds.build(mat))
  const halo = texture(64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, '#ffefb4')
    g.addColorStop(0.18, '#ffad3ba5')
    g.addColorStop(0.5, '#fd750439')
    g.addColorStop(1, '#ff560000')
    c.fillStyle = g
    c.fillRect(0, 0, 64, 64)
  })
  const glow = new T.SpriteMaterial({
    map: halo,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  const chunks = [],
    flames = []
  const red = new T.MeshLambertMaterial({
    color: 0x861e17,
    map: stone,
    side: T.DoubleSide,
    emissive: 0x250202,
  })
  // Broken colonnade. The camera can pass through a segment without hiding the hero.
  for (let j = 0; j < 16; j++) {
    const a = ((j + 0.5) * TAU) / 16
    const group = new T.Group()
    const [x, , z] = polar(a, 20.55)
    const arch = new Stonework()
    const tall = j !== 0 && j !== 15 && j !== 7 && j !== 8
    const h = tall ? (j % 3 === 0 ? 3.2 : 5.8 + random() * 3.45) : 1.22
    const pillar = (y, thick, r, rt, color = wall, n = 8) => arch.column(x, z, y, thick, r, rt, n, color, a)
    pillar(-0.2, 0.55, 1.39, 1.38, basalt)
    pillar(0.35, 0.22, 1.38, 1.07)
    pillar(0.57, 0.87, 1, 1, aged)
    pillar(1.44, 0.22, 1.2, 1.07)
    if (tall) {
      pillar(1.66, 0.35, 0.95, 0.76, basalt)
      pillar(2, h, 0.77, 0.69)
      for (let i = 0; i < 8; i++) {
        const ang = (i * PI) / 4 + a
        arch.column(x + 0.71 * sin(ang), z + 0.71 * cos(ang), 1.87, h, 0.136, 0.13, 5, aged)
      }
      pillar(h + 1.92, 0.2, 0.89, 0.9, basalt)
      pillar(h + 2.12, 0.57, 0.84, 1.23, aged)
      pillar(h + 2.69, 0.23, 1.3, 1.27)
      pillar(h + 2.92, 0.26, 1.17, 1.06, basalt)
      if (j % 3 !== 0) {
        pillar(h + 3.18, 1.75, 0.9, 0.53)
        pillar(h + 4.93, 0.28, 0.72, 0.57, basalt)
        pillar(h + 5.21, 2.68, 0.54, 0.028, basalt)
        for (let i = 0; i < 4; i++)
          arch.column(
            x + 0.85 * sin((i * PI) / 2),
            z + 0.85 * cos((i * PI) / 2),
            h + 3.18,
            1.68,
            0.22,
            0.015,
            5,
            aged,
          )
        const banner = new Stonework()
        for (let i = 0; i < 12; i++) {
          const bx = (u, v) => [
            x + cos(a) * (u - 0.5) * 1.22 - v * v * 0.4 - sin(a),
            h + 2.42 - v * 5.13,
            z + sin(a) * (u - 0.5) * 1.22 + cos(a) + 0.12 * sin(11 * u),
          ]
          const l = i / 12,
            r = (i + 1) / 12,
            m = 0.9 + random() * 0.13
          banner.quad(bx(l, 0), bx(r, 0), bx(r, m), bx(l, m + 0.02), 0xffffff)
        }
        group.add(banner.build(red))
      }
    }
    if (!tall || j % 3 === 0) {
      const y = tall ? h + 3.18 : 1.66
      pillar(y, 0.29, 0.42, 0.85, 0x825337)
      pillar(y + 0.29, 0.08, 0.86, 0.83, gold)
      const flame = new T.Sprite(glow)
      flame.position.set(x, y + 0.77, z)
      group.add(flame)
      flames.push(flame)
      const fire = new Stonework()
      for (let i = 0; i < 14; i++) {
        const t = TAU * random(),
          r = 0.65 * random()
        const p = [x + r * sin(t), y + 0.32, z + r * cos(t)]
        const peak = [p[0] - 0.21 * random(), p[1] + 0.28 + random() * (1.6 - r * 1.8), p[2]]
        fire.quad(
          [p[0] - 0.2, p[1], p[2]],
          [p[0] + 0.2, p[1], p[2] + 0.15],
          peak,
          peak,
          i % 2 ? 0xffab28 : 0xff6d13,
          3.85,
        )
      }
      group.add(fire.build(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })))
    }
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue
      const [px, , pz] = polar(a + i * 0.052, 20.65)
      const ht = 0.25 + random() * 0.74
      arch.column(px, pz, -0.12, ht, 0.8, 0.7, 4, aged, -a + PI / 4)
      if (random() > 0.39) arch.column(px, pz, ht - 0.12, 0.18, 0.78, 0.81, 4, basalt, -a + PI / 4)
    }
    group.add(arch.build(mat))
    scene.add(group)
    chunks.push({ group, x, z })
  }

  const count = 475,
    particles = new T.BufferGeometry()
  const xyz = new T.BufferAttribute(new Float32Array(count * 3), 3)
  particles.setAttribute('position', xyz)
  for (let i = 0; i < count; i++) xyz.setXYZ(i, random() * 44 - 22, random() * 11, random() * 44 - 22)
  const ash = new T.Points(
    particles,
    new T.PointsMaterial({
      color: 0xff952e,
      size: 0.116,
      map: halo,
      blending: T.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
  )
  ash.frustumCulled = false
  scene.add(ash)
  return {
    quality(low) {
      particles.setDrawRange(0, low ? 160 : count)
      pavement.bumpMap = low ? null : stone
      pavement.needsUpdate = true
    },
    update(time, dt, cam) {
      for (const { group, x, z } of chunks) group.visible = (cam.x - x) ** 2 + (cam.z - z) ** 2 > 34
      for (const flame of flames) {
        const f = sin(12 * time + flame.position.x) + cos(19 * time + flame.position.z)
        flame.scale.set(3.5 + f * 0.28, 4.4 + f * 0.49, 1)
      }
      const a = xyz.array
      for (let i = 0; i < particles.drawRange.count * 3; i += 3) {
        a[i] -= dt * (0.46 + 0.041 * (i % 23))
        a[i + 1] += dt * (0.32 + 0.052 * (i % 13))
        if (a[i] < -22) a[i] = 22
        if (a[i + 1] > 11) a[i + 1] = 0
      }
      xyz.needsUpdate = true
    },
  }
}
