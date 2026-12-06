// Runs the intro's physics once, here, and saves the result as keyframes the
// page just plays back (src/intro/intro.js). Played back rather than
// simulated live, so:
//  - it's the same fall on every visit and every screen, only scaled
//  - it stays smooth while the page is busy loading: transform keyframes run
//    on the browser's compositor, not the main thread the 3D scene is
//    loading on
//  - nothing ships: planck (a port of Box2D) is only needed here
//
//   npm run bake:intro        (after scripts/intro/glyphs.py if the words change)
//
// Units: ems of the words' font size, y up, the floor at y = 0.

import fs from 'node:fs'
import path from 'node:path'
import { World, Box, Circle, Edge, Polygon } from 'planck'

const ROOT = path.resolve(import.meta.dirname, '../..')
const glyphs = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/intro/glyphs.json'), 'utf8'))
const logos = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/intro/logos.json'), 'utf8'))
const OUT = path.join(ROOT, 'src/intro/baked.json')

const STEP = 1 / 480 // small steps: crisp, repeatable contacts
const SAMPLE = 1 / 60 // keyframes are taken at 60 fps, then thinned out
const SKIN = 0.012 // Box2D keeps shapes this far apart: allowed for, so gaps are what PAD says
const PAD = 0.024 // each letter's box reaches this far past its ink: a hairline of yellow where words rest on each other

// ---------- The pile ----------

const G = 34 // em/s²: heavy, quick drops at the size the words are shown
const DROP_Y = 9 // starts this far above the floor: off the top of any screen

// The logos land first, in an uneven row, and "Jacob" comes down across
// their tops and balances there; "Hi." and "I'm" drop onto its letters.
// `x` is each one's centre when it starts falling, `at` when it's let go
// (s), `spin` its starting angle (degrees, + = counter-clockwise), `drag`
// air resistance (the small words come down gentler, so they stay where they
// land). Logos are `height` ems tall, in logos.json's order (GitHub,
// YouTube, LinkedIn); words are `size` × the font, in glyphs.json's order
// (Hi., I'm, Jacob)
const LOGOS = [
  { height: 1.2, x: -1.56, at: 0.1, spin: -14, drag: 3 },
  { height: 1.0, x: 0, at: 0, spin: 1.5, drag: 3 },
  { height: 1.03, x: 1.7, at: 0.2, spin: -2, drag: 3 },
]
const WORDS_AT = 0.55 // the words start once the logos are on their way
const WORDS = [
  { size: 1, x: -1.55, at: WORDS_AT + 0.36, spin: -0.8, drag: 2.2 },
  { size: 1, x: 0.14, at: WORDS_AT + 0.7, spin: 0.9, drag: 2.2 },
  { size: 1.45, x: 0, at: WORDS_AT, spin: 1.2, drag: 1.6 },
]
const MATERIAL = { density: 1, friction: 0.9, restitution: 0.1 }
const LOGO_MATERIAL = { density: 1.6, friction: 0.9, restitution: 0.04 } // a little heavier than the words: a firm base
const PILE_FOR = 3.6 // seconds simulated

function bakePile() {
  const world = new World({ gravity: { x: 0, y: -G } })
  world.createBody().createFixture({ shape: new Edge({ x: -40, y: 0 }, { x: 40, y: 0 }), friction: 1 })
  const dynamic = (spec, cy, angularDamping) =>
    world.createBody({
      type: 'dynamic',
      position: { x: spec.x, y: DROP_Y + cy },
      angle: (spec.spin * Math.PI) / 180,
      angularDamping, // settles in a rock or two, not a long wobble
      linearDamping: spec.drag ?? 0,
      active: false,
    })

  // A logo's body is centred on its box: a circle for GitHub's round mark, a
  // block with its corners cut back for the others, so they can rock a little
  const logoBodies = LOGOS.map((spec, i) => {
    const logo = logos.logos[i]
    const [x0, y0, x1, y1] = logo.box
    const h = spec.height
    const w = ((x1 - x0) / (y1 - y0)) * h
    const circle = logo.shape === 'circle'
    const body = dynamic(spec, h / 2, 3) // land, rock once and stay
    if (circle) body.createFixture({ shape: new Circle(w / 2 + PAD), ...LOGO_MATERIAL })
    else {
      const hx = w / 2 + PAD - SKIN
      const hy = h / 2 + PAD - SKIN
      const c = (logo.round ?? 0) * h
      const corners = [
        [-hx + c, -hy], [hx - c, -hy], [hx, -hy + c], [hx, hy - c],
        [hx - c, hy], [-hx + c, hy], [-hx, hy - c], [-hx, -hy + c],
      ]
      body.createFixture({ shape: new Polygon(corners.map(([x, y]) => ({ x, y }))), ...LOGO_MATERIAL })
    }
    return { body, at: spec.at, size: h, width: w, height: h, keys: [], name: logo.name }
  })

  const wordBodies = WORDS.map((w, i) => {
    const word = glyphs.words[i]
    const [x0, y0, x1, y1] = word.box.map((v) => v * w.size)
    // The body's origin is the centre of the word's ink
    const cx = (x0 + x1) / 2
    const cy = (y0 + y1) / 2
    const body = dynamic(w, cy, 1.2)
    // One box per letter, so words rest on the letters themselves (a full
    // stop is low, an m is tall), not on the word's outline
    for (const [lx0, ly0, lx1, ly1] of word.letters.map((b) => b.map((v) => v * w.size))) {
      const hx = (lx1 - lx0) / 2 + PAD - SKIN
      const hy = (ly1 - ly0) / 2 + PAD - SKIN
      body.createFixture({ shape: new Box(hx, hy, { x: (lx0 + lx1) / 2 - cx, y: (ly0 + ly1) / 2 - cy }, 0), ...MATERIAL })
    }
    return { body, at: w.at, size: w.size, width: x1 - x0, height: y1 - y0, keys: [], text: word.text }
  })
  const bodies = [...logoBodies, ...wordBodies]

  let t = 0
  let next = 0
  while (t <= PILE_FOR + 1e-9) {
    for (const b of bodies) if (!b.body.isActive() && t >= b.at) b.body.setActive(true)
    if (t >= next - 1e-9) {
      for (const b of bodies) {
        const p = b.body.getPosition()
        b.keys.push([t, p.x, p.y, (b.body.getAngle() * 180) / Math.PI])
      }
      next += SAMPLE
    }
    world.step(STEP, 10, 6)
    t += STEP
  }

  // Centre the resting pile on x = 0
  let left = Infinity
  let right = -Infinity
  let top = 0
  for (const b of bodies) {
    for (let f = b.body.getFixtureList(); f; f = f.getNext()) {
      const aabb = f.getAABB(0)
      left = Math.min(left, aabb.lowerBound.x)
      right = Math.max(right, aabb.upperBound.x)
      top = Math.max(top, aabb.upperBound.y)
    }
  }
  const mid = (left + right) / 2
  for (const b of bodies) for (const k of b.keys) k[1] -= mid

  // When everything has come to rest: the last moment anything still moves visibly
  let settled = 0
  for (const b of bodies) {
    const end = b.keys.at(-1)
    for (const k of b.keys) {
      const moved = Math.hypot(k[1] - end[1], k[2] - end[2]) + Math.abs(k[3] - end[3]) * 0.02
      if (moved > 0.004) settled = Math.max(settled, k[0])
    }
  }

  // For checking the pile by eye (SHAPES=file npm run bake:intro): every
  // body's outline in its own frame, and its path
  if (process.env.SHAPES) {
    const shapes = bodies.map((b) => {
      const parts = []
      for (let f = b.body.getFixtureList(); f; f = f.getNext()) {
        const s = f.getShape()
        if (s.getType() === 'circle') parts.push({ r: s.getRadius(), c: [s.getCenter().x, s.getCenter().y] })
        else if (s.getType() === 'polygon') parts.push({ pts: s.m_vertices.map((v) => [v.x, v.y]) })
      }
      return { name: b.name ?? b.text, parts, keys: b.keys }
    })
    fs.writeFileSync(process.env.SHAPES, JSON.stringify(shapes))
  }

  // Where each one's ink box sits relative to its body's origin, in ems
  const out = (b) => ({
    size: round(b.size, 4),
    ink: [round(-b.width / 2, 4), round(-b.height / 2, 4), round(b.width, 4), round(b.height, 4)],
    keys: thin(b.keys.filter((k) => k[0] >= b.at - 1e-9), [0.002, 0.002, 0.15]).map((k) => [round(k[0], 3), round(k[1], 4), round(k[2], 4), round(k[3], 2)]),
    at: b.at,
  })
  return {
    gravity: G,
    width: right - left,
    height: top,
    settled: round(settled, 3),
    landed: bodies.map((b) => round(firstContact(b), 3)),
    logos: logoBodies.map((b) => ({ ...out(b), name: b.name })),
    words: wordBodies.map((b) => ({ ...out(b), text: b.text })),
  }
}

// When something first touches down: its fall stops being a straight drop
function firstContact(b) {
  for (let i = 2; i < b.keys.length; i++) {
    const v0 = b.keys[i - 1][2] - b.keys[i - 2][2]
    const v1 = b.keys[i][2] - b.keys[i - 1][2]
    if (b.keys[i][0] > b.at && v1 > v0 + 1e-4) return b.keys[i - 1][0]
  }
  return b.at
}

// ---------- The boarding pass ----------

// Crashes through the top of the screen onto an invisible floor, as if it had
// fallen off a cliff: it comes in already falling fast, tipped a little,
// hits one corner, kicks up, rocks and slaps flat. In pass widths, for a pass
// this wide for its height, from about as high above its spot as the top of
// a laptop screen. intro.js stretches the drop to the real distance (the
// time stays the same: about a quarter of a second to land)
const PASS_ASPECT = 0.42
const PASS_G = 8 // pass widths/s²
const PASS_DROP = 1.3
const PASS_SPEED = 4.2 // pass widths/s, straight down, as it comes in
const PASS_TILT = -2.5 // degrees
const PASS_FOR = 0.85

function bakePass() {
  const world = new World({ gravity: { x: 0, y: -PASS_G } })
  world.createBody().createFixture({ shape: new Edge({ x: -10, y: 0 }, { x: 10, y: 0 }), friction: 0.8 })
  const body = world.createBody({
    type: 'dynamic',
    position: { x: 0, y: PASS_DROP + PASS_ASPECT / 2 },
    angle: (PASS_TILT * Math.PI) / 180,
    linearVelocity: { x: 0, y: -PASS_SPEED },
  })
  body.createFixture({ shape: new Box(0.5 - SKIN / 8, PASS_ASPECT / 2 - SKIN / 8), density: 1, friction: 0.8, restitution: 0.2 })
  const keys = []
  let t = 0
  let next = 0
  while (t <= PASS_FOR + 1e-9) {
    if (t >= next - 1e-9) {
      const p = body.getPosition()
      keys.push([t, p.x, p.y - PASS_ASPECT / 2, (body.getAngle() * 180) / Math.PI])
      next += SAMPLE
    }
    world.step(STEP, 10, 6)
    t += STEP
  }
  const end = keys.at(-1)
  for (const k of keys) {
    k[1] -= end[1]
    k[2] -= end[2]
  }
  return {
    aspect: PASS_ASPECT,
    drop: PASS_DROP,
    keys: thin(keys, [0.0015, 0.0015, 0.1]).map((k) => [round(k[0], 3), round(k[1], 4), round(k[2], 4), round(k[3], 2)]),
  }
}

// ---------- Helpers ----------

const round = (v, d) => Math.round(v * 10 ** d) / 10 ** d

// Drops keyframes that straight-line playback would put back within
// `tolerance` of where they were (Ramer–Douglas–Peucker over time)
function thin(keys, tolerance) {
  if (keys.length < 3) return keys
  const keep = new Array(keys.length).fill(false)
  keep[0] = keep[keys.length - 1] = true
  const stack = [[0, keys.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()
    let worst = -1
    let at = -1
    for (let i = a + 1; i < b; i++) {
      const f = (keys[i][0] - keys[a][0]) / (keys[b][0] - keys[a][0])
      let err = 0
      for (let c = 1; c <= 3; c++) {
        const lerp = keys[a][c] + (keys[b][c] - keys[a][c]) * f
        err = Math.max(err, Math.abs(keys[i][c] - lerp) / tolerance[c - 1])
      }
      if (err > worst) {
        worst = err
        at = i
      }
    }
    if (worst > 1) {
      keep[at] = true
      stack.push([a, at], [at, b])
    }
  }
  return keys.filter((_, i) => keep[i])
}

const baked = { words: bakePile(), pass: bakePass() }
fs.writeFileSync(OUT, JSON.stringify(baked))
const w = baked.words
console.log(`wrote ${path.relative(ROOT, OUT)} (${fs.statSync(OUT).size} bytes)`)
console.log(`pile: ${w.width.toFixed(2)} × ${w.height.toFixed(2)} em, landed at ${w.landed.join(', ')} s, at rest by ${w.settled} s`)
for (const b of [...w.logos, ...w.words]) console.log(`  ${b.name ?? b.text}: ${b.keys.length} keys, rests at`, b.keys.at(-1).slice(1))
console.log(`pass: ${baked.pass.keys.length} keys`)
