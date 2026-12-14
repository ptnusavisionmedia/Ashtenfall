import * as THREE from 'three'

// Four periodic noise fields in one map. Baking the octaves here means there
// are no noise loops or procedural texture uploads during play.
function cloudNoise() {
  const size = 512
  const fields = new Float32Array(size * size * 4)
  let seed = 39481,
    amplitude = 0.48
  for (let n = 4; n <= size; n *= 2) {
    const grid = new Float32Array(n * n)
    for (let i = 0; i < grid.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      grid[i] = seed / 2147483648 - 1
    }
    const mask = n - 1
    for (let y = 0; y < size; y++) {
      const v = (y * n) / size,
        iy = v | 0,
        fy = v - iy
      const ya = iy * n,
        yb = ((iy + 1) & mask) * n
      const wy = fy * fy * (3 - 2 * fy)
      for (let x = 0; x < size; x++) {
        const u = (x * n) / size,
          xa = u | 0,
          xb = (xa + 1) & mask,
          fx = u - xa
        const wx = fx * fx * (3 - 2 * fx)
        const a = grid[ya + xa] * (1 - wx) + grid[ya + xb] * wx
        const b = grid[yb + xa] * (1 - wx) + grid[yb + xb] * wx
        const value = a * (1 - wy) + b * wy
        const offset = (y * size + x) * 4
        const other = (((y + 183) & 511) * size + ((x + 291) & 511)) * 4
        fields[offset] += value * amplitude
        fields[other + 1] += value * amplitude
        fields[offset + 2] += (Math.abs(value) - 0.38) * amplitude * 1.55
        fields[other + 3] += (Math.abs(value) - 0.38) * amplitude * 1.55
      }
    }
    amplitude *= 0.634
  }
  const data = new Uint8Array(fields.length)
  for (let i = 0; i < fields.length; i++) data[i] = Math.min(255, Math.max(0, 128 + 142 * fields[i]))
  const map = new THREE.DataTexture(data, size, size)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

export function createSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { clouds: { value: cloudNoise() }, eclipse: { value: 0 }, time: { value: 0 } },
    vertexShader: `
      varying vec3 heading;
      varying vec2 field;
      void main() {
        heading = position;
        field = vec2(uv.x * 2.0, uv.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D clouds;
      uniform float eclipse;
      uniform float time;
      varying vec3 heading;
      varying vec2 field;
      void main() {
        vec3 dir = normalize(heading);
        vec3 sun = normalize(vec3(0.16, 0.27, -1.0));
        vec3 east = normalize(vec3(1.0, 0.0, 0.16));
        vec2 radial = vec2(dot(dir, east), dot(dir, cross(east, sun)));
        float edge = length(dir - sun) - 0.085;
        float distanceToRim = max(edge, 0.0);
        float haze = exp(-max(dir.y, 0.0) * 5.4);

        vec2 wind = vec2(0.0023, -0.00022) * time;
        vec4 curl = texture2D(clouds, field + vec2(0.2, 0.085) + wind * 0.45);
        vec2 flow = field * vec2(2.0, 2.55) + 0.114 * (curl.rg - 0.5) + wind * 1.45;
        vec4 billow = texture2D(clouds, flow);
        vec4 smoke = texture2D(clouds, flow * 3.0 + 0.128 * (billow.rg - 0.5) + wind * 1.5);
        float mass = 0.32 * curl.g + 0.33 * billow.b + 0.21 * billow.g + 0.14 * smoke.a;
        float light = smoothstep(0.35, 0.65, mass);
        float silver = smoothstep(0.47, 0.77, mass + 0.22 * (smoke.b - 0.4));
        vec3 overcast = mix(vec3(0.009, 0.012, 0.017), vec3(0.076, 0.082, 0.095), light);
        vec3 sky = mix(overcast, vec3(0.161, 0.177, 0.197), haze);

        // Sample along the tangent of the disc to keep the shafts radial
        // while the finer layers of haze catch light on their curling edges.
        vec2 ray = radial / max(length(radial), 0.0001);
        vec4 corona = texture2D(clouds, ray * 0.43 + 0.061 * (smoke.rg - 0.5) + time * vec2(0.008, 0.003));
        float stream = smoothstep(0.28, 0.82, corona.g * 0.66 + corona.a * 0.34);
        float aureole = exp(-distanceToRim * 7.2);
        float shaft = exp(-distanceToRim * 6.5) * stream;
        float wisps = smoothstep(0.18, 0.39, abs(smoke.b - 0.51));
        float fire = exp(-distanceToRim * 19.0) * (0.07 + stream * stream * 1.68 + 1.8 * silver + 2.7 * wisps);
        vec3 gold = vec3(1.0, 0.404, 0.097);
        float scattered = 0.042 + 0.43 * light + 1.61 * silver + 1.45 * smoothstep(0.67, 0.92, smoke.a);
        sky += gold * (aureole * scattered + shaft * (0.23 + haze));
        sky += gold * (fire + haze * exp(-distanceToRim * 3.8) * 0.57);
        sky += vec3(1.0, 0.69, 0.33) * 1.6 * exp(-distanceToRim * 106.0);

        vec3 umbra = vec3(0.027, 0.023, 0.022) + vec3(0.042, 0.022, 0.009)
          * (0.47 - radial.y * 5.0 + 0.52 * light);
        umbra += gold * 0.155 * exp(min(edge, 0.0) * 106.0);
        sky = mix(umbra, sky, smoothstep(-0.0011, 0.0011, edge));
        sky += vec3(1.0, 0.88, 0.56) * 9.0 * exp(-abs(edge) * 980.0);
        sky *= mix(vec3(1.), vec3(1.34, .33, .26), eclipse);
        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(490, 48, 28), material)
  mesh.name = 'Veiled sun'
  mesh.frustumCulled = false
  // Opaque scenery writes depth first, sparing most sky fragments on low-end GPUs.
  mesh.renderOrder = 900
  return mesh
}
