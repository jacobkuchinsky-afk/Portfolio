// Mutable flight state, stepped once per frame by <FlightDirector>.
// Kept outside React on purpose: it changes every frame, and only the
// moments that matter (switch flips, phase changes) go through the store.

export const IDLE_N1 = 0.25
export const START_X = -175 // where the plane sits, engines off, until MY PORTFOLIO goes on
export const VR = 72 // rotation speed, m/s (~140 knots)
const TAKEOFF_ACCEL = 21 // m/s², squeezed so the roll lasts ~5.5 s instead of ~40
const START_RATE = 1.6 // how fast an engine spools from 0 to idle
const PITCH_RATE = 0.07 // rad/s, about 4°/s like a real rotation
const MAX_PITCH = 0.16 // ~9°
const GEAR_DELAY = 1 // seconds after liftoff before the gear comes up
const GEAR_TIME = 2.6 // the doors open, the legs fold, the doors close: tucked away before the cards appear

// Scene 2: a knife-edge bank to the left (right wing up, belly toward the
// camera), frozen until the visitor pushes the throttle up
export const BANK = -1.5 // ~86°
const ROLL_TIME = 4 // sim seconds from liftoff to full bank
const SLOW_TIME = 1.56 // then this much plays in slow motion (twice as long in real time) to the freeze
const BANK_TIME = ROLL_TIME + SLOW_TIME
export const SLOW_FROM = ROLL_TIME / BANK_TIME // how far along time starts slowing down
// It rolls the whole way up and reaches full bank exactly as time starts
// slowing and the cards appear, so the wing is already between them; the
// slow motion then holds it there
export const KNIFE_PITCH = 0.02 // on its side the wing isn't lifting, so the nose settles near the horizon
const KNIFE_FROM = 0.65 // ...from this far into the roll, once it's steep

// Scene 3: throttle to 100% and boost into space. Sim seconds after the boost
export const ROLL_OUT_TIME = 1.4 // snaps out of the knife edge as the power comes in...
const PULL_FROM = 0.7 // ...and once it's mostly level, pulls up...
const PULL_TIME = 2.6
const BOOST_PITCH = 1.0 // ...to ~57°: steep, but the plane still reads side-on
const BOOST_ACCEL = 42 // m/s² at full boost thrust
export const SPACE_FROM = 2.2 // the sky starts turning to space...
export const SPACE_TIME = 7 // ...and is space this long after
const BOOST_SPOOL = 1.4 // engine response (1/s) under power
// Engine failure, then zero g
const WINDMILL_RATE = 0.4 // the fans run down slowly once the engines die
const STOP_RATE = 3.5 // 1/s: the climb dies in about a second (cinematic, not physics)
const FLOAT_UP = 1.4 // m/s, the drift it's left with
const SPIN_PITCH = 0.07 // rad/s of slow tumble, nose over...
const SPIN_ROLL = -0.045 // ...and a lazy roll
const SPIN_IN = 2.5 // seconds for the tumble to build up
// The engines' last coughs: seconds after they quit, and how hard
export const COUGHS = [
  [0, 1],
  [0.42, 0.7],
  [0.95, 0.45],
]

// Scene 3's end: the enemy shoots the near wing engine and sets it on fire.
// Then it's Wile E. Coyote when the branch goes: the hit knocks it up a
// little and there it hangs, dead still, with nothing holding it up. A
// beat... and it's gone, straight down, leaving a puff of smoke in its shape. The camera dives after it, and from a camera on the
// runway it pulls out of the dive at the last moment, plops onto its belly
// (the gear's still up) and skids round to a stop with its nose right up
// against the lens, so the frame is nothing but yellow paint. Scripted, not physics: the timing is the joke. Sim seconds
export const SHOT_TIME = 0.42 // the bullet's flight
// From the hit:
const RISE = 9 // metres it's knocked up...
const RISE_TIME = 0.45 // ...easing to a stop at the top, where it hangs...
export const HANG_TIME = 1.4 // ...until it drops
export const FALL_TIME = 5 // from the drop to the cut to the runway camera
export const DIVE_AT = 0.75 // the camera holds on the empty shot this long after the drop, then dives after it
const DROP_TIME = 0.06 // to full falling speed: it's out of the shot in about 0.15 s
const SMEAR_TIME = 0.1 // the smear as it drops...
const SMEAR = 0.8 // ...stretched this much longer at most...
const SMEAR_ABOVE = 25 // ...hanging from about where its nose was
// Falling, it stalls: the nose drops through level, a wing goes, and it
// plunges in a steep dive, banked over, its pitch, bank and heading drifting
// slowly a few degrees either way. No spin, no shaking
const TURN_FROM = 0.25 // seconds into the fall the nose starts to drop...
const TURN_TIME = 1.3 // ...and is pointing down into the dive this much later
const DIVE_BANK = 0.45 // ~26°, the wing that went
const DRIFT_PITCH = 0.07 // radians either way, over a few seconds
const DRIFT_BANK = 0.1
const DRIFT_YAW = 0.06
const RECOVER_TIME = 0.6 // seconds into the pull-out its wings are level again
const SPACE_LOW = 300 // the sky's the sunset again below this height...
const SPACE_HIGH = 1700 // ...and still space above this
// The pull-out, from the cut: a curve from the dive to level, just over the runway
const DIVE_ANGLE = 1 // ~57° nose down, diving
// The runway camera's locked off on a long lens, looking straight back down
// the runway, so the dive it sees starts low and shallow and far off: just
// in the top of the frame
const CUT_ANGLE = 0.32 // ~18° down at the cut
const DIVE_SPEED = 230 // m/s
const PULLOUT_TIME = 1.5
const FLARE = 0.1 // nose up it ends with, pulling out
const FLOAT_H = 7 // metres it's left hanging over the runway, level...
const FLOAT_TIME = 0.16 // ...for a beat, before it drops
const PLOP_G = 60 // m/s², cartoon gravity
const PLOP_TIME = Math.sqrt((2 * FLOAT_H) / PLOP_G)
const BOUNCE = 0.6 // metres
const BOUNCE_TIME = 0.32
const SKID_SPEED = 52 // m/s along the runway at touchdown...
const SKID_TIME = 2.7 // ...sliding to a stop over this long...
const SKID_YAW = 0.21 // ...slewing round ~12°...
const SKID_SLIDE = -2.6 // ...and this many metres sideways
const BELLY_Y = -1.02 // gear up, it rests on its engine nacelles...
const REST_PITCH = -0.035 // ...nose down a touch, the front of the belly just off the runway
const LAST_STOP = 2960 // where it stops at the latest: the runway camera needs runway in front of it
export const NOSE = [33.07, 5.2, 0] // the tip of the nose, model space, at the middle of the nose cone's height: all yellow paint (the cockpit glass starts a metre back)
// From the hit: when it touches down, and when it's stopped
export const TOUCHDOWN_AT = HANG_TIME + FALL_TIME + PULLOUT_TIME + FLOAT_TIME + PLOP_TIME
export const STOP_AT = TOUCHDOWN_AT + SKID_TIME

const smooth = (t) => t * t * (3 - 2 * t)
const clamp01 = (t) => Math.min(1, Math.max(0, t))

const makeEngine = () => ({ n1: 0, target: 0, started: false, starting: false, rate: BOOST_SPOOL })

export const sim = {}

// Dev: hot-swapping this module would hand the scene a fresh sim mid-flight
// while the store and everything else carry on. Reload the page instead
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload())

export function resetSim() {
  Object.assign(sim, {
    clock: 0,
    engines: { L: makeEngine(), C: makeEngine(), R: makeEngine() },
    x: START_X,
    y: 0,
    speed: 0,
    pitch: 0,
    vy: 0,
    gear: 0, // 0 = down, 1 = up
    airborne: false,
    airborneAt: 0,
    timeScale: 1, // 1 = normal, 0 = frozen. Set by <FlightDirector>, applied to dt
    roll: 0,
    bank: 0, // 0 → 1 from liftoff to the freeze
    climbPitch: 0, // the nose-up the climb asks for, before the bank takes some away
    vx: 0, // m/s along x once boosting (before that the plane moves at sim.speed)
    lever: 0, // the throttle's position, 0 → 1. Written by <Throttle>
    boostAt: null, // sim clock when the throttle hit 100%
    boost: 0, // 0 → 1, how hard it's boosting right now (smoke, shake, blur)
    space: 0, // 0 → 1, sky to space (linear; ease where it's used)
    flameoutAt: null, // sim clock when the engines died
    silence: 0, // 0 → 1, the engine sound dying away in space
    tumble: { pitch: 0, roll: 0 },
    z: 0, // metres toward the camera: only the skid moves it
    yaw: 0, // radians, nose toward -z: only the skid turns it
    smear: 1, // how stretched it's drawn, up and down: the cartoon drop
    smearY: 0, // the height it's stretched from
    shotAt: null, // sim clock when the enemy fired
    hitAt: null, // ...and when the shot hit the engine
    crash: null, // the fall and landing, planned when it's hit
    fire: 0, // 0 → 1, how hard the hit engine's burning
    rush: 0, // 0 → 1, how fast the camera's diving after it
    rudder: 0, // radians
    elevator: [0, 0], // left, right, radians; positive is trailing edge down. Hard up as it pulls out of the dive
    scrape: 0, // 0 → 1, how hard it's grinding along the runway
  })
}
resetSim()

export function startEngine(id) {
  const e = sim.engines[id]
  if (e.started) return
  e.started = true
  e.starting = true
}

export const isIdle = (id) => {
  const e = sim.engines[id]
  return e.started && !e.starting
}

export function setThrust(target) {
  for (const e of Object.values(sim.engines)) e.target = target
}

// 0 at idle, 1 at full takeoff thrust
export function thrust() {
  const es = Object.values(sim.engines)
  return es.reduce((sum, e) => sum + Math.max(0, (e.n1 - IDLE_N1) / (1 - IDLE_N1)), 0) / es.length
}

export function stepSim(dt, phase) {
  sim.clock += dt

  for (const e of Object.values(sim.engines)) {
    if (e.starting) {
      // Starts slow and catches: ~1 s from 0 to idle
      e.n1 = Math.min(IDLE_N1, e.n1 + dt * START_RATE * (0.06 + e.n1))
      if (e.n1 >= IDLE_N1) {
        e.starting = false
        e.target = Math.max(e.target, IDLE_N1)
      }
    } else if (e.started) {
      e.n1 += (e.target - e.n1) * (1 - Math.exp(-dt * e.rate))
    }
  }
  if (sim.hitAt !== null) return stepCrash(dt)

  const rolling = phase !== 'armed' && phase !== 'go'
  if (rolling) {
    const a = TAKEOFF_ACCEL * thrust() - 0.0006 * sim.speed * sim.speed
    sim.speed += a * dt
  }
  if (sim.boostAt !== null) return stepBoost(dt)
  sim.x += sim.speed * dt

  if (rolling && sim.speed > VR) sim.climbPitch = Math.min(MAX_PITCH, sim.climbPitch + PITCH_RATE * dt)
  sim.pitch = sim.climbPitch
  // From the moment the wheels leave the runway it eases into the bank
  if (sim.airborne) {
    sim.bank = Math.min(1, sim.bank + dt / BANK_TIME)
    const rolled = Math.min(1, sim.bank / SLOW_FROM)
    sim.roll = BANK * smooth(rolled)
    const knife = smooth(Math.min(1, Math.max(0, (rolled - KNIFE_FROM) / (1 - KNIFE_FROM))))
    sim.pitch += (KNIFE_PITCH - sim.pitch) * knife
  }
  if (!sim.airborne && sim.pitch > 0.1 && sim.speed > VR + 3) {
    sim.airborne = true
    sim.airborneAt = sim.clock
  }
  if (sim.airborne) {
    const vyTarget = sim.speed * Math.sin(sim.pitch) * 0.85
    sim.vy += (vyTarget - sim.vy) * (1 - Math.exp(-dt * 1.5))
    sim.y += sim.vy * dt
    if (sim.clock - sim.airborneAt > GEAR_DELAY) sim.gear = Math.min(1, sim.gear + dt / GEAR_TIME)
  }
}

// How fast time runs at a given point in the bank: full speed for the first
// part of the roll, then slowing to a stop exactly as the roll completes.
// (The square root makes it reach zero in finite time instead of creeping.)
export const bankTimeScale = (bank) => (bank < SLOW_FROM ? 1 : Math.sqrt((1 - bank) / (1 - SLOW_FROM)))

// Scene 3. The throttle hit 100%: full power, roll out, pull up, go
export function startBoost() {
  sim.boostAt = sim.clock
  sim.vx = sim.speed
  setThrust(1)
}

// The engines quit in space: one last cough each, then they run down
export function flameout() {
  sim.flameoutAt = sim.clock
  sim.lever = 0 // so the sound follows the fans running down
  for (const e of Object.values(sim.engines)) {
    e.target = 0
    e.rate = WINDMILL_RATE
  }
}

export const boostTime = () => sim.clock - sim.boostAt
export const sinceFlameout = () => (sim.flameoutAt === null ? 0 : sim.clock - sim.flameoutAt)

function stepBoost(dt) {
  const t = boostTime()
  sim.roll = BANK * (1 - smooth(clamp01(t / ROLL_OUT_TIME))) + sim.tumble.roll

  if (sim.flameoutAt === null) {
    sim.pitch = KNIFE_PITCH + (BOOST_PITCH - KNIFE_PITCH) * smooth(clamp01((t - PULL_FROM) / PULL_TIME))
    sim.speed += BOOST_ACCEL * thrust() * dt
    // It goes where the nose points now (the takeoff code fudges this for small angles)
    sim.vx = sim.speed * Math.cos(sim.pitch)
    sim.vy += (sim.speed * Math.sin(sim.pitch) - sim.vy) * (1 - Math.exp(-dt * 3))
    sim.space = clamp01((t - SPACE_FROM) / SPACE_TIME)
    sim.boost = smooth(clamp01(t / 0.5))
  } else {
    const f = sinceFlameout()
    // Nothing pushing any more: the climb dies, and it's left floating gently up, turning over
    const stop = Math.exp(-dt * STOP_RATE)
    sim.vx *= stop
    sim.vy = FLOAT_UP + (sim.vy - FLOAT_UP) * stop
    sim.speed = Math.hypot(sim.vx, sim.vy)
    const spin = smooth(clamp01(f / SPIN_IN))
    sim.tumble.pitch += SPIN_PITCH * spin * dt
    sim.tumble.roll += SPIN_ROLL * spin * dt
    sim.pitch = BOOST_PITCH + sim.tumble.pitch
    sim.boost *= Math.exp(-dt * 4)
    sim.silence = clamp01(f / 3.5)
  }
  sim.x += sim.vx * dt
  sim.y += sim.vy * dt
}


// The enemy fires
export function shoot() {
  sim.shotAt = sim.clock
}

export const crashTime = () => (sim.hitAt === null ? -1 : sim.clock - sim.hitAt)

// The shot hits: the engine catches fire, the tumble stops dead, and the
// whole way down is planned from here, working back from where it'll stop
export function hit() {
  sim.hitAt = sim.clock
  sim.fire = 1
  sim.boost = 0
  sim.vx = sim.vy = 0
  const stopX = Math.min(sim.x + 420, LAST_STOP)
  const v = SKID_SPEED
  // Level just over the runway, where the pull-out ends...
  const p2 = { x: stopX - (v * SKID_TIME) / 2 - v * (FLOAT_TIME + PLOP_TIME), y: BELLY_Y + FLOAT_H }
  // ...the corner of the curve, so it arrives level at the floating speed...
  const p1 = { x: p2.x - (v * PULLOUT_TIME) / 2, y: p2.y }
  // ...and where it's diving at the cut
  const reach = (DIVE_SPEED * PULLOUT_TIME) / 2
  const p0 = { x: p1.x - reach * Math.cos(CUT_ANGLE), y: p1.y + reach * Math.sin(CUT_ANGLE) }
  sim.crash = { from: { x: sim.x, y: sim.y, pitch: sim.pitch, roll: sim.roll }, p0, p1, p2, stopX }
}

// The dive at the cut to the runway: where it starts and which way it's going
export function diveLine() {
  const { p0 } = sim.crash
  return { x: p0.x, y: p0.y, dx: Math.cos(CUT_ANGLE), dy: -Math.sin(CUT_ANGLE), speed: DIVE_SPEED }
}

// Where it comes to rest, for the runway camera to be waiting there
export const restPose = () => ({ x: sim.crash.stopX, y: BELLY_Y, pitch: REST_PITCH, roll: 0, yaw: SKID_YAW, z: SKID_SLIDE })

function stepCrash(dt) {
  const t = crashTime()
  const { x, y } = sim
  sim.smear = 1
  sim.rush = 0
  sim.scrape = 0
  if (t < HANG_TIME) hang(t)
  else if (t < HANG_TIME + FALL_TIME) fall(t - HANG_TIME)
  else land(t - HANG_TIME - FALL_TIME)
  if (t >= HANG_TIME + FALL_TIME && t - dt < HANG_TIME + FALL_TIME) {
    // The cut: how far it moved this step spans the fall and the dive, so take the dive's own speed
    const { dx, dy, speed } = diveLine()
    sim.vx = dx * speed
    sim.vy = dy * speed
  } else if (dt > 0) {
    sim.vx = (sim.x - x) / dt
    sim.vy = (sim.y - y) / dt
  }
  sim.speed = Math.hypot(sim.vx, sim.vy)
}

const easeOut = (t) => 1 - (1 - t) ** 3

// Where it hangs once it's been knocked up: for the puff it leaves behind
export const hangPose = () => {
  const { from } = sim.crash
  return { x: from.x, y: from.y + RISE, pitch: from.pitch, roll: from.roll }
}

function hang(t) {
  const { from } = sim.crash
  // Knocked up by the hit, and a little knocked about, coming to rest in mid-air
  sim.x = from.x
  sim.y = from.y + RISE * easeOut(clamp01(t / RISE_TIME))
  const knock = Math.exp(-t * 6) * Math.sin(t * 22)
  sim.pitch = from.pitch + 0.05 * knock
  sim.roll = from.roll - 0.06 * knock
}

// Its attitude drifting in the dive, t seconds into the fall: slow, small swings
const divePitch = (t) => DRIFT_PITCH * Math.sin(t * 1.3 + 1)
const diveBank = (t) => -DIVE_BANK + DRIFT_BANK * Math.sin(t * 1.1)
const diveYaw = (t) => DRIFT_YAW * Math.sin(t * 0.8 + 0.5)

// Falling: where it drops from, and how fast, so it's exactly where the dive is at the cut
function fallLine() {
  const { from, p0 } = sim.crash
  const top = from.y + RISE
  return { from, p0, top, v: (top - p0.y) / (FALL_TIME - DROP_TIME / 2) }
}
const driftX = ({ from, p0 }, t) => from.x + (p0.x - from.x) * smooth(clamp01(t / FALL_TIME))

// Where across (x) it'll be when it's fallen to height y: for placing the clouds it falls through
export function fallX(y) {
  const line = fallLine()
  return driftX(line, (line.top - y) / line.v + DROP_TIME / 2)
}

function fall(t) {
  const line = fallLine()
  const { from, top, v } = line
  // Straight down, at full speed almost at once
  sim.y = top - (t < DROP_TIME ? (v * t * t) / (2 * DROP_TIME) : v * (t - DROP_TIME / 2))
  sim.x = driftX(line, t)
  // The nose drops through level, a wing goes, and down it goes
  const turn = smooth(clamp01((t - TURN_FROM) / TURN_TIME))
  sim.pitch = from.pitch + (-DIVE_ANGLE - from.pitch) * turn
  sim.pitch += turn * divePitch(t)
  sim.roll = from.roll * (1 - turn) + turn * diveBank(t)
  sim.yaw = turn * diveYaw(t)
  sim.smear = 1 + SMEAR * Math.sin(Math.PI * clamp01(t / SMEAR_TIME))
  sim.smearY = top + SMEAR_ABOVE
  sim.space = clamp01((sim.y - SPACE_LOW) / (SPACE_HIGH - SPACE_LOW))
  sim.rush = smooth(clamp01((t - DIVE_AT) / 0.8))
}

function land(t) {
  const { p0, p1, p2 } = sim.crash
  sim.space = 0
  // Pulling out, the wings come level and it straightens up, and the
  // elevators go hard up
  const diving = 1 - smooth(clamp01(t / RECOVER_TIME))
  sim.yaw = diveYaw(FALL_TIME + t) * diving
  sim.roll = diveBank(FALL_TIME + t) * diving
  const pull = smooth(clamp01(t / 0.3)) * (1 - smooth(clamp01((t - 1.1) / 0.6)))
  sim.elevator[0] = sim.elevator[1] = -0.45 * pull
  if (t < PULLOUT_TIME) {
    // Pulling out of the dive along a curve that ends level
    const s = t / PULLOUT_TIME
    const a = (1 - s) * (1 - s)
    const b = 2 * (1 - s) * s
    sim.x = a * p0.x + b * p1.x + s * s * p2.x
    sim.y = a * p0.y + b * p1.y + s * s * p2.y
    const tx = (1 - s) * (p1.x - p0.x) + s * (p2.x - p1.x)
    const ty = (1 - s) * (p1.y - p0.y) + s * (p2.y - p1.y)
    sim.pitch = Math.atan2(ty, tx) + FLARE * smooth(s)
    return
  }
  t -= PULLOUT_TIME
  const v = SKID_SPEED
  if (t < FLOAT_TIME + PLOP_TIME) {
    // Level, hanging there a beat... then it plops
    const drop = Math.max(0, t - FLOAT_TIME)
    sim.x = p2.x + v * t
    sim.y = p2.y - 0.5 * PLOP_G * drop * drop
    sim.pitch = FLARE + (REST_PITCH - FLARE) * smooth(drop / PLOP_TIME)
    return
  }
  t -= FLOAT_TIME + PLOP_TIME
  // On its belly: one little bounce, then it slides, slewing round, to a stop
  const u = Math.min(1, t / SKID_TIME)
  sim.x = p2.x + v * (FLOAT_TIME + PLOP_TIME) + v * SKID_TIME * (u - (u * u) / 2)
  sim.yaw = SKID_YAW * smooth(u)
  sim.z = SKID_SLIDE * smooth(u)
  const bounce = t < BOUNCE_TIME ? Math.sin((Math.PI * t) / BOUNCE_TIME) : 0
  sim.y = BELLY_Y + BOUNCE * bounce
  // (No rocking forward as it stops: the nose is right against the lens by then)
  sim.pitch = REST_PITCH
  sim.roll = 0.015 * Math.sin(t * 9) * (1 - u)
  sim.scrape = bounce > 0.2 ? 0 : 1 - u
  // The fire dies down to a wisp of smoke
  sim.fire = 0.12 + 0.88 * (1 - u) * (1 - u)
}
