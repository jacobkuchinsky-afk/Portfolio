import { sim } from '../flight/sim.js'
import { fly, FLAP_DETENTS } from './physics.js'

// The pilot's hands: keyboard, or a gamepad if one's plugged in (the
// browser hands us any standard controller for free).
//
// Keyboard (by key position, so WASD works on any layout):
//   W / ↑  nose down    S / ↓  nose up      A / ←  roll left    D / →  roll right
//   Q  rudder left      E  rudder right     R / F  thrust (the dashboard lever)
//   G  gear             Z / X  flaps up / down     B  brakes (hold)
//   Space  boost (hold): the rocket that takes it to space
//   Esc  back to the runway     H  show / hide these
// Keys move the stick and pedals smoothly, and they spring back when let go.
//
// Gamepad: left stick flies, right stick steers the rudder, triggers set
// thrust, X boosts, A gear, B brakes, the bumpers flaps up / down, Start resets.

const STICK_RATE = 2.2 // full deflection in about half a second...
const RETURN_RATE = 3.5 // ...and back to centre a little quicker
const DEADZONE = 0.12
const PAD_THRUST_RATE = 0.5 // per second at full trigger

const held = new Set()
const stick = { pitch: 0, roll: 0, yaw: 0 }
const padWas = {}

const approach = (v, target, dt) => {
  const rate = Math.abs(target) > Math.abs(v) || Math.sign(target) !== Math.sign(v) ? STICK_RATE : RETURN_RATE
  return v + Math.max(-rate * dt, Math.min(rate * dt, target - v))
}
const axis = (neg, pos) => (held.has(pos) ? 1 : 0) - (held.has(neg) ? 1 : 0)
const either = (a, b) => (held.has(a) || held.has(b) ? 1 : 0)

export function setFlaps(step) {
  fly.flapDetent = Math.max(0, Math.min(FLAP_DETENTS.length - 1, fly.flapDetent + step))
}

export function toggleGear() {
  // Weight on the wheels: the gear won't come up on the ground (like the real lever lock)
  if (fly.gearDown && fly.wheelsDown > 0) return
  fly.gearDown = !fly.gearDown
}

const FLIGHT_KEYS = new Set(['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE', 'KeyB', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

// Listen for the keys; `on` gets the one-shot actions. Returns the cleanup
export function listen(on) {
  const down = (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    if (FLIGHT_KEYS.has(e.code)) {
      held.add(e.code)
      e.preventDefault()
      return
    }
    if (e.repeat) return
    if (e.code === 'KeyG') toggleGear()
    else if (e.code === 'KeyZ') setFlaps(-1)
    else if (e.code === 'KeyX') setFlaps(1)
    else if (e.code === 'Escape') on.reset()
    else if (e.code === 'KeyH') on.help()
    else return
    e.preventDefault()
  }
  const up = (e) => {
    held.delete(e.code)
    // (A focused button would otherwise click on Space's release)
    if (e.code === 'Space') e.preventDefault()
  }
  const blur = () => held.clear()
  window.addEventListener('keydown', down)
  window.addEventListener('keyup', up)
  window.addEventListener('blur', blur)
  return () => {
    window.removeEventListener('keydown', down)
    window.removeEventListener('keyup', up)
    window.removeEventListener('blur', blur)
    held.clear()
    stick.pitch = stick.roll = stick.yaw = 0
  }
}

const dead = (v) => (Math.abs(v) < DEADZONE ? 0 : (v - Math.sign(v) * DEADZONE) / (1 - DEADZONE))

// Once a frame: read the keys and the pad into fly.input and the lever
export function readControls(dt, on) {
  stick.pitch = approach(stick.pitch, either('KeyS', 'ArrowDown') - either('KeyW', 'ArrowUp'), dt)
  stick.roll = approach(stick.roll, either('KeyD', 'ArrowRight') - either('KeyA', 'ArrowLeft'), dt)
  stick.yaw = approach(stick.yaw, axis('KeyQ', 'KeyE'), dt)
  let { pitch, roll, yaw } = stick
  let brakes = held.has('KeyB')
  let boost = held.has('Space')

  const pad = navigator.getGamepads?.().find((p) => p && p.connected && p.mapping === 'standard')
  if (pad) {
    const b = (i) => pad.buttons[i]?.value ?? 0
    const pressed = (i) => {
      const now = b(i) > 0.5
      const was = padWas[i]
      padWas[i] = now
      return now && !was
    }
    const padRoll = dead(pad.axes[0] ?? 0)
    const padPitch = dead(pad.axes[1] ?? 0) // pulled back is positive: nose up
    const padYaw = dead(pad.axes[2] ?? 0)
    if (padRoll) roll = padRoll
    if (padPitch) pitch = padPitch
    if (padYaw) yaw = Math.max(-1, Math.min(1, padYaw))
    const thrust = b(7) - b(6)
    if (thrust) sim.lever = Math.max(0, Math.min(1, sim.lever + thrust * PAD_THRUST_RATE * dt))
    if (b(1) > 0.5) brakes = true
    if (b(2) > 0.5) boost = true
    if (pressed(0)) toggleGear()
    if (pressed(4)) setFlaps(-1)
    if (pressed(5)) setFlaps(1)
    if (pressed(9)) on.reset()
  }

  fly.input.pitch = pitch
  fly.input.roll = roll
  fly.input.yaw = yaw
  fly.input.brakes = brakes
  fly.input.boost = boost
  fly.lever = sim.lever
}
