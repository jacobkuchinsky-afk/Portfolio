import { Chain, Box, Polygon, Vec2, World } from 'planck'
import { FEATURES, CONE as CONE_SHAPE, START_X, VIEW_MIN_X, VIEW_MAX_X, STORY_X, STORY_TOP, LOOP, FINALE, groundChain } from './course.js'
import { createBabo, drawBabo, wheelContact, TOP, BABO } from './babo.js'
import { createSeesaw, createLoop } from './props.js'
import { createLidarMap, createTracks, createShake } from './effects.js'
import { createFloor } from './finale.js'
import { DRIVING } from '../../state/useFlight.js'
import { driveAudio } from '../../audio/driveAudio.js'

// Scene 4's drive: the skatepark builds itself in on the yellow, Babo drops
// in from the ceiling at its right-hand end, "GO LEFT" fades in painted on
// the ground ahead of him, and A / D (or ← →, or holding either half of a
// touch screen) drive him over it, past the story of how he was built, set
// into the ground (HTML panels from <Drive>, pinned in place here). Box2D (planck.js) runs the physics; it's drawn
// on a 2D canvas. Loaded only once scene 4 starts (see <Drive>).

const GRAVITY = 20 // m/s². More than real for a 1.6 m car: Babo is really ~35 cm, and this keeps him snappy, not floaty
const STEP = 1 / 120 // physics step; two per frame at 60 Hz, one at 120 Hz
const INK = '#2a2416' // the course's silhouette
const BAND = '#ebe6d8' // the cones' reflective band, and the paint on the ground

// The view: at most VIEW_H metres tall, at least VIEW_W wide (phones)
const VIEW_H = 6.6
const VIEW_W = 5.6
const GROUND_AT = 0.66 // the ground line, as a fraction down the screen: the third below holds the story
const LEAD = 0.62 // Babo sits this far across the screen: he faces left, so the room's ahead of him there

// "GO LEFT" with an arrow, etched into the face of the ground ahead of him
// (clear of his nameplate and the first story panel), fading in as the keys
// do. y is its middle, when there's room for it beside the nameplate
const HINT = { ahead: 2.4, y: -0.62, size: 0.42, fade: 0.7 } // m, except fade (s)
// The etching: a groove cut down to paler, dustier ground than the dark top
// (so it reads), in shadow along its top edges and catching the light along
// its bottom ones
const GROOVE = '#6a5f4b'
const GROOVE_SHADOW = 'rgba(20, 16, 8, 0.75)'
const GROOVE_LIGHT = 'rgba(235, 230, 216, 0.55)'

// Building in: the ground rises from below the screen, then each piece in
// view grows up out of it (or sinks into it) left to right. Pieces further
// along build in as they come into view
const RISE_TIME = 0.7
const GROW_TIME = 0.6
const STAGGER = 0.16
const FADE_TIME = 0.3
const BUILT_BEAT = 0.25 // all built: a beat before Babo drops

// Babo's entrance, and when the keys appear
const DROP_DRAG = 4.3 // air drag while he falls: lands at ~4.7 m/s, where the suspension takes it without his belly touching
const LANDED_AFTER = 0.9 // s on both wheels

// On his back or side and not moving: he hops and flips himself upright
const STUCK_AFTER = 1.2
const HOP_SPEED = 7.5
// Cones are knocked flying, then get out of the way: a moment after they're
// hit they stop touching Babo (so they can't wedge under him), then fade.
// They stand back up when their spot next scrolls into view
const CONE_SOLID = 0.15 // s after the hit: long enough to be knocked, not long enough to be driven up
const CONE_FADE = [0.9, 0.4] // s after the hit it starts fading, and for how long
const CONE = 0x0004 // its collision category (Babo's is BABO)
// Driving but going nowhere (nosed into a ramp, say): a little hop frees him
const WEDGED_AFTER = 1.4
const NUDGE = { up: 5.5, along: 1.2 }

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const easeOut = (t) => 1 - (1 - t) ** 3
// Overshoots a touch and settles: things pop up out of the ground
const easeOutBack = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2

// ---------- Scene 5: the hill, the cliff, the flight and the floor ----------

// Up the big hill with A held, he's boosted toward this speed (the loop's
// half ramp works the same way, props.js): off its lip he flies
const HILL_BOOST = { speed: 13, gain: 8, max: 16 } // m/s; 1/s toward it; m/s² at most, beyond holding off gravity
// In the air A and D spin him: A anticlockwise (his nose, at the left, goes
// down: a front flip), D clockwise (a backflip). Keys held from before the
// lip don't count: it takes a fresh press
const SPIN = 9.5 // rad/s, held
const SPIN_RATE = 7 // 1/s toward it, held
const SPIN_COAST = 0.5 // 1/s it dies away, let go
const FLY_TERMINAL = 10.5 // m/s: air drag caps his fall, so the camera can follow
const AIRTIME = 2.4 // s from the lip to the ground: it's put where he'll be by then
// Falling, the camera keeps him this far down the screen: high, so there's
// room under him to see the ground coming
const FLY_AT = 0.3
// Then he and the pieces fall together, the camera with them, for
// FALL_TOGETHER (s; A / D still flip him), and the camera takes STOP_T to
// stop; he falls on at the same steady speed, out of the bottom, while the
// pieces are left behind off the top. Then EMPTY of the empty screen before
// the opening plays again
const FALL_TOGETHER = 2.2
const STOP_T = 0.8
const EMPTY = 0.5 // s
const BOTTOM = 0.55 // m: about how far below his middle his lowest point is
const CUT_BACK = 1.2 // m: the cliff's face cuts back under the edge no further than this
// If you want to start at the hill: ?scene=5 drops him here, short of the kicker
const START_AT = new URLSearchParams(window.location.search).get('scene') === '5' ? FINALE.footX + 7.5 : null

const KEYS = { a: 'left', A: 'left', ArrowLeft: 'left', d: 'right', D: 'right', ArrowRight: 'right' }

// A story panel fades in once its middle is this far onto the screen
const STORY_IN = 0.06

// In the air (off the loop, or a big jump) he always comes down on his
// wheels: he's turned in time to land square on whatever's under him, and
// falls no faster than this
const FALL_MAX = 7.5 // m/s: what his suspension takes without his belly touching
const SPIN_MAX = 12 // rad/s
const LAND_SLOPE = 0.75 // rad: he's turned to match a slope he's landing on, up to this

// Landings: a wheel back on the ground after this long in the air, coming
// down faster than SCUFF, scuffs the ground; faster than THUMP, shakes the picture
const AIRBORNE = 0.12 // s
const SCUFF = 2 // m/s
const THUMP = 4 // m/s
// A hard landing squashes his springs right down, and they'd fling him back
// up off them: for a moment after, he comes up off it no faster than this
const REBOUND = { speed: 1.2, for: 0.3 } // m/s, s

export function createDrive({ canvas, keys, story, nameplate, images, onBuilt, onLanded, onLaunch, onStop, onEnd }) {
  const ctx = canvas.getContext('2d')
  const world = new World({ gravity: new Vec2(0, -GRAVITY) })
  const ground = world.createBody()
  ground.createFixture({ shape: Chain(groundChain().map(([x, y]) => new Vec2(x, y))), friction: 0.9 })
  const seesaw = createSeesaw(world)
  const loop = createLoop(world)
  const isBabo = (body) => babo && (body === babo.body || babo.wheels.some((w) => w.wheel === body))
  const lidar = createLidarMap(world, (fixture) => fixture.isSensor() || isBabo(fixture.getBody()))
  const tracks = createTracks()
  const shake = createShake()
  const floor = createFloor()

  const view = { w: 0, h: 0, dpr: 1, k: 1, groundY: 0, width: 0 }
  const cam = { x: null, y: 0, look: 0 }
  const builds = new Map() // feature → time it starts building
  const popped = new Set() // features that have made their sound coming up
  const spawned = new Set() // cone features whose cones exist
  const held = { left: new Set(), right: new Set() } // what's holding each direction: keys, pointers
  let phase = null
  let now = 0
  let riseAt = null
  let builtAt = null
  let cones = []
  let babo = null
  let landed = false
  let landedFor = 0
  let stuckFor = 0
  let wedgedFor = 0
  let keysAt = null
  const storyHalf = [] // each story panel's half width, m (measured once per size)
  const hint = { x: 0, y: HINT.y, at: null }
  let nameAt = null // where his nameplate is set into the ground: under where he landed
  let acc = 0
  let last = performance.now()
  let frame = 0
  let wheelsAir = [] // per wheel: seconds in the air, and how fast it was going up before the step
  let reboundUntil = -1 // after a hard landing, till when his bounce back up is held down
  let fin = null // scene 5, once he's off the cliff's edge

  // ---------- Size ----------

  function resize() {
    const r = canvas.getBoundingClientRect()
    view.w = r.width
    view.h = r.height
    view.dpr = Math.min(window.devicePixelRatio || 1, 2)
    view.k = Math.min(view.h / VIEW_H, view.w / VIEW_W)
    view.groundY = view.h * GROUND_AT
    view.width = view.w / view.k
    canvas.width = Math.round(view.w * view.dpr)
    canvas.height = Math.round(view.h * view.dpr)
    keys.wrap.style.setProperty('--key', `${clamp(view.k * 0.36, 34, 54).toFixed(1)}px`)
    storyHalf.length = 0
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()

  const toScreen = (x, y) => [(x - cam.x) * view.k + shake.offset.x, view.groundY - (y - cam.y) * view.k + shake.offset.y]
  const viewTop = () => cam.y + view.groundY / view.k

  // ---------- Input ----------

  const throttle = () => (held.right.size ? 1 : 0) - (held.left.size ? 1 : 0)
  // In the air off the cliff: only presses made since he left the lip
  const fresh = (dir) => [...held[dir]].some((who) => !fin.stale.has(who))
  const spinInput = () => (fresh('left') ? 1 : 0) - (fresh('right') ? 1 : 0)
  const press = (dir, who) => {
    if (!DRIVING.has(phase)) return
    held[dir].add(who)
    keys[dir].toggleAttribute('data-pressed', true)
  }
  const release = (dir, who) => {
    held[dir].delete(who)
    fin?.stale.delete(who)
    if (!held[dir].size) keys[dir].removeAttribute('data-pressed')
  }
  const releaseAll = () => {
    for (const dir of ['left', 'right']) for (const who of [...held[dir]]) release(dir, who)
  }

  const onKeyDown = (e) => {
    const dir = KEYS[e.key]
    if (!dir || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key.startsWith('Arrow')) e.preventDefault()
    press(dir, `key:${e.key.toLowerCase()}`)
  }
  const onKeyUp = (e) => {
    const dir = KEYS[e.key]
    if (dir) release(dir, `key:${e.key.toLowerCase()}`)
  }
  // Keep getting the pointer's events if it slides off (throws for a pointer that's already gone)
  const capture = (el, id) => {
    try {
      el.setPointerCapture(id)
    } catch {}
  }
  // The keycaps can be held down with a mouse or finger
  const keyDown = (dir) => (e) => {
    e.preventDefault()
    capture(keys[dir], e.pointerId)
    press(dir, `pointer:${e.pointerId}`)
  }
  const keyUp = (dir) => (e) => release(dir, `pointer:${e.pointerId}`)
  // On a touch screen, holding either half of it drives that way
  const touches = new Map()
  const onTouchDown = (e) => {
    if (e.pointerType === 'mouse') return
    const dir = e.clientX < view.w / 2 ? 'left' : 'right'
    touches.set(e.pointerId, dir)
    capture(canvas, e.pointerId)
    press(dir, `pointer:${e.pointerId}`)
  }
  const onTouchUp = (e) => {
    const dir = touches.get(e.pointerId)
    if (!dir) return
    touches.delete(e.pointerId)
    release(dir, `pointer:${e.pointerId}`)
  }

  const listeners = [
    [window, 'keydown', onKeyDown],
    [window, 'keyup', onKeyUp],
    [window, 'blur', releaseAll],
    [canvas, 'pointerdown', onTouchDown],
    [canvas, 'pointerup', onTouchUp],
    [canvas, 'pointercancel', onTouchUp],
  ]
  for (const dir of ['left', 'right']) {
    listeners.push([keys[dir], 'pointerdown', keyDown(dir)])
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) listeners.push([keys[dir], type, keyUp(dir)])
  }
  for (const [el, type, fn] of listeners) el.addEventListener(type, fn)

  // ---------- Building in ----------

  // The pieces in view once the ground's up, scheduled left to right
  function scheduleFirst() {
    const left = cam.x
    const right = cam.x + view.width
    // Nearest the start first, building away to the left
    const inView = FEATURES.filter((f) => f.x1 > left && f.x0 < right).sort((a, b) => b.x1 - a.x1)
    inView.forEach((f, i) => builds.set(f, riseAt + RISE_TIME + i * STAGGER))
    builtAt = riseAt + RISE_TIME + Math.max(0, inView.length - 1) * STAGGER + GROW_TIME + BUILT_BEAT
  }

  // Further along: build in as they scroll into view
  function buildAhead() {
    const left = cam.x - 0.3
    const right = cam.x + view.width + 0.3
    for (const f of FEATURES) if (!builds.has(f) && f.x1 > left && f.x0 < right) builds.set(f, now)
  }

  const progress = (f) => {
    const at = builds.get(f)
    return at === undefined || now < at ? 0 : now - at
  }

  function spawnCones() {
    for (const f of FEATURES) {
      if (f.kind !== 'cones' || spawned.has(f) || !builds.has(f) || now < builds.get(f)) continue
      spawned.add(f)
      for (const x of f.cones) {
        const body = world.createBody({ type: 'dynamic', position: new Vec2(x, 0) })
        const filter = { filterCategoryBits: CONE, filterMaskBits: 0xffff }
        body.createFixture({ shape: Box(CONE_SHAPE.base.hw, CONE_SHAPE.base.h / 2, new Vec2(0, CONE_SHAPE.base.h / 2)), density: 0.5, friction: 0.6, ...filter })
        body.createFixture({ shape: Polygon(CONE_SHAPE.body.map(([px, py]) => new Vec2(px, py))), density: 0.15, friction: 0.5, ...filter })
        cones.push({ body, home: x, bornAt: builds.get(f), hitAt: null })
      }
    }
  }

  const setMask = (body, mask) => {
    for (let f = body.getFixtureList(); f; f = f.getNext()) f.setFilterData({ groupIndex: 0, categoryBits: CONE, maskBits: mask })
  }

  function updateCones() {
    const inView = (x) => x > cam.x - 0.5 && x < cam.x + view.width + 0.5
    for (const cone of cones) {
      const { body, home } = cone
      // Back on its spot: it pops up as it comes into view
      if (cone.bornAt === null) {
        if (inView(home)) cone.bornAt = now
        continue
      }
      if (cone.hitAt === null) {
        const p = body.getPosition()
        if (Math.abs(p.x - home) > 0.25 || Math.abs(body.getAngle()) > 0.35) {
          cone.hitAt = now
          driveAudio.cone(babo ? babo.body.getLinearVelocity().length() / 8 : 0.5)
        }
        continue
      }
      const since = now - cone.hitAt
      if (since > CONE_SOLID) setMask(body, 0xffff & ~BABO)
      if (since > CONE_FADE[0] + CONE_FADE[1] && body.isActive()) body.setActive(false)
      if (body.isActive() || inView(home)) continue
      // Gone, and its spot's out of view: stand it back up there
      body.setTransform(new Vec2(home, 0), 0)
      body.setLinearVelocity(new Vec2(0, 0))
      body.setAngularVelocity(0)
      setMask(body, 0xffff)
      body.setActive(true)
      cone.hitAt = null
      cone.bornAt = null
    }
  }

  // ---------- Babo ----------

  // Where he drops in: LEAD across the screen with the view as far right as
  // it goes, clear of the start's wall and short of the first roller
  const spawnX = () => START_AT ?? clamp(START_X - view.width * (1 - LEAD), START_X - 6, START_X - 1.3)

  function dropBabo() {
    babo = createBabo(world, spawnX(), viewTop() + 0.25)
    for (const b of [babo.body, ...babo.wheels.map((w) => w.wheel)]) b.setLinearDamping(DROP_DRAG)
  }

  function updateBabo(dt) {
    const grounded = babo.grounded()
    if (!landed && grounded) {
      landed = true
      driveAudio.land(1)
      for (const b of [babo.body, ...babo.wheels.map((w) => w.wheel)]) b.setLinearDamping(0)
    }
    if (phase === 'babo') {
      landedFor = grounded === 2 ? landedFor + dt : 0
      if (landedFor > LANDED_AFTER) onLanded()
    }
    if (phase !== 'drive') return

    // Up on the loop he's meant to be sideways or upside down
    if (loop.holding(babo)) {
      stuckFor = wedgedFor = 0
      return
    }
    const angle = Math.atan2(Math.sin(babo.body.getAngle()), Math.cos(babo.body.getAngle()))
    const slow = babo.body.getLinearVelocity().length() < 1.5
    stuckFor = Math.cos(angle) < 0.25 && slow ? stuckFor + dt : 0
    const bodies = [babo.body, ...babo.wheels.map((w) => w.wheel)]
    if (stuckFor > STUCK_AFTER) {
      stuckFor = 0
      const air = (2 * HOP_SPEED) / GRAVITY
      for (const b of bodies) b.setLinearVelocity(new Vec2(0, HOP_SPEED))
      babo.body.setAngularVelocity(-angle / air)
    }
    const going = throttle()
    wedgedFor = going && babo.body.getLinearVelocity().length() < 0.25 ? wedgedFor + dt : 0
    if (wedgedFor > WEDGED_AFTER) {
      wedgedFor = 0
      for (const b of bodies) b.setLinearVelocity(new Vec2(NUDGE.along * going, NUDGE.up))
    }
    // Fell out of the world somehow: drop him back in
    if (babo.body.getPosition().y < -8) {
      babo.destroy()
      landed = false
      dropBabo()
    }
  }

  // ---------- Camera ----------

  function updateCamera(dt, snap) {
    if (fin) return finaleCamera(dt)
    let focus = spawnX()
    if (babo) {
      const p = babo.body.getPosition()
      const v = babo.body.getLinearVelocity()
      cam.look += (clamp(v.x * 0.35, -1.2, 1.8) - cam.look) * (1 - Math.exp(-dt * 2))
      focus = p.x + cam.look
      // Up a quarter pipe or in the air: keep him under the top of the
      // screen (not while he's dropping in from above it). Flying for the
      // floating loop: all of the loop
      const over = landed ? Math.max(p.y + TOP + 0.8, loop.state.armed ? LOOP.top + 0.4 : 0) - view.groundY / view.k : 0
      cam.y += (Math.max(0, over) - cam.y) * (1 - Math.exp(-dt * 3))
    }
    const target = clamp(focus - view.width * LEAD, VIEW_MIN_X, Math.max(VIEW_MIN_X, VIEW_MAX_X - view.width))
    cam.x = snap || cam.x === null ? target : cam.x + (target - cam.x) * (1 - Math.exp(-dt * 3.5))
  }

  // ---------- Drawing ----------

  function path(points, map) {
    ctx.beginPath()
    points.forEach(([x, y], i) => {
      const [sx, sy] = map(x, y)
      if (i) ctx.lineTo(sx, sy)
      else ctx.moveTo(sx, sy)
    })
    ctx.closePath()
  }

  function draw() {
    const { w, h, dpr } = view
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    if (riseAt === null) return
    const left = cam.x - 0.5
    const right = cam.x + view.width + 0.5

    // The ground, rising in from below the screen. Its top is flat but for
    // the bowl, sinking in as it builds
    const rise = easeOut(clamp((now - riseAt) / RISE_TIME, 0, 1))
    const drop = (1 - rise) * (h - view.groundY + 40)
    // No ground past the cliff: it starts back under the hill, behind the
    // cliff's face (drawn with the hill, drawCliff)
    const top = [[Math.max(left, FINALE.edgeX + CUT_BACK), 0]]
    for (const f of FEATURES) {
      if (f.kind !== 'dip' || f.x1 < left || f.x0 > right) continue
      const g = easeOut(clamp(progress(f) / GROW_TIME, 0, 1))
      for (const [x, y] of f.points) top.push([x, y * g])
    }
    top.push([right, 0])
    ctx.fillStyle = INK
    ctx.beginPath()
    top.forEach(([x, y], i) => {
      const [sx, sy] = toScreen(x, y)
      ctx[i ? 'lineTo' : 'moveTo'](sx, sy + drop)
    })
    ctx.lineTo(w + 1, h + 1)
    ctx.lineTo(top[0][0] <= left ? -1 : toScreen(top[0][0], 0)[0], h + 1)
    ctx.closePath()
    ctx.fill()
    drawCliff(left, right)

    // The pieces that stand up out of it
    for (const f of FEATURES) {
      if ((f.kind !== 'up' && f.kind !== 'ramp') || f === hill || f.x1 < left || f.x0 > right) continue
      const t = progress(f)
      if (!t) continue
      const g = easeOutBack(clamp(t / GROW_TIME, 0, 1))
      ctx.globalAlpha = clamp(t / FADE_TIME, 0, 1)
      path([[f.x0, -0.05], ...f.points.map(([x, y]) => [x, y * g]), [f.x1, -0.05]], toScreen)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    drawHint()
    for (const f of FEATURES) {
      if (f.x1 < left || f.x0 > right) continue
      const t = progress(f)
      if (f.kind === 'seesaw') seesaw.draw(ctx, toScreen, view.k, clamp(t / FADE_TIME, 0, 1))
      if (f.kind === 'loop') loop.draw(ctx, toScreen, view.k, easeOutBack(clamp(t / GROW_TIME, 0, 1)), clamp(t / FADE_TIME, 0, 1))
    }
    tracks.draw(ctx, toScreen, view.k, now, left, right)

    // Cones: they pop up from their bases
    for (const { body, bornAt, hitAt } of cones) {
      if (!body.isActive() || bornAt === null || now < bornAt) continue
      const age = now - bornAt
      const g = easeOutBack(clamp(age / GROW_TIME, 0, 1))
      const fade = hitAt === null ? 1 : 1 - clamp((now - hitAt - CONE_FADE[0]) / CONE_FADE[1], 0, 1)
      const p = body.getPosition()
      const [sx, sy] = toScreen(p.x, p.y)
      const k = view.k
      ctx.save()
      ctx.translate(sx, sy)
      ctx.rotate(-body.getAngle())
      ctx.scale(k, -k * g)
      ctx.globalAlpha = clamp(age / FADE_TIME, 0, 1) * fade
      ctx.fillStyle = INK
      ctx.fillRect(-CONE_SHAPE.base.hw, 0, CONE_SHAPE.base.hw * 2, CONE_SHAPE.base.h)
      path(CONE_SHAPE.body, (x, y) => [x, y])
      ctx.fill()
      // The band: the cone's outline between two heights
      const [b0, b1] = CONE_SHAPE.band
      const at = (y) => CONE_SHAPE.body[0][0] + ((CONE_SHAPE.body[3][0] - CONE_SHAPE.body[0][0]) * (y - CONE_SHAPE.body[0][1])) / (CONE_SHAPE.body[3][1] - CONE_SHAPE.body[0][1])
      ctx.fillStyle = BAND
      path([[at(b0), b0], [-at(b0), b0], [-at(b1), b1], [at(b1), b1]], (x, y) => [x, y])
      ctx.fill()
      ctx.restore()
    }

    floor.drawAir(ctx, false)
    if (babo) drawBabo(ctx, babo, images, toScreen, view.k)
    floor.drawAir(ctx, true)
    // What his LiDAR sees, in the corner (gone once he's off the cliff)
    if (!fin) lidar.draw(ctx, view, now)
  }

  // The cliff's face, under the hill's top: the dark of the ground, down out
  // of sight, with cracks cut into it in the GO LEFT groove's dusty colour
  // running back from its ledges
  const cliff = FEATURES.find((f) => f.kind === 'cliff')
  const hill = FEATURES.find((f) => f.id === 'hill')
  const cracks = (() => {
    let seed = 7
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const out = []
    cliff.points.forEach(([x, y], i) => {
      if (i % 2 || y > FINALE.top - 0.6 || rand() < 0.2) return
      const len = 0.6 + rand() * 2.4
      const mid = [x + len * 0.5, y - 0.1 - rand() * 0.25]
      out.push([[x + 0.05, y], mid, [x + len, mid[1] - 0.15 + rand() * 0.3]])
      // and now and then a fissure down from it
      if (rand() < 0.4) out.push([mid, [mid[0] + 0.15 - rand() * 0.3, mid[1] - 0.8 - rand() * 1.4]])
    })
    return out
  })()
  // The hill and the cliff, one shape: up the face from deep down, over the
  // edge, down the hill to its foot, and back under it. It grows up out of
  // the ground like the other pieces
  function drawCliff(left, right) {
    if (hill.x1 < left || cliff.x0 > right) return
    const t = Math.max(progress(cliff), progress(hill))
    const fade = clamp(t / FADE_TIME, 0, 1)
    if (!fade) return
    const g = easeOutBack(clamp(t / GROW_TIME, 0, 1))
    const deep = cliff.points[0][1]
    ctx.save()
    ctx.globalAlpha = fade
    ctx.fillStyle = INK
    path([...cliff.points, ...hill.points.slice(1), [hill.x1, -0.05], [FINALE.edgeX + CUT_BACK + 0.2, -0.05], [FINALE.edgeX + CUT_BACK + 0.2, deep]], (x, y) => toScreen(x, y > 0 ? y * g : y))
    ctx.fill()
    ctx.clip() // the cracks stay in the rock
    ctx.globalAlpha = fade * clamp((t - GROW_TIME) / FADE_TIME, 0, 1)
    ctx.strokeStyle = GROOVE
    ctx.lineCap = ctx.lineJoin = 'round'
    ctx.lineWidth = Math.max(1, view.k * 0.035)
    for (const line of cracks) {
      ctx.beginPath()
      line.forEach(([x, y], i) => {
        const [sx, sy] = toScreen(x, y)
        ctx[i ? 'lineTo' : 'moveTo'](sx, sy)
      })
      ctx.stroke()
    }
    ctx.restore()
  }

  // GO LEFT, etched, drawn once per size into its own canvas (at the screen's
  // pixel density): returns it with its size in CSS px
  let etched = null
  function etchHint() {
    const size = HINT.size * view.k * view.dpr // device px
    if (etched?.size === size) return etched
    const font = `400 ${size.toFixed(1)}px 'Rubik Dirt', system-ui, sans-serif` // like the story's titles
    const label = 'GO LEFT'
    const setText = (c) => {
      c.font = font
      if ('letterSpacing' in c) c.letterSpacing = `${(size * 0.05).toFixed(1)}px`
      c.textBaseline = 'middle'
    }
    const probe = document.createElement('canvas').getContext('2d')
    setText(probe)
    const arrow = size * 1.05
    const gap = size * 0.42
    const width = arrow + gap + probe.measureText(label).width
    const pad = Math.ceil(size * 0.3)
    const w = Math.ceil(width + pad * 2)
    const h = Math.ceil(size * 1.3 + pad * 2)
    const layer = () => {
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      return c
    }
    // The letters and arrow, solid: the shape of the groove
    const mask = layer()
    const m = mask.getContext('2d')
    setText(m)
    m.fillStyle = m.strokeStyle = '#fff'
    const x = pad
    const cy = h / 2
    const line = size * 0.15
    m.lineWidth = line
    m.lineCap = m.lineJoin = 'round'
    m.beginPath()
    m.moveTo(x + arrow, cy)
    m.lineTo(x + line / 2, cy)
    m.moveTo(x + size * 0.44, cy - size * 0.38)
    m.lineTo(x + line / 2, cy)
    m.lineTo(x + size * 0.44, cy + size * 0.38)
    m.stroke()
    m.fillText(label, x + arrow + gap, cy + size * 0.04)

    const out = layer()
    const o = out.getContext('2d')
    // The floor of the groove
    o.drawImage(mask, 0, 0)
    o.globalCompositeOperation = 'source-in'
    o.fillStyle = GROOVE
    o.fillRect(0, 0, w, h)
    o.globalCompositeOperation = 'source-over'
    // Inside each edge facing `dy`: the letters minus themselves shifted by dy
    const edge = (dy, color) => {
      const t = layer()
      const c = t.getContext('2d')
      c.fillStyle = color
      c.fillRect(0, 0, w, h)
      c.globalCompositeOperation = 'destination-out'
      c.drawImage(mask, 0, dy)
      c.globalCompositeOperation = 'destination-in'
      c.drawImage(mask, 0, 0)
      o.drawImage(t, 0, 0)
    }
    const depth = Math.max(1, size * 0.06)
    edge(depth, GROOVE_SHADOW) // the top edges, in shadow
    edge(-depth * 0.6, GROOVE_LIGHT) // the bottom edges, catching the light
    etched = { size, canvas: out, w: w / view.dpr, h: h / view.dpr, width: width / view.dpr }
    return etched
  }

  function drawHint() {
    if (hint.at === null) return
    const fade = clamp((now - hint.at) / HINT.fade, 0, 1)
    if (!fade) return
    const e = etchHint()
    const [cx, cy] = toScreen(hint.x, hint.y)
    ctx.save()
    ctx.globalAlpha = fade
    ctx.drawImage(e.canvas, cx - e.w / 2, cy - e.h / 2, e.w, e.h)
    ctx.restore()
  }

  // The keycaps ride above Babo, upright whatever he's doing
  function placeKeys(dt) {
    if (!babo) return
    const p = babo.body.getPosition()
    const [x, y] = toScreen(p.x, p.y + Math.max(TOP * Math.cos(babo.body.getAngle()), 0.4) + 0.32)
    keysAt = keysAt ? { x: x, y: keysAt.y + (y - keysAt.y) * (1 - Math.exp(-dt * 14)) } : { x, y }
    keys.wrap.style.transform = `translate(${keysAt.x.toFixed(1)}px, ${keysAt.y.toFixed(1)}px) translate(-50%, -100%)`
  }

  // As the keys appear: his nameplate set into the ground under where he
  // landed (kept on screen), and GO LEFT ahead of it, clear of it and of the
  // first story panel. How much ground each takes depends on the screen;
  // with no room beside the nameplate (a phone), GO LEFT goes under it
  function layOutStart() {
    const k = view.k
    const landed = babo.body.getPosition().x
    const nameHalf = nameplate ? nameplate.offsetWidth / 2 / k : 0
    nameAt = clamp(landed, cam.x + nameHalf + 0.1, cam.x + view.width - nameHalf - 0.1)
    const half = etchHint().width / 2 / k
    const gap = 0.3
    const first = story[0] ? STORY_X[0] + story[0].offsetWidth / 2 / k : -Infinity
    const lo = Math.max(cam.x + half + 0.2, first + half + gap)
    const hi = nameAt - nameHalf - half - gap
    if (lo <= hi) {
      hint.x = clamp(nameAt - nameHalf - half - HINT.ahead / 2, lo, hi)
      hint.y = HINT.y
    } else {
      const nameBottom = STORY_TOP - (nameplate ? nameplate.offsetHeight / k : 0)
      hint.x = nameAt
      hint.y = nameBottom - 0.4 - (HINT.size * 0.75) / 2
    }
    hint.at = now
    nameplate?.classList.add('is-shown')
  }

  // The story panels: pinned to their places in the ground, each fading in as
  // it first scrolls onto the screen once he's driving
  function placeStory() {
    if (nameplate && nameAt !== null) {
      const [sx, sy] = toScreen(nameAt, STORY_TOP)
      nameplate.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`
    }
    story.forEach((el, i) => {
      if (!el) return
      const x = STORY_X[i]
      const [sx, sy] = toScreen(x, STORY_TOP)
      el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`
      if (hint.at !== null && x > cam.x + view.width * STORY_IN && x < cam.x + view.width) el.classList.add('is-shown')
      // Lit up a little while Babo's over it
      storyHalf[i] ??= el.offsetWidth / 2 / view.k
      const over = babo !== null && el.classList.contains('is-shown') && Math.abs(babo.body.getPosition().x - x) < storyHalf[i]
      if (over !== el.classList.contains('is-near')) el.classList.toggle('is-near', over)
    })
  }

  // Dev only: where his body (not his wheels) touches the course, per 0.5 m
  const scrapes = new Map()
  function noteScrapes() {
    for (let c = babo.body.getContactList(); c; c = c.next)
      if (c.contact.isTouching() && c.other === ground && !c.contact.getFixtureA().isSensor() && !c.contact.getFixtureB().isSensor()) {
        const at = Math.round(babo.body.getPosition().x * 2) / 2
        scrapes.set(at, (scrapes.get(at) ?? 0) + 1)
      }
  }

  // ---------- Feel ----------

  // One physics step, with what happens around it: the seesaw, then landings
  // (a scuff, a thump) and tyre tracks
  function physicsStep() {
    const wheels = babo.wheels
    if (wheelsAir.length !== wheels.length) wheelsAir = wheels.map(() => ({ air: 0, vy: 0 }))
    wheels.forEach(({ wheel }, i) => (wheelsAir[i].vy = wheel.getLinearVelocity().y))

    const going = phase === 'drive' && !fin ? throttle() : 0
    const powered = loop.step(babo, going, STEP) || boostHill(going)
    babo.drive(going, loop.holding(babo) || !!fin, powered)
    babo.step()
    for (const slam of seesaw.step(babo)) {
      shake.kick(Math.min(6, slam.power * 2))
      driveAudio.slam(slam.power)
    }
    if (phase === 'drive' && !fin) landRight()
    if (fin) fly()
    if (now < reboundUntil)
      for (const b of [babo.body, ...wheels.map((w) => w.wheel)]) {
        const vel = b.getLinearVelocity()
        if (vel.y > REBOUND.speed) b.setLinearVelocity(new Vec2(vel.x, REBOUND.speed))
      }
    world.step(STEP, 8, 3)
    if (import.meta.env.DEV) {
      noteScrapes()
      const rec = window.__drive?.trace
      if (rec) {
        const p = babo.body.getPosition()
        const v = babo.body.getLinearVelocity()
        const wheelsAt = babo.wheels.map(({ wheel }) => {
          const q = wheel.getPosition()
          const on = []
          for (let c = wheel.getContactList(); c; c = c.next) {
            if (!c.contact.isTouching()) continue
            const f = c.contact.getFixtureA().getBody() === wheel ? c.contact.getFixtureB() : c.contact.getFixtureA()
            on.push((loop.name(f) || (f.getBody() === ground ? 'ground' : '?')) + (c.contact.isEnabled() ? '' : '-off'))
          }
          return `${q.x.toFixed(2)},${q.y.toFixed(2)}:${on.join('+')}`
        })
        rec.push([+p.x.toFixed(3), +p.y.toFixed(3), +v.x.toFixed(2), +v.y.toFixed(2), Math.round((babo.body.getAngle() * 180) / Math.PI), babo.grounded(), powered ? 1 : 0, loop.state.armed ? (loop.state.past ? 2 : 1) : 0, ...wheelsAt])
      }
    }

    wheels.forEach(({ wheel }, i) => {
      const st = wheelsAir[i]
      const at = wheelContact(wheel)
      if (!at) {
        st.air += STEP
        tracks.lift(i)
        return
      }
      const landing = st.air > AIRBORNE ? -st.vy : 0
      st.air = 0
      if (landing > SCUFF) {
        driveAudio.land((landing - SCUFF) / 6)
        if (landing > THUMP) {
          shake.kick((landing - THUMP) * 2.4)
          reboundUntil = now + REBOUND.for
        }
        st.scuff = now
      }
      // Heavier where he's just landed or his wheels are spinning on the spot
      const spin = Math.abs(wheel.getAngularVelocity() * wheel.getFixtureList().getShape().getRadius()) - Math.abs(wheel.getLinearVelocity().x)
      const strength = now - (st.scuff ?? -1) < 0.3 ? 1 : spin > 1.5 ? 0.85 : 0.5
      if (at.on === ground) tracks.note(i, at.x, at.y, now, strength)
      else tracks.lift(i)
    })
  }

  // In the air, not on the loop: turn him in time to land square on what's
  // under him (level, or along a slope), and cap how fast he falls
  function landRight() {
    if (babo.grounded() || loop.holding(babo)) return
    const bodies = [babo.body, ...babo.wheels.map((w) => w.wheel)]
    for (const b of bodies) {
      const vel = b.getLinearVelocity()
      if (vel.y < -FALL_MAX) b.setLinearVelocity(new Vec2(vel.x, -FALL_MAX))
    }
    // How long until he lands, down to whatever's under him, and its slope
    const p = babo.body.getPosition()
    let below = 6
    let slope = 0
    world.rayCast(p, new Vec2(p.x, p.y - 6), (fixture, point, normal, fraction) => {
      if (fixture.isSensor() || isBabo(fixture.getBody()) || !loop.solid(fixture)) return -1
      below = fraction * 6
      slope = clamp(Math.atan2(-normal.x, normal.y), -LAND_SLOPE, LAND_SLOPE)
      return fraction
    })
    // Turned to land square on it: his wheels together, not front first
    const angle = babo.body.getAngle() - slope
    const a = Math.atan2(Math.sin(angle), Math.cos(angle))
    if (Math.abs(a) < 0.2) return
    const h = Math.max(0, below - 0.35)
    const vy = babo.body.getLinearVelocity().y
    const t = (vy + Math.sqrt(vy * vy + 2 * GRAVITY * h)) / GRAVITY
    babo.body.setAngularVelocity(clamp(-a / Math.max(t * 0.7, 0.15), -SPIN_MAX, SPIN_MAX))
  }

  // ---------- Scene 5 ----------

  const bodies = () => [babo.body, ...babo.wheels.map((w) => w.wheel)]

  // Up the big hill, A held: boosted along the way he's going
  function boostHill(going) {
    if (going >= 0 || !babo) return false
    const p = babo.body.getPosition()
    if (p.x > FINALE.footX + 0.3 || p.x < FINALE.edgeX) return false
    if (!babo.wheels.some(({ wheel }) => wheelContact(wheel)?.on === ground)) return false
    const vel = babo.body.getLinearVelocity()
    const speed = vel.length()
    const angle = babo.body.getAngle()
    const dir = speed > 1 && vel.x < 0 ? new Vec2(vel.x / speed, vel.y / speed) : new Vec2(-Math.cos(angle), -Math.sin(angle))
    // Gravity along the way he's going held off, plus a pull toward the speed
    const a = GRAVITY * dir.y + clamp(HILL_BOOST.gain * (HILL_BOOST.speed - speed), -HILL_BOOST.max, HILL_BOOST.max)
    for (const b of bodies()) b.applyForceToCenter(new Vec2(dir.x * a * b.getMass(), dir.y * a * b.getMass()), true)
    return true
  }

  // His lowest point, m
  function lowest() {
    let y = Infinity
    for (const b of bodies()) for (let f = b.getFixtureList(); f; f = f.getNext()) if (!f.isSensor()) y = Math.min(y, f.getAABB(0).lowerBound.y)
    return y
  }

  // Off the edge. The ground (finale.js) is set up under where he'll be
  // after AIRTIME: the camera keeps him FLY_AT down the screen and in the
  // middle of it, so its top is right where his bottom will be
  function launch() {
    fin = { at: now, smashAt: null, stop: null, ended: false, vx: 0, vy: 0, fall: 0, stale: new Set([...held.left, ...held.right]) }
    babo.body.setAngularDamping(0)
    const p = babo.body.getPosition()
    let y = lowest()
    let vy = babo.body.getLinearVelocity().y
    for (let t = 0; t < AIRTIME; t += STEP) {
      vy -= GRAVITY * STEP
      if (vy < 0) vy += GRAVITY * (vy / FLY_TERMINAL) ** 2 * STEP
      y += vy * STEP
    }
    const surface = FLY_AT * view.h + BOTTOM * view.k // px down the screen, with the ground in its place
    floor.show(surface)
    fin.top = y + surface / view.k // the world height of the screen's top, with it in its place
    fin.across = 0.5
    fin.fromAcross = clamp((p.x - cam.x) / view.width, 0, 1)
    onLaunch()
  }

  // Each physics step in the air: A / D spin him; drag caps his fall, at
  // the one speed all the way down (through the ground too: anything else
  // looks like he speeds up for no reason)
  function fly() {
    const input = fin.stop ? 0 : spinInput()
    const w = babo.body.getAngularVelocity()
    const rate = input ? SPIN_RATE : SPIN_COAST
    babo.body.setAngularVelocity(w + (input * SPIN - w) * (1 - Math.exp(-STEP * rate)))
    const terminal = FLY_TERMINAL
    for (const b of bodies()) {
      const vel = b.getLinearVelocity()
      const vy = vel.y < 0 ? vel.y + GRAVITY * (vel.y / terminal) ** 2 * STEP : vel.y
      b.setLinearVelocity(new Vec2(vel.x * Math.exp(-STEP * 0.1), vy))
    }
  }

  // Following him down, his place across the screen easing over to the
  // middle of the ground, and on through it with the pieces. Then the
  // camera slows to a stop, evenly, from the speed it was going, exactly
  // where the opening screen is framed, and he falls on out of the bottom
  function finaleCamera(dt) {
    if (!dt) return
    const before = cam.y
    followOrStop(dt)
    fin.fall = Math.max(0, ((before - cam.y) / dt) * view.k) // px/s
  }
  function followOrStop(dt) {
    if (fin.stop) {
      const { x0, y0, vx, y1, T, Tx, at } = fin.stop
      const s = Math.min(1, (now - at) / T)
      const sx = Math.min(1, (now - at) / Tx)
      cam.x = x0 + vx * Tx * (sx - (sx * sx) / 2)
      cam.y = y0 + (y1 - y0) * (2 * s - s * s)
      return
    }
    if (!babo) return
    const p = babo.body.getPosition()
    const v = babo.body.getLinearVelocity()
    const ease = 1 - Math.exp(-(now - fin.at) * 1.6)
    const across = fin.fromAcross + (fin.across - fin.fromAcross) * ease
    // Aimed ahead by how much the easing lags, so he sits right where it says
    const RX = 3
    const RY = 6
    const tx = p.x + v.x / RX - view.width * across
    const ty = p.y + v.y / RY - (view.groundY - FLY_AT * view.h) / view.k
    const x0 = cam.x
    const y0 = cam.y
    cam.x += (tx - cam.x) * (1 - Math.exp(-dt * RX))
    cam.y += (ty - cam.y) * (1 - Math.exp(-dt * RY))
    fin.vx = (cam.x - x0) / dt
    fin.vy = (cam.y - y0) / dt
  }

  // Through the ground: the pieces spring apart and fall with him
  function smash() {
    fin.smashAt = now
    const v = babo.body.getLinearVelocity()
    shake.kick(14)
    driveAudio.smash()
    const [x, y] = toScreen(babo.body.getPosition().x, lowest())
    floor.smash({ x, y }, -v.y * view.k, { fall: FALL_TOGETHER, stop: STOP_T })
  }

  // The camera stops, evenly from the speed it's going; sideways sooner
  function stopCamera() {
    const y1 = cam.y + (fin.vy * STOP_T) / 2
    fin.stop = { at: now, x0: cam.x, y0: cam.y, vx: fin.vx, y1, T: STOP_T, Tx: STOP_T * 0.6 }
    onStop()
  }

  // Where he's drawn, for the pieces to bump into: the middle of his body,
  // on screen, his angle (clockwise), and his size, px
  function baboOnScreen() {
    const c = babo.body.getWorldPoint(new Vec2(0, 0.38))
    const [x, y] = toScreen(c.x, c.y)
    return { x, y, a: -babo.body.getAngle(), w: 1.7 * view.k, h: 0.95 * view.k }
  }

  // Every frame, once he's off the edge
  function updateFinale(dt) {
    if (!fin.smashAt) floor.setOffset((viewTop() - fin.top) * view.k)
    floor.update(dt, fin.fall, fin.smashAt && babo ? baboOnScreen() : null)
    if (!fin.smashAt) {
      // His bottom reaching the ground's top, where he is across the screen
      const [x, y] = toScreen(babo.body.getPosition().x, lowest())
      if (y >= floor.surfaceAt(x) || now - fin.at > AIRTIME + 2) smash()
      return
    }
    if (!fin.stop && now - fin.smashAt > FALL_TOGETHER) stopCamera()
    if (fin.ended || !fin.stop) return
    // The camera's stopped, he's out of the bottom of the screen and they're
    // all off the top: a moment of the empty screen, then the opening
    const out = toScreen(0, babo.body.getPosition().y + TOP + 0.6)[1] > view.h + 20
    if (!fin.emptyAt && now - fin.stop.at > fin.stop.T && out && (floor.gone() || !floor.ok)) fin.emptyAt = now
    if (!fin.emptyAt && now - fin.stop.at > 4) fin.emptyAt = now
    if (fin.emptyAt && now - fin.emptyAt > EMPTY) {
      fin.ended = true
      onEnd()
    }
  }

  // ---------- Loop ----------

  function tick(t) {
    frame = requestAnimationFrame(tick)
    const dt = Math.min((t - last) / 1000, 1 / 20)
    last = t
    now += dt

    if (riseAt !== null && builtAt === null && now >= riseAt + RISE_TIME * 0.5) scheduleFirst()
    if (builtAt !== null) buildAhead()
    for (const [f, at] of builds)
      if (now >= at && !popped.has(f)) {
        popped.add(f)
        driveAudio.pop()
      }
    if (phase === 'course' && builtAt !== null && now >= builtAt) onBuilt()
    spawnCones()
    updateCones()

    if (babo) {
      acc += dt
      let n = 0
      while (acc >= STEP && n++ < 8) {
        physicsStep()
        acc -= STEP
      }
      acc = Math.min(acc, STEP)
      updateBabo(dt)
      driveAudio.update({
        speed: babo.body.getLinearVelocity().length(),
        throttle: phase === 'drive' && !fin ? throttle() : 0,
        grounded: babo.grounded(),
        flying: !!fin,
        fall: Math.max(0, -babo.body.getLinearVelocity().y),
      })
      if (phase === 'drive' && !fin && babo.body.getPosition().x < FINALE.edgeX - 0.3) launch()
      if (phase === 'drive' && !fin) lidar.scan(babo.body, dt, now)
    } else if (cones.length) world.step(dt, 8, 3)
    shake.update(dt)

    updateCamera(dt, false)
    if (fin) updateFinale(dt)
    draw()
    placeKeys(dt)
    placeStory()
  }
  frame = requestAnimationFrame(tick)

  // Dev only: where Babo is, for poking at from the console
  if (import.meta.env.DEV)
    window.__drive = {
      get babo() {
        if (!babo) return null
        const p = babo.body.getPosition()
        const v = babo.body.getLinearVelocity()
        const a = babo.body.getAngle()
        return { x: +p.x.toFixed(2), y: +p.y.toFixed(2), deg: Math.round((Math.atan2(Math.sin(a), Math.cos(a)) * 180) / Math.PI), vx: +v.x.toFixed(2), wheels: babo.grounded(), travel: babo.wheels.map((w) => +w.joint.getJointTranslation().toFixed(3)) }
      },
      cam,
      scrapes,
      trace: null, // set to [] to record every physics step: x, y, vx, vy, deg, wheels down, powered, loop (0 off, 1 armed, 2 past)
      get lidar() {
        return lidar.count()
      },
      get plank() {
        return Math.round((seesaw.plank.getAngle() * 180) / Math.PI)
      },
      seesaw,
      // Dev: what he's touching, and the loop's state
      get touching() {
        if (!babo) return null
        const name = (f) => (f.getFilterCategoryBits() === 0x0010 ? 'loop' : f.getBody() === ground ? 'ground' : f.getBody().getType())
        const of = (b, tag) => {
          const out = []
          for (let c = b.getContactList(); c; c = c.next) {
            if (!c.contact.isTouching()) continue
            const mine = c.contact.getFixtureA().getBody() === b ? c.contact.getFixtureA() : c.contact.getFixtureB()
            const theirs = mine === c.contact.getFixtureA() ? c.contact.getFixtureB() : c.contact.getFixtureA()
            if (mine.isSensor()) continue
            out.push(`${tag}:${name(theirs)}${c.contact.isEnabled() ? '' : '(off)'}`)
          }
          return out
        }
        return [...of(babo.body, 'body'), ...babo.wheels.flatMap((w, i) => of(w.wheel, 'w' + i))].join(' ') + ` | loop ${JSON.stringify({ ...loop.state, rail: loop.state.rail && +loop.state.rail.phi.toFixed(2) })}`
      },

      // GO LEFT's left and right edges on screen, in CSS px
      get hint() {
        if (hint.at === null || !etched) return null
        const [cx, cy] = toScreen(hint.x, hint.y)
        const h = (HINT.size * view.k * 0.75) / 2
        return { left: Math.round(cx - etched.width / 2), right: Math.round(cx + etched.width / 2), top: Math.round(cy - h), bottom: Math.round(cy + h) }
      },
    }

  return {
    setPhase(next) {
      if (next === phase) return
      phase = next
      if (phase === 'course' && riseAt === null) {
        updateCamera(0, true)
        riseAt = now
        driveAudio.start()
        driveAudio.rise()
      }
      if (phase === 'babo' && !babo) dropBabo()
      if (phase === 'drive' && hint.at === null) layOutStart()
      if (!DRIVING.has(phase)) releaseAll()
    },
    destroy() {
      cancelAnimationFrame(frame)
      driveAudio.stop()
      observer.disconnect()
      floor.reset()
      for (const el of [...story, nameplate]) el?.classList.remove('is-shown', 'is-near')
      for (const [el, type, fn] of listeners) el.removeEventListener(type, fn)
    },
  }
}
