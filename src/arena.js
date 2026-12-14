import * as T from 'three'

const { sin, cos, PI, abs, min, max, hypot } = Math
const TAU = PI * 2
const polar = (a, r, y = 0) => [sin(a) * r, y, -cos(a) * r]
const mix = (a, b, t) => a + (b - a) * t
const clamp = (x) => max(0, min(1, x))
const granite = 0xbcb9b4,
  limestone = 0xd4c9b3,
  basalt = 0x79797b,
  brass = 0xe6ac62
const materialColor = new T.Color()

function canvas(size) {
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = size
  return sheet.getContext('2d')
}

function texture(ctx, srgb = true) {
  const t = new T.CanvasTexture(ctx.canvas)
  if (srgb) t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 2
  return t
}

// Derive a pore and fracture normal map from the same periodic height field as
// the stone. Sampling two baked maps costs the same regardless of octave count.
function stoneMaps(rand) {
  const n = 512,
    mask = n - 1
  const color = canvas(n),
    cracks = canvas(n)
  for (let i = 0; i < 19; i++) {
    const a = rand() * TAU
    let x = 80 + rand() * 350,
      y = 80 + rand() * 350
    cracks.strokeStyle = '#fff'
    cracks.lineCap = 'round'
    const count = 7 + rand() * 31
    for (let k = 0; k < count; k++) {
      cracks.lineWidth = 0.25 + (1 - k / count) * rand() * 2
      cracks.beginPath()
      cracks.moveTo(x, y)
      x += cos(a) * 5 + rand() * 12 - 6
      y += sin(a) * 5 + rand() * 12 - 6
      cracks.lineTo(x, y)
      if (rand() < 0.15) cracks.lineTo(x + rand() * 26 - 13, y + rand() * 26 - 13)
      cracks.stroke()
    }
  }
  const ink = cracks.getImageData(0, 0, n, n).data
  const height = new Float32Array(n * n)
  const img = color.createImageData(n, n),
    rgb = img.data
  let amplitude = 0.81
  for (let res = 4; res <= 256; res *= 2) {
    const samples = Float32Array.from({ length: res * res }, () => rand() - 0.5)
    for (let y = 0, i = 0; y < n; y++) {
      const sy = (y * res) / n,
        row = sy | 0
      const top = row * res,
        bottom = ((row + 1) % res) * res,
        fy = sy - row
      for (let x = 0; x < n; x++, i++) {
        const sx = (x * res) / n,
          left = sx | 0,
          right = (left + 1) % res,
          fx = sx - left
        const a = mix(samples[top + left], samples[top + right], fx)
        const b = mix(samples[bottom + left], samples[bottom + right], fx)
        height[i] += amplitude * mix(a, b, fy)
      }
    }
    amplitude *= 0.71
  }
  for (let i = 0; i < height.length; i++) {
    const v = height[i],
      pore = rand() ** 22,
      grit = rand() - 0.5
    const scar = ink[4 * i + 3] / 255
    const vein = max(0, 1 - 48 * abs(v - 0.094))
    const gray = 141 + 68 * v + 31 * grit - 58 * pore - 85 * scar + 18 * vein
    rgb[4 * i] = gray + 7 * v
    rgb[4 * i + 1] = gray - 1
    rgb[4 * i + 2] = gray + 2 - 13 * v
    rgb[4 * i + 3] = 255
    height[i] += 0.036 * grit - 0.055 * pore - 0.19 * scar - 0.037 * vein
  }
  color.putImageData(img, 0, 0)
  for (let y = 0, i = 0; y < n; y++) {
    for (let x = 0; x < n; x++, i++) {
      const dx = height[y * n + ((x - 1) & mask)] - height[y * n + ((x + 1) & mask)]
      const dy = height[((y + 1) & mask) * n + x] - height[((y - 1) & mask) * n + x]
      const s = 127 / Math.sqrt(dx * dx + dy * dy + 0.093)
      rgb[4 * i] = 128 + dx * s
      rgb[4 * i + 1] = 128 + dy * s
      rgb[4 * i + 2] = 128 + s * 0.305
    }
  }
  cracks.putImageData(img, 0, 0)
  const map = texture(color),
    normals = texture(cracks, false)
  map.wrapS = map.wrapT = normals.wrapS = normals.wrapT = T.RepeatWrapping
  return { map, normals }
}

// Red holds the recessed brass, green its dark engraved outline. A single
// sample on the pavers keeps the seal split naturally by every stone joint.
function medallion(rand) {
  const c = canvas(1024)
  c.translate(512, 512)
  c.fillStyle = '#000'
  c.fillRect(-512, -512, 1024, 1024)
  function line(width, solid = false) {
    c.lineWidth = width + 3
    c.strokeStyle = '#0f0'
    c.stroke()
    c.lineWidth = width
    c.strokeStyle = c.fillStyle = '#f00'
    if (solid) c.fill()
    c.stroke()
  }
  for (const [r, w] of [
    [45, 3],
    [57, 8],
    [76, 2],
    [177, 2],
    [320, 1],
    [333, 5],
    [369, 2],
    [381, 7],
    [415, 2],
    [468, 4],
    [478, 1],
    [495, 3],
  ]) {
    c.beginPath()
    c.arc(0, 0, r, 0, TAU)
    line(w)
  }
  for (let j = 0; j < 32; j++) {
    c.rotate(TAU / 32)
    const length = j % 4 === 0 ? 362 : j % 2 === 0 ? 282 : 168
    c.beginPath()
    c.moveTo(0, 82)
    c.lineTo(-11, 123)
    c.lineTo(0, length)
    c.lineTo(11, 123)
    c.closePath()
    line(1.3, j % 2 === 1)
    c.beginPath()
    c.moveTo(-44, 446)
    c.bezierCurveTo(-16, 402, 16, 402, 44, 446)
    c.bezierCurveTo(16, 476, -16, 476, -44, 446)
    line(1.8)
    c.beginPath()
    c.moveTo(0, 427)
    c.lineTo(9, 444)
    c.lineTo(0, 460)
    c.lineTo(-9, 444)
    c.closePath()
    line(1.2, true)
    if (j % 4 === 0) {
      c.beginPath()
      c.arc(0, 225, 100, 0, TAU)
      line(1)
    }
  }
  c.fillStyle = '#000'
  for (let i = 0; i < 9000; i++) {
    c.globalAlpha = 0.12 + rand() * 0.81
    c.fillRect(rand() * 1024 - 512, rand() * 1024 - 512, 1 + rand() ** 4 * 22, 1 + rand() * 7)
  }
  return texture(c, false)
}

function floorMaterial(maps, rand) {
  const material = new T.MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normals,
    normalScale: new T.Vector2(0.72, 0.72),
    vertexColors: true,
    roughness: 0.89,
    metalness: 0.018,
  })
  const seal = medallion(rand)
  material.onBeforeCompile = (shader) => {
    shader.uniforms.seal = { value: seal }
    shader.vertexShader =
      'varying vec2 inscription;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ninscription = position.xz / 20.5 + 0.5;',
      )
    shader.fragmentShader =
      'uniform sampler2D seal; varying vec2 inscription;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        vec2 mark = texture2D(seal, inscription).rg;
        float wear = smoothstep(0.095, 0.32, diffuseColor.g);
        float inlay = mark.r * (0.69 + 0.3 * wear);
        vec3 bronze = vec3(.39,.126,.021) * (0.43 + .76 * wear);
        diffuseColor.rgb = mix(diffuseColor.rgb * .59, bronze, inlay);
        diffuseColor.rgb *= 1. - .78 * mark.g;
        #include <color_fragment>
      `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
        #include <metalnessmap_fragment>
        roughnessFactor -= inlay * 0.23 + 0.13 * wear;
        metalnessFactor += inlay * 0.57;
      `,
        )
  }
  return material
}

// Batch the visible faces of an entire bay into one draw. The repeated detail
// map is projected on the dominant plane to keep the same rock scale on bevels.
class Masonry {
  constructor() {
    this.p = []
    this.c = []
    this.uv = []
    this.i = []
  }
  face(points, tint, shade = 1, du = 0, dv = 0) {
    const start = this.p.length / 3,
      a = points[0],
      b = points[1],
      c = points[2]
    const u = b[0] - a[0],
      v = b[1] - a[1],
      w = b[2] - a[2]
    const nx = abs(v * (c[2] - a[2]) - w * (c[1] - a[1]))
    const ny = abs(w * (c[0] - a[0]) - u * (c[2] - a[2]))
    const nz = abs(u * (c[1] - a[1]) - v * (c[0] - a[0]))
    const horizontal = ny >= max(nx, nz)
    const color = materialColor.setHex(tint)
    for (let i = 0; i < points.length; i++) {
      const [x, y, z] = points[i],
        k = typeof shade === 'number' ? shade : shade[i]
      this.p.push(x, y, z)
      this.c.push(color.r * k, color.g * k, color.b * k)
      this.uv.push((horizontal || nz >= nx ? x : z) * 0.36 + du, (horizontal ? -z : y) * 0.36 + dv)
      if (i > 1) this.i.push(start, start + i - 1, start + i)
    }
  }
  connect(low, high, tint, bottom = 1, top = bottom) {
    for (let i = 0; i < low.length; i++) {
      const j = (i + 1) % low.length
      this.face([low[i], high[i], high[j], low[j]], tint, [bottom, top, top, bottom])
    }
  }
  // Profile points are height, radius and the shading under each moulding.
  lathe(x, z, n, rot, profile, tint, cap = false) {
    let previous, last
    for (const [y, r, ao = 1] of profile) {
      const ring = []
      for (let i = 0; i < n; i++) {
        const theta = rot + (i * TAU) / n
        ring.push([x + cos(theta) * r, y, z + sin(theta) * r])
      }
      if (previous) this.connect(previous, ring, tint, last, ao)
      previous = ring
      last = ao
    }
    if (cap) this.face(previous.reverse(), tint)
  }
  build(material, name) {
    const g = new T.BufferGeometry()
    for (const [key, array, n] of [
      ['position', this.p, 3],
      ['color', this.c, 3],
      ['uv', this.uv, 2],
    ])
      g.setAttribute(key, new T.Float32BufferAttribute(array, n))
    g.setIndex(this.i)
    g.computeVertexNormals()
    const mesh = new T.Mesh(g, material)
    mesh.name = name
    return mesh
  }
}

// The walkable surface stays within 8 mm of the camera rig's floor. Chamfers
// descend to a darker continuous bedding layer; chips do not alter collision.
function paving(scene, maps, rand, bays) {
  const material = floorMaterial(maps, rand)
  const mortar = new T.Mesh(
    new T.CylinderGeometry(21.7, 18, 8, 72),
    new T.MeshLambertMaterial({ color: 0x39332c }),
  )
  mortar.position.y = -4.032
  mortar.receiveShadow = true
  scene.add(mortar)
  const stone = new Masonry()
  stone.lathe(
    0,
    0,
    32,
    0,
    [
      [-0.036, 0.339, 0.46],
      [-0.002, 0.311, 1],
    ],
    basalt,
    true,
  )
  const edge = [
    0.34, 0.94, 1.98, 2.91, 3.86, 4.89, 5.83, 6.68, 7.58, 8.25, 9.38, 9.85, 10.91, 11.94, 13.0, 14.17, 15.03,
    16.12, 17.28, 18.38, 18.92, 20.04, 21.25,
  ]
  function shade(x, z, r) {
    let light = 1 - 0.5 * (r / 21.25) ** 8
    for (const bay of bays) {
      const dz = z - bay.z,
        dx = x - bay.x + 0.16 * dz
      if (dz > 0 && dz < bay.height * 2.65 && abs(dx) < 1.65) {
        light *= 1 - 0.31 * clamp(1.65 - abs(dx)) * (1 - dz / (bay.height * 2.65))
      }
    }
    return light
  }
  for (let ring = 0; ring < edge.length - 1; ring++) {
    const r = edge[ring],
      outer = edge[ring + 1],
      count = max(20, Math.round(outer * 3.68))
    const step = TAU / count
    const start = rand() * TAU
    const joint = Array.from({ length: count }, (_, i) => start + (i + rand() * 0.23) * step)
    for (let i = 0; i < count; i++) {
      const a = joint[i],
        b = i === count - 1 ? joint[0] + TAU : joint[i + 1]
      const y = rand() * 0.008 - 0.006
      const shape = [
        polar(a, r + 0.008),
        polar(b, r + 0.008),
        polar(b, outer - 0.008),
        polar(a, outer - 0.008),
      ]
      const corners = []
      for (let j = 0; j < 4; j++) {
        const q = shape[j]
        if (ring > 1 && rand() < 0.145) {
          for (const side of [-1, 1]) {
            const far = shape[(j + 4 + side) % 4],
              t = 0.035 + 0.145 * rand()
            corners.push([mix(q[0], far[0], t), 0, mix(q[2], far[2], t)])
          }
        } else corners.push(q)
      }
      const [cx, , cz] = polar((a + b) / 2, (r + outer) * 0.5)
      const tint = [8, 10, 19].includes(ring) ? 0x956749 : rand() < 0.17 ? 0xadaeb3 : granite
      const value = 0.62 + rand() * 0.57,
        du = rand(),
        dv = rand()
      const surface = [],
        ambient = []
      for (const p of corners) {
        const inset = 0.027 + rand() ** 3 * 0.059
        surface.push([mix(p[0], cx, inset), y, mix(p[2], cz, inset)])
        ambient.push(shade(p[0], p[2], r) * value)
        p[1] = -0.036
      }
      stone.face(surface, tint, ambient, du, dv)
      for (let k = 0; k < surface.length; k++) {
        const n = (k + 1) % surface.length
        stone.face(
          [surface[k], corners[k], corners[n], surface[n]],
          tint,
          [ambient[k] * 1.16, 0.21, 0.21, ambient[n] * 1.16],
          du,
          dv,
        )
      }
    }
  }
  const floor = stone.build(material, 'Weathered paving and recessed brass')
  floor.receiveShadow = true
  scene.add(floor)
  return material
}

// Broken walls are courses of individual stones, tilted and worn by subsidence.
function parapet(mesh, angle, rand) {
  for (const side of [-1, 1]) {
    const steps = 2 + Math.floor(rand() * 3)
    const thickness = 0.45 + rand() * 0.16,
      offset = rand()
    for (let i = 0; i < steps; i++) {
      const start = angle + (side * (1.09 + (3.03 * i) / steps)) / 20.9
      const end = angle + (side * (1.09 + (3.03 * (i + 1)) / steps - 0.035)) / 20.9
      const count = 1 + Math.floor(rand() + offset * 2)
      let y = -0.095
      for (let j = 0; j < count; j++) {
        if (j > 0 && rand() < 0.19) break
        const h = 0.23 + rand() * 0.126
        const near = 20.85 - thickness + rand() * 0.054
        const bottom = [
          polar(start, near, y),
          polar(end, near, y),
          polar(end, near + 0.9, y),
          polar(start, near + 0.9, y),
        ]
        const middle = bottom.map(([x, , z]) => [x, y + h - 0.048 - rand() * 0.05, z])
        const top = middle.map(([x, v, z], k) => [
          mix(x, middle[(k + 2) % 4][0], 0.03 + rand() ** 5 * 0.12),
          v + 0.054,
          mix(z, middle[(k + 2) % 4][2], 0.055),
        ])
        const tint = rand() > 0.25 ? granite : basalt
        mesh.connect(bottom, middle, tint, 0.39, 0.87)
        mesh.connect(middle, top, tint, 0.74, 1)
        mesh.face(top, tint, 1)
        y += h
      }
    }
  }
}

function debris(scene, material, rand) {
  const chips = new Masonry(),
    grass = new Masonry()
  for (let i = 0; i < 344; i++) {
    const a = rand() * TAU,
      r = i < 185 ? 18.7 + rand() * 1.65 : Math.sqrt(rand()) * 18.6
    const [x, , z] = polar(a, r)
    const s = 0.022 + rand() ** 3 * (r > 18.7 ? min(0.44, r - 18.5) : 0.079)
    const low = [],
      high = [],
      h = s * (0.25 + rand() * 0.82)
    for (let j = 0; j < 4; j++) {
      const angle = a + j * PI * 0.5 + rand() * 0.35,
        dx = cos(angle) * s,
        dz = sin(angle) * s
      low.push([x + dx, -0.015, z + dz])
      high.push([x + dx * (0.19 + rand() * 0.68), h * (0.34 + rand() * 0.68), z + dz * (0.18 + rand() * 0.7)])
    }
    const tint = rand() > 0.35 ? granite : basalt
    chips.connect(low, high, tint, 0.26, 0.9)
    chips.face(high.reverse(), tint, 0.8 + rand() * 0.4)
  }
  for (let i = 0; i < 133; i++) {
    const a = rand() * TAU,
      r = 18.54 + rand() * 1.72,
      [x, , z] = polar(a, r)
    const tall = 0.14 + 0.61 * rand() ** 2,
      tint = rand() < 0.6 ? 0xc39a59 : 0x857146
    for (let k = 0; k < 9; k++) {
      const gx = x + rand() * 0.31 - 0.16,
        gz = z + rand() * 0.29 - 0.14
      const h = tall * (0.32 + rand() * 0.69),
        dir = rand() * TAU,
        w = 0.013 + rand() * 0.018
      const dx = h * (0.87 * cos(dir) - 0.29),
        dz = h * 0.86 * sin(dir)
      const m = [gx + dx * 0.21, h * 0.64, gz + dz * 0.21]
      const u = w * cos(dir + 0.95),
        v = w * sin(dir + 0.95)
      const ma = [m[0] - u * 0.49, m[1], m[2] - v * 0.49],
        mb = [m[0] + u * 0.49, m[1], m[2] + v * 0.49]
      grass.face([[gx - u, -0.024, gz - v], [gx + u, -0.024, gz + v], mb, ma], tint, [0.07, 0.07, 0.62, 0.62])
      grass.face([ma, mb, [gx + dx, h, gz + dz]], tint, [0.62, 0.62, 1.53])
    }
  }
  scene.add(chips.build(material, 'Limestone rubble'))
  const reeds = grass.build(
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    'Dry sedges',
  )
  scene.add(reeds)
}

// Pointed arches have independent wedge stones, a projecting outer archivolt
// and a recessed dark inner rib. Varying the wedge count leaves broken ends.
function arch(mesh, bay, side, steps, rand) {
  const span = TAU / 16,
    half = span * 0.5
  const point = (t, band, r) => {
    const v = t * PI * 0.346
    const arc = (4.05 * (1 - cos(v))) / (1 - cos(PI * 0.346))
    const angle = bay.a + side * half * (t === 1 ? 1 : (arc - band * cos(v)) / 4.05)
    return polar(angle, 20.86 + r, bay.height + sin(v) * (5.45 + band))
  }
  const cross = [
    [-0.16, 0.39],
    [-0.16, -0.42],
    [-0.08, -0.51],
    [0.13, -0.51],
    [0.19, -0.35],
    [0.61, -0.35],
    [0.77, -0.5],
    [0.77, 0.39],
  ]
  for (let i = 0; i < steps; i++) {
    const start = i / 9 + 0.002,
      end = i === 8 ? 1 : (i + 1) / 9 - 0.002
    const wear = rand() * 0.055
    const slice = (t) => cross.map(([band, r]) => point(t, band, r + (t === 1 ? 0 : wear)))
    const lo = slice(start),
      hi = slice(end)
    const tint = rand() < 0.66 ? granite : limestone
    for (let k = 0; k < 8; k++) {
      const n = (k + 1) % 8
      mesh.face([lo[k], lo[n], hi[n], hi[k]], tint, k === 4 ? 0.38 : k === 6 ? 1.26 : 0.84)
    }
    if (i === steps - 1 && steps < 9) mesh.face(hi, tint)
  }
}

function pillar(mesh, bay, rand) {
  const { a, x, z, height: h, fire } = bay
  const base = (profile, tint = granite, cap = false) => mesh.lathe(x, z, 8, a + PI / 8, profile, tint, cap)
  base(
    [
      [-0.28, 1.61, 0.32],
      [0.34, 1.54],
      [0.44, 1.43],
      [0.52, 1.17, 0.42],
      [0.64, 1.18],
      [0.74, 1.05],
    ],
    basalt,
  )
  base(
    [
      [0.735, 1.05, 0.53],
      [1.24, 1.02],
      [1.3, 1.08],
      [1.38, 1.14],
      [1.44, 1.14],
      [1.59, 0.83],
    ],
    granite,
    true,
  )
  if (fire) return
  const blocks = Math.ceil((h - 2) / 1.22)
  for (let i = 0; i < blocks; i++) {
    const from = mix(1.57, h - 0.58, i / blocks),
      to = mix(1.57, h - 0.58, (i + 1) / blocks)
    base(
      [
        [from, 0.71, 0.48],
        [from + 0.049, 0.74],
        [to - 0.052, 0.74],
        [to, 0.7, 0.67],
      ],
      rand() < 0.33 ? limestone : granite,
    )
  }
  for (let i = 0; i < 8; i++) {
    const t = (i * PI) / 4 + a
    const px = x + 0.71 * cos(t),
      pz = z + 0.71 * sin(t)
    mesh.lathe(
      px,
      pz,
      5,
      t,
      [
        [1.51, 0.205, 0.4],
        [1.93, 0.185],
        [2, 0.124],
        [h - 0.68, 0.137],
        [h - 0.47, 0.224],
        [h - 0.26, 0.19],
      ],
      i % 2 ? limestone : granite,
    )
  }
  base(
    [
      [h - 0.65, 0.81, 0.33],
      [h - 0.55, 0.93],
      [h - 0.46, 0.835, 0.55],
      [h - 0.15, 1.13],
      [h - 0.06, 1.18],
      [h + 0.07, 1.18],
      [h + 0.16, 1.06],
      [h + 0.28, 1.08, 0.58],
      [h + 0.38, 1.18],
      [h + 0.49, 0.94],
    ],
    limestone,
    true,
  )
  for (let i = 0; i < 6; i++) {
    const theta = a + (TAU * i) / 6
    const h2 = rand() ** 1.4 * 1.48 + 0.13
    mesh.lathe(
      x + 0.63 * sin(theta),
      z + 0.63 * cos(theta),
      4,
      theta,
      [
        [h + 0.44, 0.46, 0.54],
        [h + 0.5 + h2 * 0.64, 0.4],
        [h + 0.53 + h2, 0.13 + rand() * 0.21],
      ],
      granite,
      true,
    )
  }
  // Bundled shafts along the outside take the weight of the remaining arches.
  const [bx, , bz] = polar(a, 21.8)
  mesh.lathe(
    bx,
    bz,
    4,
    a + PI / 4,
    [
      [-0.4, 1.27, 0.34],
      [2.27, 1.16],
      [2.61, 0.94],
      [h * 0.72, 0.83],
      [h * 0.72 + 0.34, 0.52],
      [h + 0.9, 0.5],
      [h + 1.31, 0.23],
    ],
    granite,
    true,
  )
}

function bannerMaterial(rand) {
  const c = canvas(512)
  const dye = c.createLinearGradient(0, 0, 0, 512)
  dye.addColorStop(0, '#400d0c')
  dye.addColorStop(0.32, '#8e201b')
  dye.addColorStop(1, '#370f12')
  c.fillStyle = dye
  c.fillRect(0, 0, 512, 512)
  c.fillStyle = '#c29451'
  for (const x of [24, 42, 464, 482]) c.fillRect(x, 0, 5, 512)
  c.save()
  c.translate(256, 174)
  c.scale(1, 0.35)
  c.strokeStyle = '#c39554'
  c.lineWidth = 7
  for (const radius of [72, 96]) {
    c.beginPath()
    c.arc(0, 0, radius, 0, TAU)
    c.stroke()
  }
  for (let i = 0; i < 24; i++) {
    c.rotate(TAU / 24)
    c.beginPath()
    c.moveTo(-9, 99)
    c.lineTo(0, i % 3 ? 129 : 174)
    c.lineTo(9, 99)
    c.fill()
  }
  c.beginPath()
  c.moveTo(0, -174)
  c.lineTo(32, 1)
  c.lineTo(0, 433)
  c.lineTo(-32, 1)
  c.fill()
  c.restore()
  c.fillStyle = '#180c08'
  for (let i = 0; i < 3200; i++) {
    c.globalAlpha = rand() * 0.38
    c.fillRect(rand() * 512, rand() * 512, rand() * 5, rand() * 28)
  }
  c.globalAlpha = 1
  c.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 100; i++) {
    const x = i * 5.2
    const h = rand() ** 5 * 72 + 85 * abs(x / 256 - 1) + 13 * sin(38 * x)
    c.beginPath()
    c.moveTo(x, 518)
    c.lineTo(x + rand() * 19, 495 - h)
    c.lineTo(x + rand() * 26, 518)
    c.fill()
  }
  for (let i = 0; i < 80; i++) {
    const x = rand() * 512
    c.fillRect(x, 512 - 410 * rand() ** 2, rand() * 9, rand() ** 3 * 68)
  }
  const map = texture(c)
  return new T.MeshLambertMaterial({ map, side: T.DoubleSide, alphaTest: 0.47, emissive: 0x130102 })
}

function hangingCloth(group, mesh, material, bay, rand) {
  const { a, height } = bay
  const [x, , z] = polar(a, 19.55),
    width = 1.31 + rand() * 0.46,
    length = height * (0.46 + rand() * 0.18)
  const y = height - 0.29
  const geometry = new T.PlaneGeometry(width, length, 10, 14)
  const fabric = new T.Mesh(geometry, material)
  fabric.position.set(x, y, z)
  fabric.rotation.y = -a
  fabric.name = 'Torn standard'
  const pos = geometry.attributes.position.setUsage(T.DynamicDrawUsage)
  const uv = geometry.attributes.uv
  group.add(fabric)
  const phase = TAU * rand()
  const left = cos(a) > 0.05 ? -1 : 1
  for (const s of [-1, 1]) {
    const dx = s * (width * 0.5 + 0.1)
    mesh.lathe(
      x + dx * cos(a),
      z + dx * sin(a),
      5,
      a,
      [
        [y - 0.13, 0.043],
        [y + 0.21, 0.063],
        [y + 0.33, 0.003],
      ],
      brass,
    )
  }
  const r = width * 0.5 + 0.14
  const point = (u, v, w) => [x + u * cos(a) - w * sin(a), y + v, z + u * sin(a) + w * cos(a)]
  for (const s of [-1, 1]) {
    mesh.face(
      [
        point(-r, 0.043, 0.036 * s),
        point(r, 0.043, 0.036 * s),
        point(r, -0.045, 0.036 * s),
        point(-r, -0.045, 0.036 * s),
      ],
      brass,
    )
  }
  function ripple(t) {
    if (!group.visible) return
    const pressure = 0.22 + 0.12 * sin(t * 1.8 + phase)
    for (let i = 0; i < pos.count; i++) {
      const u = uv.getX(i) - 0.5,
        v = 1 - uv.getY(i)
      const wave = v * 9 - t * 4.5 + phase + u * 1.9
      const sway = pressure * v * v + v * 0.071 * sin(wave)
      const billow = v * (0.31 + 0.206 * sin(wave + 1.4))
      const fold = sin(u * 17 + v * 2 + 0.91 * v * sin(wave)) * (0.046 + v * 0.073)
      pos.setXYZ(
        i,
        u * width + left * sway * length,
        -v * length + 0.55 * v * sway + 0.105 * v * sin(wave),
        fold + billow,
      )
    }
    pos.needsUpdate = true
    geometry.computeVertexNormals()
  }
  ripple(0)
  return ripple
}

// A small, tileable noise sheet advects at three rates inside the flame.
// The core, torn orange edges, halo and rising coals share one billboard.
function fireMaterial(rand) {
  const n = 128,
    data = new Uint8Array(n * n)
  for (let i = 0; i < data.length; i++) data[i] = 255 * rand()
  const noise = new T.DataTexture(data, n, n, T.RedFormat)
  noise.magFilter = noise.minFilter = T.LinearFilter
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  noise.needsUpdate = true
  return new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, noiseMap: { value: noise } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      varying vec2 coords;
      varying float phase;
      void main() {
        phase = dot(modelMatrix[3].xz, vec2(1.3,0.73));
        coords = position.xy;
        vec4 origin = modelViewMatrix * vec4(0.,0.,0.,1.);
        origin.xy += position.xy;
        gl_Position = projectionMatrix * origin;
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform sampler2D noiseMap;
      varying vec2 coords;
      varying float phase;
      float noiseAt(vec2 p) { return texture2D(noiseMap,p/128.).r - .5; }
      void main() {
        float t=time*2.75+phase;
        vec2 p=coords;
        vec2 f=vec2(p.x,p.y-t);
        float n=noiseAt(f*vec2(3.4,1.26)+phase);
        n += .54 * noiseAt(f*vec2(8.,2.75)-vec2(.8*t,.65*t));
        n += .27 * noiseAt(f*vec2(16.,7.8)-vec2(1.,3.7*t));
        float glow=max(0.,1.-length((p-vec2(0.,.45))*vec2(.43,.38)));
        vec3 fire=vec3(1.,.25,.028)*.78*pow(glow,3.)*(1.+.08*sin(4.*t));
        p.x += p.y*(.22*n+.14*sin(2.3*t-4.*p.y));
        float body=1.-length(vec2(p.x*1.58,p.y*.79))+.88*n;
        float flame=smoothstep(-.08,.11,body)*smoothstep(-.06,.17,p.y);
        fire+=flame*mix(vec3(1.25,.094,.006),vec3(3.,1.31,.16),smoothstep(0.,.93,body));
        vec2 dust=vec2(coords.x+.11*sin(p.y*3.+t)+.18*p.y,p.y-.49*t)*vec2(5.7,4.1);
        float seed=noiseAt(floor(dust)+.5);
        vec2 offset=vec2(fract(43.*seed),fract(87.*seed))-.5;
        float shape=length((fract(dust)-.5-offset*.72)*vec2(1.3,.93));
        float fleck=step(.35,seed)*(1.-smoothstep(0.,.105,shape));
        fire+=vec3(2.5,.53,.024)*fleck*glow*max(0.,p.y-.6);
        gl_FragColor=vec4(fire,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
}

function brazier(group, mesh, bay, flame, geometry) {
  const { x, z } = bay
  mesh.lathe(
    x,
    z,
    14,
    0,
    [
      [1.55, 0.47, 0.48],
      [1.66, 0.42],
      [1.73, 0.35],
      [1.97, 0.77],
      [2.05, 0.75],
      [2.12, 0.82],
      [2.16, 0.76],
    ],
    0x805437,
    true,
  )
  for (let i = 0; i < 10; i++) {
    const t = (TAU * i) / 10
    mesh.lathe(
      x + sin(t) * 0.71,
      z + cos(t) * 0.71,
      4,
      t,
      [
        [1.99, 0.067],
        [2.25, 0.051],
        [2.46, 0.003],
      ],
      brass,
    )
  }
  const light = new T.Mesh(geometry, flame)
  light.name = 'Brazier'
  light.position.set(x, 2.11, z)
  group.add(light)
}

export function createArena(scene) {
  let s = 729
  const rand = () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296
  const maps = stoneMaps(rand)
  const wall = new T.MeshPhongMaterial({
    map: maps.map,
    normalMap: maps.normals,
    vertexColors: true,
    side: T.DoubleSide,
    shininess: 12,
    specular: 0x181719,
  })
  const bays = [0, 8.37, 8.37, 0, 6.43, 6.43, 4.85, 0, 0, 5.17, 7.82, 7.82, 0, 7.47, 7.47, 0].map(
    (height, id) => {
      const a = ((id + 0.5) * TAU) / 16
      const [x, , z] = polar(a, 20.86)
      return { a, x, z, height: height || 2.1, fire: !height, group: new T.Group() }
    },
  )
  const floor = paving(scene, maps, rand, bays)
  debris(scene, wall, rand)
  const cloth = bannerMaterial(rand),
    flags = []
  const flame = fireMaterial(rand),
    plane = new T.PlaneGeometry(5.4, 6.4)
  for (const [i, bay] of bays.entries()) {
    const mesh = new Masonry()
    const { group, a } = bay
    parapet(mesh, a, rand)
    pillar(mesh, bay, rand)
    if (bay.fire) brazier(group, mesh, bay, flame, plane)
    else {
      if ([1, 2, 5, 9, 10, 13, 14].includes(i)) flags.push(hangingCloth(group, mesh, cloth, bay, rand))
      for (const side of [-1, 1]) {
        const next = bays[i + side]
        if (next.height === bay.height) {
          const n = i === 1 ? 6 : i === 2 ? 2 : i === 10 ? 3 : i === 11 ? 5 : 9
          arch(mesh, bay, side, n, rand)
        } else if (i !== 1 && i !== 14) arch(mesh, bay, side, 1 + Math.floor(rand() * 3), rand)
      }
    }
    const masonry = mesh.build(wall, 'Ruin ' + i)
    group.add(masonry)
    scene.add(group)
  }

  const count = 425,
    particles = new T.BufferGeometry()
  const xyz = new T.BufferAttribute(new Float32Array(count * 3), 3)
  particles.setAttribute('position', xyz)
  for (let i = 0; i < count; i++) xyz.setXYZ(i, rand() * 44 - 22, rand() * 11, rand() * 44 - 22)
  const halo = canvas(32)
  const glow = halo.createRadialGradient(16, 16, 0, 16, 16, 16)
  glow.addColorStop(0, '#ffefbc')
  glow.addColorStop(0.26, '#ffaf4aa1')
  glow.addColorStop(1, '#ff5c0000')
  halo.fillStyle = glow
  halo.fillRect(0, 0, 32, 32)
  const ash = new T.Points(
    particles,
    new T.PointsMaterial({
      color: 0xff952e,
      size: 0.115,
      map: texture(halo),
      blending: T.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
  )
  ash.frustumCulled = false
  scene.add(ash)
  let low = false,
    lastRipple = -1
  return {
    quality(light) {
      low = light
      particles.setDrawRange(0, low ? 144 : count)
      wall.normalMap = floor.normalMap = low ? null : maps.normals
      wall.needsUpdate = floor.needsUpdate = true
    },
    update(time, dt, cam) {
      for (const { group, x, z } of bays) group.visible = (cam.x - x) ** 2 + (cam.z - z) ** 2 > 33
      flame.uniforms.time.value = time
      if (time < lastRipple || time - lastRipple >= (low ? 1 / 20 : 1 / 45)) {
        for (const wave of flags) wave(time)
        lastRipple = time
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
