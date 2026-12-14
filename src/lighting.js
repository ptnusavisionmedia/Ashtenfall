import * as T from 'three'

// A small, prefiltered studio of the arena's colours. On curved metal this
// gives the bright sky, dark horizon and torchlight their own moving reflections
// without drawing another copy of the world into a cube camera each frame.
function reflectedSky() {
  const width = 256,
    height = width / 2
  const data = new Uint16Array(width * height * 4)
  const { toHalfFloat } = T.DataUtils
  const { PI, cos, sin, exp, max } = Math
  let i = 0
  for (let v = 0; v < height; v++) {
    const pitch = PI * ((v + 0.5) / height - 0.5)
    const y = sin(pitch)
    for (let u = 0; u < width; u++) {
      const a = PI * 2 * ((u + 0.5) / width - 0.5)
      const x = cos(a) * cos(pitch),
        z = sin(a) * cos(pitch)
      const towers = 0.08 + 0.19 * max(0, cos(13 * a)) ** 8 + 0.04 * sin(27 * a)
      const sky = y > towers ? 0.23 + 0.39 * y + 0.14 * cos(8 * a) : 0.019
      const earth = 0.16 * max(0, -y)
      const rim = max(0, 0.153 * x + 0.26 * y - 0.953 * z)
      const sun = 16 * rim ** 128 + 2.7 * rim ** 12
      const flame = 4.4 * max(0, cos(9 * a)) ** 14 * exp(-220 * (y - 0.078) ** 2)
      const cold = 2.5 * max(0, 0.59 * z - 0.807 * x) ** 6 * exp(-17 * (y - 0.32) ** 2)
      data[i++] = toHalfFloat(sky * 0.71 + earth + sun + flame + cold * 0.54)
      data[i++] = toHalfFloat(sky * 0.91 + earth * 0.73 + sun * 0.62 + flame * 0.36 + cold * 0.73)
      data[i++] = toHalfFloat(sky * 1.21 + earth * 0.58 + sun * 0.24 + flame * 0.07 + cold)
      data[i++] = toHalfFloat(1)
    }
  }
  const map = new T.DataTexture(data, width, height, T.RGBAFormat, T.HalfFloatType)
  map.mapping = T.EquirectangularReflectionMapping
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

export function createLighting(scene, renderer) {
  const daylight = new T.Color(0xffd49b),
    twilight = new T.Color(0xff743e)
  const sun = new T.DirectionalLight(daylight, 3.1)
  sun.position.set(7.2, 23, -45)
  // A fixed, tightly cropped projection prevents shimmer while orbiting.
  // Only the two fighters cast moving shadows.
  const shadow = sun.shadow
  Object.assign(shadow.camera, { left: -21, right: 21, top: 14, bottom: -11, near: 22, far: 78 })
  shadow.camera.updateProjectionMatrix()
  shadow.mapSize.set(1536, 1024)
  shadow.bias = -0.00023
  shadow.normalBias = 0.018
  shadow.intensity = 0.88
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const fill = new T.DirectionalLight(0xb5ccff, 0.98)
  fill.position.set(-0.8, 0.58, 0.83)
  const bounce = new T.DirectionalLight(0xffb872, 0.78)
  bounce.position.set(0.91, 0.2, 0.22)
  const ambient = new T.HemisphereLight(0xd6e2ff, 0x715242, 1.15)
  const flare = new T.PointLight(0xff9f46, 0, 5.2, 2)
  scene.add(sun, fill, bounce, ambient, flare)
  const hdr =
    renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float')
  let map
  function quality(low) {
    renderer.shadowMap.enabled = !low
    sun.castShadow = !low
    flare.visible = !low
    if (hdr && !low) map ??= reflectedSky()
    scene.environment = low ? null : (map ?? null)
    scene.environmentIntensity = 0.56
    ambient.intensity = scene.environment ? 0.98 : 1.46
    fill.intensity = scene.environment ? 0.96 : 1.25
  }

  // The brightest nearby event owns a single short-lived light. Reuse it
  // for both fighters, even when contact, a parry and a stagger coincide.
  const energy = { impact: 5, parry: 16, ground: 11, heal: 5, block: 6, hurt: 4, nova: 22 }
  let decay = 0
  function flash(name, { p, b }) {
    if (!flare.visible || !Object.hasOwn(energy, name) || flare.intensity > energy[name]) return
    const ground = name === 'ground' || name === 'nova'
    const actor = ground || name === 'impact' ? b : p
    const d = name === 'ground' ? 4.7 : ground ? 0 : actor === b ? 1 : 0.56
    flare.position.set(
      actor.x - Math.sin(actor.yaw) * d,
      ground ? 0.65 : 1.28,
      actor.z - Math.cos(actor.yaw) * d,
    )
    flare.color.setHex(
      name === 'parry' || name === 'heal' ? 0xffdc81 : ground || name === 'hurt' ? 0xff5422 : 0xff9c43,
    )
    flare.intensity = energy[name]
    decay = name === 'heal' ? 4.6 : ground ? 9 : 18
  }
  function update(dt, eclipse) {
    sun.color.lerpColors(daylight, twilight, eclipse)
    flare.intensity = dt === 0 ? 0 : flare.intensity * Math.exp(-decay * dt)
  }
  return { quality, flash, update }
}
