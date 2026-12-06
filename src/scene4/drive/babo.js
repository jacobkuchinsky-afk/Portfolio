import { Box, Circle, Polygon, Vec2, WheelJoint } from 'planck'
import rig from './babo-rig.json'
import { PLANK, LOOP_SURFACE } from './props.js'

// Babo, the self-driving robot (a heavily modified AWS DeepRacer): the photo
// cut into a body and two wheels (scripts/cut-babo.mjs), driven by Box2D.
// He faces left, lidar and scoop at that end. The body is a few boxes
// (chassis, roof frame, lidar and scoop, ballast); each wheel hangs off it on
// a wheel joint, a long-travel spring-damper suspension with a motor, and
// spins with its own photo. Everything here is in metres (1.6 m long: Box2D
// likes bodies of 0.1–10 m), whatever the photo's resolution.

export const BABO = 0x0002 // his collision category: cones stop hitting him once knocked away
const SOLID = { filterCategoryBits: BABO }

const WHEELBASE = 0.874 // m between the axles
export const PX = WHEELBASE / (rig.wheels.right.x - rig.wheels.left.x) // metres per photo pixel
export const IMAGES = {
  body: '/images/babo/body.webp',
  left: '/images/babo/wheel-left.webp',
  right: '/images/babo/wheel-right.webp',
}

// The body's origin: between the axles, where the photo has them
const ORIGIN = {
  x: (rig.wheels.left.x + rig.wheels.right.x) / 2,
  y: (rig.wheels.left.y + rig.wheels.right.y) / 2,
}
// Photo px (y down) to metres from the origin (y up)
const m = (x, y) => new Vec2((x - ORIGIN.x) * PX, (ORIGIN.y - y) * PX)
// A box by its edges, in metres from the origin
const box = (x0, y0, x1, y1) => Box((x1 - x0) / 2, (y1 - y0) / 2, new Vec2((x0 + x1) / 2, (y0 + y1) / 2))
const shape = (points) => Polygon(points.map(([x, y]) => new Vec2(x, y)))

export const TOP = 1.05 // m: the roof's top, above the origin

// Suspension, in physical terms. Long travel and soft, like the real one:
// he settles a good way onto his springs, squats when he pulls away, bobs
// over every bump and squashes right down on a landing. Box2D's wheel joint
// wants a frequency and damping ratio of the joint's own (reduced) mass,
// which is mostly the light wheel's, so they're worked out from these once
// the bodies exist
const SAG = 0.065 // m he settles. The wheels are placed this far down, so at rest they're where the photo has them, and they hang that far in the air
const BOUNCE = 0.2 // damping ratio of the body bobbing on its springs: low, so it keeps bobbing a little
// Stiffer the more it's squashed past its ride height (the joint has no
// travel limit, so this is the bump stop): BUMP_AT further and it's
// 1 + BUMP_GAIN times as stiff
const BUMP_AT = 0.065
const BUMP_GAIN = 10

const MAX_SPEED = 27 // rad/s at the wheels: ~4.9 m/s
const DRIVE_TORQUE = 4.5 // N·m per wheel on the ground: enough for the bowl's walls
// Off the ground a wheel gets next to nothing, like traction control: spun
// up in the air, the motors would twist him over backwards
const AIR_TORQUE = 0.25
const COAST_TORQUE = 0.35 // rolling resistance when no key is held
// Stability control, like a real RC car's: up on his back wheels past this
// (or his front ones, backing up), the motors ease off instead of flipping
// him over. And in the air, past AIR_LIMIT he's eased back toward level
const WHEELIE = 0.45 // rad
const AIR_LIMIT = 0.6 // rad
const AIR_STIFF = 25 // 1/s², times his inertia
const AIR_DAMP = 6 // 1/s, times his inertia

// A real touch: not a sensor (the springboard's trigger, his own ballast)
const solidTouch = (contact) => contact.isTouching() && !contact.getFixtureA().isSensor() && !contact.getFixtureB().isSensor()
const touching = (body) => {
  for (let c = body.getContactList(); c; c = c.next) if (solidTouch(c.contact)) return true
  return false
}

// Where a wheel touches whatever it's on (null in the air)
export function wheelContact(wheel) {
  for (let c = wheel.getContactList(); c; c = c.next) {
    if (!solidTouch(c.contact)) continue
    const m = c.contact.getWorldManifold(null)
    if (m?.pointCount) return { x: m.points[0].x, y: m.points[0].y, on: c.other }
  }
  return null
}

export function createBabo(world, x, y) {
  // Some angular damping: a tall robot on a short wheelbase, he'd otherwise
  // tumble at every bump
  const body = world.createBody({ type: 'dynamic', position: new Vec2(x, y), angularDamping: 0.9 })
  // What he can bump into: his body kept up out of the way of his wheels
  // (the photo's underside is mostly suspension), its bottom corners
  // bevelled, and slippery, so if he does touch down on a crest he slides
  // over it rather than catching. Driving, only his wheels touch the course
  const BODY = { friction: 0.05, ...SOLID, filterMaskBits: 0xffff & ~PLANK & ~LOOP_SURFACE }
  body.createFixture({ shape: shape([[-0.56, 0.62], [-0.56, 0.3], [-0.4, 0.13], [0.36, 0.13], [0.51, 0.3], [0.51, 0.62]]), density: 2, ...BODY }) // chassis and deck
  body.createFixture({ shape: box(-0.37, 0.62, 0.48, 1.05), density: 0.3, ...BODY }) // roof frame
  body.createFixture({ shape: shape([[-0.83, 0.83], [-0.83, 0.45], [-0.68, 0.3], [-0.37, 0.3], [-0.37, 0.83]]), density: 0.8, ...BODY }) // lidar and scoop
  // Ballast between the axles (the battery and motor, really): most of his
  // weight sits low, so he stays on his wheels. Weight only: it touches nothing
  body.createFixture({ shape: box(-0.25, 0.02, 0.25, 0.2), density: 14, isSensor: true, ...SOLID })

  const M = body.getMass()
  const g = Math.abs(world.getGravity().y)
  const k0 = (M * g) / 2 / SAG // N/m per wheel
  const c = BOUNCE * 2 * Math.sqrt((k0 * M) / 2) // N·s/m per wheel

  const wheels = ['left', 'right'].map((side) => {
    const w = rig.wheels[side]
    const at = new Vec2(x, y).add(m(w.x, w.y)).add(new Vec2(0, -SAG))
    const wheel = world.createBody({ type: 'dynamic', position: at, angularDamping: 0.05 })
    wheel.createFixture({ shape: Circle(w.r * PX), density: 1.2, friction: 1.15, restitution: 0, ...SOLID })
    const mass = (M * wheel.getMass()) / (M + wheel.getMass()) // what the joint's spring sees
    const spring = (k) => ({
      hz: Math.sqrt(k / mass) / (2 * Math.PI),
      ratio: c / (2 * Math.sqrt(k * mass)),
    })
    const rest = spring(k0)
    const joint = world.createJoint(
      new WheelJoint(
        { enableMotor: true, motorSpeed: 0, maxMotorTorque: COAST_TORQUE, frequencyHz: rest.hz, dampingRatio: rest.ratio },
        body,
        wheel,
        at,
        new Vec2(0, 1),
      ),
    )
    return { side, wheel, joint, spring }
  })

  // Nose up is positive, -π to π
  const pitch = () => Math.atan2(Math.sin(body.getAngle()), Math.cos(body.getAngle()))

  return {
    body,
    wheels,
    // m/s: how fast his motors drive him on the flat
    topSpeed: MAX_SPEED * wheels[0].wheel.getFixtureList().getShape().getRadius(),
    // -1 back, 0 coast, 1 forward
    // `held`: the loop has him, where he's meant to be sideways or upside
    // down, so his stability control stays out of it. `powered`: the loop is
    // driving him round, so his motors roll free
    drive(throttle, held = false, powered = false) {
      const a = pitch()
      // The leading wheel lifting: the right one going right (nose up is +),
      // the left one going left
      const [left, right] = wheels
      const wheelie = !held && ((throttle > 0 && a > WHEELIE && !touching(right.wheel)) || (throttle < 0 && a < -WHEELIE && !touching(left.wheel)))
      for (const { joint, wheel } of wheels) {
        joint.setMotorSpeed(-throttle * MAX_SPEED) // clockwise rolls it right
        joint.setMaxMotorTorque(powered ? 0 : !throttle ? COAST_TORQUE : touching(wheel) && !wheelie ? DRIVE_TORQUE : AIR_TORQUE)
      }
      // All four off the ground: ease him back if he's pitched right over
      if (!held && !wheels.some(({ wheel }) => touching(wheel)) && Math.abs(a) > AIR_LIMIT) {
        const I = body.getInertia()
        const over = a - Math.sign(a) * AIR_LIMIT
        body.applyTorque(-I * (AIR_STIFF * over + AIR_DAMP * body.getAngularVelocity()), true)
      }
    },
    // Each step: stiffen the springs as they squash (same damping force)
    step() {
      for (const { joint, spring } of wheels) {
        const squash = Math.max(0, joint.getJointTranslation() - SAG) / BUMP_AT
        const { hz, ratio } = spring(k0 * (1 + BUMP_GAIN * squash * squash))
        joint.setSpringFrequencyHz(hz)
        joint.setSpringDampingRatio(ratio)
      }
    },
    // How many wheels are on something
    grounded() {
      return wheels.filter(({ wheel }) => touching(wheel)).length
    },
    destroy() {
      for (const { wheel } of wheels) world.destroyBody(wheel)
      world.destroyBody(body)
    },
  }
}

// Draws the body, then the wheels over it. `toScreen` maps a world point to
// canvas px; `k` is canvas px per metre
export function drawBabo(ctx, babo, images, toScreen, k) {
  const s = k * PX // canvas px per photo px
  const p = babo.body.getPosition()
  const [bx, by] = toScreen(p.x, p.y)
  ctx.save()
  ctx.translate(bx, by)
  ctx.rotate(-babo.body.getAngle())
  ctx.drawImage(images.body, -ORIGIN.x * s, -ORIGIN.y * s, rig.body.width * s, rig.body.height * s)
  ctx.restore()

  for (const { wheel, side } of babo.wheels) {
    const w = rig.wheels[side]
    const q = wheel.getPosition()
    const [wx, wy] = toScreen(q.x, q.y)
    ctx.save()
    ctx.translate(wx, wy)
    ctx.rotate(-wheel.getAngle())
    ctx.drawImage(images[side], (-w.size / 2) * s, (-w.size / 2) * s, w.size * s, w.size * s)
    ctx.restore()
  }
}
