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

const iron = 0x515154,
  steel = 0x858589,
  edge = 0xa8a5a0,
  dark = 0x2d2c2c
const brass = 0xb68b51,
  gilt = 0xd9b273,
  bronze = 0x715033
const hide = 0x39231e,
  mail = 0x201d24,
  wine = 0x571016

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

// One shared atlas. The top 3/4 is plain hammered steel. The lower quarter
// has inset gilt tooling, sampled only by the engraved plates.
function metalGrain() {
  const canvas = document.createElement('canvas')
  const n = 512
  canvas.width = canvas.height = n
  const c = canvas.getContext('2d')
  const rand = makeNoise(81)
  const pixels = c.createImageData(n, n)
  for (let y = 0; y < n; y++) {
    const row = rand() * 9
    for (let x = 0; x < n; x++) {
      const i = 4 * (y * n + x)
      const stain = sin(0.09 * x + cos(y * 0.14)) * cos(y * 0.06 + sin(x * 0.032))
      const value = 190 + 44 * rand() + row + 21 * stain + 6 * sin(x * 0.54 + cos(y * 0.34))
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value
      pixels.data[i + 3] = 255
    }
  }
  c.putImageData(pixels, 0, 0)
  c.fillStyle = '#1e181526'
  c.fillRect(0, 384, 512, 128)
  // Alternating palmettes and paired spirals. The dark grooves sit immediately
  // below the highlights so the ornament still reads in grazing light.
  for (let i = 0; i < 8; i++) {
    c.save()
    c.translate(32 + 64 * i, 497)
    for (const s of [1, -1]) {
      c.save()
      c.scale(s, 1)
      const scroll = new Path2D(
        'M0 -2Q12 -31 22 -34C42 -39 31 3 19 -12Q15 -19 23 -22Q29 -22 27 -17M0 -6C17 -68 27 -41 32 -76Q19 -54 15 -68M0 -93L12 -62L0 -15',
      )
      c.strokeStyle = '#3b2617'
      c.lineWidth = 5
      c.stroke(scroll)
      c.strokeStyle = '#ffd283'
      c.lineWidth = 2.5
      c.stroke(scroll)
      c.fillStyle = '#eaba6e'
      c.fill(new Path2D('M0 -83L7 -58L0 -26Z M0 -122L4 -109L0 -94Z M14 -40Q11 -65 28 -78Z'))
      c.restore()
    }
    c.restore()
  }
  for (let i = 0; i < 3100; i++) {
    const x = rand() * n,
      y = rand() * n
    c.strokeStyle = rand() < 0.73 ? '#38251972' : '#ffffffa8'
    c.lineWidth = 0.35 + rand() * 1.7
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + rand() ** 5 * 37, y + (rand() - 0.5) * 19)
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
  gradient.addColorStop(0, '#400f16')
  gradient.addColorStop(0.12, '#8c2022')
  gradient.addColorStop(0.51, '#871720')
  gradient.addColorStop(0.79, '#621219')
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
  c.translate(540, 543)
  c.scale(1.09, 0.87)
  circle(106, 8)
  circle(126, 3)
  circle(194, 2)
  circle(88, 11)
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
    const strand = rand() * 0.08 + 0.038 * sin(x * 0.157)
    for (let y = 0; y < 1536; y++) {
      const i = (1024 * y + x) * 4
      const value = strand + 0.68 + rand() * 0.39 + (y % 3 === 0 ? 0.06 : 0)
      pixels.data[i] *= value
      pixels.data[i + 1] *= value
      pixels.data[i + 2] *= value
    }
  }
  c.putImageData(pixels, 0, 0)
  for (let i = 0; i < 9700; i++) {
    c.fillStyle = rand() < 0.8 ? '#34091580' : '#dd795017'
    c.fillRect(rand() * 1024, rand() * 1536, rand() * 5, rand() ** 4 * 25)
  }
  c.globalCompositeOperation = 'destination-out'
  c.fillStyle = '#000'
  for (let x = -5; x < 1030; x += 5) {
    const length = 16 + rand() ** 5 * 95 + (1 + sin(x * 0.027)) * 51 + (1 + sin(x * 0.01)) * 31
    c.fillRect(x, 1536 - length, 6, length)
  }
  for (let i = 0; i < 61; i++) {
    const x = rand() * 1024,
      length = 59 + rand() ** 2 * 403
    c.beginPath()
    c.moveTo(x - 40 * rand(), 1536)
    const width = rand() * 29
    for (let j = 0; j <= 28; j++) {
      const t = j / 28
      c.lineTo(x + 11 * sin(t * 7) - (1 - t) * width - 12 * rand(), 1536 - length * t)
    }
    for (let j = 28; j >= 0; j--) {
      const t = j / 28
      c.lineTo(x + 11 * sin(t * 7) + 0.31 * width * (1 - t) + 7 * rand(), 1536 - length * t)
    }
    c.fill()
  }
  for (let i = 0; i < 75; i++) {
    c.beginPath()
    c.ellipse(rand() * 1024, 1260 + rand() * 250, 1 + rand() * 5, 2 + rand() * 20, 0, 0, TAU)
    c.fill()
  }
  // Erode the selvedge and open a few longer tears adjacent to the hem.
  for (let y = 100; y < 1536; y += 3) {
    const wear = y / 1536
    const bite = wear * wear * (7 + 39 * rand() + 24 * sin(y * 0.029))
    c.fillRect(0, y, bite, 4)
    c.fillRect(1024, y, -bite * 0.59, 4)
  }
  for (let j = 0; j < 156; j++) {
    c.beginPath()
    c.ellipse(rand() * 1024, 945 + rand() * 480, 1 + rand() * 7, 3 + rand() ** 2 * 51, -0.091, 0, TAU)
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
    const engraved = material === 'engraved'
    if (engraved) material = 'plate'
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
        uv.push(u, engraved ? v : 0.26 + 0.72 * v)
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

// Several armor components share the same feature: a raised central rib
// that tapers into a rolled lip or a point at the end of a plate.
function rib(p, color, w, rows) {
  for (const s of [-1, 1]) {
    p.surface(color, 3, rows.length - 1, (u, v, i) => {
      const [y, z, crownY, crownZ, width = w] = rows[i]
      const f = (1 - u) ** 1.45
      return [s * width * u, mix(y, crownY, f), mix(z, crownZ, f)]
    })
  }
}

function sallet() {
  const p = new Part()
  const shape = ([x, y, z], a, v) => {
    const back = max(0, cos(a))
    const flare = (1 - v) ** 4
    return [x, y + 0.009 * cos(2 * a) * (1 - v), z + flare * back * 0.034]
  }
  // Close-fitting skull, flared over the articulated nape.
  p.rings(
    steel,
    [
      [0.01, 0.123, 0.138, 0.016],
      [0.023, 0.125, 0.14, 0.016],
      [0.074, 0.112, 0.132, 0.011],
      [0.108, 0.112, 0.137, 0.009],
      [0.176, 0.119, 0.146, 0.009],
      [0.221, 0.115, 0.14, 0.007],
      [0.25, 0.102, 0.121, 0.008],
      [0.273, 0.082, 0.099, 0.009],
      [0.293, 0.058, 0.071, 0.011],
      [0.31, 0.024, 0.037, 0.012],
      [0.315, 0, 0, 0.013],
    ],
    40,
    'engraved',
    shape,
  )
  p.rings(
    brass,
    [
      [0.008, 0.123, 0.137, 0.016],
      [0.012, 0.13, 0.157, 0.02],
      [0.019, 0.129, 0.164, 0.022],
      [0.023, 0.125, 0.166, 0.02],
    ],
    32,
    'plate',
    shape,
  )
  p.rings(
    iron,
    [
      [0.181, 0.123, 0.148, 0.011],
      [0.192, 0.122, 0.148, 0.011],
      [0.198, 0.119, 0.144, 0.01],
    ],
    32,
  )
  p.rings(
    brass,
    [
      [0.181, 0.124, 0.148, 0.012],
      [0.186, 0.124, 0.148, 0.012],
    ],
    32,
  )
  // Hollow eye slit, beveled projecting visor, perforated bevor.
  const visorPoint = (a, y, w, d, peak) => {
    const c = cos(a)
    return [sin(a) * w, y + 0.019 * (1 - c) - 0.011 * c ** 8, -c * d - peak * c ** 8]
  }
  function visor(color, rows, layer) {
    p.surface(color, 36, rows.length - 1, (u, v, i) => visorPoint((u - 0.5) * PI, ...rows[i]), layer)
  }
  visor(
    0x060607,
    [
      [0.104, 0.124, 0.16, 0.021],
      [0.189, 0.126, 0.164, 0.024],
    ],
    'cloth',
  )
  visor(
    steel,
    [
      [0.002, 0.096, 0.135, 0.013],
      [0.016, 0.111, 0.148, 0.016],
      [0.071, 0.126, 0.164, 0.03],
      [0.118, 0.134, 0.173, 0.032],
      [0.131, 0.134, 0.174, 0.031],
      [0.134, 0.122, 0.16, 0.025],
    ],
    'engraved',
  )
  visor(brass, [
    [0.118, 0.135, 0.175, 0.033],
    [0.123, 0.135, 0.176, 0.033],
  ])
  visor(iron, [
    [0.156, 0.127, 0.157, 0.029],
    [0.159, 0.136, 0.174, 0.028],
    [0.18, 0.133, 0.17, 0.025],
    [0.216, 0.115, 0.134, 0.014],
  ])
  visor(gilt, [
    [0.159, 0.136, 0.175, 0.029],
    [0.165, 0.136, 0.175, 0.028],
  ])
  rib(p, iron, 0.025, [
    [0.166, -0.174, 0.131, -0.205, 0.012],
    [0.203, -0.14, 0.206, -0.174],
    [0.25, -0.108, 0.262, -0.139],
    [0.289, -0.061, 0.316, -0.074],
    [0.309, 0.004, 0.369, 0.002],
    [0.297, 0.07, 0.318, 0.09],
    [0.26, 0.117, 0.269, 0.142],
    [0.191, 0.151, 0.195, 0.175],
    [0.078, 0.145, 0.077, 0.164, 0.018],
    [0.021, 0.177, 0.018, 0.2, 0.009],
  ])
  p.ridge(brass, 0.005, [
    [0, 0.135, -0.204],
    [0, 0.206, -0.174],
    [0, 0.262, -0.139],
    [0, 0.316, -0.074],
    [0, 0.37, 0.002, 0.18],
    [0, 0.318, 0.09],
    [0, 0.269, 0.142],
    [0, 0.195, 0.175],
    [0, 0.077, 0.164],
    [0, 0.018, 0.201, 1.38],
  ])
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const a = s * (0.248 + i * 0.135)
      p.ridge(
        0x0d0b09,
        0.0041,
        [visorPoint(a, 0.056, 0.124, 0.164, 0.032), visorPoint(a, 0.105, 0.134, 0.175, 0.033)],
        'cloth',
      )
    }
    p.orb(iron, 0.126 * s, 0.166, -0.013, 0.014, 0.041, 0.041, 12)
    p.orb(brass, 0.137 * s, 0.166, -0.013, 0.01, 0.024, 0.024, 10)
    p.orb(steel, 0.145 * s, 0.166, -0.013, 0.007, 0.015, 0.015, 8)
    p.ridge(brass, 0.006, [
      [s * 0.11, 0.053, 0.062],
      [s * 0.115, 0.117, 0.064],
      [s * 0.119, 0.167, 0.048],
      [s * 0.126, 0.222, 0.048, 0.1],
    ])
    p.ridge(bronze, 0.004, [
      [s * 0.12, 0.173, 0.045],
      [s * 0.09, 0.245, 0.074],
      [s * 0.052, 0.287, 0.063],
      [s * 0.02, 0.31, 0.039, 0.3],
    ])
    for (let i = 0; i < 3; i++) {
      const a = s * (0.29 + i * 0.38)
      p.orb(gilt, sin(a) * 0.123, 0.189, 0.012 + cos(a) * 0.149, 0.0065, 0.0065, 0.0065, 6)
    }
  }
  return p
}

function cuirass() {
  const p = new Part()
  p.rings(
    mail,
    [
      [-0.042, 0.178, 0.126],
      [0.149, 0.151, 0.125],
      [0.346, 0.189, 0.136],
      [0.508, 0.236, 0.15],
      [0.596, 0.185, 0.124],
      [0.739, 0.092, 0.092],
    ],
    20,
    'cloth',
  )
  // Articulated plackart. The edges dip toward the central breastbone.
  const arch = ([x, y, z], a) => [x, y - 0.025 * cos(2 * a) - 0.021 * max(0, -cos(a)) ** 14, z]
  for (let i = 0; i < 4; i++) {
    const y = 0.113 + 0.059 * i,
      r = 0.166 + 0.01 * i
    p.rings(
      i === 3 ? steel : iron,
      [
        [y, r, r * 0.83],
        [y + 0.014, r + 0.006, r * 0.86],
        [y + 0.063, r + 0.005, r * 0.88],
        [y + 0.094, r, r * 0.86],
      ],
      24,
      'plate',
      arch,
    )
    p.rings(
      i === 3 ? brass : edge,
      [
        [y, r, r * 0.84],
        [y + 0.007, r + 0.006, r * 0.87],
      ],
      24,
      'plate',
      arch,
    )
  }
  const form = (p, a, t) => {
    const [x, y, z] = arch(p, a)
    const k = max(0, -cos(a))
    return [x, y, z - k * (0.02 * k ** 14 + 0.004 * cos(22 * a)) * (1 - t)]
  }
  p.rings(
    steel,
    [
      [0.267, 0.177, 0.157],
      [0.288, 0.19, 0.172],
      [0.336, 0.207, 0.177],
      [0.405, 0.224, 0.181],
      [0.466, 0.24, 0.179],
      [0.51, 0.251, 0.168],
      [0.568, 0.234, 0.145],
      [0.607, 0.193, 0.132],
      [0.645, 0.133, 0.115],
    ],
    48,
    'engraved',
    form,
  )
  p.rings(
    brass,
    [
      [0.266, 0.18, 0.163],
      [0.274, 0.186, 0.172],
    ],
    40,
    'plate',
    arch,
  )
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = s * (0.069 + i * 0.049)
      p.ridge(i === 0 ? brass : edge, 0.0048, [
        [x * 0.192, 0.234, -0.181, 0.17],
        [x * 0.51, 0.316, -0.184 + i * 0.007],
        [x * 0.82, 0.412, -0.178 + i * 0.014],
        [x, 0.502, -0.163 + i * 0.02],
        [x * 1.17, 0.569, -0.115 + i * 0.024, 0.17],
      ])
    }
    p.ridge(
      hide,
      0.028,
      [
        [s * 0.175, 0.508, -0.118],
        [s * 0.178, 0.578, -0.097],
        [s * 0.172, 0.614, -0.015],
        [s * 0.178, 0.582, 0.1],
      ],
      'cloth',
      6,
    )
    p.orb(brass, s * 0.177, 0.518, -0.13, 0.024, 0.026, 0.014)
  }
  // Nested gorget plates protect the neck without covering the chin.
  p.rings(
    iron,
    [
      [0.546, 0.205, 0.17],
      [0.562, 0.212, 0.174],
      [0.61, 0.165, 0.136],
      [0.632, 0.117, 0.116],
    ],
    28,
    'engraved',
    arch,
  )
  p.rings(
    brass,
    [
      [0.543, 0.206, 0.171],
      [0.549, 0.21, 0.175],
    ],
    28,
    'plate',
    arch,
  )
  for (let i = 0; i < 3; i++) {
    const y = 0.604 + i * 0.034,
      r = 0.145 - i * 0.01
    p.rings(
      iron,
      [
        [y, r + 0.009, r],
        [y + 0.009, r + 0.007, r],
        [y + 0.039, r - 0.011, r - 0.009],
      ],
      24,
    )
    p.rings(
      edge,
      [
        [y, r + 0.009, r],
        [y + 0.004, r + 0.009, r + 0.002],
      ],
      24,
    )
  }
  // Crossed folds roll out of the fastenings, then merge into the animated panel.
  for (let i = 0; i < 4; i++) {
    const fold = []
    for (let j = 0; j <= 14; j++) {
      const u = j / 14,
        arc = sin(PI * u)
      fold.push([
        0.451 * u - 0.228,
        0.606 + 0.044 * u - arc * (0.033 + i * 0.027),
        0.101 + 0.101 * arc + 0.013 * i,
        0.49 + arc * 0.56,
      ])
    }
    p.ridge(i % 2 ? wine : 0x721924, 0.026, fold, 'cloth', 7)
  }
  return p
}

function waist() {
  const p = new Part()
  // A split riding coat allows the two tassets to follow their own thighs.
  const split = ([x, y, z], a, t) => {
    const f = 1 + 0.043 * sin(12 * a + t) + 0.027 * cos(17 * a)
    return [x * f, y + (1 - t) * (0.178 * abs(cos(a)) ** 13 + 0.014 * cos(9 * a)), z * f]
  }
  p.rings(
    0x3e1619,
    [
      [-0.356, 0.264, 0.186],
      [-0.265, 0.25, 0.178],
      [-0.162, 0.234, 0.157],
      [0.042, 0.19, 0.127],
    ],
    52,
    'cloth',
    split,
  )
  for (let i = 0; i < 3; i++) {
    const y = 0.071 - i * 0.056,
      r = 0.19 + i * 0.017
    const curve = ([x, h, z], a) => [x, h + 0.014 * cos(4 * a) - 0.021 * cos(2 * a), z]
    p.rings(
      iron,
      [
        [y - 0.062, r + 0.021, r * 0.82],
        [y - 0.052, r + 0.019, r * 0.82],
        [y + 0.002, r, r * 0.786],
        [y + 0.035, r - 0.006, r * 0.75],
      ],
      28,
      'engraved',
      curve,
    )
    p.rings(
      i === 2 ? brass : edge,
      [
        [y - 0.064, r + 0.021, r * 0.82],
        [y - 0.057, r + 0.022, r * 0.827],
      ],
      28,
      'plate',
      curve,
    )
  }
  const tilt = ([x, y, z]) => [x, y - 0.211 * x, z]
  p.rings(
    hide,
    [
      [0.023, 0.218, 0.179],
      [0.036, 0.222, 0.18],
      [0.107, 0.201, 0.164],
      [0.114, 0.193, 0.159],
    ],
    32,
    'cloth',
    tilt,
  )
  for (const y of [0.03, 0.099]) {
    const w = 0.235 - 0.29 * y
    p.rings(
      bronze,
      [
        [y, w, w * 0.811],
        [y + 0.007, w, w * 0.811],
      ],
      32,
      'plate',
      tilt,
    )
  }
  for (let i = 0; i < 14; i++) {
    const a = ((i + 0.5) * TAU) / 14
    const v = tilt([0.215 * sin(a), 0.071, 0.177 * cos(a)])
    p.orb(brass, ...v, 0.009, 0.009, 0.009, 6)
  }
  p.ridge(brass, 0.009, [
    [-0.053, 0.121, -0.169],
    [0.056, 0.101, -0.169],
    [0.056, 0.017, -0.185],
    [-0.053, 0.04, -0.185],
    [-0.053, 0.121, -0.169],
  ])
  p.ridge(gilt, 0.006, [
    [-0.054, 0.081, -0.181],
    [0.021, 0.066, -0.186],
  ])
  p.rings(
    hide,
    [
      [-0.104, 0.047, 0.039, 0.115, 0.202],
      [-0.086, 0.072, 0.052, 0.115, 0.202],
      [0.02, 0.064, 0.062, 0.109, 0.194],
      [0.062, 0.043, 0.047, 0.11, 0.186],
      [0.074, 0, 0, 0.11, 0.186],
    ],
    10,
    'cloth',
  )
  p.orb(brass, 0.238, 0, 0.161, 0.012)
  return p
}

function pauldron(s) {
  const p = new Part()
  const bell = ([x, y, z], a, v) => {
    const outer = s * sin(a)
    const lip = (1 - v) ** 2
    const f = 1 + 0.014 * cos(12 * a) * (1 - v)
    return [x * f - 0.024 * s * v, y + (0.026 * outer - 0.012 * cos(a * 4)) * lip, z * f]
  }
  // A single swept shoulder cap. The smaller lames underneath turn with the humerus.
  p.rings(
    steel,
    [
      [-0.061, 0.158, 0.196],
      [-0.052, 0.161, 0.199],
      [-0.028, 0.158, 0.198],
      [0.019, 0.149, 0.188],
      [0.05, 0.135, 0.172],
      [0.084, 0.118, 0.156],
      [0.104, 0.091, 0.132],
      [0.123, 0.062, 0.101],
      [0.138, 0.031, 0.053],
      [0.142, 0, 0],
    ],
    40,
    'engraved',
    bell,
  )
  const lip = []
  for (let j = 0; j <= 40; j++) {
    const a = (TAU * j) / 40
    lip.push(bell([sin(a) * 0.159, -0.061, cos(a) * 0.197], a, 0))
  }
  p.ridge(brass, 0.0052, lip, 'plate', 6)
  p.ridge(
    bronze,
    0.003,
    lip.map(([x, y, z]) => [x * 1.012, y + 0.014, z * 1.012]),
  )
  for (let j = 0; j <= 8; j++) {
    const a = (j * PI) / 8
    const [x, y, z] = bell([s * sin(a) * 0.161, -0.036, cos(a) * 0.197], s * a, 0.1)
    p.orb(gilt, x, y, z, 0.0067, 0.0067, 0.0067, 6)
  }
  // A rolled longitudinal ridge along the upper edge facing the gorget.
  const spine = []
  for (let i = 0; i <= 20; i++) {
    const a = (i * PI) / 20
    spine.push([-s * (0.063 - 0.037 * sin(a)), -0.039 + 0.19 * sin(a), 0.182 * cos(a), 0.18 + 0.87 * sin(a)])
  }
  p.ridge(iron, 0.017, spine, 'plate', 7)
  p.ridge(
    brass,
    0.004,
    spine.map(([x, y, z, r]) => [x, y + r * 0.014, z * 1.047, r]),
  )
  return p
}

function upperLimb(isLeg, s) {
  const p = new Part()
  const r = isLeg ? 0.092 : 0.069,
    y = isLeg ? -0.448 : -0.323
  p.rings(
    mail,
    [
      [y - 0.043, r * 0.68],
      [y, r * 0.89],
      [y + 0.053, r * 0.86],
      [y * 0.6, r],
      [-0.054, r * 1.16],
      [0.026, r],
    ],
    16,
    'cloth',
  )
  p.rings(
    iron,
    [
      [y + 0.063, r * 0.93],
      [y + 0.089, r * 0.964],
      [y * 0.62, r * 1.064],
      [y * 0.42, r * 1.19],
      [-0.053, r * 1.16],
    ],
    16,
    'engraved',
  )
  const sculpt = ([x, h, z], a) => {
    const outer = sin(a) * s
    return [
      x * (1 + 0.024 * cos(10 * a)),
      h - 0.021 * outer + 0.014 * cos(4 * a),
      z * (1 + 0.023 * cos(12 * a)),
    ]
  }
  for (let i = 0; i < 3; i++) {
    const w = isLeg ? 0.117 + i * 0.007 : 0.089 + i * 0.014
    const h = isLeg ? -0.265 + i * 0.069 : -0.216 + i * 0.052
    const d = w * (isLeg ? 1.15 : 1.21)
    p.rings(
      i === 2 ? steel : iron,
      [
        [h, w, d],
        [h + 0.01, w + 0.002, d],
        [h + 0.054, w - 0.005, d - 0.01],
        [h + 0.108, w - 0.015, d - 0.024],
      ],
      24,
      'engraved',
      sculpt,
    )
    p.rings(
      i === 1 ? edge : brass,
      [
        [h, w + 0.002, d + 0.002],
        [h + 0.006, w + 0.003, d + 0.003],
      ],
      24,
      'plate',
      sculpt,
    )
    for (const sign of [-1, 1]) {
      const a = s * (sign > 0 ? 0.89 : PI - 0.89)
      p.orb(gilt, ...sculpt([w * sin(a), h + 0.017, d * cos(a)], a), 0.006, 0.006, 0.006, 6)
    }
  }
  if (isLeg) {
    // Scalloped lower edge of the mail shirt peeking beneath the hip plates.
    p.rings(
      0x393339,
      [
        [-0.339, 0.115, 0.129],
        [-0.302, 0.117, 0.134],
        [-0.225, 0.112, 0.13],
      ],
      24,
      'cloth',
      sculpt,
    )
  }
  return p
}

function lowerLimb(isLeg, s) {
  const p = new Part()
  // Anatomically tapered calf and forearm. The convex side is offset away
  // from the shin to leave room for the calf muscle.
  const rows = isLeg
    ? [
        [-0.45, 0.071, 0.077],
        [-0.417, 0.069, 0.074],
        [-0.35, 0.059, 0.068, 0.004],
        [-0.299, 0.062, 0.071, 0.007],
        [-0.237, 0.073, 0.083, 0.013],
        [-0.174, 0.083, 0.099, 0.014],
        [-0.133, 0.09, 0.101, 0.011],
        [-0.088, 0.087, 0.089],
        [-0.043, 0.076, 0.079],
      ]
    : [
        [-0.248, 0.056, 0.058],
        [-0.226, 0.056, 0.059],
        [-0.211, 0.052, 0.056],
        [-0.196, 0.054, 0.059],
        [-0.15, 0.063, 0.068],
        [-0.101, 0.069, 0.079],
        [-0.056, 0.071, 0.078],
        [-0.015, 0.066, 0.066],
      ]
  const face = isLeg ? -1 : 1
  const flute = ([x, h, z], a) => {
    const peak = 0.012 * max(0, face * cos(a)) ** 16
    return [x, h, z + face * peak + 0.0024 * cos(9 * a)]
  }
  p.rings(steel, rows, 28, 'engraved', flute)
  const [y, rx, rz] = rows[0]
  p.rings(
    brass,
    [
      [y - 0.005, rx, rz],
      [y, rx + 0.003, rz + 0.003],
      [y + 0.006, rx, rz],
    ],
    24,
    'plate',
    flute,
  )
  for (const sign of [-1, 1]) {
    const a = (isLeg ? PI : 0) + sign * 0.53
    const lines = rows.map(([h, w, d, z = 0]) => flute([w * sin(a), h, z + d * cos(a)], a))
    p.ridge(sign === s ? edge : brass, 0.0034, lines)
  }
  if (isLeg) {
    for (const i of [2, 5]) {
      const [h, x, z, off] = rows[i]
      p.rings(
        hide,
        [
          [h, x + 0.003, z + 0.004, off],
          [h + 0.017, x + 0.007, z + 0.007, off],
        ],
        16,
        'cloth',
        flute,
      )
      p.orb(brass, s * (x + 0.005), h + 0.008, off, 0.007, 0.012, 0.019, 8)
    }
  } else {
    p.rings(
      dark,
      [
        [-0.264, 0.042],
        [-0.239, 0.048],
        [-0.208, 0.051],
      ],
      16,
    )
    p.rings(
      iron,
      [
        [-0.238, 0.061],
        [-0.219, 0.062],
        [-0.198, 0.068],
        [-0.177, 0.074],
      ],
      24,
      'engraved',
    )
    p.rings(
      brass,
      [
        [-0.181, 0.075],
        [-0.175, 0.075],
      ],
      24,
    )
  }

  // Knee and elbow shells sweep to a central point with a separate side fan.
  const r = isLeg ? 0.095 : 0.079
  const shell = ([x, h, z], a, v) => {
    const peak = max(0, face * cos(a))
    const point = peak ** 6 * sin(PI * v)
    return [x, h + 0.022 * cos(2 * a) * (v * 2 - 1), z + face * (0.024 * peak + 0.019 * point)]
  }
  p.rings(
    iron,
    [
      [-r, r * 0.91, r * 0.94],
      [-r * 0.83, r * 1.018, r],
      [-r * 0.39, r * 1.052, r],
      [0, r * 1.08, r * 1.055],
      [r * 0.47, r * 1.024, r],
      [r * 0.79, r * 0.98, r * 0.81],
      [r * 0.839, r * 0.78, r * 0.74],
    ],
    24,
    'engraved',
    shell,
  )
  const seam = []
  for (let i = 0; i <= 16; i++) {
    const a = (i * PI) / 16
    seam.push([cos(a) * r * 1.08, -0.025 * sin(a) ** 4, face * (r * 1.08 * sin(a) + 0.044 * sin(a) ** 4)])
  }
  p.ridge(brass, 0.0042, seam)
  const fan = (a, t) => [
    s * (r * 1.13 - t * t * 0.023),
    r * t * cos(a) * 0.99,
    r * t * sin(a) * 1.08 - face * (0.025 + 0.047 * t * abs(sin(a)) ** 3),
  ]
  p.surface(steel, 24, 4, (u, v) => fan(TAU * u, 1 - v), 'engraved', true)
  p.ridge(
    brass,
    0.004,
    Array.from({ length: 25 }, (_, i) => fan((TAU * i) / 24, 1)),
  )
  p.orb(brass, s * (r * 1.13), 0, -face * 0.025, 0.009, 0.018, 0.018, 8)
  return p
}

const wristBack = 0.096
const wristDrop = 0.018
const rearGrip = -0.137

function gauntlet(s) {
  const p = new Part()
  // The hilt occupies a continuous cylindrical opening along +Y. The
  // forearm meets the heel of the hand on +Z, behind the knuckles.
  const sections = [
    [-0.026, 0.041, 0.011, 0.048, 0.003],
    [-0.009, 0.043, 0.018, 0.055, 0.002],
    [0.014, 0.041, 0.022, 0.057, 0.002],
    [0.031, 0.028, 0.032, 0.058, 0.001],
    [0.047, 0.012, 0.044, 0.057, -0.006],
    [0.072, 0.004, 0.047, 0.05, -0.013],
    [wristBack, 0, 0.045, 0.044, -wristDrop],
    [0.104, 0, 0.034, 0.035, -wristDrop],
  ]
  const palm = (u, i, scale) => {
    const [z, x, w, h, y] = sections[i]
    return [s * (x + w * cos(u) * scale), y + h * sin(u) * scale, z]
  }
  p.surface(hide, 16, sections.length - 1, (u, v, i) => palm(TAU * u, i, 1), 'cloth', true)
  p.surface(steel, 12, 5, (u, v, i) => palm((u - 0.5) * 2.76, i, 1.133), 'engraved')
  p.ridge(
    brass,
    0.0032,
    Array.from({ length: 13 }, (_, j) => palm((j / 12 - 0.5) * 2.76, 5, 1.135)),
  )
  // Separate dorsal scales follow each finger and overlap a leather underglove.
  for (let i = 0; i < 4; i++) {
    const y = -0.041 + 0.0276 * i
    const size = [0.89, 0.982, 1.025, 0.96][i]
    const curl = (a, radius = 1) => {
      const r = 0.0226 + 0.0141 * size
      return [s * r * cos(a), y - 0.005 * sin(a) + 0.0016 * a, -r * sin(a), radius * size]
    }
    const path = [-0.14, 0.46, 1.04, 1.61, 2.12, 2.738, 3.28, 3.65]
    p.ridge(
      hide,
      0.0126,
      path.map((a) => curl(a)),
      'cloth',
      7,
    )
    const joints = [0.301, 1.527, 2.688, 3.657]
    for (let j = 0; j < 3; j++) {
      const from = joints[j],
        to = joints[j + 1]
      p.ridge(
        j === 1 ? iron : steel,
        0.0151,
        [
          curl(from, 0.85),
          curl(mix(from, to, 0.166), 1),
          curl(mix(from, to, 0.518), 1.05),
          curl(mix(from, to, 0.875), 1.01),
          curl(to, j === 2 ? 0.48 : 0.8),
        ],
        'plate',
        7,
      )
    }
    p.orb(steel, 0.042 * s, y, -0.019, 0.019, 0.014, 0.022, 8)
    p.ridge(iron, 0.0119, [
      [0.05 * s, y, -0.019],
      [0.06 * s, y, 0.004],
      [0.058 * s, y * 0.92, 0.027, 0.641],
      [0.052 * s, y * 0.78, 0.052, 0.11],
    ])
    p.orb(brass, 0.057 * s, y, -0.023, 0.0044, 0.0044, 0.0044, 6)
  }
  // The thumb crosses the index and middle finger. Leave the grip exposed
  // between the web of the thumb and the raised collar of the guard.
  p.ridge(
    hide,
    0.021,
    [
      [0, 0.02, 0.062],
      [-0.024 * s, 0.046, 0.042],
      [-0.04 * s, 0.05, 0.021],
      [-0.048 * s, 0.04, -0.007],
      [-0.042 * s, 0.021, -0.031, 0.631],
    ],
    'cloth',
    8,
  )
  p.ridge(
    iron,
    0.022,
    [
      [-0.013 * s, 0.035, 0.054, 0.78],
      [-0.032 * s, 0.051, 0.039],
      [-0.047 * s, 0.052, 0.015],
      [-0.051 * s, 0.046, 0.001, 0.849],
    ],
    'plate',
    8,
  )
  p.ridge(
    steel,
    0.019,
    [
      [-0.053 * s, 0.045, 0.001, 0.847],
      [-0.055 * s, 0.039, -0.007],
      [-0.05 * s, 0.027, -0.024],
      [-0.041 * s, 0.021, -0.035, 0.51],
    ],
    'plate',
    8,
  )
  return p
}

function sabaton() {
  const p = new Part()
  const form = ([x, y, z], a) => [x * (1 - 0.1 * cos(a)), y, z]
  p.rings(
    0x231e1b,
    [
      [-0.114, 0, 0, -0.061],
      [-0.114, 0.076, 0.155, -0.061],
      [-0.1, 0.079, 0.158, -0.061],
      [-0.085, 0.081, 0.161, -0.061],
      [-0.049, 0.076, 0.145, -0.055],
      [0.009, 0.066, 0.104, -0.024],
      [0.081, 0.057, 0.058],
    ],
    20,
    'cloth',
    form,
  )
  p.rings(
    bronze,
    [
      [-0.096, 0.081, 0.162, -0.061],
      [-0.086, 0.082, 0.163, -0.061],
    ],
    20,
    'plate',
    form,
  )
  p.rings(
    iron,
    [
      [-0.081, 0.071, 0.1, 0.002],
      [-0.067, 0.076, 0.107, -0.002],
      [0.015, 0.068, 0.086],
      [0.046, 0.064, 0.077],
    ],
    20,
    'engraved',
  )
  // Segments extend over the instep and narrow into a tapered toe box.
  for (let i = 0; i < 6; i++) {
    const z = -0.239 + 0.037 * i
    const shape = (u, t) => {
      const a = PI * u,
        depth = z + t * 0.047
      const rx = 0.083 * (1 - smooth(-depth, 0.157, 0.266) * 0.72)
      const h = 0.061 + 0.122 * smooth(depth, -0.159, 0.051) - 0.012 * t
      return [rx * cos(a), -0.082 + h * sin(a) ** 0.8, depth - 0.008 * sin(a)]
    }
    p.surface(i % 2 ? iron : steel, 16, 3, shape)
    p.ridge(
      i === 0 || i === 5 ? brass : edge,
      0.0034,
      Array.from({ length: 13 }, (_, j) => shape(j / 12, 0)),
    )
  }
  p.orb(iron, 0, -0.055, -0.229, 0.039, 0.031, 0.027, 10)
  return p
}

const swordLength = 1.57
function greatsword() {
  const p = new Part()
  p.rings(
    hide,
    [
      [-0.201, 0.021],
      [0.122, 0.021],
    ],
    12,
    'cloth',
  )
  for (let i = 0; i < 14; i++) {
    const y = i * 0.023 - 0.196
    p.rings(
      i % 4 ? bronze : brass,
      [
        [y, 0.022],
        [y + 0.005, 0.022],
      ],
      10,
      'plate',
      ([x, h, z]) => [x, h + 0.44 * x, z],
    )
  }
  p.rings(
    steel,
    [
      [-0.255, 0],
      [-0.236, 0.029],
      [-0.22, 0.033],
      [-0.209, 0.027],
      [-0.201, 0.023],
      [-0.192, 0.024],
    ],
    12,
    'engraved',
  )
  p.rings(
    brass,
    [
      [-0.232, 0.032],
      [-0.226, 0.034],
      [-0.22, 0.034],
    ],
    12,
  )
  p.rings(
    brass,
    [
      [0.085, 0.026],
      [0.104, 0.04],
      [0.132, 0.047],
      [0.181, 0.042],
    ],
    10,
  )
  for (const s of [-1, 1]) {
    p.ridge(
      iron,
      0.033,
      [
        [0, 0.132, 0],
        [s * 0.111, 0.133, 0, 0.83],
        [s * 0.177, 0.141, 0, 0.747],
        [s * 0.192, 0.144, 0, 0.87],
        [s * 0.206, 0.145, 0, 0.92],
      ],
      'engraved',
      8,
    )
    p.ridge(
      gilt,
      0.031,
      [
        [s * 0.191, 0.144, 0],
        [s * 0.205, 0.145, 0],
        [s * 0.209, 0.145, 0, 0],
      ],
      'plate',
      8,
    )
    for (const d of [-1, 1]) {
      p.ridge(brass, 0.0054, [
        [0, 0.132, d * 0.035],
        [s * 0.069, 0.135, d * 0.032],
        [s * 0.129, 0.137, d * 0.027],
        [s * 0.191, 0.145, d * 0.027],
      ])
    }
  }

  // Independent bevels and recessed central fuller catch different sky colors.
  const profiles = [
    [0.149, 0.05],
    [0.185, 0.061],
    [0.276, 0.054],
    [1.18, 0.041],
    [1.37, 0.032],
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
    strip(-0.145, d * 0.21, 0.145, d * 0.21, 0x646561)
    for (const s of [-1, 1]) {
      strip(0.145 * s, d * 0.21, 0.19 * s, d * 0.29, gilt, 'plate')
      strip(0.19 * s, d * 0.29, 0.81 * s, d * 0.14, s === d ? 0xcdd1d0 : 0xabadb3)
      strip(0.81 * s, d * 0.14, s, 0, 0xffffff)
      p.ridge(brass, 0.006, [
        [0, 0.139, 0.035 * d],
        [s * 0.044, 0.195, 0.016 * d],
        [0, 0.382, 0.012 * d, 0.04],
      ])
    }
    p.orb(gilt, 0, 0.144, d * 0.039, 0.032, 0.043, 0.012, 8)
    p.orb(iron, 0, 0.144, d * 0.048, 0.022, 0.031, 0.008, 6)
  }
  return p
}

function attachCape(parent, map) {
  const w = 42,
    h = 26
  const cloth = new THREE.PlaneGeometry(1, 1, w, h)
  cloth.attributes.position.setUsage(THREE.DynamicDrawUsage)
  cloth.attributes.normal.setUsage(THREE.DynamicDrawUsage)
  const colors = []
  for (let i = 0; i <= h; i++) {
    for (let j = 0; j <= w; j++) {
      const shade = 0.84 + sin((j / w) * TAU * 5.2) * 0.093 + cos(i * 0.384) * 0.045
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
      emissive: 0x100203,
    }),
  )
  cape.name = 'Crimson mantle'
  cape.castShadow = cape.receiveShadow = true
  parent.add(cape)
  const drift = new Float32Array(h + 1),
    wake = new Float32Array(h + 1)
  return function flutter(time, dt, forward, side, yaw, tuck, death, ground, height) {
    const pos = cloth.attributes.position
    // A cascade of damped sections carries a change of direction from the
    // shoulders to the hem. Each section has a fixed arc length under load.
    drift[0] = -0.96 * side - 0.57 * yaw
    wake[0] = max(0, forward) + 0.39 * abs(side)
    const loose = 1 - 0.88 * tuck
    const length = (1.523 - 0.875 * tuck - death * 0.29) / h
    const response = time === 0 ? 1 : dt / (dt + 0.012)
    let x = -0.009,
      y = 0.561,
      z = 0.121
    for (let i = 0; i <= h; i++) {
      const v = i / h,
        curve = sin(v * PI)
      const roll = sin(11 * v - 4.34 * time)
      if (i) {
        drift[i] += (drift[i - 1] - drift[i]) * response
        wake[i] += (wake[i - 1] - wake[i]) * response
        const wind = 0.574 + 0.149 * sin(1.75 * time - 6 * v) + 0.119 * roll
        const dx = loose * (0.088 + 1.09 * v) * (drift[i] - wind * (1 - 0.54 * wake[i]))
        const dz = 0.063 + loose * (0.527 * (1 - v) ** 9 + 0.22 + wake[i] * 0.85 + 0.164 * roll)
        const dy = 1 - 0.25 * wake[i] * loose
        const scale = length / sqrt(dx * dx + dy * dy + dz * dz)
        x += scale * dx
        y -= scale * dy
        z += scale * dz
      }
      const span = 0.198 + loose * (0.314 * v + 0.075 * curve)
      const twist = loose * (0.085 * sin(7 * v - time * 2.29) + 0.139 * drift[i])
      const neck = (1 - v) ** 6
      for (let j = 0; j <= w; j++) {
        const u = j / w,
          a = 2 * u - 1
        const fold = u + 0.036 * sin(6 * u + v * 3) + 0.057 * sin(v * 5 - u * 3 + roll * 0.37)
        const pleat = sin(TAU * 5.17 * fold) + 0.22 * cos(TAU * 9 * fold)
        const wave = sin(12 * u + time * 4.3 - 9 * v) + 0.43 * cos(4 * u - time * 2.38 + 11 * v)
        const hem = loose * v * v
        const px = x + span * a + hem * (0.048 * wave - 0.052 * a ** 3)
        const py =
          y +
          neck * (0.026 * u - 0.067 * sin(PI * u)) +
          hem * (0.124 * (1 - u) ** 2 + 0.074 * wave + 0.038 * pleat) +
          twist * a * curve * 0.29
        const pz =
          z +
          0.089 * sin(u * PI) +
          0.036 * curve +
          loose * (0.019 + 0.037 * curve) * pleat +
          v * twist * a +
          hem * 0.083 * wave
        const raise = max(0, 0.026 - height - ground.x * px - ground.y * py - ground.z * pz)
        pos.setXYZ(i * (w + 1) + j, px + ground.x * raise, py + ground.y * raise, pz + ground.z * raise)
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
  const upper = upperLimb(leg, s).mount(parent, materials, leg ? 'Cuisse' : 'Rerebrace')
  const lower = lowerLimb(leg, s).mount(parent, materials, leg ? 'Greave' : 'Vambrace')
  const end = leg ? sabaton().mount(parent, materials, 'Boot') : new THREE.Group()
  if (!leg) {
    end.name = 'Gauntlet'
    parent.add(end)
  }
  const palm = leg ? null : gauntlet(s).mount(end, materials, 'Fingers')
  const cap = leg ? null : pauldron(s).mount(parent, materials, 'Pauldron')
  const pole = leg ? vec(s * 0.14, 0, -1) : vec(s * 0.48, -0.82, 1)
  const axis = vec(),
    normal = vec(),
    temp = vec()
  const origin = upper.position.set(s * (leg ? 0.111 : 0.239), leg ? 0 : 0.557, 0)
  if (cap) cap.position.copy(origin)
  function place(target) {
    if (cap) {
      origin.set(s * 0.239, 0.557, 0)
      cap.position.copy(origin)
    }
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
  if (leg) return { place, end, origin, pole }
  // A blade can roll around its axis without winding the forearm up with
  // it. Fit the socket at the heel of the palm, not in the middle of the hilt.
  const shaft = vec(),
    palmZ = vec(),
    pommel = vec(),
    wrist = vec()
  const inv = new THREE.Quaternion()
  const neutral = new THREE.Quaternion().setFromAxisAngle(vec(1, 0, 0), -PI / 2)
  function fitHand(support = 1) {
    if (support < 1) {
      inv.copy(lower.quaternion).multiply(neutral)
      end.quaternion.slerp(inv, 1 - support)
    }
    shaft.copy(up).applyQuaternion(end.quaternion)
    palmZ.subVectors(lower.position, end.position)
    palmZ.addScaledVector(shaft, -palmZ.dot(shaft))
    if (palmZ.lengthSq() < 0.0484) {
      // At full extension the elbow and the grip can become collinear.
      // Keep the wrist on the side of the elbow instead of flipping it over.
      temp.copy(pole).addScaledVector(shaft, -pole.dot(shaft)).normalize()
      const near = 1 - smooth(palmZ.lengthSq(), 0.008, 0.0484)
      palmZ.addScaledVector(temp, near * max(0, 0.142 - palmZ.dot(temp)))
    }
    palmZ.normalize()
    temp.copy(palmZ).applyQuaternion(inv.copy(end.quaternion).invert())
    palm.quaternion.setFromAxisAngle(up, Math.atan2(temp.x, temp.z))
    wrist.copy(end.position).addScaledVector(palmZ, wristBack).addScaledVector(shaft, -wristDrop)
    axis.subVectors(wrist, origin)
    const distance = max(0.001, axis.length())
    axis.normalize()
    normal.copy(pole).addScaledVector(palmZ, 1.166)
    normal.addScaledVector(axis, -normal.dot(axis)).normalize()
    const stretch = max(1, distance / (a + 0.248) + 0.017)
    const humerus = a * stretch,
      ulna = 0.248 * stretch
    const along = clamp(
      (distance * distance + humerus * humerus - ulna * ulna) / (2 * distance),
      -humerus,
      humerus,
    )
    lower.position
      .copy(origin)
      .addScaledVector(axis, along)
      .addScaledVector(normal, sqrt(max(0, humerus * humerus - along * along)))
    // During a thrust the pommel passes under the elbow. Bend out around
    // the shaft, allowing the clavicle to glide into a long extension.
    const gap = temp.subVectors(lower.position, end.position).dot(palmZ)
    const clearance = (1 - smooth(gap, 0.132, 0.181)) * smooth(-temp.dot(shaft), 0.118, 0.22)
    if (clearance > 0) {
      temp.copy(end.position).addScaledVector(shaft, -0.254).addScaledVector(palmZ, 0.165)
      lower.position.lerp(temp, clearance * smooth(temp.distanceTo(origin), 0.278, 0.33))
    }
    const over = temp.subVectors(lower.position, origin).length() - a
    if (over > 0) {
      temp.normalize()
      origin.addScaledVector(temp, min(0.076, over * 0.77))
      cap.position.copy(origin)
      lower.position.addScaledVector(temp, -max(0, over - 0.105) * 0.65)
    }
    // Keep the elbow guard outside the pommel as the sword comes back.
    // Project onto the upper arm so the wrist and the blade stay on track.
    if (s > 0) {
      pommel.copy(end.position).addScaledVector(shaft, -0.223)
      axis.subVectors(lower.position, origin)
      const u = clamp(temp.subVectors(pommel, origin).dot(axis) / max(0.001, axis.lengthSq()), 0.25, 1)
      temp.copy(origin).addScaledVector(axis, u).sub(pommel)
      const radius = temp.length()
      if (radius < 0.172) {
        lower.position.addScaledVector(temp, min(0.09, (0.172 - radius) / u) / max(0.01, radius))
      }
    }
    upper.scale.y = lower.position.distanceTo(origin) / a
    lower.scale.y = lower.position.distanceTo(wrist) / 0.248
    upper.quaternion.setFromUnitVectors(down, temp.subVectors(lower.position, origin).normalize())
    lower.quaternion.setFromUnitVectors(down, temp.subVectors(wrist, lower.position).normalize())
    cap.quaternion.identity().slerp(upper.quaternion, 0.47)
  }
  return { place, end, origin, pole, fitHand }
}

// Actor-space animation keys. Each row holds normalized time, wrist position,
// blade yaw / elevation / bank, then chest yaw / lean / tilt and hip drop /
// forward travel / weight shift. The collision frames are keys, not estimates.
// prettier-ignore
const cuts = [
  // Descending forehand. Let the point fall away before drawing it back in.
  [
    [0,    .42,-.01,-.15,  2.03,-.52,-.19,   .00, .03, .00, .00,  .00,  .00],
    [.14,  .55, .29, .05,  2.28, .09, .41,  -.45,-.01,-.11, .05, -.06,  .07],
    [.255, .65, .62,-.03,  1.89, .62, .89,  -.89,-.08,-.15, .12, -.09,  .11],
    [.355, .45, .64,-.45,  .795, .29,1.06,  -.24, .07,-.08, .09,  .04,  .02],
    [.44,  .08, .45,-.72, -.014,-.11,1.10,   .32, .24, .06, .13,  .14, -.06],
    [.525,-.34, .28,-.44, -.875,-.39,1.17,   .83, .32, .16, .17,  .18, -.10],
    [.642,-.41, .18,-.24, -1.65,-.55,1.02,  1.04, .35, .16, .16,  .16, -.12],
    [.773,-.31, .23,-.39, -1.41,-.64, .61,   .82, .24, .09, .13,  .11, -.08],
    [.904, .07, .23,-.52,  -.08,-.68, .04,   .28, .18, .02, .08,  .06, -.03],
    [1,    .36, .08,-.21,  1.37,-.55,-.08,   .02, .06, .00, .02,  .00,  .00],
  ],
  // Rising return. The hips unwind first and drive the blade up and out.
  [
    [0,   -.30, .23,-.39, -1.39,-.64, .59,   .79, .23, .08, .12,  .09, -.07],
    [.18, -.39, .20,-.28, -1.85,-.46, .88,   .97, .26, .17, .18, -.02, -.10],
    [.26, -.42, .23,-.34, -1.81,-.39,1.04,   .92, .29, .18, .20, -.03, -.11],
    [.355,-.35, .29,-.48, -.839,-.27,1.16,   .60, .22, .09, .15,  .03, -.05],
    [.44,  .06, .41,-.71,  -.07, .02,1.12,   .06, .13,-.04, .10,  .14,  .04],
    [.525, .42, .58,-.43,   .81, .29, .92,  -.54, .04,-.15, .06,  .15,  .10],
    [.632, .61, .78,-.07,  1.76, .58, .49,  -.93,-.10,-.14, .02,  .12,  .10],
    [.788, .53, .68, .10,  2.21, .70, .22,  -.81,-.06,-.09, .07,  .04,  .07],
    [1,    .42, .08, .05,  2.04,-.41, .04,  -.08, .01, .00, .02,  .00,  .00],
  ],
  // Two-handed diagonal finish. Bring the second hand to the pommel on the rise.
  [
    [0,    .53, .68, .10,  2.21, .70, .22,  -.81,-.06,-.09, .07,  .04,  .07],
    [.176, .30, .96,-.03,  1.68,1.42, .25,  -.82,-.09,-.12, .11, -.08,  .09],
    [.255, .26,1.02,-.18,  1.32,1.35, .39,  -.70,-.12,-.14, .09, -.06,  .08],
    [.34,  .28, .88,-.43,  .886, .88, .56,  -.27, .02,-.08, .06,  .03,  .03],
    [.44,  .05, .51,-.74,  -.01, .08, .73,   .20, .27, .12, .15,  .18, -.05],
    [.54, -.27, .19,-.45, -.942,-.55, .67,   .79, .54, .21, .24,  .23, -.12],
    [.653,-.34, .14,-.36, -1.35,-.62, .52,   .91, .60, .17, .25,  .22, -.11],
    [.855,-.06, .29,-.54,  -.43,-.55, .19,   .41, .31, .05, .13,  .13, -.06],
    [1,    .35, .13,-.22,  1.32,-.46, .00,   .09, .10, .00, .04,  .02,  .00],
  ],
  // Heavy overhead. Long gather, short accelerating drop, low weighted recovery.
  [
    [0,    .42,-.01,-.15,  2.03,-.52,-.19,   .00, .03, .00, .00,  .00,  .00],
    [.145, .56, .22,-.12,  1.74,-.19, .11,  -.35, .24,-.09, .15, -.04,  .08],
    [.305, .28, .85,-.34,   .62,1.49, .16,  -.57,-.09,-.11, .11, -.10,  .10],
    [.412, .14,1.05, .03,   .08,2.33, .09,  -.43,-.22,-.07, .04, -.08,  .07],
    [.487, .09,1.07,-.18,   .05,1.75, .06,  -.19,-.11,-.03, .03,  .02,  .02],
    [.57,  .04, .54,-.79,  -.01, .23, .02,   .14, .36, .03, .15,  .21, -.04],
    [.675, .01, .13,-.77,  -.12,-.57, .00,   .28, .87, .09, .29,  .27, -.08],
    [.763, .02, .12,-.67,  -.14,-.54, .03,   .27, .85, .08, .29,  .25, -.09],
    [.896, .18, .36,-.59,   .27,-.25, .07,   .03, .38, .04, .14,  .08, -.03],
    [1,    .39, .09,-.20,  1.47,-.43, .05,  -.06, .11, .00, .04,  .01,  .00],
  ],
  // A successful deflection leaves the hand high and wide. Gather at the
  // right ribs, extend straight down the center, retract into the return cut.
  [
    [0,    .49, .54,-.54,   .91, .46,-1.05,  -.64, .18,-.11, .12,  .05,  .09],
    [.17,  .51, .41,-.40,   .24, .17,-1.29,  -.48, .11,-.09, .15, -.05,  .11],
    [.259, .43, .43,-.48,  -.13, .05,-1.38,  -.28, .21,-.05, .16, -.01,  .07],
    [.366, .17, .51,-.69,  -.08, .03,-1.44,   .25, .32, .06, .14,  .18, -.04],
    [.44,  .13, .56,-.96,  -.07, .03,-1.39,   .64, .44, .09, .17,  .29, -.09],
    [.502, .12, .53,-.95,  -.09, .02,-1.37,   .68, .50, .12, .18,  .31, -.10],
    [.66,  .16, .42,-.66,  -.34,-.22,-1.04,   .45, .32, .10, .14,  .17, -.07],
    [.782,-.14, .25,-.50, -1.28,-.49, .28,   .61, .20, .06, .11,  .06, -.05],
    [1,    .35, .05,-.13,  1.42,-.51, .02,   .11, .07, .00, .03,  .01,  .00],
  ],
]

// Monotone Hermite tangents preserve the velocity through a contact while
// keeping the hand within the authored reach at the ends of each stroke.
function tangent(a, b) {
  return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
}

function sampleCut(frames, progress, out) {
  let i = 0
  while (i < frames.length - 2 && frames[i + 1][0] < progress) i++
  const a = frames[i],
    b = frames[i + 1],
    before = frames[i - 1],
    after = frames[i + 2]
  const dt = b[0] - a[0]
  const u = (progress - a[0]) / dt
  const k = u * (1 - u) * dt
  for (let c = 1; c < a.length; c++) {
    const slope = (b[c] - a[c]) / dt
    const aSpeed = before ? tangent((a[c] - before[c]) / (a[0] - before[0]), slope) : 0
    const bSpeed = after ? tangent(slope, (after[c] - b[c]) / (after[0] - b[0])) : 0
    out[c - 1] = mix(a[c], b[c], u * u * (3 - 2 * u)) + k * ((1 - u) * aSpeed - u * bSpeed)
  }
}

export function createKnight({ grain = metalGrain(), mantle = mantleMap() } = {}) {
  const root = new THREE.Group()
  root.name = 'Knight'
  const hips = new THREE.Group()
  root.add(hips)
  const mat = (options) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...options })
  const materials = {
    plate: mat({ metalness: 0.674, roughness: 0.57, map: grain, roughnessMap: grain }),
    blade: mat({ metalness: 0.52, roughness: 0.41, map: grain, emissive: 0x111315 }),
    cloth: mat({ roughness: 0.95, map: grain }),
    amber: mat({ emissive: 0xf3851c, emissiveIntensity: 2.2 }),
  }
  const belt = waist().mount(hips, materials, 'Fauld')
  const torso = cuirass().mount(hips, materials, 'Breastplate')
  const head = sallet().mount(torso, materials, 'Sallet')
  head.position.set(0, 0.695, -0.024)
  const flutter = attachCape(torso, mantle)
  const right = limb(torso, materials, 1, false),
    left = limb(torso, materials, -1, false)
  const legs = [-1, 1].map((s) => ({
    ...limb(hips, materials, s, true),
    s,
    anchor: vec(),
    stepFrom: vec(),
    planted: false,
    phase: 0,
  }))
  const sword = greatsword().mount(right.end, materials, 'Dawnblade')
  const tip = new THREE.Object3D(),
    base = new THREE.Object3D()
  tip.position.y = swordLength
  base.position.y = 0.15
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
  const cut = new Float32Array(12)
  let linked = false,
    counter = false,
    lastMode = '',
    lastCombo = 0,
    lastProgress = 0,
    lastTime = 0,
    lastX = 0,
    lastZ = 0,
    traveled = 0,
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
  const gripOrientation = new THREE.Quaternion()
  const parentOrientation = new THREE.Quaternion(),
    desired = new THREE.Quaternion()
  const floor = vec(),
    rollAxis = vec(),
    localUp = vec()
  // Blend in the actor frame when an action is interrupted. A local wrist
  // blend would add the chest turn a second time during a quick guard cancel.
  function settleWrist(dt, reset, limit) {
    parentOrientation.multiplyQuaternions(hips.quaternion, torso.quaternion)
    desired.multiplyQuaternions(parentOrientation, right.end.quaternion)
    if (reset || !limit) gripOrientation.copy(desired)
    else gripOrientation.rotateTowards(desired, dt * limit)
    const y = hips.position.y + temp.copy(right.end.position).applyQuaternion(parentOrientation).y
    axis.copy(up).applyQuaternion(gripOrientation)
    const minHeight = clamp((0.044 - y) / swordLength, -1, 1)
    if (axis.y < minHeight) {
      temp
        .set(axis.x, 0, axis.z)
        .normalize()
        .multiplyScalar(sqrt(1 - minHeight ** 2))
      temp.y = minHeight
      gripOrientation.premultiply(desired.setFromUnitVectors(axis, temp))
    }
    right.end.quaternion.multiplyQuaternions(parentOrientation.invert(), gripOrientation)
    // Keep the handle on the front of the breastplate while the wrist
    // crosses the body. The bounds taper from the shoulders to the belt.
    axis.copy(up).applyQuaternion(right.end.quaternion)
    let clearance = 0
    for (let i = 0; i < 3; i++) {
      temp.copy(right.end.position).addScaledVector(axis, -0.114 * i)
      const chest = smooth(temp.y, 0.12, 0.48)
      const overlap = 1 - smooth(abs(temp.x), 0.183 + chest * 0.079, 0.31 + chest * 0.12)
      clearance = max(
        clearance,
        (temp.z + 0.226 + chest * 0.062) * overlap * (1 - smooth(temp.y, 0.66, 0.86)),
      )
    }
    right.end.position.z -= min(0.237, clearance)
  }
  function update(time, dt, state = {}) {
    const { action = 'idle', progress = 0, combo = 0 } = state
    const reset = (dt === 0 && time === 0) || time < lastTime
    const moving = action === 'walk' || action === 'run' || action === 'idle' || action === 'guard'
    const mode = moving ? 'locomotion' : action
    if (reset) {
      blendAge = 1
      traveled = 0
      recoveringRoll = linked = counter = false
      forward = side = steering = guard = speed = pace = gait = 0
      for (const leg of legs) {
        leg.planted = false
        leg.stepFrom.set(leg.s * 0.184, 0.114, leg.s * 0.124)
      }
    } else if (
      lastMode &&
      (mode !== lastMode ||
        (action === 'attack' && combo !== lastCombo) ||
        (action === 'dodge' && progress < lastProgress))
    ) {
      recoveringRoll = lastMode === 'dodge'
      linked = mode === 'attack' && lastMode === 'attack' && combo !== lastCombo
      traveled = 0
      counter = mode === 'attack' && (guard > 0.26 || time - (state.parryAt ?? -10) < 0.36)
      for (const leg of legs) {
        leg.stepFrom.copy(leg.end.position).applyQuaternion(hips.quaternion).add(hips.position)
      }
      for (const q of joints) {
        q.from.copy(q.node.position)
        q.rot.copy(q.node.quaternion)
      }
      blendDuration =
        mode === 'dodge' && (recoveringRoll || (lastMode === 'locomotion' && guard < 0.1))
          ? 0.039
          : mode === 'dodge' || mode === 'hurt'
            ? 0.068
            : action === 'guard' || linked
              ? 0.089
              : counter || recoveringRoll
                ? 0.108
                : 0.094
      blendAge = 0
    }
    lastTime = time
    lastMode = mode
    lastCombo = combo
    lastProgress = progress
    blendAge += dt
    materials.plate.emissive.setRGB(0.19, 0.026, 0.009).multiplyScalar(state.flash || 0)
    const p = clamp(progress, 0, 1)
    const heavy = action === 'heavy',
      attacking = action === 'attack' || heavy
    const x = state.x ?? 0,
      z = state.z ?? 0,
      facing = state.yaw ?? 0
    if (attacking && !reset) {
      // Use measured travel. Close to an enemy a lunge can be shortened
      // by the collision solver, so the rear boot should not slide forward.
      traveled += max(0, (lastX - x) * sin(facing) + (lastZ - z) * cos(facing))
    }
    lastX = x
    lastZ = z
    const impact = heavy ? 0.57 : 0.44
    const reverse = combo === 1 && !heavy ? -1 : 1
    const overhead = heavy || combo === 2
    const strike = attacking ? 1 - smooth(p, heavy ? 0.89 : 0.82, 1) : 0
    const highGrip = overhead ? strike * smooth(p, 0.04, heavy ? 0.27 : 0.19) : 0
    const stepTime = reset ? 1 : dt
    const hurt = action === 'hurt' ? smooth(p, 0, 0.146) * (1 - smooth(p, 0.146, 1)) : 0
    const sinceBlock = time - (state.blockAt ?? -10)
    const sinceParry = time - (state.parryAt ?? -10)
    const sinceGuard = time - (state.guardAt ?? -10)
    const sinceImpact = time - (state.impactAt ?? -10)
    const impulse =
      attacking && p > 0.255 ? smooth(sinceImpact, 0, 0.035) * (1 - smooth(sinceImpact, 0.035, 0.127)) : 0
    if (attacking) {
      const riposte = !heavy && state.riposte
      const skip = counter && !riposte && combo === 0 ? 0.142 * (1 - smooth(p, 0, 0.27)) : 0
      sampleCut(cuts[heavy ? 3 : riposte ? 4 : combo], p + skip, cut)
    } else cut.fill(0)
    const [
      handX,
      wristY,
      handZ,
      bladeYaw,
      bladePitch,
      bank,
      twist,
      bend,
      tilt,
      compressionY,
      advance,
      transfer,
    ] = cut
    const turn = twist * strike
    const plant = attacking ? smooth(p, impact - 0.188, impact + 0.012) * strike : 0
    // The parry begins on the button edge, even for a one-frame tap. Holding
    // the button settles into a braced stance once the interception has passed.
    const hold = action === 'guard'
    const tap = smooth(sinceGuard, -0.009, 0.104) * (1 - smooth(sinceGuard, 0.231, 0.379))
    const intercept = moving ? tap * (1 - smooth(sinceGuard, 0.101, 0.228)) : 0
    const block = moving ? smooth(sinceBlock, 0, 0.048) * (1 - smooth(sinceBlock, 0.064, 0.286)) : 0
    const parry = moving ? smooth(sinceParry, 0.009, 0.118) * (1 - smooth(sinceParry, 0.141, 0.335)) : 0
    const catchBlade = moving && sinceParry >= 0 ? 1 - smooth(sinceParry, 0.055, 0.15) : 0
    guard = moving ? max(damp(guard, hold ? 1 : 0, hold ? 13 : 14, stepTime), tap, catchBlade, parry) : 0
    // Support the pommel when braced. The rear hand opens out as the parry sweeps away.
    const grip = max(highGrip, guard * smooth(sinceGuard, 0.02, 0.125) * (1 - smooth(parry, 0.02, 0.56)))
    const death = action === 'death' ? smooth(p, 0, 0.9) : 0
    const heal = action === 'heal' ? smooth(p, 0, 0.43) * (1 - smooth(p, 0.69, 1)) : 0
    const dodging = action === 'dodge'
    const roll = dodging ? smooth(p, 0.015, 0.785) : 0
    const tuck = dodging ? smooth(p, 0.011, 0.191) * (1 - smooth(p, 0.602, 0.842)) : 0
    const push = dodging ? sin(PI * smooth(p, 0, 0.207)) : 0
    const land = dodging ? sin(PI * smooth(p, 0.563, 0.995)) : 0
    const rollX = state.rollRight || 0,
      rollZ = state.rollForward ?? 1
    const shoulder = abs(rollX) > 0.34 ? Math.sign(rollX) : rollZ < 0 ? 1 : -1
    const breath = sin(time * 2.3)
    const F = state.forward ?? (state.speed || 0) * SPRINT,
      R = state.strafe || 0
    const actual = min(SPRINT, Math.hypot(F, R))
    const recovery = attacking || action === 'hurt' ? smooth(p, 0.76, 0.93) : 0
    const travel = moving || action === 'heal' ? actual : actual * recovery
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
    const armBeat = (cos(gait - 0.28) + 0.056 * sin(2 * gait)) * drive
    const weight = cos(gait - 0.96) * pace
    const shift =
      (0.053 - run * 0.018) * weight +
      transfer * strike -
      0.057 * intercept +
      0.096 * parry +
      rollX * (0.125 * push + 0.09 * land)
    // Hips lead a strike. The chest follows and the wrist releases last.
    const pelvisYaw =
      cos(gait - 0.12) * forward * drive * 0.204 -
      drive * side * 0.27 +
      turn * 0.342 +
      reverse * plant * (1 - smooth(p, impact, impact + 0.164)) * 0.333 -
      0.156 * parry -
      0.095 * guard
    const chestYaw =
      turn +
      0.13 * block -
      0.53 * parry +
      0.246 * intercept +
      0.17 * catchBlade -
      armBeat * forward * 0.232 -
      drive * side * 0.37 +
      0.12 * steering -
      0.24 * guard +
      0.31 * hurt
    const lean =
      mix(0.029, bend, strike) +
      drive * (0.12 + 0.18 * forward) +
      0.113 * guard +
      0.107 * intercept -
      0.141 * block +
      0.119 * parry +
      0.027 * cos(2 * gait - 0.88) * drive +
      0.91 * death -
      hurt * (0.283 + 0.145 * sin(TAU * p)) -
      0.12 * heal -
      0.063 * impulse +
      push * (0.24 + 0.181 * rollZ) +
      land * (0.414 + 0.119 * rollZ)
    const leanSide =
      -0.061 * weight -
      drive * side * 0.226 +
      steering * 0.154 +
      0.13 * hurt +
      0.19 * death +
      tilt * strike +
      0.128 * intercept -
      0.128 * parry -
      rollX * (push * 0.22 + land * 0.25)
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
      compressionY * strike -
      0.046 * intercept -
      0.083 * block -
      0.042 * parry -
      0.092 * hurt -
      0.18 * push -
      0.223 * land
    const lunge =
      strike * advance -
      0.091 * hurt -
      0.067 * block +
      0.065 * parry +
      0.097 * intercept -
      0.039 * impulse +
      rollZ * (0.105 * push + 0.117 * land)

    // Rotate about the folded center of mass. The shoulder dips into the
    // movement before the feet leave the ground, then the lead boot reaches out.
    rollAxis.set(-rollZ, 0, -rollX)
    if (rollAxis.lengthSq() < 0.001) rollAxis.set(-1, 0, 0)
    rollAxis.normalize()
    hips.quaternion.setFromAxisAngle(rollAxis, TAU * roll)
    invRoll.copy(hips.quaternion).invert()
    localUp.copy(up).applyQuaternion(invRoll)
    const rollingHeight = 0.466 + 0.201 * abs(localUp.z) + 0.072 * abs(localUp.x)
    hips.position.set(-0.048 * shoulder * tuck, -0.113 * tuck, 0.298 * tuck).applyQuaternion(hips.quaternion)
    hips.position.x += shift * (1 - tuck)
    hips.position.y += mix(height, rollingHeight, tuck)
    hips.position.z -= lunge
    belt.rotation.set(
      -0.053 * drive - 0.23 * tuck,
      pelvisYaw,
      0.063 * weight - 0.42 * tilt * strike + 0.095 * tuck * shoulder,
    )
    torso.rotation.set(
      mix(-lean + 0.012 * breath, -1.092 - 0.14 * sin(PI * roll), tuck),
      mix(chestYaw, shoulder * (0.18 + 0.226 * sin(TAU * roll)), tuck),
      leanSide * (1 - tuck) + tuck * shoulder * (0.133 - 0.159 * cos(TAU * roll)),
      'YXZ',
    )
    inverse.copy(torso.quaternion).invert()
    head.rotation.set(
      mix(
        lean * 0.69 +
          0.093 * block -
          0.086 * parry +
          0.13 * hurt -
          0.019 * breath -
          death * 1.13 +
          0.34 * heal -
          0.16 * land -
          0.143 * push +
          0.052 * impulse,
        -0.51,
        tuck,
      ),
      (-chestYaw * 0.74 + 0.105 * steering + 0.164 * shoulder * land + 0.066 * sin(0.9 * time)) * (1 - tuck),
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
      // Lead foot lands just before impact, rear heel rolls over as the
      // body follows through. The return swaps the lead without a stance reset.
      const lead = s === -reverse
      const stepStart = impact - (lead ? (heavy ? 0.386 : 0.335) : 0.165)
      const stepEnd = impact + (lead ? -0.027 : 0.205)
      const stepT = smooth(p, stepStart, stepEnd)
      const liftStep = strike * sin(PI * stepT)
      const leadOut = s === shoulder
      const heelTurn = lead ? 0.196 * liftStep : -0.341 * liftStep
      const bootPitch =
        pitch * pace + heelTurn - (leadOut ? push : land) * 0.32 - (s > 0 ? 0.213 : 0) * intercept
      const footYaw =
        -s * 0.144 -
        side * 0.383 * pace * (0.66 + s * side * 0.34) +
        strike * (lead ? reverse * 0.091 : -s * 0.302) * stepT -
        rollX * 0.314 * land
      const pivot = bootPitch >= 0 ? 0.094 : -0.216
      const soleY = 0.114 * cos(bootPitch) + pivot * sin(bootPitch)
      const soleZ = pivot * (1 - cos(bootPitch)) + 0.114 * sin(bootPitch)
      const restX = s * (0.184 + 0.041 * guard + 0.031 * block)
      const restZ = s * (0.124 + 0.125 * guard + 0.089 * intercept)
      const reach = lead ? -(heavy ? 0.492 : 0.422) : 0.24
      const stepX = mix(leg.stepFrom.x, s * (lead ? 0.215 : 0.261), stepT)
      const stepZ = mix(min(leg.stepFrom.z + traveled, 0.373), reach, stepT)
      const landingStep = land * (leadOut ? 0.322 : -0.173)
      const toeLift = liftStep * (lead ? (heavy ? 0.172 : 0.124) : 0.071)
      const slideX = mix(restX, stepX, strike) + landingStep * rollX + s * 0.068 * land
      const slideZ = mix(restZ, stepZ, strike) - landingStep * rollZ
      target.set(
        mix(slideX, s * max(0.04, s * anchor.x), pace) + sin(footYaw) * soleZ - shift,
        soleY - height + lift * pace + toeLift + (leadOut ? 0.021 * push : 0.058 * land),
        mix(slideZ, anchor.z, pace) + cos(footYaw) * soleZ + lunge,
      )
      target.lerp(
        temp.set(
          s * 0.154,
          -0.199 + s * shoulder * 0.071 * cos(TAU * roll),
          0.018 + s * (0.084 + 0.103 * sin(TAU * roll)) - 0.13 * land * rollZ,
        ),
        tuck,
      )
      target.lerp(temp.set(s * 0.166, -0.364, 0.433), death)
      leg.origin.set(s * 0.111 * cos(pelvisYaw), 0.005 * s * weight, -s * 0.111 * sin(pelvisYaw))
      leg.pole.set(s * 0.156 + side * pace * 0.53 + rollX * (0.235 * tuck + 0.507 * land), 0.48 * tuck, -1)
      leg.place(target)
      leg.end.rotation.set(
        mix(bootPitch, -0.578 - s * 0.253 * sin(TAU * roll), tuck) - 0.86 * death,
        footYaw,
        0,
        'YXZ',
      )
    }

    // Blend wrist targets in the actor's frame before solving the elbow.
    // Bank rotates the bevel into the swing without shifting the tip.
    const pump = armBeat * forward
    const brace = guard
    const follow = cos(gait - 0.64) * drive
    let yaw = 2.028 + 0.023 * sin(time * 1.39) + 0.164 * follow * forward + 0.419 * drive - 0.142 * steering
    let pitch = -0.523 + 0.018 * breath + drive * 0.244 - 0.069 * follow
    let wristBank = -0.194 - 0.135 * follow
    target.set(
      0.421 + 0.037 * drive - armBeat * side * 0.079,
      -0.008 + 0.009 * breath + 0.12 * drive + 0.083 * max(0, -pump),
      -0.149 + 0.008 * breath + 0.22 * pump - 0.007 * drive,
    )
    other.set(
      -0.32 + armBeat * side * 0.13,
      -0.018 + drive * 0.138 + 0.213 * max(0, pump),
      -0.152 - 0.412 * pump,
    )
    if (attacking) {
      yaw = mix(yaw, bladeYaw, strike)
      pitch = mix(pitch, bladePitch + 0.046 * impulse, strike)
      wristBank = mix(wristBank, bank - 0.096 * impulse, strike)
      target.lerp(temp.set(handX, wristY + 0.023 * impulse, handZ + 0.051 * impulse), strike)
      const counterweight = reverse * (2 * plant - 1)
      other.lerp(
        temp.set(
          -0.451 - 0.084 * counterweight,
          0.377 - 0.12 * counterweight,
          -0.095 + 0.391 * counterweight,
        ),
        strike,
      )
    }
    target.lerp(
      temp.set(
        0.122 + 0.38 * parry - 0.036 * intercept + 0.043 * catchBlade,
        0.395 + 0.021 * weight + 0.077 * block + 0.132 * parry + 0.073 * intercept,
        -0.445 + 0.1 * block - 0.14 * parry - 0.104 * intercept - 0.056 * catchBlade,
      ),
      brace,
    )
    target.lerp(temp.set(0.62, 0.241, 0.212), hurt)
    target.lerp(temp.set(0.439, 0.08, -0.31), land * 0.84)
    target.lerp(temp.set(0.456, 0.093 + 0.06 * rollX, -0.517), tuck)
    target.lerp(temp.set(0.394, 0.048, -0.158), death)
    other.lerp(temp.set(-0.123, 0.63, -0.448), heal)
    other.lerp(temp.set(-0.241 - 0.209 * parry, 0.323 + 0.101 * block, -0.383 + 0.44 * parry), brace)
    other.lerp(temp.set(-0.264, 0.28, -0.608), push)
    other.lerp(temp.set(-0.315 + 0.174 * rollX, -0.208, -0.411), land)
    other.lerp(temp.set(-0.313, 0.144 - 0.118 * rollX, -0.507), tuck)
    other.lerp(temp.set(-0.321, 0.126, -0.362), death)
    yaw = mix(yaw, -1.04 + 2.16 * parry - 0.12 * block + 0.28 * intercept + 0.12 * catchBlade, brace)
    pitch = mix(pitch, 0.873 + 0.183 * block - 0.434 * parry - 0.298 * intercept - 0.124 * catchBlade, brace)
    // Show the broad bevel over the shoulder, then turn the edge into the deflection.
    wristBank = mix(wristBank, 0.15 - 0.24 * intercept - 1.37 * parry, brace)
    // Keep the blade parallel to the rotation axis while the body is tucked.
    // Unfold the arm only after the feet have started to take the weight.
    const sign = rollAxis.x > 0 ? 1 : -1
    const align = dodging ? smooth(p, 0, 0.158) * (1 - smooth(p, 0.68, 0.945)) : 0
    yaw = mix(yaw, Math.atan2(abs(rollAxis.x), -sign * rollAxis.z), align)
    yaw = mix(yaw, PI / 2, death)
    pitch = mix(pitch, 0, align)
    pitch = mix(pitch, -0.08, death)
    wristBank = mix(wristBank, -0.613 * shoulder, align)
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
    xAxis.applyAxisAngle(axis, wristBank)
    zAxis.crossVectors(xAxis, axis).normalize()
    xAxis.crossVectors(axis, zAxis)
    orientation.makeBasis(xAxis, axis, zAxis)
    right.end.quaternion.setFromRotationMatrix(orientation).premultiply(inverse)
    other.applyQuaternion(inverse)
    if (grip > 0) {
      other.lerp(temp.copy(right.end.position).addScaledVector(axis.applyQuaternion(inverse), rearGrip), grip)
    }
    left.place(other)
    left.end.rotation.set(heal * 1.31 - drive * 0.51 - 0.128 * pump, -0.16 + pump * 0.192, 0.103)
    if (grip) left.end.quaternion.slerp(right.end.quaternion, grip)
    flask.visible = heal > 0.02
    if (blendAge < blendDuration) {
      const remaining = 1 - smooth(blendAge, 0, blendDuration)
      for (const q of joints) {
        q.node.position.lerp(q.from, remaining)
        if (q.node !== right.end) q.node.quaternion.slerp(q.rot, remaining)
      }
    }
    const maxRate = attacking && p >= 0.22 && p < 0.72 ? 0 : moving && guard > 0.08 ? 36 : 29
    settleWrist(dt, reset, maxRate)
    right.fitHand()
    if (grip > 0.999) {
      left.end.quaternion.copy(right.end.quaternion)
      left.end.position
        .copy(right.end.position)
        .addScaledVector(axis.copy(up).applyQuaternion(right.end.quaternion), rearGrip)
    }
    left.fitHand(max(heal, grip))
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
