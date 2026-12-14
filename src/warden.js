import * as THREE from 'three'

const { sin, cos, PI, max, min } = Math
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const up = V(0, 1, 0)
const down = V(0, -1, 0)
const mix = THREE.MathUtils.lerp
const ease = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b)

// A tile of hammered metal and a radial falloff for the embers.
function surface(size, pixel) {
  const bytes = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      bytes.set(pixel(x / size, y / size), (y * size + x) * 4)
    }
  }
  const texture = new THREE.DataTexture(bytes, size, size)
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
  const patina = surface(128, (u, v) => {
    const grain = sin(25.133 * u + 2 * sin(18.85 * v)) * sin(31.416 * v + 2 * sin(6.283 * u))
    const n = 193 + grain * 34 + 42 * random() - (random() < 0.04 ? 70 : 0)
    return [n, n, n, 255]
  })
  const haze = surface(64, (u, v) => {
    const r = max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2)
    return [255, 255, 255, 255 * r ** 2.8]
  })
  const metal = new THREE.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.54,
    roughness: 0.44,
    map: patina,
    bumpMap: patina,
    bumpScale: 0.0019,
    side: THREE.DoubleSide,
  })
  const furnace = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })
  const cloth = new THREE.MeshStandardMaterial({
    map: patina,
    side: THREE.DoubleSide,
    roughness: 0.94,
    vertexColors: true,
  })
  const iron = 0x364051,
    shadow = 0x191d28,
    silver = 0x828795
  const gold = 0xdcab60,
    bronze = 0x946039,
    black = 0x090a0d
  const fire = 0xff680b,
    hot = 0xffd271,
    ash = 0xb22d09
  const velvet = 0x174042,
    hem = 0x946739,
    folds = 0x0e2229
  const part = (parent, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group()
    parent.add(g)
    g.position.set(x, y, z)
    return g
  }

  // Collect all the plates, inlays, rivets and spikes into one mesh per joint and material.
  const batches = new Map()
  function patch(joint, color, a, b, c, d) {
    const mat =
      color === fire || color === hot || color === ash
        ? furnace
        : color === velvet || color === folds || color === hem
          ? cloth
          : metal
    if (!batches.has(joint)) batches.set(joint, new Map())
    const group = batches.get(joint)
    if (!group.has(mat)) group.set(mat, { p: [], co: [], uv: [], idx: [] })
    const { p, co, uv, idx } = group.get(mat)
    const i = p.length / 3
    const tint = new THREE.Color(color).multiplyScalar(0.78 + 0.29 * random())
    for (const v of [a, b, c, d]) {
      p.push(v.x, v.y, v.z)
      co.push(tint.r, tint.g, tint.b)
      uv.push(v.x * 1.13 + v.z * 0.7, v.y * 1.13 - v.z * 0.8)
    }
    if (!b.equals(c)) idx.push(i, i + 1, i + 2)
    if (!d.equals(a)) idx.push(i, i + 2, i + 3)
  }
  function join(joint, color, a, b) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length
      patch(joint, color, a[i], b[i], b[j], a[j])
    }
  }
  // Horizontal sections described by height, radii, offset and a pointed front edge.
  function plate(joint, color, rows, sides = 12) {
    let last
    for (const [y, rx, rz, x = 0, z = 0, point = 0, flare = 0] of rows) {
      const ring = Array.from({ length: sides }, (_, i) => {
        const a = (i * PI * 2) / sides
        return V(x + rx * sin(a), y + point * max(0, cos(a)) ** 3 + flare * sin(a), z - rz * cos(a))
      })
      if (last) join(joint, color, last, ring)
      last = ring
    }
  }
  // Bent, tapered castings rotated along a shared spine.
  function cast(joint, color, rows, sides = 6) {
    const points = rows.map(([x, y, z]) => V(x, y, z))
    const axis = points.at(-1).clone().sub(points[0]).normalize()
    const side = V()
      .crossVectors(axis, Math.abs(axis.z) > 0.9 ? up : V(0, 0, 1))
      .normalize()
    const across = V().crossVectors(axis, side)
    let last
    points.forEach((p, k) => {
      const r = rows[k][3] || 0.0001
      const ring = Array.from({ length: sides }, (_, i) => {
        const a = (i * PI * 2) / sides
        return p
          .clone()
          .addScaledVector(side, r * sin(a))
          .addScaledVector(across, r * cos(a))
      })
      if (last) join(joint, color, last, ring)
      last = ring
    })
  }
  function stud(joint, color, x, y, z, r, length = r * 1.2) {
    plate(
      joint,
      color,
      [
        [y - length, 0, 0, x, z],
        [y, r, r, x, z],
        [y + length, 0, 0, x, z],
      ],
      6,
    )
  }
  function disc(joint, color, x, y, z, r, width, sides = 24) {
    const ring = (size, dz) =>
      Array.from({ length: sides }, (_, i) =>
        V(x + sin((i * 2 * PI) / sides) * size, y + cos((i * 2 * PI) / sides) * size, z + dz),
      )
    const middle = ring(r, -width)
    join(joint, color, ring(r + width, 0), middle)
    join(joint, color, middle, ring(max(0.0001, r - width), 0))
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
  plate(body, shadow, [
    [-0.18, 0.22, 0.22],
    [0.1, 0.54, 0.37],
    [0.66, 0.44, 0.31],
    [1.2, 0.72, 0.42],
    [1.49, 0.69, 0.32],
    [1.65, 0.23, 0.25],
    [1.92, 0.19, 0.17, 0, -0.08],
  ])
  for (let i = 0; i < 4; i++) {
    const h = 0.31 + 0.16 * i,
      w = 0.45 + 0.044 * i
    plate(body, iron, [
      [h, w, 0.36, 0, 0, -0.11],
      [h + 0.18, w + 0.04, 0.375, 0, 0, -0.04],
    ])
    plate(body, i === 0 ? gold : bronze, [
      [h, w + 0.012, 0.375, 0, 0, -0.11],
      [h + 0.032, w + 0.015, 0.38, 0, 0, -0.11],
    ])
  }
  plate(body, iron, [
    [0.86, 0.57, 0.39, 0, 0, -0.22],
    [1.13, 0.82, 0.49],
    [1.36, 0.86, 0.44],
    [1.52, 0.65, 0.34, 0, 0, -0.12],
    [1.56, 0.32, 0.3],
  ])
  plate(body, gold, [
    [0.85, 0.59, 0.41, 0, 0, -0.22],
    [0.9, 0.63, 0.43, 0, 0, -0.2],
  ])
  // Raised gorget framing the mask.
  plate(body, shadow, [
    [1.49, 0.52, 0.38],
    [1.77, 0.43, 0.38, 0, 0, -0.27],
    [1.85, 0.5, 0.42, 0, 0, -0.31],
  ])
  plate(body, gold, [
    [1.81, 0.49, 0.42, 0, 0, -0.31],
    [1.86, 0.52, 0.43, 0, 0, -0.31],
  ])
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const q = i * 0.12
      cast(body, i === 0 ? gold : bronze, [
        [s * 0.12, 0.84 + q, -0.47, 0.035],
        [s * 0.47, 1.04 + q, -0.425, 0.067],
        [s * 0.8, 1.18 + q, -0.21],
      ])
      cast(body, gold, [
        [s * 0.095, 0.27 + q, -0.395, 0.01],
        [s * 0.24, 0.41 + q, -0.355, 0.026],
        [s * 0.42, 0.55 + q, -0.24],
      ])
    }
  }
  disc(body, gold, 0, 1.13, -0.48, 0.24, 0.044)
  disc(body, black, 0, 1.13, -0.53, 0.11, 0.11)
  disc(body, hot, 0, 1.13, -0.55, 0.19, 0.024)
  for (let i = 0; i < 16; i++) {
    const a = (i * PI) / 8,
      r = i % 4 === 0 ? 0.45 : i % 2 ? 0.3 : 0.35
    cast(
      body,
      i % 2 ? bronze : gold,
      [
        [0.25 * sin(a), 1.13 + 0.25 * cos(a), -0.5, 0.04],
        [r * sin(a), 1.13 + r * cos(a), -0.47],
      ],
      4,
    )
  }
  const sealGlow = halo(body, 0, 1.13, -0.67, 1.3)

  // The broken sun crown. A faceted, blind visor, split down the front by an ember seam.
  plate(mask, black, [
    [-0.11, 0.12, 0.15, 0, -0.11],
    [0.23, 0.267, 0.27],
    [0.51, 0.23, 0.25],
    [0.61, 0, 0],
  ])
  plate(mask, iron, [
    [-0.015, 0.17, 0.245, 0, -0.03, -0.108],
    [0.18, 0.264, 0.315, 0, 0, -0.048],
    [0.23, 0.275, 0.33, 0, 0, -0.05],
  ])
  plate(mask, bronze, [
    [0.285, 0.28, 0.338, 0, 0, -0.04],
    [0.4, 0.305, 0.331],
    [0.55, 0.238, 0.26],
    [0.67, 0, 0],
  ])
  plate(mask, gold, [
    [0.273, 0.285, 0.35, 0, 0, -0.048],
    [0.32, 0.302, 0.358, 0, 0, -0.03],
  ])
  for (let i = 0; i < 12; i++) {
    const x = sin((i * PI) / 6),
      z = -cos((i * PI) / 6)
    const h = i % 2 ? 0.76 : 0.98
    cast(mask, i % 2 ? bronze : gold, [
      [x * 0.27, 0.34, z * 0.31, 0.08],
      [x * 0.34, 0.52, z * 0.355, 0.067],
      [x * 0.416, h, z * 0.43],
    ])
  }
  for (const s of [-1, 1]) {
    cast(mask, hot, [
      [0, 0.21, -0.328, 0.019],
      [s * 0.119, 0.239, -0.303, 0.036],
      [s * 0.245, 0.29, -0.14],
    ])
    for (let i = 1; i <= 3; i++) {
      const x = 0.05 * i * s
      cast(
        mask,
        bronze,
        [
          [x, 0.145 + i * 0.01, -0.328 + 0.023 * i, 0.014],
          [x * 0.6, -0.093, -0.236],
        ],
        4,
      )
    }
    cast(
      mask,
      iron,
      [
        [s * 0.195, 0.23, -0.046, 0.142],
        [s * 0.46, 0.46, 0.03, 0.144],
        [s * 0.63, 0.71, 0.13, 0.101],
        [s * 0.684, 1.08, 0.21, 0.045],
        [s * 0.57, 1.39, 0.315],
      ],
      8,
    )
    cast(
      mask,
      gold,
      [
        [s * 0.288, 0.3, -0.134, 0.056],
        [s * 0.505, 0.48, -0.072, 0.064],
        [s * 0.643, 0.717, 0.044, 0.043],
        [s * 0.681, 1.08, 0.179, 0.022],
        [s * 0.57, 1.39, 0.315],
      ],
      5,
    )
    for (let i = 0; i < 3; i++) {
      cast(
        mask,
        i === 1 ? bronze : gold,
        [
          [s * (0.43 + 0.084 * i), 0.461 + 0.17 * i, 0.082 + 0.055 * i, 0.075],
          [s * (0.76 + 0.079 * i), 0.648 + 0.259 * i, 0.265 + 0.093 * i],
        ],
        5,
      )
    }
  }
  cast(mask, gold, [
    [0, -0.125, -0.27],
    [0, 0.18, -0.332, 0.037],
    [0, 0.321, -0.35, 0.052],
    [0, 0.581, -0.344],
  ])
  stud(mask, fire, 0, 0.401, -0.383, 0.035, 0.092)
  const gaze = halo(mask, 0, 0.216, -0.38, 0.81, 0xff5b15)

  plate(body, folds, [
    [0.26, 0.47, 0.34],
    [-0.39, 0.692, 0.442],
    [-1.205, 0.852, 0.58, 0, 0.211, 0.382],
  ])
  plate(body, shadow, [
    [0.08, 0.532, 0.365],
    [0.298, 0.522, 0.361],
  ])
  for (const h of [0.08, 0.268])
    plate(body, gold, [
      [h, 0.543, 0.372],
      [h + 0.033, 0.549, 0.374],
    ])
  stud(body, gold, 0, 0.16, -0.383, 0.139, 0.182)
  stud(body, iron, 0, 0.16, -0.464, 0.085)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const h = 0.108 - i * 0.175,
        r = 0.33 + 0.044 * i
      const x = (0.39 + 0.049 * i) * s
      plate(
        body,
        iron,
        [
          [h + 0.042, r - 0.04, r, x, 0, -0.072],
          [h - 0.22, r, r + 0.034, x, 0, -0.117],
        ],
        10,
      )
      plate(
        body,
        i === 3 ? gold : bronze,
        [
          [h - 0.183, r, r + 0.04, x, 0, -0.112],
          [h - 0.221, r + 0.009, r + 0.043, x, 0, -0.117],
        ],
        10,
      )
    }
    for (let i = 0; i <= 10; i++) {
      const a = i / 10
      stud(body, gold, s * (0.07 + a * 0.64), 0.107 - 0.24 * sin(PI * a), -0.411 - 0.082 * sin(PI * a), 0.039)
    }
    const t = part(root),
      k = part(root),
      foot = part(root)
    legs.push({ s, t, k, foot })
    plate(
      t,
      shadow,
      [
        [0, 0.206, 0.233],
        [-0.42, 0.244, 0.25],
        [-0.86, 0.167, 0.179],
      ],
      10,
    )
    plate(
      k,
      iron,
      [
        [0.1, 0.136, 0.155],
        [-0.16, 0.245, 0.259],
        [-0.65, 0.134, 0.168],
        [-0.86, 0.148, 0.182],
      ],
      10,
    )
    stud(k, bronze, 0, 0, -0.131, 0.219, 0.331)
    stud(k, iron, 0, 0, -0.186, 0.183, 0.296)
    cast(k, gold, [
      [0, 0.288, -0.26],
      [0, 0, -0.365, 0.034],
      [0, -0.235, -0.25, 0.027],
      [0, -0.828, -0.2],
    ])
    for (const h of [-0.71, -0.805])
      plate(
        k,
        bronze,
        [
          [h, 0.172, 0.191],
          [h - 0.038, 0.162, 0.204],
        ],
        10,
      )
    plate(
      foot,
      shadow,
      [
        [0, 0.193, 0.37, 0, -0.114],
        [0.13, 0.2, 0.38, 0, -0.12],
        [0.276, 0.163, 0.21],
      ],
      10,
    )
    plate(
      foot,
      bronze,
      [
        [0.037, 0.198, 0.381, 0, -0.114],
        [0.073, 0.209, 0.39, 0, -0.125],
      ],
      10,
    )
    for (let i = 0; i < 3; i++) {
      const z = -0.124 - i * 0.095,
        h = 0.24 - i * 0.037
      plate(
        foot,
        i === 2 ? bronze : iron,
        [
          [h, 0.146, 0.16, 0, z + 0.069],
          [h - 0.062, 0.211, 0.17, 0, z, -0.027],
        ],
        8,
      )
    }

    // Layered pauldrons pivot separately so their swept-up spines do not follow the elbow.
    const shoulder = part(body, 0.835 * s, 1.316, 0)
    pauldrons.push(shoulder)
    for (let i = 0; i < 3; i++) {
      const h = -0.263 + 0.19 * i,
        r = 0.431 + 0.043 * i
      const x = (0.165 - 0.043 * i) * s
      plate(
        shoulder,
        i === 2 ? iron : shadow,
        [
          [h, r, r, x, 0, -0.131, s * 0.077],
          [h + 0.183, r - 0.052, r - 0.061, x, 0, -0.047, s * 0.12],
          [h + 0.28, 0, 0, x],
        ],
        12,
      )
      plate(
        shoulder,
        i === 2 ? gold : bronze,
        [
          [h - 0.047, r, r, x, 0, -0.131, s * 0.077],
          [h + 0.013, r + 0.023, r + 0.018, x, 0, -0.131, s * 0.077],
        ],
        12,
      )
    }
    for (let i = 0; i < 5; i++) {
      const a = (i * PI) / 4
      const x = (0.09 + sin(a) * 0.282) * s,
        z = cos(a) * 0.317
      const w = (0.59 + sin(a) * 0.41 + 0.08 * (i % 2)) * s
      cast(shoulder, i % 2 ? bronze : iron, [
        [x, 0.203, z, 0.171],
        [x * 1.48, 0.412, z * 1.146, 0.121],
        [w * 0.838, 0.61, z * 1.38, 0.061],
        [w, 0.938 - 0.067 * i, z * 1.668],
      ])
      cast(
        shoulder,
        gold,
        [
          [x * 1.2, 0.246, z - 0.114, 0.035],
          [x * 1.6, 0.422, z * 1.14 - 0.106, 0.037],
          [w * 0.838, 0.616, z * 1.38 - 0.049, 0.022],
          [w, 0.938 - 0.067 * i, z * 1.668],
        ],
        4,
      )
    }
    stud(shoulder, gold, s * 0.082, 0.033, -0.51, 0.127, 0.201)
    stud(shoulder, shadow, s * 0.082, 0.033, -0.578, 0.087, 0.14)
    const bicep = part(root),
      arm = part(root),
      glove = part(root)
    arms.push({ s, bicep, arm, glove })
    plate(bicep, shadow, [
      [0, 0.281, 0.273],
      [-0.53, 0.221, 0.239],
      [-0.912, 0.156, 0.179],
    ])
    for (let i = 0; i < 3; i++) {
      const h = -0.284 - i * 0.121,
        r = 0.262 - i * 0.017
      plate(bicep, i === 2 ? bronze : iron, [
        [h, r, r],
        [h - 0.137, r + 0.016, r + 0.014],
      ])
    }
    stud(arm, iron, 0, 0.023, 0, 0.227)
    cast(arm, bronze, [
      [s * 0.076, -0.09, 0.09, 0.17],
      [s * 0.32, 0.19, 0.225, 0.083],
      [s * 0.526, 0.389, 0.386],
    ])
    plate(arm, iron, [
      [0.014, 0.182, 0.193],
      [-0.191, 0.243, 0.246],
      [-0.719, 0.139, 0.143],
      [-0.799, 0.159, 0.166],
    ])
    for (let i = 0; i < 4; i++) {
      const h = -0.168 - i * 0.174,
        r = 0.273 - 0.033 * i
      plate(arm, i === 0 || i === 3 ? gold : bronze, [
        [h, r, r, 0, 0, 0.109],
        [h - 0.041, r - 0.004, r, 0, 0, 0.088],
      ])
    }
    cast(arm, gold, [
      [0, 0.016, -0.21],
      [0, -0.2, -0.251, 0.04],
      [0, -0.756, -0.158],
    ])
    stud(glove, shadow, 0, 0.015, 0, 0.179, 0.239)
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.085
      const curl = s < 0 ? 0.155 + 0.034 * sin(i) : 0
      cast(glove, iron, [
        [x, 0.027, -0.063, 0.064],
        [x, -0.079, -0.153, 0.062],
        [x * 1.14, -0.187 - curl, -0.128, 0.048],
        [x * 1.31, -0.203 - curl, 0.036],
      ])
      stud(glove, bronze, x, -0.069, -0.177, 0.044)
    }
    cast(glove, bronze, [
      [s * 0.132, 0.062, 0, 0.077],
      [s * 0.178, -0.073, -0.166, 0.054],
      [s * 0.107, -0.156, -0.21],
    ])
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
  stud(blade, gold, 0, -0.721, 0, 0.115, 0.206)
  stud(blade, bronze, 0, 0.312, 0, 0.235, 0.315)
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
      8,
    )
    cast(blade, bronze, [
      [s * 0.16, 0.317, 0, 0.072],
      [s * 0.346, 0.157, 0, 0.04],
      [s * 0.438, 0.048, 0],
    ])
    stud(blade, hot, 0, 0.316, s * 0.203, 0.061, 0.097)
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
      const shell = new THREE.Mesh(geometry, mat)
      shell.castShadow = mat !== furnace
      node.add(shell)
    }
  }
  batches.clear()

  // One continuous mantle, split at the edges into wind-blown streamers.
  const mantle = new THREE.BufferGeometry()
  const cols = 32,
    rows = 10
  const pos = new THREE.BufferAttribute(new Float32Array((cols + 1) * (rows + 1) * 3), 3)
  const palette = [],
    coords = [],
    triangles = [],
    lengths = []
  for (let i = 0; i <= cols; i++) {
    lengths.push(2.86 - random() * 0.62 + 0.24 * sin(1.17 * i))
    for (let j = 0; j <= rows; j++) {
      const goldThread = i === 1 || i === cols - 1 || (j === 8 && i % 4 !== 0)
      const c = new THREE.Color(goldThread ? hem : i % 3 === 1 ? folds : velvet)
      c.multiplyScalar(1 - j * 0.054).toArray(palette, palette.length)
      coords.push(i / 9, j / 4)
      if (i && j && !(i % 4 === 1 && j > 5 + (i % 3))) {
        const n = i * (rows + 1) + j
        triangles.push(n, n - 1, n - rows - 2, n - rows - 2, n - rows - 1, n)
      }
    }
  }
  mantle.setAttribute('position', pos.setUsage(THREE.DynamicDrawUsage))
  mantle.setAttribute('color', new THREE.Float32BufferAttribute(palette, 3))
  mantle.setAttribute('uv', new THREE.Float32BufferAttribute(coords, 2))
  mantle.setIndex(triangles)
  mantle.boundingSphere = new THREE.Sphere(V(0, 2, 0), 6)
  root.add(new THREE.Mesh(mantle, cloth))
  const anchor = V()
  function flutter(time, motion) {
    for (let i = 0; i <= cols; i++) {
      const x = (i / cols) * 2 - 1
      anchor
        .set(x * 1.07, 1.483, 0.477 - 0.25 * x * x)
        .applyQuaternion(body.quaternion)
        .add(body.position)
      for (let j = 0; j <= rows; j++) {
        const t = j / rows
        const wave = sin(t * 7.6 + 4 * x - time * 3.4)
        const drop = t * (2.72 + (lengths[i] - 2.72) * t ** 3)
        pos.setXYZ(
          i * (rows + 1) + j,
          anchor.x + t * (x * 0.92 + 0.22 * wave - 0.86 - motion * 0.28),
          max(0.07, anchor.y - drop + t * (0.19 * wave + 0.46 * motion)),
          anchor.z + t * (1.24 + motion + 0.29 * wave) + 0.127 * sin(i * 1.92 + 2 * t),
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
    parriedAt = -1
  function update(time, dt, state = {}) {
    const { action = 'idle', progress: p = 0, enraged, flash = 0 } = state
    if (time < lastTime || (action === 'awaken' && lastAction !== action)) {
      walk = wind = transition = 0
      cycle = 0.5
      lastAction = ''
      parriedAt = -1
    }
    if (lastAction && lastAction !== action) {
      const attack = lastAction === 'sweep' || lastAction === 'slam' || lastAction === 'thrust'
      const parry = attack && lastProgress < 0.86 && (action === 'idle' || action === 'walk')
      if (parry || action === 'stagger' || action === 'death') {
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
        parriedAt = parry ? time : -1
        transition = parry ? 0.32 : action === 'death' ? 0.42 : 0.31
      }
    }
    const blend = transition ? 1 - ease(0, transition, time - interruptedAt) : 0
    if (!blend) transition = 0
    // Advance from distance travelled. Hit-stop freezes the stride too.
    const elapsed = max(0, min(dt, time - lastTime))
    lastTime = time
    lastProgress = p
    lastAction = action
    const speed = action === 'death' ? 0 : (state.speed ?? (action === 'walk' ? (enraged ? 1 : 0.8) : 0))
    const stride = 2.84
    walk = THREE.MathUtils.damp(walk, min(1, speed / 0.68), speed > 0 ? 15 : 11, elapsed)
    if (walk < 0.004 && speed === 0) cycle = 0.5
    else cycle = (cycle + (elapsed * 3.95 * speed) / (stride * max(0.65, walk))) % 1
    const phase = cycle * 2 * PI
    const step = -cos(phase - 0.18) * walk
    const transfer = sin(phase - 0.12) * walk
    const breath = sin(time * 2.1)
    const rise = 0.031 * breath * (1 - 0.65 * walk) - walk * (0.09 + 0.067 * cos(2 * phase - 0.36))
    let yaw = -0.131 + step * 0.178,
      lean = -0.074 + 0.015 * breath - 0.086 * walk,
      tilt = -0.043 * transfer
    let y = 1.861 + rise,
      x = 0.101 * transfer,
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
    left.set(-1.28 + x, 1.81 + rise - 0.062 * transfer, -0.594 + 0.64 * step)
    right.set(1.326 + x, 1.761 + rise + 0.041 * transfer, -0.356 - 0.446 * step)
    elevation += 0.025 * transfer + 0.019 * sin(time * 2.1 - 0.7)
    angle -= 0.096 * cos(phase - 0.62) * walk
    if (action === 'sweep') {
      const ready = ease(0, 0.414, p) * (1 - ease(0.718, 1, p))
      const swing = ease(0.43, 0.73, p)
      const arc = mix(2.338, -1.514, swing)
      const cut = sin(swing * PI)
      const recover = sin(PI * ease(0.718, 1, p))
      // The hips unwind ahead of the arm, with the blade crossing centre at 58%.
      const turn = ease(0.39, 0.701, p)
      yaw = mix(yaw, mix(-1.17, 1.35, turn), ready)
      tilt -= 0.122 * ready
      x += (0.13 - 0.26 * turn) * ready
      y -= (0.144 + 0.061 * cut) * ready
      lunge = 0.44
      right.lerp(goal.set(sin(arc) * 1.44, 2.47 - 0.781 * cut - 0.38 * swing, -cos(arc) * 1.44), ready)
      // Clear the cuirass and turn the edge up on the return stroke.
      right.z -= 1.08 * recover
      right.y += 0.392 * recover
      left.lerp(goal.set(-1.33 + 0.72 * swing, 2.23, -1 + 2.42 * swing), ready)
      angle = mix(angle, mix(2.36, -2.69, swing), ready)
      elevation = mix(elevation, 0.192 - 0.373 * cut, ready) + 0.903 * recover
      roll += 1.21 * ready
      charge = ready
    } else if (action === 'slam' || action === 'thrust') {
      const slam = action === 'slam'
      const ready = ease(0, 0.403, p) * (1 - ease(0.69, 1, p))
      const drive = ease(0.358, 0.58, p)
      const hit = ease(0.397, 0.58, p)
      const shock = sin(PI * ease(0.58, 0.744, p))
      lunge = slam ? 0.83 : 0.96
      x += 0.115 * sin(PI * drive) * ready
      y -= (0.253 * drive + 0.08) * ready + 0.053 * shock
      z = mix(0.16, slam ? -0.36 : -0.51, drive) * ready
      lean = mix(lean, mix(slam ? 0.199 : -0.148, slam ? -0.527 : -0.351, drive), ready) - 0.061 * shock
      yaw = mix(yaw, mix(slam ? -0.24 : -1.13, slam ? 0.418 : 0.984, drive), ready)
      right.lerp(
        goal.set(
          mix(1.193, 0.353, hit),
          mix(slam ? 4.59 : 2.18, 1.5, hit) + 0.047 * shock,
          mix(slam ? -0.34 : 0.68, slam ? -1.861 : -2.39, hit) - 0.28 * sin(hit * PI),
        ),
        ready,
      )
      left.lerp(goal.set(-1.29, 2.415 - 0.45 * drive, -1.13 + 1.53 * drive), ready)
      angle = mix(angle, mix(slam ? 0.18 : -0.332, -0.103, hit), ready)
      // Let the blade trail the descending hand and rebound just above the stone.
      const drop = slam ? hit ** 1.5 : hit
      elevation = mix(elevation, mix(slam ? 1.927 : -0.169, slam ? -0.436 : -0.129, drop), ready)
      elevation += 0.035 * shock
      roll = mix(roll, slam ? 1.57 : -0.654, ready)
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
      const recoil = ease(0, 0.123, p) * (1 - ease(0.15, 0.37, p))
      const slump = ease(0.174, 0.425, p) * (1 - ease(0.597, 1, p))
      lean += 0.37 * recoil - 0.392 * slump
      head += 0.16 * recoil - 0.321 * slump
      x -= 0.17 * slump
      y -= 0.137 * recoil + 0.356 * slump
      yaw -= 0.39 * recoil + 0.127 * slump
      right.z += 0.93 * recoil - 0.65 * slump
      right.y += 0.379 * recoil - 0.553 * slump
      left.z += 0.83 * recoil - 0.83 * slump
      left.y -= 0.48 * slump
      elevation += 0.311 * recoil + 0.11 * slump
    } else if (action !== 'death' && time - parriedAt < 0.68) {
      const recoil = time - parriedAt
      const deflect = ease(0, 0.175, recoil) * (1 - ease(0.208, 0.68, recoil))
      lean += 0.32 * deflect
      yaw -= 0.303 * deflect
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
    body.position.set(x, y, z)
    body.rotation.set(lean, yaw, tilt, 'YXZ')
    mask.rotation.set(head - lean * 0.57 - 0.094, -yaw * 0.69, -0.031 * breath)
    if (blend) {
      body.position.lerp(previous.position, blend)
      body.quaternion.slerp(previous.torso, blend)
      mask.quaternion.slerp(previous.head, blend)
      left.lerp(previous.left, blend)
      right.lerp(previous.right, blend)
    }
    aimLeft.copy(left)
    aimRight.copy(right)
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
      const dz = mix(0.258 * s, track, walk) - s * lunge * (strideOut - strideBack) + 0.365 * kneel
      const toeRoll = (-0.314 * sin(2 * PI * swing) - 0.097) * swingArc
      const pitch = mix(toeRoll * walk - hover * 0.55, previous.feet[i].pitch, blend)
      const lift = walk * 0.19 * swingArc ** 2 + attackLift + hover
      target.set((0.491 - 0.083 * walk) * s, lift + max(0.256 * sin(pitch), -0.498 * sin(pitch)), dz)
      if (blend) target.lerp(previous.feet[i].position, blend)
      target.y += 0.208
      start.set(body.position.x + 0.364 * s, body.position.y, body.position.z)
      limb(t, k, start, target, pole.set(0.256 * s, 0, -1), 0.885, 0.89)
      foot.position.copy(target)
      foot.position.y -= 0.208
      foot.rotation.set(pitch, -(0.206 - 0.083 * walk) * s, 0, 'YXZ')
    }
    for (const [i, { s, bicep, arm, glove }] of arms.entries()) {
      const hand = s > 0 ? right : left
      const pauldron = pauldrons[i]
      start.copy(pauldron.position).applyQuaternion(body.quaternion).add(body.position)
      limb(bicep, arm, start, hand, pole.set(0.86 * s, -0.614, 1), 0.914, 0.866, 0.13)
      glove.position.copy(hand)
      glove.quaternion.copy(arm.quaternion)
      pauldron.rotation.z = s * (0.05 * breath + 0.148 * (hand.y - 1.8))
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
    bladeAngles.set(angle, elevation, roll)
    direction.set(sin(angle) * cos(elevation), sin(elevation), -cos(angle) * cos(elevation))
    blade.quaternion.setFromUnitVectors(up, direction)
    blade.rotateY(roll)
    const heat = (enraged ? 0.66 : 0.253) + 0.069 * breath
    furnace.color.setScalar(fade * (1.524 + heat + 2.54 * charge))
    metal.emissive.setRGB(0.076 * heat + flash * 0.19, 0.014 * heat + flash * 0.052, 0.004 + flash * 0.014)
    gaze.material.opacity = fade * (0.917 + 0.092 * breath)
    sealGlow.material.opacity = fade * (0.434 + heat * 0.48 + 0.62 * nova)
    sealGlow.scale.setScalar(1.385 + 3.86 * nova)
    palmGlow.material.opacity = fade * (heat + 0.88 * nova)
    palmGlow.scale.setScalar(0.69 + 1.931 * nova)
    bladeGlow.material.opacity = fade * (heat * 0.38 + 0.63 * charge)
    bladeGlow.scale.setScalar(1.68 + 0.841 * charge)
    wind = THREE.MathUtils.damp(wind, 0.459 * walk + 0.792 * charge + hover, 8, elapsed)
    flutter(time, wind)
  }
  update(0, 0)
  return { root, update, tip, base }
}
