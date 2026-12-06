import * as THREE from 'three'
import { terrainHeight } from './terrain.js'

// The free-flight easter egg's flight model: the trijet as one rigid body
// (6 degrees of freedom) with real forces on it. Lift and drag from the
// wing's angle to the air (with a stall), thrust from three engines where
// they really are (the tail engine sits high, so power pitches the nose
// down a touch, as on the real MD-11), gravity, aerodynamic moments with
// the usual stability and damping, and the landing gear as springs with
// tyre friction, brakes and nose-wheel steering. Numbers are the MD-11's,
// near enough: 200 t, 339 m² of wing. The engines are 30% stronger than
// the real thing's 270 kN (the user wanted more punch).
//
// And a nod to the portfolio's boost into space: a rocket boost (Space)
// that needs no air. The air thins out from SPACE_FROM to SPACE_TO, taking
// the wings and the jets with it; up there gravity fades to a tenth (the
// cutscene's zero g, cartoon physics on purpose) and small thrusters steer
// it instead. Point the nose down and boost to come home, or just wait:
// it sinks back slowly.
//
// Like the real MD-11's LSAS, the flight controls hold the attitude you
// leave them at: let go of the stick and the pitch stays put (auto trim),
// and the bank holds up to 30°, rolling back to 30° past it.
//
// Axes are the model's: x to the nose, y up, z out of the right wing.
// Rotation rates (fly.w) are about those axes: +x rolls right, +y yaws
// left, +z pitches up.

const G = 9.81
const MASS = 200000
const INERTIA = new THREE.Vector3(1.6e7, 4.4e7, 3.0e7) // roll, yaw, pitch (kg m²)
export const CG = new THREE.Vector3(2, 5, 0) // model space: just ahead of the main gear
const S = 339 // wing area m²
const SPAN = 51.7
const CHORD = 7.7
const RHO0 = 1.225

// Aerodynamic coefficients (standard stability-axis conventions)
const CL0 = 0.2
const CL_ALPHA = 5.0 // per radian
const CL_MAX = 1.35 // clean
const CD0 = 0.018
const INDUCED = 0.047 // 1 / (π · aspect ratio · e)
const GEAR_CD = 0.022
const CM0 = 0.05
const CM_ALPHA = -1.0
const CM_Q = -22
const CM_ELEVATOR = 0.55
const STALL_BREAK = 0.45
const CL_BETA = -0.12 // roll from sideslip (dihedral)
const CL_P = -0.45 // roll damping
const CL_R = 0.12
const CL_AILERON = 0.025
const CN_BETA = 0.14 // weathercock
const CN_R = -0.25 // yaw damping
const CN_P = -0.03
const CN_AILERON = -0.006 // adverse yaw
const CN_RUDDER = 0.08
const CY_BETA = -0.8
const CY_RUDDER = -0.15

// Flaps: MD-11 detents
export const FLAP_DETENTS = [0, 15, 28, 35, 50]
const FLAP_CL = [0, 0.35, 0.6, 0.8, 1.0]
const FLAP_CD = [0, 0.012, 0.03, 0.05, 0.085]
const FLAP_CM = [0, -0.02, -0.035, -0.045, -0.06]
const FLAP_STALL = [0, -0.01, -0.02, -0.03, -0.04] // radians off the stall angle
const FLAP_RATE = 3 // degrees per second
const GEAR_TIME = 7 // seconds for the gear to cycle

// Engines: thrust along the nose, at the fans
export const IDLE = 0.25
const THRUST = 351000 // N each, sea level: the real 270 kN + 30%
const SPOOL = 0.55 // 1/s
const WINDMILL = 0.25
const ENGINES = {
  L: new THREE.Vector3(8.96, 2.7, -8.25),
  C: new THREE.Vector3(-21.55, 9.91, 0),
  R: new THREE.Vector3(8.96, 2.7, 8.25),
}

// Space. The air (and the sky's colours) fade out over this band of height
export const SPACE_FROM = 14000
export const SPACE_TO = 24000
const SPACE_G = 0.1 // of normal gravity, once it's space
const SPACE_DRAG = 0.02 // 1/s
const ROCKET = 6e6 // N: the boost, about 3 g on its own
const BOOST_UP = 3 // 1/s: it lights quickly...
const BOOST_DOWN = 2 // ...and dies a little slower
const BOOST_TOP = 60000 // the boost gives out between here...
const BOOST_LIMIT = 75000 // ...and here, so you can't leave for good
// The space thrusters: rate commands (rad/s at full stick), and how hard they can push (rad/s²)
const RCS_RATE = { roll: 0.5, pitch: 0.35, yaw: 0.25 }
const RCS_ACCEL = 0.6
const RCS_QBAR = 4000 // Pa: below this dynamic pressure the thrusters take over from the wings
// Taking over a plane at a knife edge, the ailerons get extra bite for a few seconds to roll it out
const ROLL_ASSIST = 5 // × the roll power, fading over...
const ROLL_ASSIST_TIME = 6 // ...this many seconds
const RESCUE_PITCH = 0.14 // radians (8°)

// How far into space a height is, 0 → 1, and back
export const spaceAt = (alt) => clamp((alt - SPACE_FROM) / (SPACE_TO - SPACE_FROM), 0, 1)
export const altForSpace = (space) => SPACE_FROM + space * (SPACE_TO - SPACE_FROM)

// The landing gear: where each tyre meets the ground (model space; set
// below the wheels by the oleo's static squash, so at rest the wheels
// sit on the runway), its spring and damper, and what it does
const SQUASH = 0.2
const GEAR = [
  { at: new THREE.Vector3(24.6, -SQUASH, 0), k: 0.8e6, c: 1.6e5, steer: true },
  { at: new THREE.Vector3(0, -SQUASH, -5.3), k: 3.0e6, c: 4.5e5, brake: true },
  { at: new THREE.Vector3(0, -SQUASH, 5.3), k: 3.0e6, c: 4.5e5, brake: true },
  { at: new THREE.Vector3(-1.4, -SQUASH, 0), k: 1.6e6, c: 2.5e5, brake: true },
]
const ROLLING = 0.02
const BRAKING = 0.45
const GRIP = 0.75
const STEER_SLOW = 1.0 // radians of nose-wheel steering at taxi speed...
const STEER_FAST = 0.1 // ...and at takeoff speed

// Everything else that can touch the ground. `hard`: hitting it wrecks the plane
const BODY = [
  { at: new THREE.Vector3(32.5, 3.8, 0), hard: true }, // nose
  { at: new THREE.Vector3(18, 2.5, 0) }, // belly
  { at: new THREE.Vector3(0, 2.3, 0) },
  { at: new THREE.Vector3(-20, 3.6, 0) }, // tail (a tail strike)
  { at: new THREE.Vector3(9, 1.55, -8.25), hard: true }, // nacelles
  { at: new THREE.Vector3(9, 1.55, 8.25), hard: true },
  { at: new THREE.Vector3(-10, 6.2, -26), hard: true }, // wingtips
  { at: new THREE.Vector3(-10, 6.2, 26), hard: true },
  { at: new THREE.Vector3(-27, 17.5, 0), hard: true }, // fin
]
const BODY_K = 4e6
const BODY_C = 1e6
const BODY_FRICTION = 0.5
const MAX_DEPTH = 0.6
const WRECK_SINK = 3.2 // m/s straight into the ground: wrecked, even on the gear...
const GEAR_SINK = 5.5 // ...though the gear takes this much (about 1100 ft/min)

const STEP = 1 / 240

// Where the runway starts, for spawning and resetting
export const SPAWN = { x: -230, z: 0 }

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const lerpTable = (table, deg) => {
  for (let i = 1; i < FLAP_DETENTS.length; i++) {
    if (deg <= FLAP_DETENTS[i]) {
      const t = (deg - FLAP_DETENTS[i - 1]) / (FLAP_DETENTS[i] - FLAP_DETENTS[i - 1])
      return table[i - 1] + (table[i] - table[i - 1]) * t
    }
  }
  return table[table.length - 1]
}
// Toward `target` at `rate` per second
const approach = (v, target, rate, dt) => v + clamp(target - v, -rate * dt, rate * dt)

export const fly = {
  p: new THREE.Vector3(), // the centre of gravity, world
  v: new THREE.Vector3(), // its velocity
  q: new THREE.Quaternion(), // model → world
  w: new THREE.Vector3(), // rotation rates, model axes (rad/s)
  n1: { L: IDLE, C: IDLE, R: IDLE },
  // The pilot. Stick and pedals -1 → 1: pitch + is nose up (pull), roll + is right, yaw + is nose right
  input: { pitch: 0, roll: 0, yaw: 0, brakes: false, boost: false },
  lever: 0, // 0 idle → 1 full
  flapDetent: 0,
  flaps: 0, // degrees, moving toward the detent
  gearDown: true,
  gear: 0, // 0 down and locked → 1 up
  boost: 0, // 0 → 1, the rocket's thrust right now
  failed: { L: false, C: false, R: false }, // engines that have been shot out
  rollAssist: 0, // 1 → 0, extra roll power just after taking over at a knife edge
  space: 0, // 0 → 1, how far into space it is
  // Flight control computers
  trim: 0,
  controls: { elevator: 0, aileron: 0, rudder: 0 }, // what the surfaces are actually doing
  // Read-outs, for the displays and the rest of the scene
  alpha: 0,
  beta: 0,
  rho: RHO0,
  mach: 0,
  stallAt: 0.2,
  ias: 0, // m/s
  stall: 0, // 0 → 1, how far past the stall
  onGround: false,
  wheelsDown: 0, // how many wheels are on the ground
  scrape: 0, // 0 → 1, something other than the tyres sliding along the ground
  crashed: false,
  crashedAt: 0,
  impact: 0, // m/s, how fast it was going when it wrecked...
  impactSink: 0, // ...how fast into the ground...
  impactV: new THREE.Vector3(), // ...and its motion then
  impactW: new THREE.Vector3(),
  time: 0,
  acc: 0,
}

const tmp = {
  qInv: new THREE.Quaternion(),
  vb: new THREE.Vector3(),
  F: new THREE.Vector3(), // world force
  T: new THREE.Vector3(), // body torque
  f: new THREE.Vector3(),
  r: new THREE.Vector3(),
  pt: new THREE.Vector3(),
  vpt: new THREE.Vector3(),
  a: new THREE.Vector3(),
  b: new THREE.Vector3(),
  fwd: new THREE.Vector3(),
  side: new THREE.Vector3(),
  Iw: new THREE.Vector3(),
  dq: new THREE.Quaternion(),
  axis: new THREE.Vector3(),
}
const X = new THREE.Vector3(1, 0, 0)
const Z = new THREE.Vector3(0, 0, 1)

// Model origin (ground under the main gear) in world space
export function modelOrigin(out) {
  return out.copy(CG).negate().applyQuaternion(fly.q).add(fly.p)
}

// Put the plane somewhere: model origin `origin`, attitude `q`, velocity `v`
export function place(origin, q, v = new THREE.Vector3(), n1 = IDLE) {
  fly.q.copy(q)
  fly.p.copy(CG).applyQuaternion(q).add(origin)
  fly.v.copy(v)
  fly.w.set(0, 0, 0)
  fly.n1.L = fly.n1.C = fly.n1.R = n1
  fly.trim = 0
  fly.crashed = false
  fly.impact = 0
  fly.scrape = 0
  fly.stall = 0
  fly.acc = 0
  fly.boost = 0
  fly.rollAssist = 0
  fly.failed.L = fly.failed.C = fly.failed.R = false
  fly.engineFireAt = undefined // set when it's taken over with an engine already burning
}

// Lined up on the runway, engines at idle, brakes off
export function spawnOnRunway() {
  place(new THREE.Vector3(SPAWN.x, 0, SPAWN.z), new THREE.Quaternion())
  fly.lever = 0
  fly.flapDetent = 1
  fly.flaps = FLAP_DETENTS[1]
  fly.gearDown = true
  fly.gear = 0
}

// The world's ground under a point, for the physics and the displays
export const groundAt = (x, z) => terrainHeight(x, z)

// Advance by a frame's dt, in fixed steps
export function stepFlight(dt) {
  fly.acc += Math.min(dt, 0.1)
  while (fly.acc >= STEP) {
    step(STEP)
    fly.acc -= STEP
  }
}

function step(dt) {
  const { qInv, vb, F, T, f, r, pt, vpt, a, fwd, side, Iw } = tmp
  fly.time += dt
  qInv.copy(fly.q).invert()
  const alt = fly.p.y
  const space = spaceAt(alt)
  fly.space = space
  F.set(0, -G * MASS * (1 - (1 - SPACE_G) * smoothstep(0, 1, space)), 0)
  T.set(0, 0, 0)
  fly.rollAssist = Math.max(0, fly.rollAssist - dt / ROLL_ASSIST_TIME)

  // Systems: flaps and gear move, engines spool toward the lever (or run down, wrecked)
  fly.flaps = approach(fly.flaps, FLAP_DETENTS[fly.flapDetent], FLAP_RATE, dt)
  fly.gear = approach(fly.gear, fly.gearDown ? 0 : 1, 1 / GEAR_TIME, dt)
  const n1Target = fly.crashed ? 0 : IDLE + (1 - IDLE) * fly.lever
  for (const id of ['L', 'C', 'R']) {
    const dead = fly.crashed || fly.failed[id]
    const rate = dead ? WINDMILL : SPOOL * (fly.n1[id] < 0.45 ? 0.6 : 1) // slow to wind up from idle, like a real fan
    fly.n1[id] += ((dead ? 0 : n1Target) - fly.n1[id]) * (1 - Math.exp(-dt * rate))
  }
  const boostOn = fly.input.boost && !fly.crashed
  fly.boost = approach(fly.boost, boostOn ? 1 : 0, boostOn ? BOOST_UP : BOOST_DOWN, dt)

  // The air, in model axes: thinner with height, and gone in space
  const rho = RHO0 * Math.exp(-Math.max(0, alt) / 8500) * (1 - space)
  fly.rho = rho
  vb.copy(fly.v).applyQuaternion(qInv)
  const V = vb.length()
  const u = vb.x
  const vSide = vb.z // standard axes: v to the right...
  const wDown = -vb.y // ...and w down
  const qbar = 0.5 * rho * V * V
  fly.ias = V * Math.sqrt(rho / RHO0)
  const mach = V / (340 - 0.004 * Math.max(0, alt))
  fly.mach = mach

  // The controls, with the flight computers' help when you let go of them
  const pRate = fly.w.x
  const qRate = fly.w.z
  const rRate = -fly.w.y
  const { pitch, roll, yaw } = fly.input
  const live = fly.crashed ? 0 : 1
  // Pitch: let go and the auto trim nulls the pitch rate, holding the attitude
  const airborne = fly.wheelsDown === 0
  // (within limits: past 25° nose up or 15° nose down it eases the nose back)
  const att = attitude()
  // (boosting, it'll hold a steep climb, like the cutscene's ~57° pull-up into space)
  const pitchUp = fly.boost > 0.1 ? BOOST_PITCH_UP : PITCH_UP
  const over = att.pitch > pitchUp ? att.pitch - pitchUp : att.pitch < -PITCH_DOWN ? att.pitch + PITCH_DOWN : 0
  if (Math.abs(pitch) < 0.05 && airborne && !fly.crashed) fly.trim = clamp(fly.trim + (-0.25 * over - qRate) * 1.6 * dt, -0.7, 0.7)
  else if (!airborne) fly.trim = approach(fly.trim, 0, 0.3, dt)
  // (Just taken over at a knife edge, with the stick let go: it eases the nose up to about 8° as it rolls out)
  const rescue = fly.rollAssist > 0 && Math.abs(pitch) < 0.05 && airborne ? fly.rollAssist * clamp((RESCUE_PITCH - att.pitch) * 3, 0, 0.8) : 0
  const elevator = clamp(pitch + fly.trim + rescue - (airborne ? 0.6 * qRate : 0), -1, 1) * live
  // Roll: let go and it holds the bank, up to 30°; past that it rolls back to 30°
  const bank = att.roll
  let aileron = roll
  if (Math.abs(roll) < 0.05 && airborne) {
    const over = Math.abs(bank) > LSAS_BANK ? bank - Math.sign(bank) * LSAS_BANK : 0
    aileron = clamp(-1.4 * pRate - 0.8 * over, -0.5, 0.5)
    // Just taken over at a knife edge: it rolls the wings level, hard, and fast
    if (fly.rollAssist > 0) aileron = clamp(-0.6 * pRate - 2.5 * bank, -1, 1)
  }
  aileron *= live
  // Yaw damper
  const rudder = clamp(yaw - (airborne ? 1.5 * rRate : 0), -1, 1) * live
  fly.controls.elevator = elevator
  fly.controls.aileron = aileron
  fly.controls.rudder = rudder

  if (V > 0.5) {
    const alpha = Math.atan2(wDown, u)
    const beta = Math.asin(clamp(vSide / V, -1, 1))
    fly.alpha = alpha
    fly.beta = beta
    const Vn = Math.max(V, 20) // non-dimensional rates blow up at a standstill
    const ph = (pRate * SPAN) / (2 * Vn)
    const qh = (qRate * CHORD) / (2 * Vn)
    const rh = (rRate * SPAN) / (2 * Vn)

    // Lift, with a stall: past the stalling angle it falls away to a flat plate's
    const flapCL = lerpTable(FLAP_CL, fly.flaps)
    const stallAt = (CL_MAX - CL0) / CL_ALPHA + lerpTable(FLAP_STALL, fly.flaps)
    const stallNeg = -0.2
    const linear = CL0 + flapCL + CL_ALPHA * alpha
    const plate = 1.15 * Math.sin(2 * alpha)
    let CL
    let past = 0
    if (alpha > stallAt) {
      past = smoothstep(stallAt, stallAt + 0.1, alpha)
      CL = (1 - past) * (CL0 + flapCL + CL_ALPHA * stallAt) + past * plate * 0.85
    } else if (alpha < stallNeg) {
      past = smoothstep(-stallNeg, -stallNeg + 0.1, -alpha)
      CL = (1 - past) * (CL0 + flapCL + CL_ALPHA * stallNeg) + past * plate * 0.85
    } else CL = linear
    fly.stall = past
    fly.stallAt = stallAt
    const gearOut = 1 - fly.gear
    const CD = CD0 + INDUCED * CL * CL + lerpTable(FLAP_CD, fly.flaps) + GEAR_CD * (fly.gear < 1 ? 1 : 0) * (0.4 + 0.6 * gearOut) + past * 1.6 * Math.sin(alpha) ** 2 + 2 * Math.min(Math.max(0, mach - 0.8), 0.4) ** 2 // and drag rise near the speed of sound (capped, so coming back from space doesn't stop it dead)
    const CY = CY_BETA * beta + CY_RUDDER * rudder
    // Moments, standard axes: roll (right wing down), pitch (nose up), yaw (nose right)
    const wingDrop = past * 0.03 * Math.sin(fly.time * 0.9) // a stalled wing drops, one way or the other
    const Cl = CL_BETA * beta + CL_P * ph + CL_R * rh + CL_AILERON * (1 + ROLL_ASSIST * fly.rollAssist) * aileron + wingDrop
    const Cm = CM0 + CM_ALPHA * alpha + CM_Q * qh + CM_ELEVATOR * elevator + lerpTable(FLAP_CM, fly.flaps) - STALL_BREAK * past * Math.sign(alpha) // the stall's pitch break: the nose drops
    const Cn = CN_BETA * beta + CN_P * ph + CN_R * rh + CN_AILERON * aileron + CN_RUDDER * rudder

    // Forces in model axes: drag against the airflow, lift square to it in the plane of symmetry
    a.copy(vb).divideScalar(V) // the airflow's direction
    f.copy(a).multiplyScalar(-qbar * S * CD)
    tmp.b.crossVectors(Z, a).normalize().multiplyScalar(qbar * S * CL)
    f.add(tmp.b)
    f.z += qbar * S * CY
    F.add(f.applyQuaternion(fly.q))
    T.x += qbar * S * SPAN * Cl
    T.y -= qbar * S * SPAN * Cn
    T.z += qbar * S * CHORD * Cm
  }

  // Thrust: less in thin air, a little less as it speeds up
  const lapse = Math.pow(rho / RHO0, 0.75) * (1 - 0.3 * Math.min(mach, 0.9))
  for (const id of ['L', 'C', 'R']) {
    const n = (fly.n1[id] - IDLE) / (1 - IDLE)
    const thrust = THRUST * lapse * (n > 0 ? 0.03 + 0.97 * Math.pow(n, 1.3) : Math.max(0, fly.n1[id] / IDLE) * 0.03)
    f.set(thrust, 0, 0)
    r.copy(ENGINES[id]).sub(CG)
    T.add(tmp.b.crossVectors(r, f))
    F.add(f.applyQuaternion(fly.q))
  }

  // The boost: a rocket along the nose, through the centre of gravity
  const rocket = ROCKET * fly.boost * (1 - smoothstep(BOOST_TOP, BOOST_LIMIT, alt))
  if (rocket > 0) F.add(f.set(rocket, 0, 0).applyQuaternion(fly.q))

  // The space thrusters: where the air's too thin for the controls to bite,
  // they turn the stick into a rotation rate (and hold still when let go)
  const rcs = (1 - clamp(qbar / RCS_QBAR, 0, 1)) * live * (airborne ? 1 : 0)
  if (rcs > 0) {
    const want = [roll * RCS_RATE.roll, -yaw * RCS_RATE.yaw, pitch * RCS_RATE.pitch]
    ;['x', 'y', 'z'].forEach((k, i) => {
      T[k] += INERTIA[k] * clamp((want[i] - fly.w[k]) * 2, -RCS_ACCEL, RCS_ACCEL) * rcs
    })
  }

  // The ground
  let wheels = 0
  let scrape = 0
  const gearLocked = fly.gear < 0.02
  const contact = (at) => {
    r.copy(at).sub(CG)
    pt.copy(r).applyQuaternion(fly.q).add(fly.p)
    const ground = groundAt(pt.x, pt.z)
    const depth = ground - pt.y
    if (depth <= 0) return null
    // The point's velocity: the plane's, plus its swing about the centre of gravity
    vpt.crossVectors(fly.w, r).applyQuaternion(fly.q).add(fly.v)
    return { depth, sink: -vpt.y }
  }
  const push = (force) => {
    F.add(force)
    T.add(tmp.b.crossVectors(r, tmp.a.copy(force).applyQuaternion(qInv)))
  }
  if (gearLocked) {
    for (const g of GEAR) {
      const c = contact(g.at)
      if (!c) continue
      wheels++
      if (c.sink > GEAR_SINK) wreck(c.sink)
      const n = Math.max(0, g.k * c.depth + g.c * c.sink)
      // The tyre rolls along its own heading and grips sideways
      const steer = g.steer ? -rudderSteer(fly.input.yaw, V) * live : 0
      fwd.set(Math.cos(steer), 0, -Math.sin(steer)).applyQuaternion(fly.q)
      fwd.y = 0
      fwd.normalize()
      side.set(-fwd.z, 0, fwd.x)
      const along = vpt.dot(fwd)
      const across = vpt.dot(side)
      const mu = ROLLING + (g.brake && fly.input.brakes ? BRAKING : 0) + (fly.crashed ? 0.4 : 0)
      f.set(0, n, 0)
        .addScaledVector(fwd, -mu * n * Math.tanh(along / 0.3))
        .addScaledVector(side, -GRIP * n * Math.tanh(across / 0.15))
      push(f)
    }
  }
  for (const part of BODY) {
    const c = contact(part.at)
    if (!c) continue
    if (c.sink > WRECK_SINK || part.hard) wreck(c.sink)
    // Flying into a hillside: no bouncing off it. Everything into the ground stops dead
    if (c.depth > MAX_DEPTH) {
      fly.p.y += c.depth - MAX_DEPTH
      if (fly.v.y < 0) fly.v.y = 0
      fly.v.multiplyScalar(0.5)
      fly.w.multiplyScalar(0.5)
      c.depth = MAX_DEPTH
      c.sink = Math.min(c.sink, 0)
    }
    const n = Math.max(0, BODY_K * c.depth + BODY_C * c.sink)
    const slide = Math.hypot(vpt.x, vpt.z)
    scrape = Math.max(scrape, Math.min(1, slide / 25))
    f.set(-vpt.x, 0, -vpt.z)
    if (slide > 1e-3) f.multiplyScalar((BODY_FRICTION * n * Math.tanh(slide / 0.5)) / slide)
    f.y = n
    push(f)
  }
  fly.wheelsDown = wheels
  fly.onGround = wheels > 0
  fly.scrape = scrape

  // Integrate: semi-implicit Euler, translation then rotation (Euler's equations)
  fly.v.addScaledVector(F, dt / MASS)
  // (In space, a cartoon drag bleeds the speed off slowly, so you don't come home at Mach 3)
  if (space > 0) fly.v.multiplyScalar(Math.exp(-SPACE_DRAG * space * dt))
  fly.p.addScaledVector(fly.v, dt)
  Iw.set(fly.w.x * INERTIA.x, fly.w.y * INERTIA.y, fly.w.z * INERTIA.z)
  T.sub(tmp.a.crossVectors(fly.w, Iw))
  fly.w.x += (T.x / INERTIA.x) * dt
  fly.w.y += (T.y / INERTIA.y) * dt
  fly.w.z += (T.z / INERTIA.z) * dt
  const angle = fly.w.length() * dt
  if (angle > 0) {
    tmp.dq.setFromAxisAngle(tmp.axis.copy(fly.w).normalize(), angle)
    fly.q.multiply(tmp.dq).normalize()
  }
  // A wreck that's come to rest stays at rest
  if (fly.crashed && fly.v.lengthSq() < 0.05 && fly.wheelsDown + (scrape > 0 ? 1 : 0) > 0) fly.w.multiplyScalar(0.98)
}

const LSAS_BANK = (30 * Math.PI) / 180
const PITCH_UP = (25 * Math.PI) / 180
const PITCH_DOWN = (15 * Math.PI) / 180
const BOOST_PITCH_UP = (60 * Math.PI) / 180

// Nose-wheel steering from the rudder pedals: lots at taxi speed, a little at takeoff speed
const rudderSteer = (yaw, V) => yaw * (STEER_SLOW + (STEER_FAST - STEER_SLOW) * smoothstep(4, 35, V))

function wreck(sink) {
  if (fly.crashed) return
  fly.impact = fly.v.length()
  fly.impactSink = sink
  fly.impactV.copy(fly.v)
  fly.impactW.copy(fly.w).applyQuaternion(fly.q) // (world axes)
  fly.crashed = true
  fly.crashedAt = fly.time
  fly.lever = 0
}

// Attitude, for the displays and the camera: heading (0 = north = -z,
// 90 = east = +x, the runway's way), pitch and bank, in radians
const e = new THREE.Euler()
export function attitude() {
  e.setFromQuaternion(fly.q, 'YZX')
  return { yaw: e.y, pitch: e.z, roll: e.x }
}
export function bankAngle() {
  e.setFromQuaternion(fly.q, 'YZX')
  return e.x
}
export function heading() {
  tmp.fwd.copy(X).applyQuaternion(fly.q)
  return (THREE.MathUtils.radToDeg(Math.atan2(tmp.fwd.x, -tmp.fwd.z)) + 360) % 360
}
// The stall speed (indicated, m/s) for the flaps as they are
export function stallSpeed() {
  const clMax = CL_MAX + lerpTable(FLAP_CL, fly.flaps) + CL_ALPHA * lerpTable(FLAP_STALL, fly.flaps)
  return Math.sqrt((2 * MASS * G) / (RHO0 * S * clMax))
}
export const GROSS_WEIGHT = MASS
