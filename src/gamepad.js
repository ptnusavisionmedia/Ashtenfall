const edges = {
  0: 'accept',
  1: 'dodge',
  2: 'heal',
  5: 'attack',
  7: 'heavy',
  9: 'pause',
  11: 'lock',
  12: 'up',
  13: 'down',
}
const deadZone = 0.18

function stick(state, horizontal, vertical, axes, index) {
  const x = axes[index] || 0
  const y = axes[index + 1] || 0
  const radius = Math.hypot(x, y)
  if (radius <= deadZone || !Number.isFinite(radius)) {
    state[horizontal] = state[vertical] = 0
    return
  }
  const scale = (Math.min(1, radius) - deadZone) / ((1 - deadZone) * radius)
  state[horizontal] = x * scale
  state[vertical] = y * scale
}

export class GamepadInput {
  constructor(read = () => globalThis.navigator?.getGamepads?.()) {
    this.read = read
    this.index = -1
    this.previous = this.blocked = 0
    this.state = { x: 0, z: 0, lookX: 0, lookY: 0, sprint: false, guard: false, pressed: [] }
  }

  // A bumper held across a menu change must not cancel the current attack
  // or start a new parry window on the first frame after resuming.
  clearGuard() {
    this.blocked |= this.previous & (1 << 4)
    this.state.guard = false
  }

  poll(dt) {
    const out = this.state
    out.pressed.length = 0
    let pads
    try {
      pads = this.read()
    } catch {
      // An embedding page can disable access via Permissions Policy.
    }
    let index = -1
    for (let i = 0; i < (pads?.length || 0); i++) {
      const pad = pads[i]
      if (pad?.mapping !== 'standard' || pad.connected === false) continue
      if (index < 0 || i === this.index) index = i
    }
    if (index < 0) {
      this.index = -1
      this.previous = this.blocked = 0
      out.x = out.z = out.lookX = out.lookY = 0
      out.guard = out.sprint = false
      return out
    }

    const { axes, buttons, id } = pads[index]
    stick(out, 'x', 'z', axes, 0)
    stick(out, 'lookX', 'lookY', axes, 2)
    let held = 0
    for (let i = 0; i <= 13; i++) {
      const button = buttons[i]
      if (button?.pressed || button?.value > 0.5) held |= 1 << i
    }
    // Merge stick navigation into the D-pad with hysteresis to prevent chatter.
    if (out.z < -(this.previous & (1 << 12) ? 0.28 : 0.53)) held |= 1 << 12
    if (out.z > (this.previous & (1 << 13) ? 0.28 : 0.53)) held |= 1 << 13
    if (index !== this.index || id !== this.id) {
      this.index = index
      this.id = id
      this.blocked = held
    }
    this.blocked &= held
    const active = held & ~this.blocked
    const pressed = active & ~this.previous
    this.previous = held
    out.guard = Boolean(active & (1 << 4))
    out.sprint = Boolean(active & ((1 << 10) | 1))
    for (let i = 0; i <= 13; i++) {
      if (pressed & (1 << i) && edges[i]) out.pressed.push(edges[i])
    }
    // Resolve a fresh guard after attacks from the same controller sample.
    if (pressed & (1 << 4)) out.pressed.push('guard')
    if (pressed & (1 << 1)) out.pressed.push('back')
    return out
  }
}
