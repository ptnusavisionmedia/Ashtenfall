import * as THREE from 'three'

const { PI, sin, cos, sqrt, abs, max, min } = Math
const TAU = 2 * PI
const vec = (x, y, z) => new THREE.Vector3(x, y, z)
const up = vec(0, 1, 0),
  down = vec(0, -1, 0)
const mix = THREE.MathUtils.lerp
const smooth = THREE.MathUtils.smoothstep
const clamp = THREE.MathUtils.clamp

const iron = 0x526070,
  steel = 0x788899,
  edge = 0xa9b6c3,
  dark = 0x28303c
const brass = 0xbd8a49,
  gilt = 0xf1c77b,
  bronze = 0x715033
const hide = 0x39231e,
  mail = 0x201d24,
  wine = 0x731220

function canvasMap(canvas) {
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// Seeded pigment variations keep the weathering the same on every respawn.
function makeNoise(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function metalGrain() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const c = canvas.getContext('2d')
  const rand = makeNoise(81)
  const pixels = c.createImageData(256, 256)
  for (let y = 0; y < 256; y++) {
    const row = rand() * 15
    for (let x = 0; x < 256; x++) {
      const i = 4 * (y * 256 + x)
      const value = 212 + 30 * rand() + row + 6 * sin(x * 0.21 + cos(y * 0.07))
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value
      pixels.data[i + 3] = 255
    }
  }
  c.putImageData(pixels, 0, 0)
  for (let i = 0; i < 330; i++) {
    const x = rand() * 256,
      y = rand() * 256
    c.strokeStyle = rand() < 0.65 ? '#2a181343' : '#ffffffb5'
    c.lineWidth = 0.35 + rand()
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + rand() ** 4 * 42, y + (rand() - 0.5) * 16)
    c.stroke()
  }
  const map = canvasMap(canvas)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  return map
}

function mantleMap() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1536
  const c = canvas.getContext('2d')
  const rand = makeNoise(93)
  const gradient = c.createLinearGradient(0, 0, 0, 1536)
  gradient.addColorStop(0, '#530e1c')
  gradient.addColorStop(0.12, '#b52530')
  gradient.addColorStop(0.51, '#971625')
  gradient.addColorStop(0.79, '#72101d')
  gradient.addColorStop(1, '#250f19')
  c.fillStyle = gradient
  c.fillRect(0, 0, 1024, 1536)

  const line = (d, width, color = '#cf9c52') => {
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke(new Path2D(d))
  }
  const fill = (d, color = '#dfb466') => {
    c.fillStyle = color
    c.fill(new Path2D(d))
  }
  const circle = (r, width) => {
    c.beginPath()
    c.arc(0, 0, r, 0, TAU)
    c.lineWidth = width
    c.strokeStyle = '#ddb668'
    c.stroke()
  }

  // Double woven edge, diamond chain, and the eclipsed sun of the order.
  for (const side of [1, -1]) {
    c.save()
    if (side === -1) {
      c.translate(1024, 0)
      c.scale(-1, 1)
    }
    line('M24 0V1500 M58 0V1500', 5)
    line('M73 0V1500', 2)
    for (let i = 0; i < 30; i++) {
      line('M26 0L41 24L56 0 M26 0L41 -24L56 0', 3)
      fill('M41 9L47 0L41 -9L35 0Z')
      c.translate(0, 48)
    }
    c.restore()
  }
  c.save()
  c.translate(512, 518)
  c.scale(1.15, 0.92)
  circle(106, 8)
  circle(126, 3)
  circle(194, 3)
  for (let i = 0; i < 24; i++) {
    c.rotate(PI / 12)
    fill(i % 3 === 2 ? 'M-15 -136L0 -290L15 -136L0 -168Z' : 'M-9 -136L0 -181L9 -136L0 -150Z')
    fill('M-4 -209L0 -219L4 -209L0 -201Z')
  }
  fill('M0 -157L17 -24L74 0L17 19L0 171L-17 19L-74 0L-17 -24Z')
  for (const flip of [1, -1]) {
    c.save()
    c.scale(flip, 1)
    line('M0 571C0 360 312 200 305 17Q293 115 169 211Q62 287 55 382', 7)
    line('M8 442C22 338 150 301 181 276Q109 353 63 405L0 493', 4)
    fill('M23 293Q56 223 145 171Q91 216 73 277Q72 254 23 293')
    fill('M296 -83Q210 -234 39 -239Q180 -229 235 -153L225 -186Z')
    c.restore()
  }
  fill('M0 275L10 389L0 634L-10 389Z')
  c.restore()

  // Fabric grain and worn embroidery.
  const pixels = c.getImageData(0, 0, 1024, 1536)
  for (let x = 0; x < 1024; x++) {
    const strand = rand() * 0.07
    for (let y = 0; y < 1536; y++) {
      const i = (1024 * y + x) * 4
      const value = strand + 0.77 + rand() * 0.31 + (y % 3 === 0 ? 0.06 : 0)
      pixels.data[i] *= value
      pixels.data[i + 1] *= value
      pixels.data[i + 2] *= value
    }
  }
  c.putImageData(pixels, 0, 0)
  for (let i = 0; i < 4400; i++) {
    c.fillStyle = rand() < 0.8 ? '#34091580' : '#dd795017'
    c.fillRect(rand() * 1024, rand() * 1536, rand() * 5, rand() ** 4 * 25)
  }
  c.globalCompositeOperation = 'destination-out'
  c.fillStyle = '#000'
  for (let x = -5; x < 1030; x += 5) {
    const length = 13 + rand() ** 6 * 68 + (1 + sin(x * 0.03)) * 37
    c.fillRect(x, 1536 - length, 6, length)
  }
  for (let i = 0; i < 50; i++) {
    const x = rand() * 1024,
      length = 65 + rand() ** 2 * 302
    c.beginPath()
    c.moveTo(x - 40 * rand(), 1536)
    c.lineTo(x - 7, 1536 - length * 0.74)
    c.lineTo(x + 9, 1536 - length)
    c.lineTo(x + 16 * rand(), 1536)
    c.fill()
  }
  for (let i = 0; i < 75; i++) {
    c.beginPath()
    c.ellipse(rand() * 1024, 1260 + rand() * 250, 1 + rand() * 5, 2 + rand() * 20, 0, 0, TAU)
    c.fill()
  }
  return canvasMap(canvas)
}

// Batch every rigid segment by material, so the trims and rivets move with
// the plate and cost no additional draw calls.
class Part {
  constructor() {
    this.layers = {}
  }

  surface(color, nu, nv, sample, material = 'plate', close = false) {
    const geo = new THREE.BufferGeometry()
    const xyz = [],
      uv = [],
      index = []
    const stride = nu + 1
    for (let i = 0; i <= nv; i++) {
      for (let j = 0; j <= nu; j++) {
        const u = j / nu,
          v = i / nv
        xyz.push(...sample(u, v, i, j))
        uv.push(u, v)
        if (i < nv && j < nu) {
          const a = i * stride + j,
            b = a + stride
          index.push(a, a + 1, b, a + 1, b + 1, b)
        }
      }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
    geo.setIndex(index)
    geo.computeVertexNormals()
    const normal = geo.attributes.normal
    if (close) {
      const n = vec()
      for (let i = 0; i <= nv; i++) {
        const start = i * stride,
          end = start + nu
        n.fromBufferAttribute(normal, start).add(vec().fromBufferAttribute(normal, end)).normalize()
        normal.setXYZ(start, n.x, n.y, n.z)
        normal.setXYZ(end, n.x, n.y, n.z)
      }
    }
    const layer = (this.layers[material] ??= { position: [], normal: [], color: [], uv: [], index: [] })
    const offset = layer.position.length / 3
    const rgb = new THREE.Color(color)
    layer.position.push(...xyz)
    layer.uv.push(...uv)
    layer.normal.push(...normal.array)
    for (let i = 0; i < xyz.length; i += 3) layer.color.push(rgb.r, rgb.g, rgb.b)
    for (const i of index) layer.index.push(i + offset)
    geo.dispose()
    return this
  }

  // Each cross-section is [height, half width, half depth, center z, center x].
  rings(color, rows, segments = 16, material = 'plate', deform) {
    return this.surface(
      color,
      segments,
      rows.length - 1,
      (u, v, i) => {
        const [y, rx, rz = rx, z = 0, x = 0] = rows[i]
        const a = u * TAU
        const p = [x + sin(a) * rx, y, z + cos(a) * rz]
        return deform ? deform(p, a, v) : p
      },
      material,
      true,
    )
  }

  orb(color, x, y, z, rx, ry = rx, rz = rx, n = 10, material = 'plate') {
    return this.surface(
      color,
      n,
      Math.ceil(n / 2),
      (u, v) => {
        const a = TAU * u,
          b = PI * (v - 0.5)
        return [x + rx * sin(a) * cos(b), y + ry * sin(b), z + rz * cos(a) * cos(b)]
      },
      material,
      true,
    )
  }

  ridge(color, radius, points, material = 'plate', sides = 5) {
    const path = points.map((p) => vec(...p))
    const tangent = vec(),
      axis = vec(),
      side = vec()
    return this.surface(
      color,
      sides,
      path.length - 1,
      (u, v, i, j) => {
        if (j === 0) {
          tangent.subVectors(path[min(i + 1, path.length - 1)], path[max(0, i - 1)]).normalize()
          if (i === 0) axis.copy(abs(tangent.y) > 0.9 ? vec(1, 0, 0) : up)
          side.crossVectors(axis, tangent).normalize()
          axis.crossVectors(tangent, side)
        }
        const r = radius * (points[i][3] ?? 1)
        return path[i]
          .clone()
          .addScaledVector(axis, r * cos(TAU * u))
          .addScaledVector(side, -r * sin(TAU * u))
          .toArray()
      },
      material,
      true,
    )
  }

  mount(parent, materials, name) {
    const pivot = new THREE.Group()
    pivot.name = name
    parent.add(pivot)
    for (const [type, data] of Object.entries(this.layers)) {
      const geometry = new THREE.BufferGeometry()
      for (const field of ['position', 'normal', 'uv', 'color']) {
        geometry.setAttribute(field, new THREE.Float32BufferAttribute(data[field], field === 'uv' ? 2 : 3))
      }
      geometry.setIndex(data.index)
      const mesh = new THREE.Mesh(geometry, materials[type])
      mesh.castShadow = mesh.receiveShadow = true
      pivot.add(mesh)
    }
    return pivot
  }
}

function sallet() {
  const p = new Part()
  // Blackened steel bowl, cut away beneath the visor.
  p.rings(
    iron,
    [
      [0.023, 0.122, 0.136],
      [0.1, 0.143, 0.17],
      [0.2, 0.15, 0.177],
      [0.247, 0.144, 0.166],
      [0.292, 0.12, 0.134],
      [0.329, 0.073, 0.082],
      [0.346, 0, 0],
    ],
    32,
    'plate',
    ([x, y, z], a, t) => {
      const f = 1 + sin(PI * t) * 0.033 * cos(12 * a)
      return [x * f, y, z * f]
    },
  )
  p.rings(
    0x090b10,
    [
      [0.118, 0.152, 0.192],
      [0.2, 0.154, 0.195],
    ],
    24,
    'cloth',
  )
  const beak = ([x, y, z], a) => {
    const nose = max(0, -cos(a)) ** 9
    return [x, y + 0.018 * cos(a), z - 0.046 * nose]
  }
  p.rings(
    steel,
    [
      [0.006, 0.1, 0.126],
      [0.043, 0.13, 0.145],
      [0.125, 0.154, 0.186],
      [0.15, 0.163, 0.206],
      [0.154, 0.147, 0.185],
    ],
    32,
    'plate',
    beak,
  )
  p.rings(
    gilt,
    [
      [0.143, 0.162, 0.205],
      [0.152, 0.166, 0.208],
    ],
    32,
    'plate',
    beak,
  )
  p.rings(
    brass,
    [
      [0.182, 0.164, 0.205],
      [0.198, 0.166, 0.206],
      [0.221, 0.154, 0.185],
    ],
    32,
    'plate',
    beak,
  )
  p.rings(
    edge,
    [
      [0.196, 0.167, 0.208],
      [0.203, 0.165, 0.204],
    ],
    32,
    'plate',
    beak,
  )
  p.rings(
    iron,
    [
      [0.106, 0.14, 0.109, 0.078],
      [0.15, 0.149, 0.129, 0.078],
      [0.199, 0.151, 0.124, 0.078],
    ],
    24,
  )

  for (let i = 0; i < 3; i++) {
    const y = 0.032 + i * 0.051
    const back = ([x, h, z], a) => [x, h - 0.034 * cos(2 * a), z]
    p.rings(
      i === 2 ? steel : iron,
      [
        [y - 0.013, 0.145, 0.156, 0.038],
        [y, 0.155, 0.166, 0.039],
        [y + 0.056, 0.15, 0.145, 0.031],
      ],
      24,
      'plate',
      back,
    )
    p.rings(
      i === 0 ? brass : edge,
      [
        [y - 0.005, 0.155, 0.165, 0.039],
        [y + 0.006, 0.156, 0.167, 0.039],
      ],
      24,
      'plate',
      back,
    )
  }

  // Raised comb and swept gilded temple fins.
  const comb = [
    [0, 0.178, -0.25, 0.32],
    [0, 0.25, -0.203],
    [0, 0.326, -0.141],
    [0, 0.373, -0.045],
    [0, 0.382, 0.057],
    [0, 0.337, 0.151],
    [0, 0.26, 0.196],
    [0, 0.16, 0.22, 0.15],
  ]
  p.ridge(bronze, 0.043, comb, 'plate', 6)
  p.ridge(
    gilt,
    0.013,
    comb.map(([x, y, z, r]) => [x, y + (y > 0.3 ? 0.034 : 0), z * 1.16, r]),
  )
  for (const s of [-1, 1]) {
    p.orb(bronze, s * 0.155, 0.153, 0, 0.023, 0.06, 0.06, 14)
    p.orb(gilt, s * 0.17, 0.153, 0, 0.018, 0.031, 0.031)
    p.orb(dark, s * 0.183, 0.153, 0, 0.01, 0.02, 0.02, 8)
    p.ridge(brass, 0.009, [
      [0, 0.114, 0.217],
      [s * 0.091, 0.151, 0.19],
      [s * 0.144, 0.187, 0.119, 0.24],
    ])
    p.orb(gilt, s * 0.09, 0.154, 0.188, 0.014, 0.014, 0.014, 8)
    for (let i = 0; i < 3; i++) {
      const wing = [
        [s * 0.155, 0.148, -0.028, 0.5],
        [s * 0.18, 0.216 - i * 0.014, 0.035 + i * 0.026],
        [s * (0.198 + i * 0.003), 0.29 - i * 0.035, 0.123 + i * 0.019, 0.63],
        [s * (0.215 - i * 0.006), 0.391 - i * 0.06, 0.18 + i * 0.031, 0.02],
      ]
      p.ridge(i === 0 ? brass : steel, 0.028, wing, 'plate', 4)
      p.ridge(
        gilt,
        0.0055,
        wing.map(([x, y, z, r = 1]) => [x + s * 0.018 * r, y, z + r * 0.01, r]),
      )
    }
    p.ridge(brass, 0.008, [
      [s * 0.114, 0.2, 0.148],
      [s * 0.121, 0.259, 0.101],
      [s * 0.074, 0.321, 0.056],
      [0, 0.355, 0, 0.1],
    ])
    for (let i = 0; i < 4; i++) {
      const a = PI + s * (0.26 + i * 0.18)
      p.ridge(
        0x15171e,
        0.005,
        [beak([sin(a) * 0.14, 0.061, cos(a) * 0.164], a), beak([sin(a) * 0.157, 0.123, cos(a) * 0.195], a)],
        'cloth',
      )
    }
  }
  return p
}

function cuirass() {
  const p = new Part()
  p.rings(
    mail,
    [
      [-0.046, 0.213, 0.161],
      [0.23, 0.185, 0.147],
      [0.52, 0.255, 0.174],
      [0.598, 0.192, 0.129],
      [0.71, 0.115, 0.113],
    ],
    20,
    'cloth',
  )
  for (let i = 0; i < 3; i++) {
    const y = 0.175 + 0.064 * i,
      r = 0.184 + 0.012 * i
    const arch = ([x, h, z], a) => [x, h - 0.036 * cos(2 * a), z]
    p.rings(
      iron,
      [
        [y, r, 0.158],
        [y + 0.075, r + 0.014, 0.17],
      ],
      20,
      'plate',
      arch,
    )
    p.rings(
      i === 2 ? brass : edge,
      [
        [y, r + 0.003, 0.162],
        [y + 0.008, r + 0.004, 0.162],
      ],
      20,
      'plate',
      arch,
    )
  }
  p.rings(
    steel,
    [
      [0.251, 0.165, 0.173],
      [0.36, 0.225, 0.205],
      [0.464, 0.261, 0.212],
      [0.527, 0.265, 0.186],
      [0.611, 0.225, 0.145],
      [0.655, 0.123, 0.143],
    ],
    32,
    'plate',
    ([x, y, z], a) => [x, y - 0.032 * cos(2 * a), z * (1 + 0.035 * cos(16 * a))],
  )
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = 0.092 + i * 0.052
      p.ridge(i === 0 ? gilt : brass, 0.0065, [
        [0, 0.228 + i * 0.047, -0.181, 0.2],
        [s * x * 0.61, 0.342 + i * 0.041, -0.215 + i * 0.015],
        [s * x, 0.469 + i * 0.022, -0.201 + i * 0.036],
        [s * x * 1.06, 0.586, -0.146 + i * 0.034, 0.15],
      ])
    }
    p.orb(bronze, s * 0.176, 0.57, -0.125, 0.053, 0.053, 0.028)
    p.orb(gilt, s * 0.176, 0.57, -0.145, 0.039, 0.039, 0.015)
  }
  p.rings(dark, [
    [0.563, 0.296, 0.209],
    [0.626, 0.212, 0.174],
    [0.679, 0.151, 0.146],
  ])
  p.rings(brass, [
    [0.556, 0.301, 0.213],
    [0.574, 0.294, 0.21],
  ])
  p.ridge(
    wine,
    0.046,
    [
      [-0.265, 0.575, 0.142],
      [-0.16, 0.606, 0.211],
      [0, 0.587, 0.246],
      [0.157, 0.609, 0.211],
      [0.251, 0.58, 0.14],
    ],
    'cloth',
    8,
  )
  for (const s of [-1, 1]) {
    p.orb(bronze, s * 0.21, 0.573, 0.205, 0.046, 0.047, 0.033)
    p.orb(gilt, s * 0.21, 0.573, 0.224, 0.033, 0.033, 0.022)
    p.orb(wine, s * 0.21, 0.573, 0.244, 0.019, 0.021, 0.012, 6)
  }
  for (let i = 0; i < 4; i++) {
    const y = 0.604 + i * 0.028,
      w = 0.217 - 0.012 * i
    p.rings(
      i % 2 ? wine : 0x991d29,
      [
        [y - 0.02, w - 0.02, w - 0.044],
        [y, w, w - 0.018],
        [y + 0.035, w - 0.027, w - 0.033],
      ],
      22,
      'cloth',
      ([x, h, z], a) => [x, h + 0.032 * sin(a + 3 * i) + 0.008 * sin(a * 5 + i), z],
    )
  }
  return p
}

function waist() {
  const p = new Part()
  p.rings(
    wine,
    [
      [-0.326, 0.305, 0.252],
      [-0.278, 0.29, 0.253],
      [0.051, 0.205, 0.158],
    ],
    32,
    'cloth',
    ([x, y, z], a, t) => [
      x * (1 + 0.05 * sin(12 * a)),
      y + (1 - t) * 0.07 * cos(4 * a),
      z * (1 + 0.05 * sin(12 * a)),
    ],
  )
  for (let i = 0; i < 4; i++) {
    const y = 0.053 - i * 0.062,
      r = 0.222 + i * 0.023
    const curve = ([x, h, z], a) => [x, h + 0.034 * cos(4 * a), z]
    p.rings(
      i % 2 ? dark : iron,
      [
        [y - 0.067, r + 0.02, r * 0.82],
        [y + 0.018, r - 0.004, r * 0.78],
      ],
      24,
      'plate',
      curve,
    )
    p.rings(
      i === 3 ? brass : steel,
      [
        [y - 0.067, r + 0.021, r * 0.83],
        [y - 0.056, r + 0.021, r * 0.83],
      ],
      24,
      'plate',
      curve,
    )
    for (const s of [-1, 1]) {
      for (const d of [-1, 1]) p.orb(gilt, s * r * 0.82, y - 0.058, d * r * 0.524, 0.012, 0.012, 0.012, 6)
    }
  }
  const tilt = ([x, y, z]) => [x, y - 0.222 * x, z]
  p.rings(
    hide,
    [
      [0.031, 0.243, 0.195],
      [0.115, 0.216, 0.177],
    ],
    24,
    'cloth',
    tilt,
  )
  for (const y of [0.031, 0.108]) {
    const w = 0.26 - 0.32 * y
    p.rings(
      brass,
      [
        [y, w, w * 0.8],
        [y + 0.008, w, w * 0.8],
      ],
      24,
      'plate',
      tilt,
    )
  }
  p.ridge(gilt, 0.012, [
    [-0.062, 0.137, -0.18],
    [0.063, 0.107, -0.18],
    [0.063, 0.014, -0.198],
    [-0.062, 0.045, -0.198],
    [-0.062, 0.137, -0.18],
  ])
  p.orb(hide, 0.216, 0.006, 0.146, 0.083, 0.12, 0.074, 8, 'cloth')
  p.orb(brass, 0.276, 0.002, 0.195, 0.02)
  return p
}

function pauldron(s) {
  const p = new Part()
  // Overlapping lames. The outward point sweeps up to clear the upper arm.
  const flute = ([x, y, z], a, v) => {
    const f = 1 + 0.043 * cos(12 * a) * (1 - v)
    return [x * f, y + 0.027 * s * sin(a) + 0.008 * cos(4 * a), z * f]
  }
  for (let i = 0; i < 3; i++) {
    const r = 0.139 + i * 0.024,
      y = -0.172 + i * 0.059
    p.rings(
      i === 2 ? steel : iron,
      [
        [y, r, r * 1.053],
        [y + 0.044, r - 0.009, r * 1.04],
        [y + r * 0.81, r * 0.68, r * 0.77],
        [y + r * 1.06, r * 0.42, r * 0.5],
        [y + r * 1.16, 0, 0],
      ],
      24,
      'plate',
      flute,
    )
    p.rings(
      i === 2 ? gilt : brass,
      [
        [y - 0.015, r - 0.005, r * 1.04],
        [y - 0.005, r + 0.007, r * 1.08],
        [y + 0.012, r + 0.005, r * 1.075],
      ],
      24,
      'plate',
      flute,
    )
  }
  for (let i = -3; i <= 3; i++) {
    const a = (i * PI) / 6,
      x = cos(a) * s,
      z = sin(a)
    const y = 0.027 * cos(a) + 0.008 * cos(4 * a) - 0.053
    p.ridge(i % 2 ? edge : brass, 0.008, [
      [x * 0.194, y + 0.009, z * 0.206, 0.05],
      [x * 0.187, y + 0.043, z * 0.2],
      [x * 0.132, y + 0.157, z * 0.146],
      [x * 0.08, y + 0.2, z * 0.094],
      [0, y + 0.219, 0, 0.05],
    ])
    p.orb(gilt, x * 0.191, y + 0.037, z * 0.204, 0.012, 0.012, 0.012, 6)
  }
  p.ridge(
    brass,
    0.024,
    [
      [s * 0.18, 0.007, 0],
      [s * 0.161, 0.111, 0.02],
      [s * 0.072, 0.174, 0.053],
      [s * 0.051, 0.232, 0.11, 0.01],
    ],
    'plate',
    4,
  )
  return p
}

function upperLimb(isLeg) {
  const p = new Part()
  const r = isLeg ? 0.112 : 0.085,
    y = isLeg ? -0.448 : -0.323
  p.rings(
    mail,
    [
      [y - 0.067, r * 0.54],
      [y, r * 0.85],
      [y * 0.63, r * 0.91],
      [0, r],
    ],
    12,
    'cloth',
  )
  p.rings(
    iron,
    [
      [y + 0.045, r * 0.89],
      [y + 0.079, r * 0.94],
      [y * 0.57, r * 1.09],
      [-0.11, r * 1.17],
    ],
    12,
  )
  for (let i = 0; i < 2; i++) {
    const w = r * (0.94 + i * 0.08),
      h = y + 0.053 + 0.047 * i
    p.rings(
      i ? bronze : brass,
      [
        [h, w],
        [h + 0.017, w + 0.003],
      ],
      12,
    )
  }
  return p
}

function lowerLimb(isLeg, s) {
  const p = new Part()
  const r = isLeg ? 0.097 : 0.083,
    y = isLeg ? -0.442 : -0.313
  const face = isLeg ? -1 : 1
  p.rings(
    steel,
    [
      [y, r * 0.62],
      [y * 0.72, r * 0.71],
      [y * 0.47, r * 0.89],
      [y * 0.3, r],
      [-0.054, r * 0.86],
      [0, r * 0.9],
    ],
    12,
    'plate',
    ([x, h, z], a) => [x, h, z * (1.05 + 0.14 * cos(6 * a))],
  )
  p.orb(iron, 0, 0, face * 0.036, r * 1.08, r * 1.16, r * 1.06)
  p.ridge(brass, r * 0.084, [
    [0, r, face * 0.09, 0.1],
    [0, 0, face * (r + 0.04)],
    [0, -r, face * 0.106],
    [0, y * 0.52, face * r],
    [0, y, face * r * 0.71, 0.08],
  ])
  p.orb(bronze, s * r, 0, 0, 0.022, 0.056, 0.054)
  p.orb(gilt, s * (r + 0.016), 0, 0, 0.018, 0.034, 0.032, 8)
  for (const h of [y + 0.012, y * 0.76, y * 0.32]) {
    const w = r * (1.27 + (0.52 * h) / -y)
    p.rings(
      h === y * 0.76 ? dark : brass,
      [
        [h, w],
        [h + 0.017, w + 0.003],
      ],
      12,
    )
  }
  return p
}

function gauntlet(s) {
  const p = new Part()
  p.orb(dark, 0, 0, 0, 0.068, 0.082, 0.073)
  for (let i = 0; i < 4; i++) {
    const y = -0.045 + 0.029 * i
    p.ridge(
      i % 2 ? steel : iron,
      0.019,
      [
        [0.055 * s, y, 0.009],
        [0.047 * s, y, -0.059],
        [0, y, -0.074],
        [-0.052 * s, y, -0.053],
        [-0.058 * s, y, 0.01],
      ],
      'plate',
      6,
    )
  }
  p.ridge(brass, 0.02, [
    [-0.04 * s, 0.028, 0.036],
    [-0.052 * s, 0.042, -0.016],
    [-0.021 * s, 0.026, -0.066],
  ])
  return p
}

function sabaton() {
  const p = new Part()
  p.rings(
    dark,
    [
      [-0.114, 0, 0, -0.057],
      [-0.114, 0.094, 0.173, -0.057],
      [-0.075, 0.098, 0.179, -0.057],
      [-0.017, 0.085, 0.145, -0.033],
      [0.063, 0.071, 0.08],
    ],
    12,
  )
  p.rings(
    bronze,
    [
      [-0.108, 0.099, 0.177, -0.057],
      [-0.09, 0.099, 0.184, -0.057],
    ],
    12,
  )
  for (let i = 0; i < 4; i++) {
    const z = -0.16 + i * 0.052,
      y = -0.062 + i * 0.02
    p.orb(i % 2 ? steel : iron, 0, y, z, 0.094, 0.042, 0.085, 8)
  }
  return p
}

const swordLength = 1.57
function greatsword() {
  const p = new Part()
  p.rings(
    hide,
    [
      [-0.303, 0.033],
      [0.15, 0.032],
    ],
    10,
    'cloth',
  )
  for (let i = 0; i < 13; i++) {
    const y = i * 0.033 - 0.283
    p.rings(
      i % 3 === 0 ? brass : bronze,
      [
        [y, 0.035],
        [y + 0.009, 0.035],
      ],
      8,
      'plate',
      ([x, h, z]) => [x, h + 0.4 * x, z],
    )
  }
  p.rings(
    gilt,
    [
      [-0.408, 0],
      [-0.352, 0.064],
      [-0.315, 0.056],
      [-0.299, 0.029],
      [-0.27, 0.046],
    ],
    8,
  )
  p.rings(
    brass,
    [
      [0.098, 0.041],
      [0.135, 0.086],
      [0.177, 0.093],
      [0.23, 0.068],
    ],
    8,
  )
  for (const s of [-1, 1]) {
    p.ridge(
      brass,
      0.039,
      [
        [0, 0.154, 0],
        [s * 0.128, 0.164, 0],
        [s * 0.226, 0.203, 0, 0.71],
        [s * 0.278, 0.258, 0, 0.05],
      ],
      'plate',
      6,
    )
    p.ridge(gilt, 0.014, [
      [s * 0.015, 0.157, 0],
      [s * 0.162, 0.132, 0],
      [s * 0.221, 0.102, 0, 0.12],
    ])
  }
  // Independent bevels and recessed central fuller catch different sky colors.
  const profiles = [
    [0.196, 0.071],
    [0.273, 0.095],
    [0.365, 0.072],
    [1.18, 0.059],
    [1.37, 0.044],
    [swordLength, 0],
  ]
  const strip = (x0, z0, x1, z1, color, material = 'blade') => {
    p.surface(
      color,
      1,
      profiles.length - 1,
      (u, v, i) => {
        const [y, w] = profiles[i]
        return [mix(x0, x1, u) * w, y, mix(z0, z1, u) * w]
      },
      material,
    )
  }
  for (const d of [-1, 1]) {
    strip(-0.145, d * 0.21, 0.145, d * 0.21, 0x687d91)
    for (const s of [-1, 1]) {
      strip(0.145 * s, d * 0.21, 0.19 * s, d * 0.29, gilt, 'plate')
      strip(0.19 * s, d * 0.29, 0.81 * s, d * 0.14, s === d ? 0xcae0ec : 0xa8bece)
      strip(0.81 * s, d * 0.14, s, 0, 0xffffff)
      p.ridge(brass, 0.016, [
        [0, 0.146, 0.052 * d],
        [s * 0.065, 0.266, 0.033 * d],
        [0, 0.42, 0.026 * d, 0.04],
      ])
    }
    p.orb(gilt, 0, 0.198, d * 0.071, 0.047, 0.068, 0.024, 8)
    p.orb(0x9f2026, 0, 0.198, d * 0.091, 0.029, 0.046, 0.012, 6)
  }
  return p
}

function attachCape(parent) {
  const w = 32,
    h = 19
  const cloth = new THREE.PlaneGeometry(1, 1, w, h)
  cloth.attributes.position.setUsage(THREE.DynamicDrawUsage)
  cloth.attributes.normal.setUsage(THREE.DynamicDrawUsage)
  const map = mantleMap()
  const colors = []
  for (let i = 0; i <= h; i++) {
    for (let j = 0; j <= w; j++) {
      const shade = 0.8 + sin((j / w) * TAU * 5.5) * 0.2
      colors.push(shade, shade, shade)
    }
  }
  cloth.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  cloth.boundingSphere = new THREE.Sphere(vec(-0.2, -0.15, 0.36), 1.75)
  const cape = new THREE.Mesh(
    cloth,
    new THREE.MeshStandardMaterial({
      map,
      vertexColors: true,
      roughness: 1,
      side: THREE.DoubleSide,
      alphaTest: 0.48,
      emissive: 0x210308,
    }),
  )
  cape.name = 'Crimson mantle'
  cape.castShadow = cape.receiveShadow = true
  parent.add(cape)
  return function flutter(time, pace, tuck, death, swing) {
    const pos = cloth.attributes.position
    const wind = 0.6 + 0.119 * sin(time * 1.72) + 0.073 * sin(time * 3.56)
    for (let i = 0; i <= h; i++) {
      const v = i / h,
        flow = v * v,
        gust = sin(time * 4.8 - 7 * v)
      const center = -0.027 - flow * wind * (1 - pace * 0.56) - 0.184 * v - swing * flow * 0.35
      const span = 0.27 + 0.35 * v
      const lift = 0.617 - v * (1.51 - 0.76 * tuck - death * 0.32) + flow * (0.45 * pace + gust * 0.08)
      const depth = 0.13 + 0.33 * v + sin(v * PI) * 0.091 + v * pace * 0.91
      for (let j = 0; j <= w; j++) {
        const u = j / w
        const crease = sin(TAU * 5.5 * u + gust * v * 0.83)
        const wave = sin(13 * u + time * 3.7 - 9 * v)
        const x = center + (2 * u - 1) * span + 0.055 * flow * wave
        const y = lift + flow * (0.32 * (1 - u) ** 2 + 0.07 * wave + 0.04 * crease)
        const z = depth + 0.093 * sin(PI * u) + (0.028 + 0.04 * v) * crease + 0.092 * v * wave
        pos.setXYZ(i * (w + 1) + j, x, y, z)
      }
    }
    pos.needsUpdate = true
    cloth.computeVertexNormals()
  }
}

// Analytic two-link IK. Feet stay planted when the hips shift into a strike.
function limb(parent, materials, s, leg) {
  const a = leg ? 0.448 : 0.323,
    b = leg ? 0.442 : 0.313
  const upper = upperLimb(leg).mount(parent, materials, leg ? 'Cuisse' : 'Rerebrace')
  const lower = lowerLimb(leg, s).mount(parent, materials, leg ? 'Greave' : 'Vambrace')
  const end = (leg ? sabaton() : gauntlet(s)).mount(parent, materials, leg ? 'Boot' : 'Gauntlet')
  const cap = leg ? null : pauldron(s).mount(parent, materials, 'Pauldron')
  const pole = leg ? vec(s * 0.14, 0, -1) : vec(s * 0.68, -0.63, 1)
  const axis = vec(),
    normal = vec(),
    temp = vec()
  const origin = upper.position.set(s * (leg ? 0.111 : 0.27), leg ? 0 : 0.542, 0)
  if (cap) cap.position.copy(origin)
  function place(target) {
    axis.subVectors(target, origin)
    const d = clamp(axis.length(), 0.022, a + b - 0.0001)
    axis.normalize()
    normal.copy(pole).addScaledVector(axis, -pole.dot(axis)).normalize()
    const reach = (a * a - b * b + d * d) / (2 * d)
    lower.position
      .copy(origin)
      .addScaledVector(axis, reach)
      .addScaledVector(normal, sqrt(max(0, a * a - reach * reach)))
    end.position.copy(origin).addScaledVector(axis, d)
    upper.quaternion.setFromUnitVectors(down, temp.subVectors(lower.position, origin).normalize())
    lower.quaternion.setFromUnitVectors(down, temp.subVectors(end.position, lower.position).normalize())
    if (cap) cap.quaternion.identity().slerp(upper.quaternion, 0.47)
  }
  return { place, end }
}

export function createKnight() {
  const root = new THREE.Group()
  root.name = 'Knight'
  const hips = new THREE.Group()
  root.add(hips)
  const grain = metalGrain()
  const mat = (options) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...options })
  const materials = {
    plate: mat({ metalness: 0.55, roughness: 0.43, map: grain, roughnessMap: grain }),
    blade: mat({ metalness: 0.37, roughness: 0.29, map: grain, emissive: 0x1e2730 }),
    cloth: mat({ roughness: 0.95, map: grain }),
    amber: mat({ emissive: 0xf3851c, emissiveIntensity: 2.2 }),
  }
  waist().mount(hips, materials, 'Fauld')
  const torso = cuirass().mount(hips, materials, 'Breastplate')
  const head = sallet().mount(torso, materials, 'Sallet')
  head.position.set(0, 0.68, -0.016)
  const flutter = attachCape(torso)
  const right = limb(torso, materials, 1, false),
    left = limb(torso, materials, -1, false)
  const legs = [-1, 1].map((s) => ({ ...limb(hips, materials, s, true), s }))
  const sword = greatsword().mount(right.end, materials, 'Dawnblade')
  const tip = new THREE.Object3D(),
    base = new THREE.Object3D()
  tip.position.y = swordLength
  base.position.y = 0.196
  sword.add(tip, base)
  const flask = new Part()
    .orb(0xffbf3d, 0, -0.092, 0, 0.085, 0.089, 0.085, 10, 'amber')
    .rings(
      gilt,
      [
        [-0.044, 0.079],
        [0.014, 0.032],
        [0.092, 0.032],
        [0.104, 0.046],
      ],
      10,
    )
    .rings(
      brass,
      [
        [-0.171, 0.048],
        [-0.134, 0.084],
      ],
      10,
    )
    .mount(left.end, materials, 'Flask')
  let phase = 0,
    pace = 0,
    guard = 0
  const target = vec(),
    other = vec(),
    temp = vec(),
    axis = vec()
  const xAxis = vec(),
    zAxis = vec(),
    orientation = new THREE.Matrix4()
  const inverse = new THREE.Quaternion()
  function update(time, dt, state = {}) {
    const { action = 'idle', progress = 0, combo = 0, speed = 0 } = state
    materials.plate.emissive.setRGB(0.19, 0.026, 0.009).multiplyScalar(state.flash || 0)
    const p = clamp(progress, 0, 1)
    const attacking = action === 'attack' || action === 'heavy'
    const heavy = action === 'heavy'
    const hurt = action === 'hurt' ? sin(PI * sqrt(p)) : 0
    const death = action === 'death' ? smooth(p, 0, 0.9) : 0
    const heal = action === 'heal' ? smooth(p, 0, 0.43) * (1 - smooth(p, 0.69, 1)) : 0
    const roll = action === 'dodge' ? smooth(p, 0.08, 0.92) : 0
    const tuck = action === 'dodge' ? smooth(p, 0, 0.25) * (1 - smooth(p, 0.72, 1)) : 0
    const stride = action === 'walk' || action === 'run' || action === 'guard' ? clamp(speed, 0, 1) : 0
    pace = THREE.MathUtils.damp(pace, stride, 15, dt)
    guard = THREE.MathUtils.damp(guard, action === 'guard' ? 1 : 0, 21, dt)
    phase += dt * (6.2 + pace * 6.8)
    const step = sin(phase) * pace
    const breath = sin(time * 2.3)
    const impact = heavy ? 0.57 : 0.44
    const strike = attacking ? smooth(p, 0, impact - 0.16) * (1 - smooth(p, impact + 0.174, 1)) : 0
    const swing = smooth(p, impact - 0.172, impact + 0.172)
    const reverse = combo === 1 ? -1 : 1
    const overhead = heavy || combo === 2
    const turn = (overhead ? 0.31 : 0.81) * (2 * swing - 1) * reverse * strike
    const lean =
      0.029 +
      0.196 * pace +
      0.09 * guard +
      0.85 * tuck +
      0.88 * death +
      strike * (swing * (overhead ? 0.58 : 0.34) - 0.13) -
      hurt * 0.5 -
      0.12 * heal
    const height =
      0.972 +
      0.005 * breath -
      0.48 * death -
      0.425 * tuck -
      0.075 * guard -
      0.074 * strike -
      0.092 * hurt -
      pace * (0.088 + 0.05 * cos(2 * phase))
    hips.position.set(0.042 * step, height, 0)
    hips.rotation.x = -TAU * roll
    torso.rotation.set(
      -lean + 0.012 * breath,
      turn + step * 0.18 - 0.22 * guard + hurt * 0.31,
      -0.064 * step + 0.134 * hurt + 0.19 * death,
      'YXZ',
    )
    inverse.copy(torso.quaternion).invert()
    head.rotation.set(
      lean * 0.67 - 0.019 * breath - death * 1.13 - 0.61 * tuck + 0.34 * heal,
      -turn * 0.65 - step * 0.16 + 0.066 * sin(0.9 * time),
      -hurt * 0.29,
    )

    for (const leg of legs) {
      const s = leg.s
      const lift = max(0, -s * cos(phase)) * pace
      target.set(
        s * (0.184 + 0.052 * strike - 0.051 * pace) - hips.position.x,
        0.114 - height + 0.239 * lift,
        s * (0.124 * (1 - pace) + step * 0.357 + 0.143 * strike + 0.128 * guard),
      )
      target.lerp(temp.set(s * 0.164, -0.245, 0.184 * s), tuck)
      target.lerp(temp.set(s * 0.166, -0.364, 0.433), death)
      leg.place(target)
      leg.end.rotation.set(-0.45 * lift - 0.86 * death, -s * 0.15, 0)
    }

    // The strike is authored as an arc in actor space. Counter-rotate the wrist
    // against the torso so the blade crosses center on the damage frame.
    let yaw = 1.91 - 0.32 * step + 0.27 * pace
    let pitch = -0.556 + 0.024 * breath + pace * 0.24
    target.set(0.456, 0.024 + 0.012 * breath + 0.18 * pace, 0.083 - 0.28 * step)
    other.set(-0.359, 0.014 + pace * 0.135, -0.185 + 0.3 * step)
    if (attacking) {
      const arc = (1 - 2 * swing) * reverse
      const attackYaw = overhead ? arc * 0.36 : arc * 1.68
      const attackPitch = overhead ? 2.32 - 3.05 * smooth(swing, 0, 0.88) : arc * 0.66 - 0.08
      yaw = mix(yaw, attackYaw, strike)
      pitch = mix(pitch, attackPitch, strike)
      target.lerp(
        temp.set(
          0.155 + 0.507 * sin(attackYaw * 0.74),
          0.409 + 0.415 * sin(attackPitch),
          -0.091 - 0.51 * cos(attackYaw * 0.74) * cos(attackPitch * 0.5),
        ),
        strike,
      )
      other.lerp(temp.set(-0.591, 0.285, 0.293), strike)
    }
    target.lerp(temp.set(0.299, 0.386, -0.478), guard)
    target.lerp(temp.set(0.62, 0.241, 0.212), hurt)
    target.lerp(temp.set(0.394, 0.048, -0.158), tuck + death)
    other.lerp(temp.set(-0.123, 0.63, -0.448), heal)
    other.lerp(temp.set(-0.312, 0.445, -0.392), guard)
    other.lerp(temp.set(-0.321, 0.126, -0.362), tuck + death)
    yaw = mix(yaw, -0.916, guard)
    pitch = mix(pitch, 0.962, guard)
    yaw = mix(yaw, PI / 2, tuck + death)
    pitch = mix(pitch, -0.08, tuck + death)
    right.place(target.applyQuaternion(inverse))
    const handY = height + temp.copy(right.end.position).applyQuaternion(torso.quaternion).y
    pitch = max(pitch, -Math.asin(clamp((handY - 0.046) / swordLength, 0, 1)))
    axis.set(sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch))
    xAxis.set(-sin(yaw) * sin(pitch), cos(pitch), cos(yaw) * sin(pitch))
    zAxis.crossVectors(xAxis, axis)
    orientation.makeBasis(xAxis, axis, zAxis)
    right.end.quaternion.setFromRotationMatrix(orientation).premultiply(inverse)
    other.applyQuaternion(inverse)
    if (attacking && overhead) {
      other.lerp(temp.copy(right.end.position).addScaledVector(axis.applyQuaternion(inverse), -0.185), strike)
    }
    left.place(other)
    left.end.rotation.set(heal * 1.31, 0, 0.128)
    flask.visible = heal > 0.02
    flutter(time, pace, tuck, death, turn)
  }
  update(0, 0)
  return { root, tip, base, update }
}
