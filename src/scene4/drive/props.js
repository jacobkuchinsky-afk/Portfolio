import { Chain, Polygon, RevoluteJoint, Vec2 } from 'planck'
import { SEESAW, SEESAW_X, LOOP, loopPieces } from './course.js'

// The course's working pieces: the seesaw and the floating loop. Each makes
// its Box2D bodies, runs a step of its own each physics step, and draws itself.

const INK = '#2a2416'
const CREAM = '#ebe6d8'

const v = (x, y) => new Vec2(x, y)

// A plank on a pivot. Its ends taper to nearly nothing, so the wheels roll
// straight on. Nothing of his can hold it up: his body passes through it, and
// his wheels only touch its top (one way: from underneath they pass through).
// So whenever his wheels aren't on it, it tips down toward whichever side he's
// on, all the way to the ground: the end facing him is always a ramp up,
// never a wall in his way
const BIAS = 5 // N·m
export const PLANK = 0x0008 // its collision category (his body doesn't collide with it)
export const LOOP_SURFACE = 0x0010 // the floating loop's, likewise: only his wheels ride on it
const SLAM = 1.6 // rad/s: hitting the ground faster than this is a thump

export function createSeesaw(world) {
  const { pivot, half, thick, tip, limit } = SEESAW
  const x = SEESAW_X
  // The pivot's stand, a hair under the plank
  const stand = world.createBody({ position: v(x, 0) })
  stand.createFixture({ shape: Polygon([v(-0.5, 0), v(0.5, 0), v(0.07, pivot - 0.02), v(-0.07, pivot - 0.02)]), friction: 0.8 })
  // The plank, its origin at the pivot: flat on top, tapering underneath
  // toward each end. Made level (the joint measures its limits from the angle
  // it's made at), then tipped down toward the start, where he comes from
  const plank = world.createBody({ type: 'dynamic', position: v(x, pivot), angle: 0, angularDamping: 1.4 })
  const bottom = thick * 0.8 // how far up the ends the underside tapers
  const board = plank.createFixture({
    shape: Polygon([v(-half + tip, 0), v(half - tip, 0), v(half, bottom), v(half, thick), v(-half, thick), v(-half, bottom)]),
    density: 0.8,
    friction: 1,
    filterCategoryBits: PLANK,
  })
  // The limits only stop it once an end is already on the ground (~17.6°)
  world.createJoint(new RevoluteJoint({ enableLimit: true, referenceAngle: 0, lowerAngle: -limit - 0.08, upperAngle: limit + 0.08 }, stand, plank, v(x, pivot)))
  plank.setTransform(v(x, pivot), -limit)

  // One way: a wheel whose middle is below the plank's top passes through it
  world.on('pre-solve', (contact) => {
    const a = contact.getFixtureA()
    const b = contact.getFixtureB()
    const other = a === board ? b : b === board ? a : null
    if (!other || other.getShape().getType() !== 'circle') return
    const local = plank.getLocalPoint(other.getBody().getPosition())
    if (local.y < thick) contact.setEnabled(false)
  })

  let spin = 0
  let down = 0 // which end was on the ground: -1 left, 1 right, 0 neither

  return {
    plank,
    step(babo) {
      // His wheels off it: tip it toward him
      if (babo) {
        const on = babo.wheels.some(({ wheel }) => {
          for (let c = wheel.getContactList(); c; c = c.next) if (c.other === plank && c.contact.isTouching() && c.contact.isEnabled()) return true
          return false
        })
        if (!on) plank.applyTorque(babo.body.getPosition().x > x ? -BIAS : BIAS, true)
      }
      // An end landing on the ground hard: a thump
      const angle = plank.getAngle()
      const end = angle > limit - 0.04 ? -1 : angle < -limit + 0.04 ? 1 : 0
      const events = []
      if (end && end !== down && Math.abs(spin) > SLAM) events.push({ x: x + end * half * Math.cos(angle), y: 0, power: Math.abs(spin) })
      down = end
      spin = plank.getAngularVelocity()
      return events
    },
    draw(ctx, toScreen, k, alpha) {
      if (!alpha) return
      ctx.save()
      ctx.globalAlpha = alpha
      ctx.fillStyle = INK
      // The stand
      ctx.beginPath()
      for (const [px, py] of [[-0.5, 0], [0.5, 0], [0.07, pivot - 0.02], [-0.07, pivot - 0.02]]) {
        const [sx, sy] = toScreen(x + px, py)
        ctx.lineTo(sx, sy)
      }
      ctx.closePath()
      ctx.fill()
      // The plank
      const [cx, cy] = toScreen(x, pivot)
      ctx.translate(cx, cy)
      ctx.rotate(-plank.getAngle())
      ctx.scale(k, -k)
      ctx.beginPath()
      for (const [px, py] of [[-half + tip, 0], [half - tip, 0], [half, bottom], [half, thick], [-half, thick], [-half, bottom]]) ctx.lineTo(px, py)
      ctx.closePath()
      ctx.fill()
      // The bolt it turns on
      ctx.fillStyle = CREAM
      ctx.beginPath()
      ctx.arc(0, thick * 0.45, thick * 0.22, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    },
  }
}

// ---------- Floating half loop ----------

// The half ramp, and the half loop floating where he tops out flying off it
// (course.js lays them out). Only his wheels ride on any of it.
//
// The half ramp is one way: solid from the front, so he rides up it, but he
// passes through it from behind, coming back. Held, his key boosts him up it
// (the only place anything makes him faster than he drives): he flies off
// its lip high, and tops out going level, into the loop's bottom.
//
// The loop is solid only once he's up the half ramp (anywhere else he drives
// under it), and its way up only till he's over the top. Held, his key takes
// him round: from its bottom he rides it like a rail, at the speed he flew in
// with (no faster), square to it, up its far side, upside down over the top,
// down its near side, and off its end straight down, back to the ground. Let
// go anywhere and it's just physics from there, with the speed he had: he
// falls out (the engine turns him upright in the air and lands him gently)
const ARM = 0.6 // m: up the half ramp this far (his middle), heading left, it's ready for him
const DISARM = 0.3 // m: back down on the ground, it lets him go
const BOOST = { speed: 8, gain: 8, max: 18 } // m/s up the half ramp; 1/s toward it; m/s² at most, beyond holding off gravity
const RAIL = { min: 3.5, max: 6.5, settle: 0.05 } // m/s round the loop, at least and at most; s he takes to settle onto it

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

// Where a polyline (x decreasing, as he rides it) is at x, or null off its ends
function surfaceY(points, x) {
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1]
    const [x1, y1] = points[i]
    if (x <= x0 && x >= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1)
  }
  return null
}

export function createLoop(world) {
  const L = loopPieces()
  const [cx, cy] = L.centre
  const chain = (body, points, prev, next) => {
    const shape = Chain(points.map(([x, y]) => v(x, y)), false)
    if (prev) shape.setPrevVertex(v(prev[0], prev[1]))
    if (next) shape.setNextVertex(v(next[0], next[1]))
    return body.createFixture({ shape, friction: 1, filterCategoryBits: LOOP_SURFACE })
  }
  // The half ramp, its face only (its back is just drawn)
  const ramp = chain(world.createBody(), L.ramp, [L.ramp[0][0] + 1, 0], null)
  // The loop, each piece joined smoothly to the next (no bump where they meet)
  const body = world.createBody()
  const pieces = {
    up: chain(body, L.up, [L.up[0][0] + 0.5, L.up[0][1]], L.over[1]),
    over: chain(body, L.over, L.up.at(-2), L.down[1]),
    down: chain(body, L.down, L.over.at(-2), null),
  }
  const state = { armed: false, past: false, rail: null }
  const solid = (f) => {
    if (f === ramp) return true
    if (!state.armed || state.rail) return false
    if (f === pieces.up) return !state.past
    return true
  }
  // The half ramp, one way: a wheel riding its face is always a whole wheel's
  // radius above it; one any closer (coming through it from behind, under
  // its face) or past its lip passes through it
  const ours = (contact) => {
    const a = contact.getFixtureA()
    const b = contact.getFixtureB()
    const f = a.getFilterCategoryBits() === LOOP_SURFACE ? a : b.getFilterCategoryBits() === LOOP_SURFACE ? b : null
    return f && (f === ramp || f.getBody() === body) ? [f, f === a ? b : a] : null
  }
  const behind = (wheel) => {
    const p = wheel.getBody().getPosition()
    const y = surfaceY(L.ramp, p.x)
    return y === null ? p.x < L.lipX : p.y - y < 0.7 * wheel.getShape().getRadius()
  }
  world.on('pre-solve', (contact) => {
    const [f, other] = ours(contact) ?? []
    if (f && (!solid(f) || (f === ramp && behind(other)))) contact.setEnabled(false)
  })

  // Whether his wheels are on something
  const on = (babo, which) =>
    babo.wheels.some(({ wheel }) => {
      for (let c = wheel.getContactList(); c; c = c.next) {
        if (!c.contact.isTouching() || !c.contact.isEnabled()) continue
        const f = c.contact.getFixtureA().getBody() === wheel ? c.contact.getFixtureB() : c.contact.getFixtureA()
        if (which(f)) return true
      }
      return false
    })
  const riding = (babo) => on(babo, (f) => f.getBody() === body)

  // The rail round the loop: where his middle goes (round the loop's
  // centre at `rho`, where his wheels are on the loop), and how he's turned
  // (square to it). `phi` is his angle round the centre, clockwise from the
  // bottom (-π/2); round to its near side (-2π), then straight down its end
  const settle = (dt) => 1 - Math.exp(-dt / RAIL.settle)
  const END = -2 * Math.PI
  function startRail(babo, speed) {
    const p = babo.body.getPosition()
    // His wheels where they are on him now (their springs as they are)
    const wheels = babo.wheels.map(({ wheel }) => ({ wheel, at: babo.body.getLocalPoint(wheel.getPosition()), r: wheel.getFixtureList().getShape().getRadius() }))
    // How far out his middle is with his wheels on the loop
    const rho = wheels.reduce((sum, w) => sum + w.at.y + Math.sqrt((LOOP.r - w.r) ** 2 - w.at.x ** 2), 0) / wheels.length
    const phi = Math.atan2(p.y - cy, p.x - cx)
    state.rail = { phi, rho, speed: clamp(speed, RAIL.min, RAIL.max), down: 0, wheels }
  }
  function rail(babo, dt) {
    const r = state.rail
    if (r.phi > END) r.phi = Math.max(END, r.phi - (r.speed * dt) / r.rho)
    else r.down += r.speed * dt // round: down its end
    if (r.phi < -1.5 * Math.PI) state.past = true // over the top
    if (r.down >= LOOP.tail) return false // off its end
    const k = settle(dt)
    const out = v(Math.cos(r.phi), Math.sin(r.phi))
    const tangent = r.phi > END ? v(out.y, -out.x) : v(0, -1) // clockwise
    const p = babo.body.getPosition()
    const want = v(cx + out.x * r.rho, cy + out.y * r.rho - r.down)
    const angle = babo.body.getAngle()
    const turn = r.phi + Math.PI / 2 - angle
    const at = v(p.x + (want.x - p.x) * k, p.y + (want.y - p.y) * k)
    babo.body.setTransform(at, angle + Math.atan2(Math.sin(turn), Math.cos(turn)) * k)
    const spin = r.phi > END ? -r.speed / r.rho : 0
    babo.body.setLinearVelocity(v(tangent.x * r.speed, tangent.y * r.speed))
    babo.body.setAngularVelocity(spin)
    // His wheels with him, rolling round the loop
    for (const w of r.wheels) {
      const q = babo.body.getWorldPoint(w.at)
      w.wheel.setTransform(q, w.wheel.getAngle())
      w.wheel.setLinearVelocity(v(tangent.x * r.speed - spin * (q.y - at.y), tangent.y * r.speed + spin * (q.x - at.x)))
      w.wheel.setAngularVelocity(spin + r.speed / w.r)
    }
    return true
  }

  return {
    state,
    // Whether a fixture is solid for him now (a piece of the loop that isn't
    // is as good as not there)
    solid: (f) => (f !== ramp && f.getBody() !== body) || solid(f),
    // Dev: which piece a fixture is
    name: (f) => (f === ramp ? 'ramp' : Object.keys(pieces).find((k) => pieces[k] === f)),
    // Each physics step, before the world steps. Returns whether it's
    // driving him (his own motors should roll free meanwhile)
    step(babo, throttle, dt) {
      // Round the loop, held; let go (or off its end), it's physics from here
      if (state.rail) {
        if (throttle < 0 && rail(babo, dt)) return true
        state.rail = null
        return false
      }
      const p = babo.body.getPosition()
      const vel = babo.body.getLinearVelocity()
      if (!state.armed && p.x < L.rampX && p.x > L.lipX - 0.3 && p.y > ARM && vel.x < 0) {
        state.armed = true
        state.past = false
      }
      if (state.armed && !state.past && p.y > cy && p.x > cx && p.x < cx + LOOP.r + 0.3) state.past = true
      if (state.armed && (p.y < DISARM || p.x > L.rampX + 0.5 || p.x < cx - LOOP.r - 3)) {
        state.armed = false
        state.past = false
      }
      if (throttle >= 0) return false
      const speed = vel.length()
      // Up the half ramp, held: boosted
      if (vel.x < 0 && on(babo, (f) => f === ramp)) {
        const g = world.getGravity()
        const angle = babo.body.getAngle()
        const dir = speed > 1 ? v(vel.x / speed, vel.y / speed) : v(-Math.cos(angle), -Math.sin(angle))
        const a = -(g.x * dir.x + g.y * dir.y) + clamp(BOOST.gain * (BOOST.speed - speed), -BOOST.max, BOOST.max)
        for (const b of [babo.body, ...babo.wheels.map((w) => w.wheel)]) b.applyForceToCenter(v(dir.x * a * b.getMass(), dir.y * a * b.getMass()), true)
        return true
      }
      // Into the loop's bottom, on his first way round: onto the rail
      if (state.armed && !state.past && p.x < cx + 0.3 && p.y < cy && riding(babo)) {
        startRail(babo, speed)
        return true
      }
      return false
    },
    // Up on it: meant to be sideways or upside down, not stuck
    holding(babo) {
      return !!state.rail || (state.armed && babo.body.getPosition().y > LOOP.bottom - 0.3 && riding(babo))
    },
    draw(ctx, toScreen, k, grow, alpha) {
      if (!alpha) return
      ctx.save()
      ctx.globalAlpha = alpha
      ctx.fillStyle = INK
      // It grows out from its bottom
      const at = (x, y) => toScreen(cx + (x - cx) * grow, LOOP.bottom + (y - LOOP.bottom) * grow)
      const { r, thick, tail } = LOOP
      // Its end, straight down (outside, then inside), and the arc: from its
      // near side, over the top, round to its bottom
      const points = [[cx + r + thick, cy - tail]]
      const n = 72
      for (let i = 0; i <= n; i++) {
        const a = (1.5 * Math.PI * i) / n
        points.push([cx + (r + thick) * Math.cos(a), cy + (r + thick) * Math.sin(a)])
      }
      for (let i = n; i >= 0; i--) {
        const a = (1.5 * Math.PI * i) / n
        points.push([cx + r * Math.cos(a), cy + r * Math.sin(a)])
      }
      points.push([cx + r, cy - tail])
      ctx.beginPath()
      for (const [x, y] of points) ctx.lineTo(...at(x, y))
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    },
  }
}
