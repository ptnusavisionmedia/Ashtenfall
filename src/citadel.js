import * as THREE from 'three'

const { sin, cos, PI, max, min, abs, sqrt, exp, atan2 } = Math
const TAU = PI * 2

// Linear RGB in shade and the reflected colour of the dying sun.
const basalt = [0.013, 0.017, 0.024, 0.074, 0.05, 0.031]
const stone = [0.02, 0.024, 0.032, 0.19, 0.117, 0.059]
const trim = [0.032, 0.035, 0.04, 0.32, 0.199, 0.082]
const roof = [0.008, 0.014, 0.022, 0.11, 0.081, 0.067]
const brass = [0.048, 0.03, 0.016, 0.72, 0.339, 0.073]
const shadow = [0.002, 0.003, 0.006, 0, 0, 0]
const scarlet = [0.068, 0.008, 0.005, 0.33, 0.021, 0.007]
const amber = [1.55, 0.42, 0.046, 0, 0, 0]
const ember = [0.34, 0.088, 0.012, 0, 0, 0]
const mistRock = [0.022, 0.03, 0.043, 0.071, 0.058, 0.049]
const snow = [0.057, 0.06, 0.073, 0.138, 0.12, 0.09]

// Share the sky's periodic map and simulation clock. The distant city uses
// baked lighting, with one inexpensive layer of moving valley mist on top.
function landscape(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexColors: true,
    side: THREE.DoubleSide,
    vertexShader: `
      uniform float time;
      attribute float surface;
      varying vec3 point;
      varying vec3 tint;
      varying float kind;
      void main() {
        vec3 p = position;
        tint = color;
        kind = surface;
        if (kind > 2.0) {
          float falloff = kind - 3.0;
          float phase = 1.75 * p.x + 1.26 * p.z - 4.2 * time;
          p.y += falloff * (0.21 * sin(phase) + 0.055 * sin(phase * 2.7));
          p.xz += falloff * vec2(0.18, 0.47) * cos(phase * 0.72);
          tint *= 0.95 + 0.25 * sin(phase);
        }
        point = p;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform float eclipse;
      uniform sampler2D clouds;
      varying vec3 point;
      varying vec3 tint;
      varying float kind;
      void main() {
        vec2 uv = vec2(point.x + point.z * 0.71, point.y + point.z * 0.034);
        float distanceXZ = length(point.xz);
        vec2 rockUV = vec2(point.x - point.z * 1.23 + point.y * 0.62, point.y * .28 + point.z * .14);
        vec2 coord = mix(uv,rockUV,step(1.5,kind)) * vec2(0.045, 0.033);
        // Use unwrapped azimuth for the distant ridges, so their detail
        // never stretches into bands when a face is parallel to the view.
        if (kind < -0.5) {
          float azimuth = -1.0 - kind;
          uv = vec2(azimuth * 1000. + point.y * .23,point.y);
          coord = vec2(azimuth * 27.0 + point.y * .004, point.y * .009);
        }
        vec4 patina = texture2D(clouds,coord);
        vec4 chips = texture2D(clouds, (uv + patina.rg * 0.76) * 0.29);
        vec3 rgb = tint;
        if (kind > 0.5 && kind < 1.5) {
          vec2 courses = vec2(uv.x * 1.25, point.y * 2.6);
          courses.x += 0.5 * mod(floor(courses.y), 2.0);
          vec2 f = abs(fract(courses) - 0.5);
          float joint = smoothstep(0.387, 0.5, max(f.x, f.y));
          rgb *= 0.92 + 0.27 * patina.r + 0.18 * (chips.b - 0.5) - 0.14 * joint;
        } else if (kind < -0.5 || (kind > 1.5 && kind < 2.5)) {
          // Mineral seams and pale scree on sloping faces.
          float detail = 0.46 * patina.g + 0.30 * patina.b + 0.24 * chips.r;
          rgb *= .64 + .66 * detail;
          rgb += vec3(0.125,0.138,0.16) * smoothstep(0.53,0.85,detail) * smoothstep(29.,81.,point.y);
        }
        float sun = pow(max(0.,dot(point.xz / distanceXZ, vec2(.158,-.987))),9.);
        float layer = texture2D(clouds, vec2(uv.x * 0.009 + time * 0.004, point.y * 0.029 + point.z * 0.002)).r;
        float mist = smoothstep(0.04, 0.88, layer) * (1.0 - smoothstep(0., 18. + distanceXZ * 0.12, point.y));
        vec3 air = vec3(.18, .205, .247) + vec3(.43,.19,.039) * sun;
        rgb = mix(rgb, air, mist * 0.28);
        rgb *= mix(vec3(1.),vec3(1.21,.56,.52),eclipse);
        gl_FragColor = vec4(rgb, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
}

export function createCitadel(uniforms) {
  const group = new THREE.Group()
  group.name = 'The outer city'
  let seed = 75134
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const range = (a, b) => a + (b - a) * rand()
  const material = landscape(uniforms)
  let positions = [],
    colors = [],
    surfaces = [],
    indices = []

  function finish(name) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geometry.setAttribute('surface', new THREE.Float32BufferAttribute(surfaces, 1))
    geometry.setIndex(indices)
    geometry.computeBoundingSphere()
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = name
    mesh.renderOrder = 800 + group.children.length
    group.add(mesh)
    positions = []
    colors = []
    surfaces = []
    indices = []
  }

  // Bake directional lighting and aerial perspective into each vertex.
  function vertex(p, m, light, ao) {
    const [x, y, z] = p
    const d = sqrt(x * x + z * z)
    const angle = max(0, (0.158 * x - 0.987 * z) / d)
    const sun = angle ** 9
    const depth = d / 100
    const air = depth * (1 + 0.95 * exp(-max(0, y + 4) * 0.135))
    const glow = sun * (1 + 1.95 * angle ** 60)
    const k = ao / (1 + 0.22 * depth * depth)
    positions.push(x, y, z)
    surfaces.push(
      m === scarlet ? 3 + p[3] : m === mistRock || m === snow ? 2 : m === basalt || m === stone ? 1 : 0,
    )
    colors.push(
      (m[0] + light * m[3]) * k + air * (0.038 + 0.081 * glow),
      (m[1] + light * m[4]) * k + air * (0.049 + 0.041 * glow),
      (m[2] + light * m[5]) * k + air * (0.063 + 0.012 * glow),
    )
  }

  function face(a, b, c, d, m, ao = 1) {
    const u = b[0] - a[0],
      v = b[1] - a[1],
      w = b[2] - a[2]
    const i = c[0] - a[0],
      j = c[1] - a[1],
      k = c[2] - a[2]
    const nx = v * k - w * j,
      ny = w * i - u * k,
      nz = u * j - v * i
    const light = max(0, 0.153 * nx + 0.26 * ny - 0.953 * nz) / (sqrt(nx * nx + ny * ny + nz * nz) || 1)
    ao *= range(0.84, 1.12)
    const start = positions.length / 3
    vertex(a, m, light, ao)
    vertex(b, m, light, ao)
    vertex(c, m, light, ao)
    indices.push(start, start + 1, start + 2)
    if (d) {
      vertex(d, m, light, ao)
      indices.push(start, start + 2, start + 3)
    }
  }

  const plane = (x, z, a = 0) => {
    const ca = cos(a),
      sa = sin(a)
    return (u, y, v = 0) => [x + u * ca + v * sa, y, z - u * sa + v * ca]
  }
  function block(x, z, y, w, depth, h, m = stone, a = 0) {
    const p = plane(x, z, a),
      u = w / 2,
      v = depth / 2,
      t = y + h
    const A = p(-u, y, v),
      B = p(u, y, v),
      C = p(u, y, -v),
      D = p(-u, y, -v)
    const E = p(-u, t, v),
      F = p(u, t, v),
      G = p(u, t, -v),
      H = p(-u, t, -v)
    face(A, B, F, E, m)
    face(B, C, G, F, m)
    face(C, D, H, G, m)
    face(D, A, E, H, m)
    face(E, F, G, H, m)
  }
  function shaft(x, z, y, r, h, top, m, n = 8, a = 0) {
    const point = (i, yy, s) => {
      const t = a + ((i - 0.5) * TAU) / n
      return [x + sin(t) * s, yy, z + cos(t) * s]
    }
    for (let i = 0; i < n; i++) {
      face(point(i, y, r), point(i + 1, y, r), point(i + 1, y + h, top), top ? point(i, y + h, top) : null, m)
    }
  }
  function pin(x, z, y, r, height) {
    shaft(x, z, y, r, height * 0.46, r * 0.72, stone, 5)
    shaft(x, z, y + height * 0.46, r * 0.93, height * 0.54, 0, roof, 5)
  }
  function lancet(p, u, y, w, h, offset, m) {
    const l = u - w / 2,
      r = l + w,
      t = y + h - w * 0.78
    const a = p(l, t, offset),
      b = p(r, t, offset)
    face(p(l, y, offset), p(r, y, offset), b, a, m)
    face(a, b, p(u, y + h, offset), null, m)
  }
  function spire(x, z, y, r, h) {
    shaft(x, z, y, r, 0.1 * h, 0.8 * r, roof)
    shaft(x, z, y + 0.1 * h, 0.8 * r, 0.58 * h, 0.17 * r, roof)
    shaft(x, z, y + 0.68 * h, 0.22 * r, 0.026 * h, 0.18 * r, brass)
    shaft(x, z, y + 0.706 * h, 0.17 * r, 0.294 * h, 0, roof)
    if (r < 1.2) return
    // Raised ribs catching the light along the steep metal roofs.
    for (let i = 0; i < 8; i++) {
      const a = ((i - 0.5) * PI) / 4
      const rib = plane(x, z, a)
      face(
        rib(-0.038, y + h * 0.1, r * 0.81),
        rib(0.038, y + h * 0.1, r * 0.81),
        rib(0, y + h * 0.68, r * 0.175),
        null,
        trim,
      )
    }
  }
  function tower(x, z, y, r, height, crown = true) {
    const drum = height * 0.59,
      t = y + drum
    shaft(x, z, y, r * 1.12, drum * 0.55, r, basalt)
    shaft(x, z, t - drum * 0.45, r, drum * 0.44, 0.94 * r, stone)
    shaft(x, z, t - drum * 0.41, 1.06 * r, r * 0.15, 1.06 * r, trim)
    shaft(x, z, t - 0.19 * r, r, r * 0.2, 1.09 * r, trim)
    if (r > 1.4) {
      shaft(x, z, t - 0.33 * r, 0.99 * r, 0.15 * r, 1.05 * r, basalt)
      shaft(x, z, t - drum * 0.34, r, 0.069 * r, 1.05 * r, trim)
    }
    spire(x, z, t, r * 1.11, height - drum)
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4
      if (sin(a) * x + cos(a) * z < 24) {
        const p = plane(x, z, a)
        const columns = r > 1 ? 2 : 1
        const w = (r * 0.52) / columns
        for (let j = 0; j < columns; j++) {
          const u = columns === 1 ? 0 : (j - 0.5) * w * 1.18
          lancet(p, u, t - drum * 0.32, w, drum * 0.28, r * 0.917, shadow)
          if (rand() < 0.63)
            lancet(p, u, t - drum * 0.29, w * 0.51, drum * 0.224, r * 0.936, rand() < 0.29 ? amber : ember)
        }
      }
      if (crown || i % 2 === 0) {
        const b = a + PI / 8
        const px = x + sin(b) * r,
          pz = z + cos(b) * r
        shaft(px, pz, y, 0.14 * r, drum, 0.082 * r, stone, 4)
        pin(px, pz, t - 0.23 * r, 0.175 * r, height * (i % 2 ? 0.15 : 0.23))
      }
    }
  }

  // A buttress or bridge with a pointed soffit. The open space below is real.
  function arcade(x, z, endX, endZ, top, rise, count, width) {
    const a = atan2(z - endZ, endX - x),
      p = plane(x, z, a)
    const span = Math.hypot(endX - x, endZ - z) / count
    const v = width / 2,
      base = top - rise - 0.93
    const [cx, , cz] = p((count * span) / 2, top)
    block(cx, cz, top - 0.7, count * span, width + 0.39, 0.7, stone, a)
    block(cx, cz, top - 0.48, count * span, width + 0.61, 0.15, trim, a)
    for (let i = 0; i <= count; i++) {
      const [px, , pz] = p(i * span, top)
      const r = span * 0.095
      shaft(px, pz, -30, r * 2, 30 + top, r, basalt, 6, a)
      shaft(px, pz, base, r * 1.63, 0.35, r * 1.5, trim, 6, a)
      for (const s of [-1, 1]) {
        const [bx, , bz] = p(i * span, top, s * v)
        shaft(bx, bz, -19, r * 0.9, 19 + top, r * 0.5, stone, 4, a)
        pin(bx, bz, top, r * 0.58, range(0.94, 2.2))
      }
      if (i === count) continue
      const cross = (u, dz) => {
        const h = base + rise * sqrt(max(0, (1 - abs(u)) * (1 + 0.48 * abs(u))))
        const dx = (i + 0.5) * span + u * (span / 2 - 0.85 * r)
        return [p(dx, h, dz), p(dx, h + 0.32, dz), p(dx, top - 0.48, dz)]
      }
      const steps = [-1, -0.96, -0.82, -0.6, -0.32, 0, 0.32, 0.6, 0.82, 0.96, 1]
      for (let j = 1; j < steps.length; j++) {
        const l = cross(steps[j - 1], v),
          r1 = cross(steps[j], v)
        const b = cross(steps[j - 1], -v),
          c = cross(steps[j], -v)
        face(l[0], r1[0], r1[1], l[1], trim)
        face(l[1], r1[1], r1[2], l[2], stone)
        face(b[0], l[0], r1[0], c[0], basalt, 0.5)
        face(c[0], b[0], b[2], c[2], stone)
      }
      for (let j = 1; j < 8; j++) {
        const [bx, , bz] = p((i + j / 8) * span, top, v)
        block(bx, bz, top, 0.42, 0.48, range(0.19, 0.52), basalt, a)
      }
    }
  }

  // A ledge with fractured, tapering walls and a broken rim.
  function crag(x, z, y, r, n = 11) {
    const angles = Array.from({ length: n }, (_, i) => ((i + range(-0.22, 0.22)) * TAU) / n)
    const rim = angles.map(() => range(0.76, 1.16))
    const dx = r * range(-0.27, 0.27),
      dz = r * range(-0.25, 0.25)
    let last
    for (const [height, width] of [
      [-38, 1.65],
      [y - 0.83 * r, 1.16],
      [y - 0.33 * r, 1],
      [y - 0.09 * r, 0.87],
      [y, 0.69],
    ]) {
      const ring = angles.map((a, i) => {
        const radius = width * r * rim[i] * range(0.86, 1.08)
        return [
          x + sin(a) * radius + dx * (width - 1),
          height + r * range(-0.12, 0.12),
          z + cos(a) * radius + dz * (width - 1),
        ]
      })
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        if (last) {
          face(last[i], last[j], ring[j], null, mistRock, 0.71)
          face(ring[j], ring[i], last[i], null, mistRock, 0.75)
        }
        if (height === y) face(ring[i], ring[j], [x, y, z], null, mistRock, 0.6)
      }
      last = ring
    }
  }

  function rose(x, z, y, r) {
    const point = (a, s, d) => [x + sin(a) * s * r, y + cos(a) * s * r, z + d]
    for (let i = 0; i < 24; i++) {
      const a = (i * TAU) / 24,
        b = a + TAU / 24
      face(point(a, 1, 0), point(a, 0.86, 0), point(b, 0.86, 0), point(b, 1, 0), trim)
      face(point(a, 0.86, 0), point(a, 0, 0), point(b, 0.86, 0), null, shadow)
      face(
        point(a, 0.72, 0.03),
        point(a + 0.11, 0.27, 0.03),
        point(b, 0.72, 0.03),
        point(a + 0.11, 0.84, 0.03),
        i % 3 ? ember : amber,
      )
      face(point(a, 0.21, 0.03), point(a, 0, 0.03), point(b, 0.21, 0.03), null, amber)
    }
  }

  function cathedral() {
    const x = -13,
      z = -56
    const p = plane(x, z)
    // Nave, gable and high western windows.
    block(x, z - 8, 3, 9, 16, 10.3, stone)
    face(p(-4.5, 13), p(4.5, 13), p(0, 18.5), null, stone)
    for (const side of [-1, 1]) {
      face(p(4.7 * side, 13, 0.1), p(0, 18.6, 0.1), p(0, 18.6, -16), p(4.7 * side, 13, -16), roof)
      face(p(4.6 * side, 13, 0.11), p(0, 18.6, 0.11), p(0, 18.2, 0.12), p(4.37 * side, 13, 0.12), trim)
      block(x + side * 3.34, z, 3.5, 0.45, 1.2, 10.75, trim)
      pin(x + side * 3.34, z, 14, 0.39, 3.4)
      for (let k = 0; k < 4; k++) {
        const xx = x + side * 7.8,
          zz = z - 2.8 - k * 3.8
        block(xx, zz, 3, 1.15, 1.3, 7.2, stone)
        pin(xx, zz, 10.18, 0.69, range(3.2, 5.6))
        for (const h of [8.1, 10.6]) {
          const from = x + side * 4.45
          face([from, h + 2.5, zz], [from, h + 1.65, zz], [xx, h - 1.45, zz], [xx, h - 1, zz], trim)
        }
      }
    }
    for (let j = -3; j <= 3; j++) lancet(p, j * 0.42, 14.17, 0.28, 2.64 - abs(j) * 0.4, 0.13, shadow)
    pin(x, z, 18.3, 0.3, 2.95)
    rose(x, z + 0.15, 11.98, 1.93)
    for (let i = 0; i < 5; i++)
      lancet(p, 0, 4.45, 4.12 - i * 0.36, 5.6 - 0.24 * i, 0.05 + i * 0.07, i % 2 ? trim : shadow)
    for (const sign of [-1, 1]) {
      lancet(p, sign * 2.52, 5.46, 0.56, 6.77, 0.07, shadow)
      lancet(p, sign * 2.52, 5.67, 0.29, 6.17, 0.09, ember)
    }
    tower(-13.1, -66.5, 7, 3.46, 24.87)
    for (const [xx, zz, radius, top] of [
      [-17.7, -57, 1.76, 24.5],
      [-8.3, -57, 1.78, 24.5],
      [-22.7, -64, 2.09, 20.3],
      [-5.7, -63, 1.02, 19.1],
      [-20.2, -68, 1.28, 26],
      [-9, -72, 1.65, 27.3],
      [-28.3, -69, 2.28, 22.6],
      [-27, -61, 1.33, 15.4],
      [-31.2, -67, 1.21, 18],
      [-38.5, -72, 1.77, 17.7],
      [-3.3, -64, 1.46, 16.9],
      [0.4, -71, 2.08, 21.3],
      [3.1, -69, 0.9, 15.5],
      [6.8, -68, 0.92, 11.3],
    ])
      tower(xx, zz, 2, radius, top - 2)

    // Chapels and buttressed lower terraces.
    for (let i = 0; i < 32; i++) {
      const xx = range(-38, 6),
        zz = range(-72, -59.5)
      const roofY = range(5.6, 11.5),
        w = range(1.4, 4)
      block(xx, zz, 0.1, w, 3.5, roofY - 0.1)
      shaft(xx, zz, roofY, w * 0.74, range(1.75, 4.75), 0, roof, 4)
      pin(xx + 0.5 * w, zz + 1.7, roofY - 1.85, 0.27, range(3, 5.5))
      for (const s of [-1, 0, 1])
        lancet(plane(xx, zz), s * w * 0.31, roofY - 2.6, 0.26, 2.26, 1.77, rand() < 0.3 ? ember : shadow)
    }
    block(-14.5, -63, -6.12, 33, 21.48, 10.5, basalt)
    block(-14.5, -63, 4.37, 33.62, 21.65, 0.4, stone)
    for (let i = 0; i <= 12; i++) {
      const xx = -31 + i * 2.75
      block(xx, -52.15, -8, 1.14, 1.73, 13.1)
      if (i % 3 === 0) tower(xx, -52.12, 1, 1.17, range(8, 13), false)
      else pin(xx, -52.11, 5, 0.53, range(1, 3.53))
      if (i !== 12) lancet(plane(xx, -52.19), 1.37, -2.9, 1.35, 6.6, 0.06, shadow)
    }
    for (let i = 0; i < 8; i++) crag(-37 + 5.84 * i, -64, range(0, 3.5), range(7.8, 12.3), 17)
    for (let i = 0; i < 22; i++) crag(range(-35, 3), range(-56, -48), range(-5, 3.2), range(1.6, 4.2))
  }

  cathedral()
  arcade(-40, -68, -74, -41, 4.36, 6.94, 4, 2.17)
  arcade(1, -56, 45, -50, 4.96, 7.51, 5, 2.32)
  finish('West cathedral and viaducts')

  function keep(x, z, y, radius, height) {
    const a = atan2(-x, -z)
    const top = y + height
    shaft(x, z, y - 2.7, radius * 1.26, height + 2.7, radius, basalt, 8, a)
    shaft(x, z, top - 0.73, radius, 0.34, radius * 1.13, stone, 8, a)
    shaft(x, z, top - 0.39, radius * 1.13, 0.39, radius * 1.12, stone, 8, a)
    shaft(x, z, top - 0.52, radius * 1.16, 0.17, radius * 1.15, trim, 8, a)
    shaft(x, z, top - 5.02, radius * 1.17, 0.23, radius * 1.12, stone, 8, a)
    for (let j = 0; j < 8; j++) {
      const b = (j * PI) / 4 + a
      const p = plane(x, z, b)
      const [px, , pz] = p(-radius * 0.38, top, radius * 0.89)
      shaft(px, pz, y - 4.47, radius * 0.31, height + 3.74, radius * 0.12, stone, 5, b)
      const [qx, , qz] = p(0, top, radius)
      if (rand() > 0.23) block(qx, qz, top, radius * 0.6, 0.44, range(0.4, 1.22), basalt, b)
      if (j < 3 || j > 5) {
        lancet(p, 0, top - 4.74, radius * 0.46, 3.57, radius * 1.067, trim)
        lancet(p, 0, top - 4.6, radius * 0.35, 3.27, radius * 1.08, shadow)
        if (rand() < 0.26) lancet(p, 0, top - 4.35, radius * 0.17, 2.68, radius * 1.09, ember)
      }
    }
    // Frayed pennants trailing from the broken ramparts.
    if (rand() > 0.48) {
      shaft(x, z, top - 1, 0.072, 5.57, 0.025, roof, 4)
      const p = plane(x, z, a)
      for (let j = 0; j < 3; j++) {
        const s = top + 4.41 - j * 0.34,
          w = range(3.6, 6.35)
        const edge = (u, h) => [
          ...p(-u * w, s - 0.44 * sin(u * 2.6) - h * (1 - u ** 4), 0.21 * sin(u * 7)),
          u,
        ]
        for (let k = 0; k < 10; k++) {
          const u = k / 10,
            v = (k + 1) / 10
          face(edge(u, 0), edge(v, 0), edge(v, 0.36), edge(u, 0.36), scarlet)
        }
      }
    }
  }

  // Scattered strongholds on isolated stacks. Keep the eastern approach open.
  for (const [x, z, y, size, h] of [
    [48, -49, 5.2, 10, 10],
    [61, -67, 8.7, 12, 12],
    [55, -13, 1.4, 14, 8],
    [74, 26, 12, 13, 13],
    [36, 50, 4.1, 9, 14],
    [4, 78, 10.8, 14, 11.7],
    [-42, 71, 3.7, 11, 8],
    [-55, 27, 8.4, 8, 10.8],
    [-67, -15, 4, 11, 14],
    [-72, -44, 6.7, 12, 14],
  ]) {
    crag(x, z, y, size, 19)
    keep(x, z, y - 2.34, size * 0.23, h)
    for (let j = 0; j < 6; j++) {
      const a = (j * TAU) / 6
      const px = x + sin(a) * size,
        pz = z + cos(a) * size
      const yy = y + range(-7, 1.2),
        r = range(0.36, 0.68) * size
      crag(px, pz, yy, r)
      if (j < 2) tower(px, pz, yy - 1.28, r * 0.29, range(8, 17), false)
      if (j === 4) keep(px, pz, yy - 2.1, r * 0.41, range(6, 9.2))
    }
  }
  arcade(6, 77, 36, 50, 6.2, 8.5, 4, 2.35)
  arcade(-55, 28, -67, -16, 5.72, 8.5, 4, 2.88)
  finish('Watchtowers')

  // Jagged slopes below the horizon. Clumps of wind-bent firs break the skyline.
  for (let i = 0; i < 75; i++) {
    const a = ((i + 0.3 * rand()) * TAU) / 75,
      r = range(57, 92)
    const x = sin(a) * r,
      z = -cos(a) * r
    const y = range(-7, 10) - max(0, cos(a)) ** 7 * 13
    crag(x, z, y, range(4.6, 10.6))
    if (y < 0) continue
    for (let j = 0; j < 14; j++) {
      const tx = x + range(-3, 3),
        tz = z + range(-3, 3)
      const h = range(1.6, 5.7),
        w = h * 0.159,
        t = y + h
      const p = plane(tx, tz, -a)
      const lean = range(-0.34, -0.06)
      face(p(-w * 0.12, y - 1), p(w * 0.12, y - 1), p(lean, t), null, roof)
      for (let k = 0; k < 6; k++) {
        const f = k / 6,
          r = w * (1 - f * 0.76)
        const dy = y + h * (f * 0.91 + 0.04)
        face(
          p(f * lean - r, dy),
          p(f * lean + r * range(0.74, 1.08), dy + 0.02 * h),
          p(lean * (f + 0.19), min(t, dy + h * range(0.24, 0.48))),
          null,
          roof,
        )
      }
    }
  }
  finish('Valley')

  // A continuous height field, indexed so adjacent slopes share colours.
  // Use finer octaves towards the crest and more haze at the valley floor.
  function noise(count) {
    const samples = Float32Array.from({ length: count }, () => rand() - 0.5)
    return (t) => {
      const u = (1 + t) * count
      const i = Math.floor(u)
      const x = u - i
      const f = x * (0.68 + 0.32 * x * (3 - 2 * x))
      return samples[i % count] * (1 - f) + samples[(i + 1) % count] * f
    }
  }
  function rangeMesh(radius, height, samples) {
    const ridge = noise(19),
      spur = noise(57),
      edge = noise(164),
      rock = noise(405),
      grit = noise(917)
    const scar = noise(113),
      folds = noise(48)
    const row = [0, 0.44, 0.68, 0.82, 0.93, 1]
    const base = positions.length / 3
    for (let j = 0; j <= samples; j++) {
      const t = j / samples,
        a = t * TAU
      const basin = 1 - 0.86 * max(0, cos(a - 0.095)) ** 9
      const upper = 0.6 + ridge(t) * 0.47 + spur(t) * 0.28
      const peak = height * basin * (upper + 0.17 * edge(t) + 0.078 * rock(t) + 0.049 * grit(t))
      const d = radius * (0.98 + 0.057 * spur(t) + 0.092 * ridge(t))
      for (let k = 0; k < row.length; k++) {
        const f = row[k]
        const h = t + (1 - f) * (0.029 * folds(t) - 0.009)
        const ravine = folds(h) + scar(h) * 0.56 + rock(h) * 0.22
        const r = d * (1 - (1 - f) * (0.305 + 0.17 * ravine))
        const y = peak * f - 30 * (1 - f) + ravine * f * (1 - f) * height * 0.26
        const shoulder = (scar(h - 0.0015) - scar(h + 0.0015)) * 1.3
        const light = max(0, 0.23 + ravine * 0.53 + shoulder + 0.3 * edge(h)) * f
        const ice = y + height * (edge(h) * 0.16 + 0.08 * grit(h)) > 68
        vertex([sin(a) * r, y, -cos(a) * r], ice ? snow : mistRock, light, 0.92 + f * 0.21)
        surfaces[surfaces.length - 1] = -1 - t
        if (k === 0 || j === samples) continue
        const l = base + j * row.length + k
        const q = l + row.length
        indices.push(l - 1, q - 1, q, l - 1, q, l)
      }
    }
  }
  rangeMesh(130, 27, 1056)
  rangeMesh(213, 69, 1344)
  rangeMesh(332, 136, 1728)
  finish('Distant peaks')

  return group
}
