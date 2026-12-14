import * as THREE from 'three'
import { attacks } from './strikes.js'

const { sin, cos, PI, max, min } = Math
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const up = V(0, 1, 0)
const down = V(0, -1, 0)
const mix = THREE.MathUtils.lerp
const ease = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b)

// A tile of hammered metal and a radial falloff for the embers.
function surface(size, pixel) {
  const bytes = new Uint8ClampedArray(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      bytes.set(pixel(x / size, y / size), (y * size + x) * 4)
    }
  }
  const texture = new THREE.DataTexture(new Uint8Array(bytes.buffer), size, size)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

export function createWarden() {
  const root = new THREE.Group()
  root.name = 'Vael'
  let seed = 6271
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const size = 384
  // The first quarter of this tile is engraved. The remaining rows cover
  // the burnished surfaces with layered stains, tool marks and pitting.
  const patina = surface(size, (u, v) => {
    const grain = sin(37.7 * u + 2 * sin(18.85 * v)) * sin(43.98 * v + 2 * sin(6.283 * u))
    const tarnish = max(0, sin(88 * u + cos(77 * v)) * cos(52 * v + sin(132 * u)) + 0.25 * grain)
    const hammer = sin(201 * u + 3 * cos(118 * v)) * cos(183 * v + 2 * sin(137 * u))
    const pits = random() < 0.054 ? 83 : 0
    const n = 197 + grain * 28 + hammer * 17 + 37 * random() - pits - tarnish * 67
    if (v < 0.25) {
      const a = Math.abs(((u * 8) % 1) * 2 - 1),
        b = v * 4
      const arc = Math.abs(Math.hypot((a - 0.55) * 0.78, b - 0.422) - 0.225)
      const lance = Math.abs(a - 0.138 * sin(PI * b) ** 3)
      const groove = min(arc, lance, Math.abs(b - 0.104), Math.abs(b - 0.921), Math.abs(a - 0.84 * b * b))
      if (groove < 0.023) return [min(255, n * 1.33), n * 0.94, n * 0.596, 255]
      if (groove < 0.048) return [n * 0.47, n * 0.38, n * 0.322, 255]
    }
    return [
      THREE.MathUtils.clamp(n + tarnish * 17, 0, 255),
      THREE.MathUtils.clamp(n, 0, 255),
      THREE.MathUtils.clamp(n - tarnish * 21, 0, 255),
      255,
    ]
  })
  const pixels = patina.image.data
  for (let i = 0; i < 1860; i++) {
    const x = random() * size,
      y = random() * size
    const length = 2 + random() ** 3 * 29,
      angle = (random() - 0.5) * 1.667
    const scratch = random() < 0.68 ? 0.47 : 1.41
    for (let j = 0; j < length; j++) {
      const col = Math.floor(x + j * cos(angle)) % size
      const row = Math.floor(y + size + j * sin(angle)) % size
      const index = (row * size + col) * 4
      for (let k = index; k < index + 3; k++) pixels[k] = min(255, pixels[k] * scratch)
    }
  }
  patina.colorSpace = THREE.SRGBColorSpace
  patina.anisotropy = 4
  const haze = surface(64, (u, v) => {
    const r = max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2)
    return [255, 255, 255, 255 * r ** 2.8]
  })
  const metal = new THREE.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.688,
    roughness: 0.584,
    roughnessMap: patina,
    map: patina,
    bumpMap: patina,
    bumpScale: 0.007,
    side: THREE.DoubleSide,
  })
  const furnace = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })
  const fuller = furnace.clone()
  const cloth = new THREE.MeshStandardMaterial({
    map: patina,
    side: THREE.DoubleSide,
    roughness: 0.94,
    vertexColors: true,
  })
  const iron = 0x616165,
    shadow = 0x302e30,
    silver = 0x9c9e9c
  const gold = 0xd5b077,
    bronze = 0x986c43,
    black = 0x090a0d
  const fire = 0xff680b,
    hot = 0xffd271,
    ash = 0xb22d09
  const velvet = 0x264449,
    hem = 0x946739,
    folds = 0x1c2b2d
  const part = (parent, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group()
    parent.add(g)
    g.position.set(x, y, z)
    return g
  }

  // Collect all the plates, inlays, rivets and spikes into one mesh per joint and material.
  const batches = new Map()
  function batch(joint, color) {
    const mat =
      color === fire || color === hot || color === ash
        ? furnace
        : color === velvet || color === folds || color === hem
          ? cloth
          : metal
    if (!batches.has(joint)) batches.set(joint, new Map())
    const group = batches.get(joint)
    if (!group.has(mat)) group.set(mat, { p: [], co: [], uv: [], idx: [] })
    return group.get(mat)
  }
  function vertex(buffer, v, tint, texY = 0.34 + 0.158 * v.y) {
    buffer.p.push(v.x, v.y, v.z)
    buffer.co.push(tint.r, tint.g, tint.b)
    buffer.uv.push(v.x * 0.74 + v.z * 0.49, texY)
  }
  function patch(node, color, a, b, c, d) {
    const buffer = batch(node, color)
    const i = buffer.p.length / 3
    const tint = new THREE.Color(color)
    for (const v of [a, b, c, d]) vertex(buffer, v, tint)
    buffer.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  // Share vertices along a curved surface but keep separate rolled edges sharp.
  function skin(node, color, rings, closed = true, engraved = false) {
    const buffer = batch(node, color)
    const sides = rings[0].length
    const tint = new THREE.Color(color).multiplyScalar(0.92 + 0.1 * random())
    let y0 = Infinity,
      y1 = -Infinity
    for (const ring of rings)
      for (const v of ring) {
        y0 = min(y0, v.y - v.z * 0.28)
        y1 = max(y1, v.y - v.z * 0.28)
      }
    const scale = min(0.71, 0.655 / (y1 - y0))
    const origin = 0.294 + random() * (0.66 - (y1 - y0) * scale)
    for (let j = 0; j < rings.length; j++) {
      const start = buffer.p.length / 3
      for (let i = 0; i < sides; i++) {
        const v = rings[j][i]
        const texY = engraved
          ? 0.013 + (0.226 * j) / (rings.length - 1)
          : origin + (v.y - v.z * 0.28 - y0) * scale
        vertex(buffer, v, tint, texY)
        if (!j || (!closed && !i)) continue
        const a = start + i,
          b = start + ((i + sides - 1) % sides)
        buffer.idx.push(b - sides, b, a, b - sides, a, a - sides)
      }
    }
  }
  // Loft sections of plate. The last three fields control the pointed front
  // lip, the swept shoulder line and the depth of the fluting.
  function plate(node, color, rows, sides = 20, engraved = false) {
    const rings = rows.map(([y, rx, rz, x = 0, z = 0, point = 0, flare = 0, flute = 0]) =>
      Array.from({ length: sides }, (_, i) => {
        const a = (i * 2 * PI) / sides
        const r = 1 + flute * cos(8 * a)
        return V(x + rx * r * sin(a), y + point * max(0, cos(a)) ** 3 + flare * sin(a), z - rz * r * cos(a))
      }),
    )
    skin(node, color, rings, true, engraved)
  }
  // Parallel-transported cross sections keep ridges continuous around bends.
  function cast(node, color, rows, sides = 6, subdivisions = 1, flat = 1, ridge = 0) {
    const points = rows.map(([x, y, z]) => V(x, y, z))
    const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.5)
    const slices = (rows.length - 1) * subdivisions
    const tangent = curve.getTangent(0)
    const side = V()
      .crossVectors(tangent, Math.abs(tangent.z) > 0.93 ? up : V(0, 0, 1))
      .normalize()
    const rings = []
    for (let i = 0; i <= slices; i++) {
      const t = i / slices,
        j = min(rows.length - 2, Math.floor(i / subdivisions))
      const pos = curve.getPoint(t)
      curve.getTangent(t, tangent)
      side.addScaledVector(tangent, -side.dot(tangent)).normalize()
      const across = V().crossVectors(tangent, side)
      const radius = mix(rows[j][3] || 0.0001, rows[j + 1][3] || 0.0001, i / subdivisions - j)
      rings.push(
        Array.from({ length: sides }, (_, k) => {
          const a = (2 * PI * k) / sides
          const r = radius * (1 + ridge * (cos(a * 6) + 0.45 * cos(t * 87)))
          return pos
            .clone()
            .addScaledVector(side, r * sin(a))
            .addScaledVector(across, flat * r * cos(a))
        }),
      )
    }
    skin(node, color, rings)
  }
  function oval(node, color, x, y, z, w, h, depth, sides = 10, bands = 5) {
    plate(
      node,
      color,
      Array.from({ length: bands + 1 }, (_, k) => {
        const a = (k * PI) / bands
        return [y - h * cos(a), w * sin(a), depth * sin(a), x, z]
      }),
      sides,
    )
  }
  function stud(node, color, x, y, z, r, length = r * 1.2) {
    oval(node, color, x, y, z, r, length, r, 6, 3)
  }
  function disc(node, color, x, y, z, r, width, sides = 32, stretch = 1) {
    skin(
      node,
      color,
      [0, PI / 4, PI / 2, PI * 0.75, PI].map((angle) =>
        Array.from({ length: sides }, (_, i) => {
          const a = (i * 2 * PI) / sides,
            radius = r + width * cos(angle)
          return V(x + sin(a) * radius, y + cos(a) * radius * stretch, z - width * sin(angle))
        }),
      ),
    )
  }
  function leaf(node, s, x, y, z, w, h, color = gold) {
    cast(
      node,
      color,
      [
        [s * x, y, z],
        [s * (x + w * 0.36), y + h * 0.38, z - 0.019, 0.029],
        [s * (x + w * 0.8), y + h * 0.68, z + 0.012, 0.018],
        [s * (x + w), y + h, z + 0.05],
      ],
      5,
      2,
      0.51,
    )
  }

  function halo(joint, x, y, z, size, color = 0xff4b0b) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: haze,
        color,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    )
    sprite.position.set(x, y, z)
    sprite.scale.setScalar(size)
    joint.add(sprite)
    return sprite
  }

  const body = part(root)
  const mask = part(body, 0, 1.66, -0.09)
  const legs = [],
    arms = [],
    pauldrons = []
  // Fitted cuirass over a leather doublet. Each articulated lame tucks
  // under the bevel above it, following the taper from breastplate to waist.
  plate(body, shadow, [
    [-0.21, 0.37, 0.27],
    [0.1, 0.5, 0.33],
    [0.47, 0.42, 0.285],
    [0.77, 0.52, 0.33],
    [1.13, 0.69, 0.37],
    [1.38, 0.74, 0.36],
    [1.55, 0.48, 0.28],
    [1.62, 0.236, 0.231],
    [1.84, 0.184, 0.18, 0, -0.08],
  ])
  for (let i = 0; i < 4; i++) {
    const h = 0.347 + 0.15 * i,
      w = 0.435 + 0.032 * i,
      d = 0.318 + 0.022 * i
    plate(
      body,
      iron,
      [
        [h, w, d, 0, 0, -0.11],
        [h + 0.029, w + 0.018, d + 0.023, 0, 0, -0.105],
        [h + 0.1, w + 0.013, d + 0.017, 0, 0, -0.087],
        [h + 0.18, w + 0.024, d, 0, 0, -0.064],
      ],
      24,
    )
    plate(
      body,
      bronze,
      [
        [h, w + 0.003, d + 0.003, 0, 0, -0.11],
        [h + 0.023, w + 0.022, d + 0.023, 0, 0, -0.11],
      ],
      24,
    )
  }
  plate(
    body,
    iron,
    [
      [0.79, 0.539, 0.378, 0, 0, -0.111],
      [0.866, 0.601, 0.417, 0, 0, -0.14],
      [0.99, 0.712, 0.454, 0, 0, -0.11],
      [1.14, 0.768, 0.5, 0, 0, -0.052],
      [1.296, 0.786, 0.483],
      [1.413, 0.726, 0.409],
      [1.493, 0.598, 0.347],
      [1.543, 0.446, 0.282],
      [1.557, 0.27, 0.25],
    ],
    32,
  )
  plate(
    body,
    gold,
    [
      [0.796, 0.539, 0.381, 0, 0, -0.126],
      [0.822, 0.581, 0.41, 0, 0, -0.138],
      [0.842, 0.591, 0.416, 0, 0, -0.142],
    ],
    28,
  )
  plate(
    body,
    velvet,
    [
      [1.432, 0.698, 0.374],
      [1.565, 0.555, 0.385, 0, 0, -0.053, 0, 0.067],
      [1.66, 0.355, 0.324, 0, 0, -0.082, 0, 0.068],
      [1.765, 0.241, 0.25],
    ],
    32,
  )
  for (let i = 0; i < 2; i++) {
    const h = 1.51 + i * 0.107,
      r = 0.439 - 0.057 * i
    plate(
      body,
      shadow,
      [
        [h, r + 0.094, 0.422, 0, 0, -0.126],
        [h + 0.08, r, 0.386, 0, 0, -0.104],
        [h + 0.19, r + 0.01, 0.365, 0, 0, -0.217],
      ],
      24,
    )
    plate(
      body,
      gold,
      [
        [h + 0.161, r + 0.01, 0.371, 0, 0, -0.202],
        [h + 0.198, r + 0.027, 0.38, 0, 0, -0.216],
      ],
      24,
    )
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const q = i * 0.116
      // Chased metal feathers framing the eclipse.
      cast(
        body,
        i === 0 ? bronze : gold,
        [
          [s * 0.099, 0.805 + q, -0.466],
          [s * 0.314, 0.917 + q, -0.475, 0.049],
          [s * 0.538, 1.045 + q, -0.37, 0.036],
          [s * 0.733, 1.236 + q, -0.185],
        ],
        6,
        3,
        0.59,
      )
      leaf(body, s, 0.258, 0.93 + q, -0.48, 0.14, 0.143, bronze)
      cast(
        body,
        gold,
        [
          [s * 0.043, 0.266 + q, -0.356 - q * 0.14],
          [s * 0.164, 0.391 + q, -0.339 - q * 0.14, 0.02],
          [s * 0.345, 0.48 + q, -0.273, 0.022],
          [s * 0.431, 0.56 + q, -0.206],
        ],
        5,
        2,
        0.76,
      )
    }
    cast(
      body,
      gold,
      [
        [s * 0.035, 0.242, -0.35],
        [s * 0.052, 0.538, -0.389, 0.017],
        [s * 0.029, 0.68, -0.439, 0.025],
        [s * 0.21, 0.873, -0.486],
      ],
      5,
      2,
    )
    for (let i = 0; i < 6; i++)
      stud(body, gold, s * (0.148 + 0.065 * i), 0.759 + i * 0.043, -0.403 + i * 0.012, 0.016)
  }
  disc(body, bronze, 0, 1.13, -0.497, 0.231, 0.052)
  disc(body, gold, 0, 1.13, -0.544, 0.221, 0.016)
  oval(body, black, 0, 1.13, -0.518, 0.219, 0.219, 0.107, 24, 8)
  disc(body, hot, 0, 1.13, -0.575, 0.189, 0.014)
  disc(body, fire, 0, 1.13, -0.597, 0.151, 0.006)
  for (let i = 0; i < 20; i++) {
    const a = (i * PI) / 10,
      r = i % 5 === 0 ? 0.391 : i % 2 ? 0.304 : 0.348
    cast(
      body,
      i % 2 ? bronze : gold,
      [
        [0.23 * sin(a), 1.13 + 0.23 * cos(a), -0.503, 0.026],
        [0.27 * sin(a), 1.13 + 0.27 * cos(a), -0.527, 0.018],
        [r * sin(a + 0.078), 1.13 + r * cos(a + 0.078), -0.445],
      ],
      4,
      2,
    )
    stud(body, gold, 0.238 * sin(a), 1.13 + 0.238 * cos(a), -0.546, 0.011)
  }
  const sealGlow = halo(body, 0, 1.13, -0.67, 1.3)

  // Funerary mask. Cross-sections specify jaw/cheek width, facial plane and
  // the projecting nose bridge. The eyes are recessed beneath the brow.
  plate(
    mask,
    shadow,
    [
      [-0.086, 0.135, 0.149],
      [0.055, 0.229, 0.229],
      [0.234, 0.269, 0.274],
      [0.43, 0.246, 0.279],
      [0.551, 0.187, 0.206],
      [0.61, 0, 0],
    ],
    24,
  )
  const face = [
    [-0.116, 0.059, 0.288, 0],
    [-0.09, 0.123, 0.338, 0],
    [-0.035, 0.166, 0.341, 0],
    [0.008, 0.196, 0.327, 0],
    [0.041, 0.201, 0.341, 0.002],
    [0.076, 0.213, 0.332, 0.004],
    [0.105, 0.219, 0.327, 0.039],
    [0.127, 0.229, 0.326, 0.068],
    [0.165, 0.239, 0.323, 0.041],
    [0.197, 0.242, 0.307, 0.032],
    [0.24, 0.24, 0.291, 0.032],
    [0.288, 0.232, 0.303, 0.024],
    [0.334, 0.227, 0.293, 0.017],
    [0.39, 0.203, 0.29, 0.001],
  ]
  skin(
    mask,
    0x9f7954,
    face.map(([y, w, depth, nose]) =>
      Array.from({ length: 25 }, (_, i) => {
        const u = i / 12 - 1
        const cheek = Math.exp(-((Math.abs(u) - 0.64) ** 2) * 28 - (y - 0.16) ** 2 * 391)
        return V(w * u, y, -depth + 0.152 * u * u - nose * Math.exp(-u * u * 64) - cheek * 0.024)
      }),
    ),
    false,
  )
  for (const s of [-1, 1]) {
    cast(
      mask,
      black,
      [
        [s * 0.021, 0.205, -0.321],
        [s * 0.095, 0.222, -0.298, 0.046],
        [s * 0.163, 0.251, -0.255, 0.032],
        [s * 0.214, 0.266, -0.183],
      ],
      8,
      2,
      0.48,
    )
    cast(
      mask,
      hot,
      [
        [s * 0.038, 0.204, -0.337],
        [s * 0.105, 0.22, -0.32, 0.018],
        [s * 0.157, 0.239, -0.283, 0.01],
        [s * 0.179, 0.249, -0.258],
      ],
      6,
      2,
    )
    cast(
      mask,
      gold,
      [
        [s * 0.006, 0.246, -0.326, 0.017],
        [s * 0.096, 0.267, -0.319, 0.034],
        [s * 0.183, 0.307, -0.253, 0.024],
        [s * 0.241, 0.325, -0.143],
      ],
      7,
      3,
      0.65,
    )
    cast(
      mask,
      bronze,
      [
        [s * 0.034, 0.147, -0.339],
        [s * 0.159, 0.174, -0.301, 0.026],
        [s * 0.228, 0.24, -0.187, 0.023],
        [s * 0.257, 0.302, -0.122],
      ],
      6,
      3,
    )
    cast(
      mask,
      gold,
      [
        [s * 0.053, -0.094, -0.316],
        [s * 0.148, 0.021, -0.278, 0.028],
        [s * 0.22, 0.135, -0.189, 0.03],
        [s * 0.267, 0.183, -0.05],
      ],
      6,
      2,
    )
    cast(
      mask,
      black,
      [
        [0, 0.04, -0.35, 0.007],
        [s * 0.048, 0.039, -0.339, 0.006],
        [s * 0.09, 0.027, -0.31],
      ],
      5,
      2,
    )
    cast(
      mask,
      bronze,
      [
        [s * 0.037, -0.102, -0.313],
        [s * 0.062, -0.011, -0.331, 0.013],
        [s * 0.112, 0.078, -0.296],
      ],
      5,
      2,
    )
    // Ribbed horns curve out of the temples, with gilded ridges and curling tines.
    cast(
      mask,
      0x493732,
      [
        [s * 0.179, 0.212, 0.025, 0.152],
        [s * 0.378, 0.317, -0.024, 0.151],
        [s * 0.619, 0.475, -0.06, 0.125],
        [s * 0.724, 0.732, -0.016, 0.089],
        [s * 0.705, 1.008, 0.109, 0.058],
        [s * 0.582, 1.247, 0.268, 0.027],
        [s * 0.614, 1.414, 0.349],
      ],
      18,
      5,
      0.923,
      0.083,
    )
    cast(
      mask,
      gold,
      [
        [s * 0.262, 0.234, -0.099, 0.042],
        [s * 0.437, 0.349, -0.172, 0.038],
        [s * 0.631, 0.492, -0.177, 0.031],
        [s * 0.73, 0.739, -0.095, 0.017],
        [s * 0.703, 1.011, 0.057, 0.011],
        [s * 0.584, 1.239, 0.241],
      ],
      6,
      4,
    )
    cast(
      mask,
      bronze,
      [
        [s * 0.454, 0.384, 0.012, 0.092],
        [s * 0.747, 0.476, 0.103, 0.075],
        [s * 0.923, 0.698, 0.145, 0.029],
        [s * 0.937, 0.916, 0.15],
      ],
      8,
      4,
    )
    cast(
      mask,
      gold,
      [
        [s * 0.695, 0.791, 0.054, 0.073],
        [s * 0.829, 0.934, 0.161, 0.041],
        [s * 0.846, 1.172, 0.301],
      ],
      7,
      4,
    )
    for (let i = 0; i < 3; i++) {
      const x = s * (0.257 + i * 0.062),
        y = 0.262 + 0.04 * i,
        z = -0.023 * i
      cast(
        mask,
        i === 1 ? bronze : gold,
        [
          [x, y, z, 0.155],
          [x + s * 0.026, y + 0.017, z - 0.004, 0.169],
          [x + s * 0.047, y + 0.031, z - 0.009, 0.154],
        ],
        14,
      )
    }
  }
  // Alternating fleurons and cabochons of the diadem.
  plate(
    mask,
    bronze,
    [
      [0.291, 0.265, 0.329, 0, 0, -0.052],
      [0.334, 0.293, 0.355, 0, 0, -0.05],
      [0.437, 0.3, 0.345],
      [0.468, 0.275, 0.302],
    ],
    28,
    true,
  )
  for (const y of [0.322, 0.434])
    plate(
      mask,
      gold,
      [
        [y, 0.301, 0.361, 0, 0, -0.031],
        [y + 0.017, 0.309, 0.365, 0, 0, -0.028],
        [y + 0.032, 0.293, 0.341, 0, 0, -0.031],
      ],
      28,
    )
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6,
      x = sin(a),
      z = -cos(a)
    const height = i === 0 ? 1.088 : i % 2 ? 0.729 : 0.91
    const b = a + PI / 6,
      mid = (a + b) * 0.5
    cast(
      mask,
      gold,
      [
        [x * 0.325, 0.492, z * 0.367, 0.022],
        [sin(mid) * 0.379, 0.589, -cos(mid) * 0.405, 0.018],
        [sin(b) * 0.325, 0.492, -cos(b) * 0.367, 0.022],
      ],
      5,
      3,
    )
    cast(
      mask,
      i % 2 ? bronze : gold,
      [
        [x * 0.276, 0.362, z * 0.32, 0.075],
        [x * 0.315, 0.484, z * 0.367, 0.071],
        [x * 0.373, 0.586, z * 0.399, 0.022],
        [x * 0.396, height * 0.88, z * 0.391, 0.041],
        [x * 0.427, height, z * 0.363],
      ],
      7,
      2,
    )
    stud(mask, i === 0 ? fire : iron, x * 0.31, 0.373, z * 0.36, 0.036, 0.057)
  }
  for (const s of [-1, 1]) {
    cast(
      mask,
      gold,
      [
        [0, 0.49, -0.403, 0.017],
        [s * 0.093, 0.638, -0.409, 0.014],
        [s * 0.053, 0.746, -0.405, 0.019],
        [0, 0.983, -0.372],
      ],
      5,
      3,
    )
    cast(
      mask,
      bronze,
      [
        [s * 0.22, 0.341, -0.251, 0.033],
        [s * 0.154, 0.474, -0.357, 0.027],
        [s * 0.038, 0.502, -0.409, 0.009],
      ],
      6,
      2,
    )
  }
  disc(mask, gold, 0, 0.533, -0.409, 0.057, 0.013, 14, 1.387)
  stud(mask, fire, 0, 0.535, -0.416, 0.041, 0.06)
  const gaze = halo(mask, 0, 0.221, -0.401, 0.62, 0xff5b15)

  // The suspended skirt closes the gaps at the hip. The outer tassets
  // are mounted on the moving thighs, so they follow each knee independently.
  plate(
    body,
    folds,
    [
      [0.23, 0.48, 0.322],
      [-0.19, 0.587, 0.377, 0, 0.064, 0, 0, 0.054],
      [-0.52, 0.654, 0.408, 0, 0.089, 0, 0, 0.079],
      [-1.08, 0.756, 0.538, 0, 0.224, 0.283, 0, 0.083],
    ],
    32,
  )
  plate(
    body,
    0x4b2f28,
    [
      [0.048, 0.538, 0.383],
      [0.089, 0.562, 0.399],
      [0.226, 0.529, 0.38],
      [0.288, 0.504, 0.347],
    ],
    24,
    true,
  )
  for (const h of [0.055, 0.239])
    plate(
      body,
      bronze,
      [
        [h, 0.549, 0.387],
        [h + 0.015, 0.57, 0.402],
        [h + 0.029, 0.543, 0.385],
      ],
      24,
    )
  disc(body, gold, 0, 0.158, -0.415, 0.112, 0.025, 20, 1.113)
  stud(body, iron, 0, 0.16, -0.437, 0.097, 0.127)
  stud(body, gold, 0, 0.16, -0.498, 0.045, 0.059)
  let fingers
  for (const s of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      const u = i / 10
      const x = s * (0.107 + u * 0.524),
        y = 0.116 - 0.198 * sin(PI * u),
        z = -0.428 - 0.073 * sin(PI * u) + 0.157 * u * u
      disc(body, i % 2 ? bronze : gold, x, y, z, 0.031, 0.01, 7, i % 2 ? 0.56 : 1.28)
    }
    const t = part(root),
      k = part(root),
      foot = part(root)
    legs.push({ s, t, k, foot })
    plate(
      t,
      shadow,
      [
        [0.123, 0.211, 0.226],
        [-0.081, 0.291, 0.313],
        [-0.396, 0.261, 0.29],
        [-0.631, 0.208, 0.225],
        [-0.932, 0.174, 0.191],
      ],
      16,
    )
    for (let i = 0; i < 4; i++) {
      const y = 0.087 - i * 0.146,
        r = 0.314 + i * 0.009,
        x = s * (0.021 + 0.019 * i)
      plate(
        t,
        i % 2 ? iron : 0x38424c,
        [
          [y + 0.039, r - 0.061, r, x, 0, -0.05],
          [y - 0.042, r, r + 0.039, x, 0, -0.061],
          [y - 0.149, r + 0.017, r + 0.061, x, 0, -0.113, -s * 0.031],
          [y - 0.184, r + 0.036, r + 0.069, x, 0, -0.124, -s * 0.039],
        ],
        16,
        i === 3,
      )
      plate(
        t,
        i === 3 ? gold : bronze,
        [
          [y - 0.158, r + 0.034, r + 0.071, x, 0, -0.114, -s * 0.037],
          [y - 0.185, r + 0.044, r + 0.078, x, 0, -0.125, -s * 0.039],
        ],
        16,
      )
      stud(t, gold, x + 0.195 * s, y - 0.108, -r - 0.002, 0.023)
    }
    cast(
      t,
      gold,
      [
        [s * 0.152, 0.023, -0.32],
        [s * 0.145, -0.364, -0.373, 0.017],
        [s * 0.119, -0.726, -0.436],
      ],
      5,
      2,
    )
    plate(
      k,
      iron,
      [
        [0.125, 0.178, 0.214],
        [-0.042, 0.214, 0.213],
        [-0.2, 0.241, 0.25, 0, 0.019],
        [-0.317, 0.239, 0.252, 0, 0.035],
        [-0.564, 0.188, 0.204, 0, 0.018],
        [-0.757, 0.154, 0.161],
        [-0.886, 0.167, 0.189],
      ],
      16,
    )
    oval(k, shadow, 0, 0, -0.073, 0.241, 0.236, 0.226, 12, 6)
    plate(
      k,
      iron,
      [
        [0.306, 0.031, 0.01, 0, -0.199],
        [0.142, 0.205, 0.116, 0, -0.183],
        [0.029, 0.242, 0.147, 0, -0.209],
        [-0.117, 0.211, 0.138, 0, -0.169],
        [-0.257, 0.093, 0.063, 0, -0.197],
        [-0.311, 0, 0, 0, -0.2],
      ],
      14,
      true,
    )
    for (const edge of [-1, 1]) {
      cast(
        k,
        gold,
        [
          [0, 0.304, -0.213, 0.012],
          [edge * 0.159, 0.179, -0.242, 0.024],
          [edge * 0.239, 0.014, -0.223, 0.02],
          [edge * 0.178, -0.135, -0.238, 0.018],
          [0, -0.299, -0.229],
        ],
        5,
        2,
      )
      cast(
        k,
        bronze,
        [
          [edge * 0.168, -0.16, -0.164],
          [edge * 0.111, -0.379, -0.189, 0.021],
          [edge * 0.067, -0.642, -0.162, 0.018],
          [0, -0.804, -0.194],
        ],
        5,
        2,
      )
      for (let j = 0; j < 3; j++)
        stud(k, gold, edge * (0.12 - j * 0.019), -0.246 - j * 0.15, -0.194 + j * 0.012, 0.018)
    }
    cast(
      k,
      gold,
      [
        [0, 0.293, -0.218],
        [0, 0.038, -0.349, 0.032],
        [0, -0.178, -0.304, 0.025],
        [0, -0.361, -0.232, 0.013],
        [0, -0.828, -0.2],
      ],
      5,
      2,
    )
    for (const h of [-0.695, -0.793])
      plate(
        k,
        bronze,
        [
          [h, 0.18, 0.194],
          [h - 0.021, 0.186, 0.21],
          [h - 0.045, 0.167, 0.194],
        ],
        14,
      )
    // Laminated sabatons, rounded steel toes and leather soles.
    plate(
      foot,
      shadow,
      [
        [0, 0.19, 0.358, 0, -0.115],
        [0.049, 0.211, 0.389, 0, -0.112],
        [0.112, 0.206, 0.388, 0, -0.113],
        [0.182, 0.179, 0.31, 0, -0.036],
        [0.288, 0.158, 0.201],
      ],
      18,
    )
    plate(
      foot,
      bronze,
      [
        [0.046, 0.211, 0.392, 0, -0.114],
        [0.083, 0.212, 0.39, 0, -0.116],
      ],
      16,
    )
    for (let i = 0; i < 4; i++) {
      const z = -0.095 - i * 0.076,
        h = 0.276 - i * 0.034
      plate(
        foot,
        i === 3 ? bronze : iron,
        [
          [h, 0.13, 0.136, 0, z + 0.061],
          [h - 0.021, 0.189, 0.161, 0, z + 0.021],
          [h - 0.074, 0.208, 0.174, 0, z, -0.018],
        ],
        14,
      )
    }

    // Overlapping shoulder lames and a domed, chased shoulder cap.
    const shoulder = part(body, 0.787 * s, 1.322, 0)
    pauldrons.push(shoulder)
    for (let i = 0; i < 3; i++) {
      const h = -0.314 + 0.141 * i,
        r = 0.317 + 0.055 * i,
        x = (0.153 - 0.03 * i) * s
      plate(
        shoulder,
        i === 2 ? iron : 0x303943,
        [
          [h + 0.226, r - 0.103, r - 0.041, x, 0, -0.035, 0.095 * s],
          [h + 0.11, r - 0.016, r + 0.048, x, 0, -0.062, 0.063 * s],
          [h, r + 0.021, r + 0.067, x, 0, -0.117, 0.029 * s],
        ],
        16,
        i === 1,
      )
      plate(
        shoulder,
        i === 2 ? gold : bronze,
        [
          [h + 0.029, r + 0.019, r + 0.069, x, 0, -0.113, 0.029 * s],
          [h, r + 0.034, r + 0.074, x, 0, -0.12, 0.029 * s],
        ],
        16,
      )
    }
    plate(
      shoulder,
      iron,
      [
        [0.049, 0.532, 0.557, s * 0.071, 0, -0.173, 0.081 * s],
        [0.171, 0.501, 0.529, s * 0.069, 0, -0.153, 0.112 * s],
        [0.284, 0.433, 0.457, s * 0.077, 0, -0.105, 0.116 * s],
        [0.389, 0.322, 0.34, s * 0.098],
        [0.442, 0.163, 0.19, s * 0.112],
        [0.46, 0, 0, s * 0.106],
      ],
      22,
      true,
    )
    plate(
      shoulder,
      gold,
      [
        [0.018, 0.524, 0.546, s * 0.071, 0, -0.171, 0.082 * s],
        [0.053, 0.553, 0.575, s * 0.071, 0, -0.17, 0.083 * s],
        [0.094, 0.523, 0.554, s * 0.071, 0, -0.163, 0.087 * s],
      ],
      24,
    )
    for (let i = 0; i < 3; i++) {
      const z = (i - 1) * 0.248,
        x = s * (i === 1 ? 0.21 : 0.139),
        h = i === 1 ? 0.761 : 0.578
      cast(
        shoulder,
        i === 1 ? bronze : 0x474033,
        [
          [x, 0.208, z, 0.126],
          [s * 0.358, 0.368, z * 1.25, 0.118],
          [s * 0.614, h * 0.697, z * 1.53, 0.059],
          [s * (i === 1 ? 0.769 : 0.682), h, z * 1.82],
        ],
        10,
        4,
        0.73,
        0.058,
      )
      cast(
        shoulder,
        gold,
        [
          [x, 0.207, z - 0.087, 0.032],
          [s * 0.329, 0.401, z * 1.25 - 0.087, 0.033],
          [s * 0.626, h * 0.714, z * 1.53 - 0.036, 0.019],
          [s * (i === 1 ? 0.769 : 0.682), h, z * 1.82],
        ],
        5,
        3,
      )
    }
    disc(shoulder, bronze, s * 0.074, 0.037, -0.526, 0.127, 0.027, 18, 1.23)
    disc(shoulder, gold, s * 0.074, 0.037, -0.551, 0.099, 0.012, 16, 1.23)
    oval(shoulder, 0x183e45, s * 0.074, 0.035, -0.551, 0.078, 0.112, 0.043)
    for (let i = 0; i < 5; i++) {
      const q = (i - 2) * 0.082
      cast(
        shoulder,
        i === 2 ? gold : bronze,
        [
          [s * (0.077 + q * 0.51), 0.145, -0.535, 0.018],
          [s * (0.077 + q), 0.229, -0.469 + q * q * 0.83, 0.022],
          [s * (0.105 + q * 1.46), 0.322, -0.381 + q * q * 2.08, 0.016],
          [s * (0.125 + q * 1.66), 0.441 - q * q * 1.58, -0.145],
        ],
        5,
        3,
      )
      stud(shoulder, gold, s * (0.21 + q), -0.114 + q * 0.12, -0.482 + 0.134 * q, 0.016)
    }
    cast(
      shoulder,
      gold,
      [
        [-s * 0.224, 0.317, -0.258],
        [s * 0.012, 0.397, -0.281, 0.015],
        [s * 0.162, 0.429, -0.262, 0.023],
        [s * 0.378, 0.421, -0.102],
      ],
      6,
      3,
    )
    for (let i = 0; i < 3; i++)
      leaf(shoulder, s, 0.194, 0.012 + i * 0.036, -0.528 + i * 0.012, 0.158 + i * 0.041, 0.154 + i * 0.03)
    const bicep = part(root),
      arm = part(root),
      glove = part(root)
    arms.push({ s, bicep, arm, glove })
    plate(
      bicep,
      shadow,
      [
        [0, 0.266, 0.258],
        [-0.299, 0.259, 0.266],
        [-0.479, 0.251, 0.244],
        [-0.669, 0.191, 0.207],
        [-0.896, 0.166, 0.196],
      ],
      16,
    )
    for (let i = 0; i < 3; i++) {
      const h = -0.31 - i * 0.111,
        r = 0.266 - i * 0.021
      plate(
        bicep,
        i === 2 ? bronze : iron,
        [
          [h, r, r],
          [h - 0.106, r + 0.011, r + 0.011],
          [h - 0.124, r - 0.009, r - 0.006],
        ],
        14,
      )
    }
    oval(arm, shadow, 0, 0.019, 0, 0.23, 0.225, 0.249, 12)
    cast(
      arm,
      bronze,
      [
        [s * 0.071, -0.114, 0.123, 0.167],
        [s * 0.223, 0.06, 0.177, 0.133],
        [s * 0.341, 0.141, 0.198, 0.059],
        [s * 0.413, 0.291, 0.241],
      ],
      9,
      3,
      0.78,
    )
    plate(
      arm,
      iron,
      [
        [0.028, 0.154, 0.176],
        [-0.112, 0.246, 0.257],
        [-0.231, 0.253, 0.259],
        [-0.406, 0.201, 0.217],
        [-0.626, 0.154, 0.167],
        [-0.761, 0.129, 0.145],
        [-0.825, 0.146, 0.155],
      ],
      16,
      true,
    )
    for (let j = 0; j < 4; j++) stud(arm, gold, 0, -0.158 - j * 0.167, -0.269 + 0.033 * j, 0.021)
    for (let i = 0; i < 4; i++) {
      const h = -0.181 - i * 0.181,
        r = 0.272 - i * 0.036
      plate(
        arm,
        i === 0 || i === 3 ? gold : bronze,
        [
          [h, r - 0.014, r - 0.015, 0, 0, 0.089],
          [h - 0.024, r + 0.006, r + 0.012, 0, 0, 0.091],
          [h - 0.046, r, r + 0.003, 0, 0, 0.081],
        ],
        16,
      )
    }
    for (const e of [-1, 1])
      cast(
        arm,
        gold,
        [
          [0, 0.019, -0.233],
          [e * 0.139, -0.185, -0.234, 0.022],
          [e * 0.104, -0.429, -0.193, 0.015],
          [0, -0.742, -0.182],
        ],
        6,
        2,
      )
    oval(glove, shadow, 0, 0.013, 0.007, 0.17, 0.207, 0.147, 12)
    const knuckles = s < 0 ? (fingers = part(glove, 0, -0.078, -0.031)) : glove
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.081,
        l = [0.216, 0.257, 0.229, 0.177][i]
      // Open left claw, closed right fist clasped around the vertical hilt.
      const points =
        s < 0
          ? [
              [x, 0.031, -0.061, 0.049],
              [x * 1.17, -0.051, -0.092, 0.047],
              [x * 1.26, -l * 0.72, -0.083, 0.038],
              [x * 1.24, -l, -0.025, 0.031],
              [x * 1.12, -l - 0.03, 0.053],
            ]
          : [
              [0.122, x, 0.035, 0.053],
              [0.139, x, -0.084, 0.054],
              [0.069, x, -0.133, 0.048],
              [-0.053, x, -0.116, 0.038],
              [-0.111, x, -0.031, 0.023],
            ]
      cast(knuckles, iron, points, 7, 2)
      for (const j of [1, 2]) {
        const [a, b, c] = points[j]
        stud(knuckles, j === 1 ? bronze : silver, a, b, c, j === 1 ? 0.054 : 0.046)
      }
    }
    cast(
      glove,
      bronze,
      s < 0
        ? [
            [0.111, 0.031, 0.046, 0.073],
            [0.211, -0.053, -0.034, 0.061],
            [0.247, -0.143, -0.106, 0.042],
            [0.204, -0.205, -0.131],
          ]
        : [
            [-0.067, 0.132, 0.061, 0.073],
            [-0.149, 0.089, -0.014, 0.06],
            [-0.113, 0.073, -0.106, 0.054],
            [-0.043, 0.006, -0.143],
          ],
      7,
      2,
    )
  }
  const palmGlow = halo(arms[0].glove, 0, -0.218, -0.19, 0.66)

  // Broad hollow-ground blade with an incandescent fuller.
  const blade = part(root)
  const base = part(blade, 0, 0.451, 0)
  const tip = part(blade, 0, 3.55, 0)
  plate(
    blade,
    shadow,
    [
      [-0.717, 0.059, 0.059],
      [0.381, 0.069, 0.069],
    ],
    8,
  )
  for (let i = 0; i < 8; i++) {
    const h = -0.68 + i * 0.139
    plate(
      blade,
      bronze,
      [
        [h, 0.078, 0.078],
        [h + 0.035, 0.079, 0.079],
      ],
      8,
    )
  }
  oval(blade, gold, 0, -0.721, 0, 0.109, 0.183, 0.109)
  oval(blade, bronze, 0, 0.312, 0, 0.213, 0.261, 0.138, 12, 5)
  for (const s of [-1, 1]) {
    cast(
      blade,
      gold,
      [
        [s * 0.072, 0.263, 0, 0.133],
        [s * 0.361, 0.346, 0, 0.09],
        [s * 0.589, 0.531, 0, 0.071],
        [s * 0.816, 0.618, 0],
      ],
      10,
      4,
      0.83,
      0.038,
    )
    cast(blade, bronze, [
      [s * 0.16, 0.317, 0, 0.072],
      [s * 0.346, 0.157, 0, 0.04],
      [s * 0.438, 0.048, 0],
    ])
    disc(blade, gold, 0, 0.318, s * 0.131, 0.111, 0.023, 18, 1.2)
    stud(blade, hot, 0, 0.316, s * 0.144, 0.061, 0.097)
    cast(
      blade,
      gold,
      [
        [s * 0.082, 0.498, 0, 0.083],
        [s * 0.323, 0.563, 0, 0.036],
        [s * 0.418, 0.546, 0, 0.018],
        [s * 0.608, 0.41, 0],
      ],
      6,
      4,
      0.7,
    )
    for (const face of [-1, 1]) {
      cast(
        blade,
        bronze,
        [
          [0, 0.432, face * 0.106, 0.043],
          [s * 0.112, 0.623, face * 0.093, 0.032],
          [s * 0.256, 0.785, face * 0.062, 0.036],
          [s * 0.126, 0.887, face * 0.08, 0.025],
          [s * 0.06, 1.409, face * 0.089],
        ],
        5,
        3,
      )
    }
  }
  const profile = [
    [0.37, 0.156],
    [0.634, 0.209],
    [0.791, 0.334],
    [0.875, 0.23],
    [1.18, 0.213],
    [2.46, 0.206],
    [2.98, 0.254],
    [3.16, 0.186],
    [3.55, 0.001],
  ]
  for (const side of [-1, 1]) {
    for (const face of [-1, 1]) {
      let last
      for (const [y, r] of profile) {
        const thickness = min(r * 0.77, 0.082) * face
        const row = [
          [0, 0.9],
          [0.132, 0.9],
          [0.22, 1.1],
          [0.696, 0.8],
          [0.944, 0.168],
          [1, 0],
        ].map(([x, z]) => V(x * r * side, y, z * thickness))
        const colors = [fire, bronze, iron, silver, hot]
        if (last) colors.forEach((color, i) => patch(blade, color, last[i], row[i], row[i + 1], last[i + 1]))
        last = row
      }
      for (let i = 0; i < 8; i++) {
        const h = 0.844 + i * 0.281
        cast(
          blade,
          i % 3 === 0 ? hot : ash,
          [
            [0, h, face * 0.081, 0.011],
            [0.091 * side, h + 0.113, face * 0.083, 0.017],
            [0.144 * side, h + 0.098, face * 0.075],
          ],
          4,
        )
      }
    }
  }
  const bladeGlow = halo(blade, 0, 1.88, -0.107, 1.6)

  for (const [node, group] of batches) {
    for (const [mat, { p, co, uv, idx }] of group) {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(co, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      geometry.setIndex(idx)
      geometry.computeVertexNormals()
      const shell = new THREE.Mesh(geometry, node === blade && mat === furnace ? fuller : mat)
      shell.castShadow = shell.receiveShadow = mat !== furnace
      node.add(shell)
    }
  }
  batches.clear()

  // The same brocade is cut into the mantle and the much narrower tabard.
  // Damaged warp threads expose the irregular outline of the lower hem.
  const brocade = surface(384, (u, t) => {
    const x = u - 0.5,
      y = (t - 0.396) * 0.864
    const r = Math.hypot(x, y),
      a = Math.atan2(x, y)
    const edge = min(u, 1 - u)
    const wear = random() * 0.23 + 0.054 * sin(37 * u + 9 * t) + 0.09 * sin(61 * t - 16 * x)
    const weave = 1 - wear + 0.064 * sin(550 * u) * sin(466 * t)
    const diamond = Math.abs(Math.abs(edge - 0.052) - 0.017 * Math.abs(sin(11 * PI * t))) < 0.004
    const band = Math.abs(edge - 0.025) < 0.006 || Math.abs(edge - 0.079) < 0.003 || diamond
    const solar =
      Math.abs(r - 0.116) < 0.007 ||
      Math.abs(r - 0.092) < 0.003 ||
      (r > 0.118 && r < 0.124 + 0.084 * max(0, cos(a * 16 + r * 7)) ** 5) ||
      Math.abs(Math.abs(x) + 0.155 * Math.abs(y) - 0.042) < 0.004
    const ornament = (band || solar || Math.abs(t - 0.764 - Math.abs(x) * 0.095) < 0.006) && wear < 0.321
    const tear =
      0.941 +
      0.043 * sin(35 * u) +
      0.036 * sin(101 * u) +
      0.047 * sin(73 * u) -
      0.235 * max(0, cos(94 * u + sin(53 * u) + 1.7 * t)) ** 11 -
      0.063 * random()
    const hole = t > tear || (t > 0.56 && sin(173 * u + 5 * t) > 0.87 && cos(t * 52 + 39 * u) > 0.94)
    const tint = ornament ? [197, 157, 98] : [39, 76, 80]
    return [tint[0] * weave, tint[1] * weave, tint[2] * weave, hole ? 0 : 255]
  })
  brocade.colorSpace = THREE.SRGBColorSpace
  brocade.wrapS = brocade.wrapT = THREE.ClampToEdgeWrapping
  const fabric = new THREE.MeshStandardMaterial({
    map: brocade,
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.86,
    alphaTest: 0.48,
  })
  const mantle = new THREE.BufferGeometry()
  const cols = 64,
    rows = 26,
    pleats = 12,
    length = 15
  const palette = [],
    coords = [],
    triangles = []
  function panel(width, height, scale) {
    const offset = coords.length / 2
    for (let j = 0; j <= height; j++) {
      const t = j / height
      for (let i = 0; i <= width; i++) {
        const u = i / width
        const shade = (0.99 - 0.31 * t) * (0.83 + 0.15 * cos(u * 14 * PI)) * (0.94 + 0.08 * random())
        palette.push(shade, shade, shade)
        coords.push(u, scale * t)
        if (i && j) {
          const n = offset + j * (width + 1) + i
          triangles.push(n, n - 1, n - width - 2, n - width - 2, n - width - 1, n)
        }
      }
    }
    return offset
  }
  panel(cols, rows, 1)
  const skirtStart = panel(pleats, length, 0.84)
  const pos = new THREE.BufferAttribute(new Float32Array(palette.length), 3)
  mantle.setAttribute('position', pos.setUsage(THREE.DynamicDrawUsage))
  mantle.setAttribute('color', new THREE.Float32BufferAttribute(palette, 3))
  mantle.setAttribute('uv', new THREE.Float32BufferAttribute(coords, 2))
  mantle.setIndex(triangles)
  mantle.boundingSphere = new THREE.Sphere(V(0, 2, 0), 6)
  const cloak = new THREE.Mesh(mantle, fabric)
  cloak.castShadow = cloak.receiveShadow = true
  root.add(cloak)

  // A damped spine carries shoulder position, turn and acceleration down the
  // fabric. The hem still trails the last swing after the torso has stopped.
  const spine = Array.from({ length: rows + 1 }, () => ({ center: V(), across: V(), breeze: 0 }))
  let clothTime = -1,
    lastYaw = 0,
    drift = 0
  function flutter(time, motion) {
    const reset = clothTime < 0 || time < clothTime
    const dt = max(0, min(0.1, time - clothTime))
    const change = root.rotation.y - lastYaw
    const turn = Math.atan2(sin(change), cos(change))
    drift = reset
      ? 0
      : THREE.MathUtils.damp(drift, THREE.MathUtils.clamp(turn / max(dt, 0.001), -4, 4), 6, dt)
    clothTime = time
    lastYaw = root.rotation.y
    const shoulder = spine[0]
    shoulder.center.set(0, 1.445, 0.445).applyQuaternion(body.quaternion).add(body.position)
    shoulder.across.set(1.09, 0, 0).applyQuaternion(body.quaternion)
    shoulder.breeze = motion
    const follow = reset ? 1 : 1 - Math.exp(-46 * dt)
    for (let j = 0; j <= rows; j++) {
      const row = spine[j],
        t = j / rows
      if (j) {
        row.center.lerp(spine[j - 1].center, follow)
        row.across.lerp(spine[j - 1].across, follow)
        row.breeze = mix(row.breeze, spine[j - 1].breeze, follow)
      }
      const sway = -0.622 - 0.278 * sin(1.71 * time - 4 * t) - 0.187 * drift
      const spread = 1.178 * sin(1.612 * t)
      const lift = row.breeze * t
      for (let i = 0; i <= cols; i++) {
        const u = (2 * i) / cols - 1
        const billow = sin(6.43 * t + 3.92 * u - 3.38 * time)
        const fold = sin(21.99 * u + 2.72 * t + 0.43 * billow) + 0.31 * cos(42 * u - 6 * t)
        const x =
          row.center.x * (1 - t * 0.72) +
          u * (row.across.x + spread) +
          t * (sway + 0.224 * billow) -
          0.328 * lift
        const y =
          row.center.y +
          row.across.y * u * (1 - t) -
          t * (3.371 - 0.115 * u * u) +
          t * (0.133 * billow + 0.134 * fold) +
          0.523 * lift
        const z =
          row.center.z +
          row.across.z * u -
          0.171 * u * u +
          t * (1.122 + 0.322 * billow) +
          (0.092 + 0.132 * t) * fold +
          lift
        pos.setXYZ(j * (cols + 1) + i, x, max(0.049, y), max(z, 0.524 * t))
      }
    }
    const knee = min(legs[0].k.position.z, legs[1].k.position.z)
    for (let j = 0; j <= length; j++) {
      const t = j / length
      const angle = body.rotation.y * 0.58 * (1 - t * t)
      const stride = min(0.64, Math.abs(legs[0].k.position.z - legs[1].k.position.z))
      for (let i = 0; i <= pleats; i++) {
        const u = (2 * i) / pleats - 1
        const fold = sin(8 * u + 1.75 * t + 0.63 * sin(2.37 * time - 4 * t))
        pos.setXYZ(
          skirtStart + j * (pleats + 1) + i,
          body.position.x -
            0.371 * sin(angle) +
            u * (0.198 + 0.045 * t) +
            (0.075 * sin(time * 3.18 - t * 3) - 0.035 * drift) * t,
          max(
            0.066,
            body.position.y + 0.105 - t * (1.251 - 0.212 * u * u - 0.213 * stride) + 0.041 * t * fold,
          ),
          mix(body.position.z - 0.413, min(body.position.z - 0.656, knee - 0.352), sin(t * 1.56)) -
            0.192 * u * sin(angle) +
            0.036 * fold,
        )
      }
    }
    pos.needsUpdate = true
    mantle.computeVertexNormals()
  }

  // Analytic two-bone IK keeps both feet planted during the wind-up, and the
  // weapon hand follows the actual attack arc rather than swinging at the elbow.
  const direction = V(),
    joint = V(),
    tangent = V()
  function limb(upper, lower, start, end, pole, lengthA, lengthB, softness = 0) {
    direction.subVectors(end, start)
    // Ease into elbow extension so that the joint never snaps straight.
    const span = lengthA + lengthB - 0.002
    const distance = max(0.16, direction.length())
    const reach =
      softness && distance > span - softness
        ? span - softness * Math.exp((span - softness - distance) / softness)
        : min(distance, span)
    direction.normalize()
    end.copy(start).addScaledVector(direction, reach)
    const a = (lengthA ** 2 - lengthB ** 2 + reach ** 2) / (2 * reach)
    tangent.copy(pole).addScaledVector(direction, -direction.dot(pole)).normalize()
    joint
      .copy(start)
      .addScaledVector(direction, a)
      .addScaledVector(tangent, Math.sqrt(max(0, lengthA ** 2 - a ** 2)))
    upper.position.copy(start)
    lower.position.copy(joint)
    upper.quaternion.setFromUnitVectors(down, tangent.subVectors(joint, start).normalize())
    lower.quaternion.setFromUnitVectors(down, tangent.subVectors(end, joint).normalize())
  }
  const left = V(),
    right = V(),
    target = V(),
    start = V(),
    pole = V(),
    goal = V()
  // Sample interrupted poses before changing clips. Blend the end effectors,
  // not the solved bones, to preserve arm lengths and the grip on the sword.
  const previous = {
    position: V(),
    torso: new THREE.Quaternion(),
    head: new THREE.Quaternion(),
    left: V(),
    right: V(),
    blade: V(),
    feet: legs.map(() => ({ position: V(), pitch: 0 })),
  }
  const aimLeft = V(),
    aimRight = V(),
    bladeAngles = V()
  let walk = 0,
    cycle = 0.5,
    wind = 0
  let lastAction = '',
    lastProgress = 0,
    lastTime = 0
  let transition = 0,
    interruptedAt = -1,
    parriedAt = -10
  let lastFlash = 0,
    impactAt = -1,
    side = -1
  const guardPoint = V(),
    guardGrip = V(),
    wrist = V()
  let bind = 0,
    releasing = false
  let lateral = 0,
    forward = 1,
    turning = 0,
    lastFacing = 0
  let previousX = 0,
    previousZ = 0,
    linked = false
  const melee = (action) =>
    action === 'sweep' || action === 'backhand' || action === 'slam' || action === 'thrust'
  function update(time, dt, state = {}, guardTarget = null) {
    const { action = 'idle', progress: p = 0, enraged, flash = 0 } = state
    const facing = state.yaw ?? root.rotation.y
    if (!lastAction || time < lastTime || (action === 'awaken' && lastAction !== action)) {
      walk = wind = transition = bind = 0
      releasing = linked = false
      lateral = turning = 0
      forward = 1
      lastFacing = facing
      previousX = state.x
      previousZ = state.z
      cycle = 0.5
      lastAction = ''
      parriedAt = -10
      lastFlash = 0
      impactAt = clothTime = -1
      side = -1
    }
    const parry = state.parryAt > parriedAt && time - state.parryAt < 0.21
    const committed = melee(action)
    if (lastAction && (lastAction !== action || parry || (committed && p < lastProgress - 0.5))) {
      const feinted = lastAction === 'feint'
      const attack = melee(lastAction)
      linked = (attack || feinted) && (committed || action === 'feint' || action === 'nova')
      const cutShort =
        (feinted || (attack && lastProgress < 0.94)) && (action === 'idle' || action === 'walk')
      if (linked || parry || cutShort || action === 'stagger' || action === 'death') {
        previous.position.copy(body.position)
        previous.torso.copy(body.quaternion)
        previous.head.copy(mask.quaternion)
        previous.left.copy(aimLeft)
        previous.right.copy(aimRight)
        previous.blade.copy(bladeAngles)
        legs.forEach(({ foot }, i) => {
          previous.feet[i].position.copy(foot.position)
          previous.feet[i].pitch = foot.rotation.x
        })
        interruptedAt = time
        if (parry) parriedAt = state.parryAt
        transition = linked ? (feinted ? 0.32 : 0.36) : action === 'death' ? 0.42 : parry ? 0.256 : 0.31
      }
    }
    const blend = transition ? 1 - ease(0, transition, time - interruptedAt) : 0
    if (!blend) transition = 0
    // Advance from distance travelled. Hit-stop freezes the stride too.
    const elapsed = max(0, min(dt, time - lastTime))
    lastTime = time
    lastProgress = p
    lastAction = action
    if (flash > lastFlash + 0.16) {
      side *= -1
      impactAt = time
    }
    lastFlash = flash
    // A short impulse reaches the head after the chest. During a committed
    // attack the weapon arm holds its line until contact has passed.
    const sinceHit = time - impactAt
    const sinceParry = time - parriedAt
    const deflect =
      action !== 'death' && sinceParry >= 0 && sinceParry < 0.74
        ? ease(0, 0.16, sinceParry) * (1 - ease(0.22, 0.74, sinceParry))
        : 0
    const kick =
      sinceParry >= 0 && sinceParry < 0.22 && action !== 'death'
        ? sin((PI * sinceParry) / 0.22) * Math.exp(-4 * sinceParry)
        : 0
    const recoil = (t) => (t > 0 && t < 0.58 ? 1.73 * Math.exp(-8.7 * t) * sin(21 * t) : 0)
    const weight = action === 'death' ? 0 : committed ? 1 - ease(0.31, 0.51, p) + ease(0.65, 0.84, p) : 1
    const flinch = recoil(sinceHit) * weight * (sinceParry < 0.25 ? 0.4 : 1)
    // The boss stays facing the knight, so resolve the actual world velocity
    // in his own frame. Side steps are shorter and wider than forward strides.
    const c = cos(facing),
      s = sin(facing)
    const pace = state.speed ?? (action === 'walk' ? (enraged ? 1 : 0.8) : 0)
    const vx = state.vx ?? -s * 3.95 * pace,
      vz = state.vz ?? -c * 3.95 * pace
    const velocity = Math.hypot(vx, vz)
    const speed = action === 'death' ? 0 : (state.speed ?? velocity / 3.95)
    const da = Math.atan2(sin(facing - lastFacing), cos(facing - lastFacing))
    const dx = state.x != null && previousX != null ? state.x - previousX : vx * elapsed
    const dz = state.z != null && previousZ != null ? state.z - previousZ : vz * elapsed
    const shiftX = c * dx - s * dz,
      shiftZ = s * dx + c * dz
    previousX = state.x
    previousZ = state.z
    lastFacing = facing
    if (velocity > 0.065) {
      const rate = walk < 0.02 ? 1000 : 17
      lateral = THREE.MathUtils.damp(lateral, (vx * c - vz * s) / velocity, rate, elapsed)
      forward = THREE.MathUtils.damp(forward, (-vx * s - vz * c) / velocity, rate, elapsed)
    }
    turning = THREE.MathUtils.damp(
      turning,
      THREE.MathUtils.clamp(da / max(elapsed, 0.001), -2, 2),
      12,
      elapsed,
    )
    const sidestep = Math.abs(lateral)
    const stride = 2.84 - (1.19 + 0.108 * Math.abs(turning)) * sidestep - 0.391 * max(0, -forward)
    walk = THREE.MathUtils.damp(walk, min(1, speed / 0.68), speed > 0 ? 15 : 11, elapsed)
    if (walk < 0.004 && speed === 0) cycle = 0.5
    else cycle = (cycle + (elapsed * 3.95 * speed) / (stride * max(0.291, walk))) % 1
    const phase = cycle * 2 * PI
    const step = -cos(phase - 0.18) * walk * forward
    const transfer = sin(phase - 0.12) * walk
    const slide = lateral * walk
    const breath = sin(time * 2.1)
    const rise = 0.031 * breath * (1 - 0.65 * walk) - walk * (0.09 + 0.067 * cos(2 * phase - 0.36))
    let yaw = -0.131 + step * 0.178,
      lean = -0.074 + 0.015 * breath - 0.086 * walk * forward,
      tilt = -0.043 * transfer - 0.094 * slide + 0.019 * turning * walk
    let y = 1.861 + rise,
      x = 0.101 * transfer + 0.06 * slide,
      z = 0,
      head = 0,
      kneel = 0,
      lunge = 0,
      hover = 0
    let angle = 1.162 + 0.037 * breath,
      elevation = -0.404 + 0.023 * step,
      roll = 0.196
    let charge = 0,
      nova = 0,
      fade = 1
    yaw -= 0.171 * slide + 0.043 * turning * walk
    left.set(
      -1.28 + x - 0.114 * slide,
      1.81 + rise - 0.062 * transfer,
      -0.594 + 0.64 * step - 0.25 * sidestep * walk,
    )
    right.set(
      1.326 + x - 0.133 * slide,
      1.761 + rise + 0.041 * transfer,
      -0.356 - 0.446 * step - 0.24 * slide,
    )
    elevation += 0.025 * transfer + 0.019 * sin(time * 2.1 - 0.7)
    angle -= 0.096 * cos(phase - 0.62) * walk + 0.145 * slide
    if (action === 'sweep') {
      // Load the rear foot, coil through the waist, then release the sword
      // last. At the cut both the hilt and the point cross the target lane.
      const load = ease(0.036, 0.384, p)
      const unwind = ease(0.704, 1, p)
      const ready = load * (1 - unwind)
      const brace = ease(0, 0.321, p) * (1 - ease(0.658, 0.969, p))
      const swing = ease(0.43, 0.73, p)
      const arc = mix(2.307, -2.079, swing) + 0.891 * ease(0.684, 1, swing)
      const cut = sin(swing * PI)
      const recover = sin(PI * unwind)
      const turn = ease(0.386, 0.697, p)
      const radius = 1.461 - 0.181 * cut + 0.227 * (1 - ease(0.36, 0.55, p))
      const follow = ease(0.582, 0.709, p) * (1 - ease(0.721, 0.865, p))
      yaw = mix(yaw, mix(-1.105, 1.29, turn), brace) + 0.245 * follow
      tilt -= (0.166 - 0.114 * turn) * brace
      x += (0.146 - 0.331 * turn) * brace
      lean -= (0.127 * cut + 0.067 * turn) * brace
      y -= (0.123 + 0.077 * cut + 0.061 * (1 - turn)) * brace
      lunge = 0.44
      right.lerp(goal.set(sin(arc) * radius, 2.506 - 0.811 * cut - 0.42 * swing, -cos(arc) * radius), ready)
      // Keep the pommel clear of the ribs on the backswing. Lift the point
      // over the combat lane on the return to read as a recovery.
      right.x += 0.329 * sin(PI * load)
      right.z -= 0.983 * recover
      right.y += 0.471 * recover
      left.lerp(goal.set(-1.34 + 0.611 * turn, 2.21 + 0.177 * cut, -1.04 + 2.41 * turn), brace)
      angle = mix(angle, mix(2.357, -2.439, swing) - 0.192 * ease(0.612, 0.705, p), ready)
      elevation = mix(elevation, 0.178 - 0.354 * cut, ready) + 1.147 * recover
      roll += (1.1 + 0.252 * swing) * ready
      charge = ready
    } else if (action === 'backhand') {
      // Carry the blade across the chest once, then cut outwards from the
      // left hip. A chained return starts on the side where the first cut ended.
      const loaded = linked && previous.right.x < -0.32
      const load = loaded ? 1 : ease(0.012, 0.346, p)
      const ready = load * (1 - ease(0.706, 1, p))
      const brace = (loaded ? 1 : ease(0, 0.309, p)) * (1 - ease(0.684, 0.967, p))
      const windup = sin(PI * load)
      const turn = ease(0.429, 0.708, p)
      // Constant angular speed in the hit zone. The ends of the arc ease
      // into and out of the cut instead of slowing down at the side crossings.
      const a = (p - attacks.backhand.contact) / -attacks.backhand.slope
      const edge = Math.abs(a)
      const brake = min(1, max(0, edge - 1.44) / 1.42)
      const path = Math.sign(a) * (min(edge, 1.44) + 1.42 * brake * (1 - brake * 0.5))
      const outward = ease(0.162, 0.821, path)
      const grip =
        path + 0.122 + 0.923 * ease(1.067, 2.15, -path) + 0.379 * outward - 0.138 * ease(1.331, 2.15, path)
      const radius =
        1.145 + 0.26 * outward + 0.213 * ease(1.39, 2.03, path) + 0.469 * ease(0.565, 1.821, -path)
      const cut = 1 - ease(0, 1.612, edge)
      const coil = ease(0.145, 0.39, p) * (1 - ease(0.39, 0.482, p))
      yaw = mix(yaw, mix(1.49, -0.972, turn), brace)
      lean -= (0.045 + 0.142 * cut) * brace
      tilt += (0.091 - 0.218 * turn) * brace
      x += (-0.148 + 0.28 * turn) * brace
      y -= (0.144 + 0.092 * (1 - turn)) * brace + 0.055 * coil
      head -= 0.088 * windup
      lunge = 0.527
      goal.set(sin(grip) * radius, 1.831 + 0.461 * turn - 0.536 * cut - 0.12 * coil, -cos(grip) * radius)
      right.lerp(goal, ready)
      right.z -= 1.172 * windup
      right.y += 0.455 * windup
      const reach = attacks.backhand.reach
      goal.set(sin(path) * reach - goal.x, 1.115 + 0.239 * path - goal.y, -cos(path) * reach - goal.z)
      angle = mix(angle, Math.atan2(goal.x, -goal.z), ready)
      elevation = mix(elevation, Math.atan2(goal.y, Math.hypot(goal.x, goal.z)), ready) + 0.924 * windup
      left.lerp(goal.set(-0.742 - 0.651 * turn, 2.247 + 0.125 * cut, 1.335 - 2.58 * turn), brace)
      roll += 1.339 * ready
      charge = ready
    } else if (action === 'feint') {
      // Sell the beginning of an overhead blow, then arrest the arm before
      // release. Leave the sword raised for the next attack to blend from.
      const lift = ease(0.021, 0.671, p)
      const check = ease(0.618, 1, p)
      const shift = sin(PI * lift)
      lean += 0.234 * lift - 0.274 * check
      yaw -= 0.176 * lift + 0.267 * check
      head -= 0.167 * shift - 0.049 * check
      x -= 0.073 * shift
      y -= 0.131 * shift + 0.079 * check
      z += 0.117 * lift - 0.188 * check
      right.lerp(goal.set(1.176, 4.273, -0.363), lift)
      right.x += 0.218 * shift
      right.lerp(goal.set(1.378, 3.14, -0.719), check)
      left.lerp(goal.set(-1.32, 2.363, -1.189), lift)
      angle = mix(angle, 0.318 + 0.514 * check, lift)
      elevation = mix(elevation, 1.418 - 0.762 * check, lift)
      roll = mix(roll, 1.463 - 0.633 * check, lift)
      charge = 0.721 * lift - 0.474 * check
    } else if (action === 'slam' || action === 'thrust') {
      const slam = action === 'slam'
      const load = ease(0.026, 0.36, p)
      const ready = load * (1 - ease(slam ? 0.698 : 0.651, 1, p))
      const brace = ease(0, 0.312, p) * (1 - ease(0.667, 0.967, p))
      const drive = ease(0.347, 0.58, p)
      const travel = THREE.MathUtils.clamp((p - 0.391) / 0.189, 0, 1)
      const hit = slam ? travel * travel * (1.36 - 0.36 * travel) : ease(0.411, 0.58, p)
      const shock = sin(PI * ease(0.58, 0.729, p))
      const settle = sin(PI * ease(0.665, 0.984, p))
      const windup = sin(PI * load)
      lunge = slam ? 0.83 : 0.96
      x += 0.115 * sin(PI * drive) * brace - 0.08 * windup
      y -= (0.253 * drive + 0.08) * brace + 0.084 * shock + 0.064 * windup
      z = mix(0.16, slam ? -0.36 : -0.51, drive) * brace - 0.078 * shock
      lean = mix(lean, mix(slam ? 0.199 : -0.148, slam ? -0.527 : -0.351, drive), brace) - 0.074 * shock
      yaw = mix(yaw, mix(slam ? -0.24 : -1.13, slam ? 0.418 : 0.984, drive), brace)
      head -= 0.096 * windup + 0.058 * shock
      right.lerp(
        goal.set(
          mix(1.193, 0.353, hit),
          mix(slam ? 4.59 : 2.18, 1.5, hit) + (slam ? 0.063 : -0.077) * shock,
          mix(slam ? -0.34 : 0.68, slam ? -1.861 : -2.39, hit) - 0.36 * sin(hit * PI),
        ),
        ready,
      )
      right.x += 0.19 * windup + 0.291 * settle
      right.z -= (slam ? 0.019 : 0.138) * shock
      left.lerp(goal.set(-1.29, 2.415 - 0.45 * drive, -1.13 + 1.53 * drive), brace)
      left.z += 0.267 * shock
      angle = mix(angle, mix(slam ? 0.18 : -0.332, -0.103, hit), ready)
      const drop = slam ? hit ** 1.176 : hit
      elevation = mix(elevation, mix(slam ? 1.927 : -0.169, slam ? -0.436 : -0.129, drop), ready)
      elevation += (slam ? 0.054 : -0.032) * shock + 0.136 * settle
      roll = mix(roll, slam ? 1.57 : -0.654, ready) + 0.19 * settle
      charge = ready
    } else if (action === 'nova') {
      const raised = ease(0.064, 0.561, p) * (1 - ease(0.65, 1, p))
      const burst = ease(0.559, 0.66, p) * (1 - ease(0.66, 0.9, p))
      nova = ease(0, 0.66, p) * (1 - ease(0.66, 0.886, p))
      hover = 0.36 * (ease(0.235, 0.541, p) - ease(0.557, 0.66, p))
      y += hover - 0.265 * burst
      lean += 0.227 * raised - 0.374 * burst
      left.lerp(goal.set(-1.89 - 0.41 * burst, 4.32 + hover - 1.64 * burst, -0.63), raised)
      right.lerp(goal.set(1.992 + 0.34 * burst, 4.23 + hover - 1.65 * burst, -0.47), raised)
      elevation = mix(elevation, 1.187 - 0.92 * burst, raised)
      charge = raised
    } else if (action === 'stagger') {
      const recoil = ease(0, 0.098, p) * (1 - ease(0.139, 0.312, p))
      const slump = ease(0.149, 0.391, p) * (1 - ease(0.593, 1, p))
      const catchBreath = sin(PI * ease(0.349, 0.724, p))
      lean += 0.37 * recoil - 0.428 * slump + 0.048 * catchBreath
      head += 0.16 * recoil - 0.346 * slump + 0.108 * catchBreath
      x -= 0.17 * slump + 0.091 * recoil
      y -= 0.137 * recoil + 0.391 * slump - 0.036 * catchBreath
      yaw -= 0.39 * recoil + 0.127 * slump
      right.z += 0.93 * recoil - 0.65 * slump
      right.y += 0.379 * recoil - 0.553 * slump
      left.z += 0.83 * recoil - 0.83 * slump
      left.y -= 0.48 * slump
      elevation += 0.311 * recoil + 0.11 * slump
    } else if (deflect) {
      lean += 0.32 * deflect
      yaw -= 0.303 * deflect
      tilt += 0.119 * deflect
      y -= 0.121 * deflect
      left.z -= 0.34 * deflect
      right.y += 0.824 * deflect
      right.z += 0.311 * deflect
      elevation += 0.935 * deflect
      angle -= 0.33 * deflect
    } else if (action === 'death' || action === 'awaken') {
      const death = action === 'death'
      kneel = death ? ease(0.095, 0.557, p) : 1 - ease(0.127, 0.97, p)
      const fall = death ? ease(0.42, 0.912, p) : kneel * 0.51
      fade = death ? 1 - ease(0.194, 0.867, p) : 0.158 + 0.842 * ease(0.016, 0.438, p)
      y -= 0.909 * kneel
      z -= 0.218 * kneel
      lean -= 0.892 * fall
      head -= 0.287 * fall
      left.lerp(goal.set(-1.058, 0.396, -1.303), kneel)
      right.lerp(goal.set(1.179, 0.22, -1.22), kneel)
      elevation = mix(elevation, -0.019, kneel)
      angle = mix(angle, 1.171, kneel)
      roll = mix(roll, 1.57, kneel)
    }
    lean += 0.113 * flinch
    yaw += 0.116 * flinch * side
    tilt -= 0.049 * flinch * side
    head += 0.118 * recoil(sinceHit - 0.031) * weight
    left.z += 0.221 * flinch
    right.z += 0.125 * flinch
    elevation += 0.041 * flinch
    body.position.set(x + 0.029 * flinch * side, y - 0.029 * flinch, z + 0.043 * flinch)
    body.rotation.set(lean, yaw, tilt, 'YXZ')
    mask.rotation.set(head - lean * 0.57 - 0.094, -yaw * 0.69, -0.031 * breath)
    if (blend) {
      body.position.lerp(previous.position, blend)
      body.quaternion.slerp(previous.torso, blend)
      mask.quaternion.slerp(previous.head, blend)
      left.lerp(previous.left, blend)
      const crossing = ease(-0.689, 0.998, -previous.right.x) * ease(-0.31, 0.89, right.x)
      right.lerp(previous.right, blend)
      // An interrupted backhand ends on the far side of the waist. Carry
      // the hilt around the cuirass, never along a chord through the body.
      const arc = crossing * sin(PI * blend)
      right.z -= 1.366 * arc
      right.y += 0.228 * arc
    }
    // The wrist reacts immediately, the torso follows. Applying this after
    // cross-fading also preserves the initial deflection on a poise break.
    right.y += 0.276 * kick
    right.z += 0.236 * kick
    right.x += 0.176 * kick
    aimLeft.copy(left)
    aimRight.copy(right)
    // Meet the raised blade at the same angular crossing as the simulation.
    // Stay in actor space, keeping the original pose as the rebound destination.
    const sinceClash = time - max(state.blockAt ?? -10, state.parryAt ?? -10)
    let contact = 0
    if (guardTarget && sinceClash < 0.18) {
      contact = 1 - ease(0.012, 0.18, sinceClash)
    } else if (guardTarget && committed && !state.hit) {
      const swing = attacks[action]
      const bearing = Math.atan2(-guardTarget.x, -guardTarget.z)
      const crossing = swing.contact + swing.slope * THREE.MathUtils.clamp(bearing, -swing.arc, swing.arc)
      const until = (crossing - p) * (state.duration ?? swing.duration)
      const inArc = 1 - ease(swing.arc + 0.12, swing.arc + 0.34, Math.abs(bearing))
      contact = inArc * (1 - ease(0.013, 0.158, until)) * ease(-0.12, -0.01, until)
    }
    if (contact > 0) {
      guardPoint.lerp(guardTarget, bind ? 1 - Math.exp(-48 * elapsed) : 1)
      const radius = max(0.01, Math.hypot(guardPoint.x, guardPoint.z))
      const reach = THREE.MathUtils.clamp(radius - 0.61, 0.61, 1.75)
      // Meet the guard across the player, keeping the rest of Vael's long
      // blade clear of the knight's head as the edge glances away.
      const sideGrip = 0.94 + 0.3 * ease(1.6, 3.2, radius)
      guardGrip.set(
        (guardPoint.x * reach - guardPoint.z * sideGrip) / radius,
        THREE.MathUtils.clamp(guardPoint.y + 0.115, 1.485, 1.932),
        (guardPoint.z * reach + guardPoint.x * sideGrip) / radius,
      )
    }
    bind += THREE.MathUtils.clamp(contact - bind, -elapsed * 12, elapsed * 12)
    if (bind > 0) right.lerp(guardGrip, bind)
    for (let i = 0; i < legs.length; i++) {
      const { s, t, k, foot } = legs[i]
      // During stance the foot moves backward at exactly the speed of the root.
      // During swing it passes the support leg heel-first, rolling down onto the sole.
      const phase = (cycle + (s < 0 ? 0.5 : 0)) % 1
      const swing = max(0, (phase - 0.52) / 0.48)
      const swingArc = sin(PI * swing)
      const track = stride * (phase - 0.26 - ease(0, 1, swing))
      const strideOut = ease(0.296, s > 0 ? 0.55 : 0.58, p)
      // Plant the front foot before stepping the rear foot back into stance.
      const strideBack = s > 0 ? ease(0.793, 0.99, p) : ease(0.62, 0.793, p)
      const attackLift = lunge * ((s > 0 ? 0.251 : 0) * sin(PI * strideOut) + 0.142 * sin(PI * strideBack))
      const width =
        0.491 + walk * ((0.179 + 0.067 * Math.abs(turning)) * sidestep - 0.083 * Math.abs(forward))
      const strideX = s * width - track * slide
      const strideZ = mix(0.258 * s, track * forward + s * sidestep * 0.132, walk)
      const footZ = strideZ - s * lunge * (strideOut - strideBack) + 0.365 * kneel
      const toeRoll = (-0.314 * forward * sin(2 * PI * swing) - 0.097) * swingArc
      const pitch = mix(toeRoll * walk - hover * 0.55, previous.feet[i].pitch, blend)
      const lift = walk * 0.19 * swingArc ** 2 + attackLift + hover
      target.set(strideX, lift + max(0.256 * sin(pitch), -0.498 * sin(pitch)), footZ)
      let toeYaw = -(0.206 - 0.083 * walk) * s - 0.208 * slide
      if (walk > 0.05 && (action === 'idle' || action === 'walk' || p < 0.154)) {
        // Keep a planted foot still in world space while the body circles.
        // Release progressively after toe-off, before reaching across the other leg.
        const planted = ease(0.05, 0.279, walk) * (1 - ease(0.516, 0.772, phase))
        const x = cos(da) * foot.position.x - sin(da) * foot.position.z - shiftX
        const z = sin(da) * foot.position.x + cos(da) * foot.position.z - shiftZ
        target.x += planted * THREE.MathUtils.clamp(x - strideX, -0.31, 0.31)
        target.z += planted * THREE.MathUtils.clamp(z - footZ, -0.32, 0.32)
        target.x = s * max(0.205, s * target.x)
        toeYaw += planted * THREE.MathUtils.clamp(foot.rotation.y - da - toeYaw, -0.372, 0.372)
      }
      if (blend) target.lerp(previous.feet[i].position, blend)
      target.y += 0.208
      start.set(body.position.x + 0.364 * s, body.position.y, body.position.z)
      limb(t, k, start, target, pole.set(0.256 * s + 0.211 * slide, 0, -1), 0.885, 0.89)
      foot.position.copy(target)
      foot.position.y -= 0.208
      foot.rotation.set(pitch, toeYaw, 0, 'YXZ')
    }
    for (const [i, { s, bicep, arm, glove }] of arms.entries()) {
      const hand = s > 0 ? right : left
      const pauldron = pauldrons[i]
      start.copy(pauldron.position).applyQuaternion(body.quaternion).add(body.position)
      // Keep the elbow outside the breastplate as the torso winds through a cut.
      pole.set(0.971 * s, -0.584, 0.788).applyQuaternion(body.quaternion)
      limb(bicep, arm, start, hand, pole, 0.914, 0.866, 0.13)
      glove.position.copy(hand)
      glove.quaternion.copy(arm.quaternion)
      const lift = s * (0.049 * breath + 0.177 * (hand.y - 1.8)) - 0.08 * side * flinch
      pauldron.rotation.z = THREE.MathUtils.damp(pauldron.rotation.z, lift, 18, elapsed)
      pauldron.rotation.x = THREE.MathUtils.damp(
        pauldron.rotation.x,
        -0.126 * (hand.z - start.z),
        14,
        elapsed,
      )
    }
    blade.position.copy(right)
    if (blend) {
      // Guide the blade up and around the front of the body. The shortest
      // quaternion path can flip sides after a wide sweep or cross the floor.
      const turn = min(1, Math.abs(previous.blade.x - angle) / PI)
      const clearance = turn * sin(PI * blend) * max(0, 0.92 - 0.58 * Math.abs(previous.blade.y))
      angle = mix(angle, previous.blade.x, blend)
      elevation = mix(elevation, previous.blade.y, blend) + clearance
      elevation = max(elevation, -Math.asin(min(1, right.y / tip.position.y)))
      roll = mix(roll, previous.blade.z, blend)
    }
    angle += 0.267 * kick
    elevation += 0.497 * kick
    roll -= 0.437 * kick
    bladeAngles.set(angle, elevation, roll)
    if (bind > 0) {
      // Aim from the solved wrist at full contact. Ease back to the authored
      // strike even if the guard is dropped before the natural follow-through.
      direction
        .copy(guardGrip)
        .lerp(right, bind ** 3)
        .sub(guardPoint)
      const bearing = Math.atan2(-direction.x, direction.z)
      angle += THREE.MathUtils.clamp(bearing - angle, -1.82, 1.82) * bind
      elevation = mix(elevation, Math.atan2(-direction.y, Math.hypot(direction.x, direction.z)), bind)
    }
    // Carry the edge over the helmet before the wrist turns back out.
    if (sinceParry < 0.26 && action !== 'death') {
      const lift = ease(0.004, 0.079, sinceParry) * (1 - ease(0.111, 0.26, sinceParry))
      elevation = mix(elevation, max(elevation, 0.83), lift)
    }
    if (bind || releasing) {
      // A late guard may first appear during the fastest part of a swing.
      // Limit the wrist's angular velocity, including the first release frames.
      const distance = Math.hypot(angle - wrist.x, elevation - wrist.y)
      const step = 18.5 * elapsed
      releasing = distance > step
      if (releasing) {
        angle = mix(wrist.x, angle, step / distance)
        elevation = mix(wrist.y, elevation, step / distance)
      }
      elevation = max(elevation, -Math.asin(min(1, right.y / tip.position.y)))
    }
    wrist.set(angle, elevation, 0)
    direction.set(sin(angle) * cos(elevation), sin(elevation), -cos(angle) * cos(elevation))
    blade.quaternion.setFromUnitVectors(up, direction)
    blade.rotateY(roll)
    arms[1].glove.quaternion.copy(blade.quaternion)
    fingers.rotation.x = THREE.MathUtils.damp(
      fingers.rotation.x,
      -0.137 - 0.089 * breath - 0.386 * charge + 0.823 * nova + 0.215 * flinch,
      14,
      elapsed,
    )
    const heat = (enraged ? 0.66 : 0.253) + 0.069 * breath
    const cue = p + (action === 'backhand' ? 0.03 : 0)
    const glint = committed ? ease(0.299, 0.403, cue) * (1 - ease(0.403, 0.501, cue)) : 0
    furnace.color.setScalar(fade * (1.524 + heat + 2.54 * charge))
    fuller.color.copy(furnace.color).multiplyScalar(1 + 0.621 * glint + 0.418 * kick)
    fuller.color.g *= 1 + 1.44 * glint
    fuller.color.b *= 1 + 4.7 * glint
    metal.emissive.setRGB(0.039 * heat + flash * 0.086, 0.009 * heat + flash * 0.023, 0.002 + flash * 0.006)
    gaze.material.opacity = fade * (0.917 + 0.092 * breath)
    sealGlow.material.opacity = fade * (0.434 + heat * 0.48 + 0.62 * nova)
    sealGlow.scale.setScalar(1.385 + 3.86 * nova)
    palmGlow.material.opacity = fade * (heat + 0.88 * nova)
    palmGlow.scale.setScalar(0.69 + 1.931 * nova)
    bladeGlow.material.opacity = fade * (heat * 0.38 + 0.63 * charge + 0.34 * glint)
    bladeGlow.scale.setScalar(1.68 + 0.841 * charge + 0.53 * glint)
    wind = THREE.MathUtils.damp(wind, 0.459 * walk + 0.792 * charge + hover + 0.46 * kick, 8, elapsed)
    flutter(time, wind)
  }
  update(0, 0)
  return { root, update, tip, base }
}
