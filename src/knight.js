import * as THREE from 'three'
import { damp, gaitRate, SPRINT } from './motion.js'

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
  let drift = 0,
    wake = 0,
    tail = 0
  return function flutter(time, dt, forward, side, yaw, tuck, death, ground, height) {
    const pos = cloth.attributes.position
    const wind = 0.6 + 0.119 * sin(time * 1.72) + 0.073 * sin(time * 3.56)
    // The middle panel responds to acceleration before the heavier hem.
    drift = damp(drift, -side * 0.93 - yaw * 0.56, 11, dt || 1)
    tail = damp(tail, drift, 6.8, dt || 1)
    wake = damp(wake, max(0, forward) + 0.34 * abs(side), 7.3, dt || 1)
    const loose = 1 - tuck * 0.87
    for (let i = 0; i <= h; i++) {
      const v = i / h,
        flow = v * v,
        gust = sin(time * 4.8 - 7 * v)
      const sway = mix(drift, tail, v)
      const center = -0.027 + loose * (flow * (sway - wind * (1 - wake * 0.62)) - 0.184 * v)
      const span = 0.27 + (0.35 - 0.38 * tuck) * v
      const lift =
        0.617 -
        v * (1.51 - 0.78 * tuck - death * 0.32) +
        flow * loose * (0.47 * wake + 0.25 * abs(sway) + gust * 0.08)
      const depth = 0.13 + loose * (0.33 * v + sin(v * PI) * 0.091 + v * wake * 0.91)
      for (let j = 0; j <= w; j++) {
        const u = j / w
        const crease = sin(TAU * 5.5 * u + gust * v * 0.83)
        const wave = sin(13 * u + time * 3.7 - 9 * v)
        const x = center + (2 * u - 1) * span + 0.055 * flow * wave * loose
        const y = lift + flow * loose * (0.32 * (1 - u) ** 2 + 0.07 * wave + 0.04 * crease)
        const z = depth + 0.093 * sin(PI * u) + (0.028 + 0.04 * v) * crease + 0.092 * v * wave * loose
        const raise = max(0, 0.026 - height - ground.x * x - ground.y * y - ground.z * z)
        pos.setXYZ(i * (w + 1) + j, x + ground.x * raise, y + ground.y * raise, z + ground.z * raise)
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
  return { place, end, origin, pole }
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
  const belt = waist().mount(hips, materials, 'Fauld')
  const torso = cuirass().mount(hips, materials, 'Breastplate')
  const head = sallet().mount(torso, materials, 'Sallet')
  head.position.set(0, 0.68, -0.016)
  const flutter = attachCape(torso)
  const right = limb(torso, materials, 1, false),
    left = limb(torso, materials, -1, false)
  const legs = [-1, 1].map((s) => ({
    ...limb(hips, materials, s, true),
    s,
    anchor: vec(),
    planted: false,
    phase: 0,
  }))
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
  // Pose history is only used across an interruption, never to delay a hit frame.
  const joints = [],
    armor = []
  hips.traverse((node) => {
    if (node.isGroup) joints.push({ node, from: vec(), rot: new THREE.Quaternion() })
    if (node.isMesh && node.geometry.type !== 'PlaneGeometry') armor.push(node)
  })
  // During a somersault the bearing surface changes from boots to shoulder,
  // back and boots again. Find the low point on the actual tilted plates.
  function clearFloor(tuck) {
    hips.updateMatrixWorld(true)
    let low = Infinity
    for (const mesh of armor) {
      if (!mesh.parent.visible) continue
      const m = mesh.matrixWorld.elements,
        xyz = mesh.geometry.attributes.position.array
      for (let i = 0; i < xyz.length; i += 3) {
        low = min(low, xyz[i] * m[1] + xyz[i + 1] * m[5] + xyz[i + 2] * m[9] + m[13])
      }
    }
    const gap = low - root.matrixWorld.elements[13]
    hips.position.y += max(0.004 - gap, min(0, (0.04 - gap) * 0.82) * tuck)
  }
  let lastMode = '',
    lastCombo = 0,
    lastTime = 0,
    blendAge = 1,
    blendDuration = 0.09,
    recoveringRoll = false
  let gait = 0,
    pace = 0,
    speed = 0,
    forward = 0,
    side = 0,
    steering = 0,
    guard = 0
  const target = vec(),
    other = vec(),
    temp = vec(),
    axis = vec()
  const xAxis = vec(),
    zAxis = vec(),
    orientation = new THREE.Matrix4()
  const inverse = new THREE.Quaternion(),
    invRoll = new THREE.Quaternion()
  const floor = vec(),
    rollAxis = vec(),
    localUp = vec()
  function update(time, dt, state = {}) {
    const { action = 'idle', progress = 0, combo = 0 } = state
    const reset = (dt === 0 && time === 0) || time < lastTime
    const moving = action === 'walk' || action === 'run' || action === 'idle' || action === 'guard'
    const mode = moving ? 'locomotion' : action
    if (reset) {
      blendAge = 1
      recoveringRoll = false
      forward = side = steering = guard = speed = pace = gait = 0
      for (const leg of legs) leg.planted = false
    } else if (lastMode && (mode !== lastMode || (action === 'attack' && combo !== lastCombo))) {
      recoveringRoll = lastMode === 'dodge'
      for (const q of joints) {
        q.from.copy(q.node.position)
        q.rot.copy(q.node.quaternion)
      }
      blendDuration = mode === 'dodge' || mode === 'hurt' ? 0.067 : 0.094
      blendAge = 0
    }
    lastTime = time
    lastMode = mode
    lastCombo = combo
    blendAge += dt
    materials.plate.emissive.setRGB(0.19, 0.026, 0.009).multiplyScalar(state.flash || 0)
    const p = clamp(progress, 0, 1)
    const heavy = action === 'heavy',
      attacking = action === 'attack' || heavy
    const impact = heavy ? 0.57 : 0.44
    const swing = smooth(p, impact - 0.172, impact + 0.172)
    const strike = attacking ? smooth(p, 0, impact - 0.16) * (1 - smooth(p, impact + 0.174, 1)) : 0
    const reverse = combo === 1 && !heavy ? -1 : 1
    const overhead = heavy || combo === 2
    const turn = (overhead ? 0.35 : 0.84) * (2 * swing - 1) * reverse * strike
    const hurt = action === 'hurt' ? sin(PI * sqrt(p)) : 0
    const death = action === 'death' ? smooth(p, 0, 0.9) : 0
    const heal = action === 'heal' ? smooth(p, 0, 0.43) * (1 - smooth(p, 0.69, 1)) : 0
    const roll = action === 'dodge' ? smooth(p, 0.085, 0.875) : 0
    const tuck = action === 'dodge' ? smooth(p, 0, 0.206) * (1 - smooth(p, 0.785, 1)) : 0
    const breath = sin(time * 2.3)
    const F = state.forward ?? (state.speed || 0) * SPRINT,
      R = state.strafe || 0
    const actual = min(SPRINT, Math.hypot(F, R))
    const stepTime = reset ? 1 : dt
    const recovery = attacking || action === 'hurt' ? smooth(p, 0.76, 0.93) : 0
    const travel = moving || action === 'heal' ? actual : actual * recovery
    guard = damp(guard, action === 'guard' ? 1 : 0, 21, stepTime)
    speed = damp(speed, travel, 18, stepTime)
    pace = damp(pace, min(1, travel / 1.45), 23, stepTime)
    // Preserve the final stride direction while fading back to a rest pose.
    if (travel > 0.04) {
      forward = damp(forward, F / actual, 19, stepTime)
      side = damp(side, R / actual, 19, stepTime)
    }
    steering = damp(steering, clamp((state.turn || 0) / 6, -1, 1), 14, stepTime)
    gait = state.gait ?? gait + dt * gaitRate(travel)
    const run = smooth(speed, 2.1, SPRINT)
    const lateral = abs(side)
    const drive = pace * (0.54 + run * 0.46)
    const armBeat = cos(gait - 0.28) * drive
    const weight = cos(gait - 0.96) * pace
    const shift = (0.053 - run * 0.018) * weight
    // Pelvis leads the stride, shoulders counter-rotate, gaze stays on the target.
    const pelvisYaw = cos(gait - 0.12) * forward * drive * 0.204 - drive * side * 0.27 + turn * 0.36
    const chestYaw =
      turn - armBeat * forward * 0.25 - drive * side * 0.37 + steering * 0.12 - 0.24 * guard + 0.31 * hurt
    const lean =
      0.029 +
      drive * (0.12 + 0.18 * forward) +
      0.09 * guard +
      0.91 * death +
      strike * (swing * (overhead ? 0.61 : 0.35) - 0.13) -
      hurt * 0.5 -
      0.12 * heal
    const leanSide = -0.061 * weight - drive * side * 0.226 + steering * 0.154 + 0.13 * hurt + 0.19 * death
    const period = TAU / gaitRate(max(1, speed))
    const cycleDistance = period * max(1, speed)
    const span = mix(forward < 0 ? 0.706 : 0.846, 0.466, lateral * lateral)
    const stance = clamp(span / cycleDistance, 0.125, 0.562)
    const compression = cos(2 * gait - TAU * stance * 0.85)
    const strideHeight = 0.916 - 0.037 * lateral - compression * (0.024 + 0.03 * run)
    const height =
      mix(0.972 + 0.005 * breath, strideHeight, pace) -
      0.48 * death -
      (0.075 - 0.042 * pace) * guard -
      0.084 * strike -
      0.092 * hurt
    const lunge = strike * (0.19 * swing - 0.059) - 0.09 * hurt

    // Cross(up, travel) is the rolling axis, independent of the lock-on yaw.
    // Offset the pelvis about the center of the folded body, not the ankles.
    rollAxis.set(-(state.rollForward ?? 1), 0, -(state.rollRight || 0))
    if (rollAxis.lengthSq() < 0.001) rollAxis.set(-1, 0, 0)
    rollAxis.normalize()
    hips.quaternion.setFromAxisAngle(rollAxis, TAU * roll)
    invRoll.copy(hips.quaternion).invert()
    localUp.copy(up).applyQuaternion(invRoll)
    const rollingHeight = 0.508 + 0.25 * abs(localUp.z) + 0.094 * abs(localUp.x)
    hips.position.set(0, -0.116 * tuck, 0.318 * tuck).applyQuaternion(hips.quaternion)
    hips.position.x += shift * (1 - tuck)
    hips.position.y += mix(height, rollingHeight, tuck)
    hips.position.z -= lunge
    belt.rotation.set(0, pelvisYaw, 0.057 * weight)
    torso.rotation.set(
      mix(-lean + 0.012 * breath, -1.18, tuck),
      mix(chestYaw, rollAxis.z * 0.136, tuck),
      leanSide * (1 - tuck),
      'YXZ',
    )
    inverse.copy(torso.quaternion).invert()
    head.rotation.set(
      mix(lean * 0.69 - 0.019 * breath - death * 1.13 + 0.34 * heal, -0.51, tuck),
      (-chestYaw * 0.74 + 0.105 * steering + 0.066 * sin(0.9 * time)) * (1 - tuck),
      -hurt * 0.29 - 0.54 * leanSide,
    )

    for (const leg of legs) {
      const s = leg.s
      // One cycle is measured from this boot's touchdown. Stance is shorter
      // at sprint speeds, leaving an airborne phase between consecutive contacts.
      const cycle = (((gait / TAU + (s > 0 ? 0 : 0.5)) % 1) + 1) % 1
      const contact = cycle < stance
      const support = min(1, cycle / stance)
      const flight = max(0, (cycle - stance) / (1 - stance))
      const heel = forward * (0.176 - run * 0.094)
      const toe = -forward * (0.41 + 0.41 * run)
      const pitch = contact
        ? heel * (1 - smooth(support, 0, 0.31)) + toe * smooth(support, 0.55, 1)
        : toe * (1 - smooth(flight, 0.19, 0.72)) +
          heel * smooth(flight, 0.55, 0.85) -
          max(0, forward) * (0.19 + run * 0.31) * sin(PI * smooth(flight, 0, 0.53))
      const lift = sin(PI * flight) * (0.108 + run * 0.164) * (1 - lateral * 0.31)
      const travelSpan = stance * cycleDistance
      const step =
        (contact
          ? 0.439 - support
          : smooth(flight, 0.112, 0.91) -
            0.561 -
            0.118 * sin(PI * smooth(flight, 0, 0.31)) +
            0.101 * sin(PI * smooth(flight, 0.68, 1))) * travelSpan
      const width = 0.151 + 0.146 * lateral + 0.038 * guard
      const x = s * width + side * step
      const z = s * (0.12 * lateral + 0.056 * guard) - forward * step
      // Advect the point on the sole opposite the measured motion. Do not
      // lock a foot across a reversal or drag an old contact around a corner.
      const anchor = leg.anchor
      const angle = clamp((state.turn || 0) * dt, -0.34, 0.34)
      if (contact && leg.planted && cycle >= leg.phase && travel > 0.1) {
        const ax = cos(angle) * anchor.x - sin(angle) * anchor.z - R * dt
        const az = sin(angle) * anchor.x + cos(angle) * anchor.z + F * dt
        const release = smooth((ax - x) ** 2 + (az - z) ** 2, 0.003, 0.069)
        anchor.set(mix(ax, x, release), 0, mix(az, z, release))
      } else anchor.set(x, 0, z)
      leg.planted = contact && pace > 0.6
      leg.phase = cycle
      const bootPitch = pitch * pace
      const footYaw = -s * 0.144 - side * 0.383 * pace * (0.66 + s * side * 0.34)
      // The bottom ring of the sabaton spans local z = -0.23 ... +0.116.
      const pivot = bootPitch >= 0 ? 0.116 : -0.23
      const soleY = 0.114 * cos(bootPitch) + pivot * sin(bootPitch)
      const soleZ = pivot * (1 - cos(bootPitch)) + 0.114 * sin(bootPitch)
      const strikeStep = s < 0 ? smooth(p, 0.03, impact) : smooth(p, impact, 0.88)
      const actionLift = strike * sin(PI * strikeStep) * (s < 0 ? 0.122 : 0.069)
      target.set(
        mix(s * (0.184 + 0.052 * strike), s * max(0.04, s * anchor.x), pace) + sin(footYaw) * soleZ - shift,
        soleY - height + lift * pace + actionLift,
        mix(s * (0.124 + 0.19 * strike + 0.128 * guard), anchor.z, pace) + cos(footYaw) * soleZ + lunge,
      )
      target.lerp(temp.set(s * 0.182, -0.218, 0.027 + s * 0.075), tuck)
      target.lerp(temp.set(s * 0.166, -0.364, 0.433), death)
      leg.origin.set(s * 0.111 * cos(pelvisYaw), 0.005 * s * weight, -s * 0.111 * sin(pelvisYaw))
      leg.pole.set(s * 0.156 + side * pace * 0.53, 0.48 * tuck, -1)
      leg.place(target)
      leg.end.rotation.set(mix(bootPitch, -0.552, tuck) - 0.86 * death, footYaw, 0, 'YXZ')
    }

    // Author the blade arc in the actor's frame. Counter-rotating the wrist
    // against the chest keeps the center crossing on the damage frame.
    const pump = armBeat * forward
    const follow = cos(gait - 0.64) * drive
    let yaw = 1.91 + 0.37 * follow * forward + 0.43 * drive - 0.22 * steering
    let pitch = -0.556 + 0.024 * breath + drive * 0.31 - 0.104 * follow
    target.set(
      0.456 - armBeat * side * 0.163,
      0.024 + 0.012 * breath + 0.18 * drive + 0.148 * max(0, -pump),
      0.083 + 0.344 * pump - 0.073 * drive,
    )
    other.set(
      -0.359 + armBeat * side * 0.164,
      0.014 + drive * 0.15 + 0.252 * max(0, pump),
      -0.185 - 0.46 * pump,
    )
    if (attacking) {
      const arc = (1 - 2 * swing) * reverse
      const attackYaw = overhead ? arc * 0.36 : arc * 1.68
      const attackPitch = overhead ? 2.32 - 3.05 * smooth(swing, 0, 0.798) : arc * 0.66 - 0.08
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
    target.lerp(temp.set(0.299, 0.386 + 0.04 * weight, -0.478), guard)
    target.lerp(temp.set(0.62, 0.241, 0.212), hurt)
    target.lerp(temp.set(0.347, 0.047, -0.444), tuck)
    target.lerp(temp.set(0.394, 0.048, -0.158), death)
    other.lerp(temp.set(-0.123, 0.63, -0.448), heal)
    other.lerp(temp.set(-0.312, 0.445, -0.392), guard)
    other.lerp(temp.set(-0.327, 0.138, -0.51), tuck)
    other.lerp(temp.set(-0.321, 0.126, -0.362), death)
    yaw = mix(yaw, -0.916, guard)
    pitch = mix(pitch, 0.962, guard)
    // Align the blade with the roll axis, away from the body and terrain.
    const sign = rollAxis.x > 0 ? 1 : -1
    yaw = mix(yaw, Math.atan2(abs(rollAxis.x), -sign * rollAxis.z), tuck)
    yaw = mix(yaw, PI / 2, death)
    pitch = mix(pitch, 0, tuck)
    pitch = mix(pitch, -0.08, death)
    right.place(target.applyQuaternion(inverse))
    const handY =
      hips.position.y + temp.copy(right.end.position).applyQuaternion(torso.quaternion).dot(localUp)
    axis.set(sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch))
    xAxis.set(-sin(yaw) * sin(pitch), cos(pitch), cos(yaw) * sin(pitch))
    const floorLimit = clamp((0.056 - handY) / swordLength, -1, 1)
    if (axis.dot(localUp) < floorLimit) {
      axis
        .addScaledVector(localUp, -axis.dot(localUp))
        .normalize()
        .multiplyScalar(sqrt(1 - floorLimit * floorLimit))
        .addScaledVector(localUp, floorLimit)
    }
    zAxis.crossVectors(xAxis, axis).normalize()
    xAxis.crossVectors(axis, zAxis)
    orientation.makeBasis(xAxis, axis, zAxis)
    right.end.quaternion.setFromRotationMatrix(orientation).premultiply(inverse)
    other.applyQuaternion(inverse)
    if (attacking && overhead) {
      other.lerp(temp.copy(right.end.position).addScaledVector(axis.applyQuaternion(inverse), -0.185), strike)
    }
    left.place(other)
    left.end.rotation.set(heal * 1.31, 0, 0.128)
    flask.visible = heal > 0.02
    if (blendAge < blendDuration) {
      const remaining = 1 - smooth(blendAge, 0, blendDuration)
      for (const q of joints) {
        q.node.position.lerp(q.from, remaining)
        q.node.quaternion.slerp(q.rot, remaining)
      }
    }
    if (tuck > 0 || (recoveringRoll && blendAge < blendDuration)) clearFloor(tuck)
    floor
      .copy(up)
      .applyQuaternion(invRoll.copy(hips.quaternion).invert())
      .applyQuaternion(inverse.copy(torso.quaternion).invert())
    flutter(time, dt, drive * forward, drive * side, chestYaw + steering, tuck, death, floor, hips.position.y)
  }
  update(0, 0)
  return { root, tip, base, update }
}
