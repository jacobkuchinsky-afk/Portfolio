// Scene 4's skatepark, side on. Metres, y up, the flat ground at y = 0.
// Babo is 1.6 m long in this world (Box2D likes bodies of about 0.1–10 m);
// everything else is sized to him. He faces left, so it all lies to his
// left, from the start at the right-hand edge of the screen:
//
//   cliff · the big hill · kicker · floating half loop and its half ramp · whoops · bowl · cones ·
//   seesaw · funbox · two rollers · start |
//
// It's laid out below in distance ahead of the start line (x = 0), then
// turned round. Each piece is a polyline along its top surface. The physics
// joins them into one chain (flat ground between them is implied); the
// drawing builds each piece in on its own as it comes into view.

const TAU = Math.PI * 2
const STEP = 0.05 // m between samples along curves

const range = (x0, x1, f) => {
  const n = Math.max(2, Math.ceil((x1 - x0) / STEP))
  return Array.from({ length: n + 1 }, (_, i) => {
    const x = x0 + ((x1 - x0) * i) / n
    return [x, f(x)]
  })
}

// Arc around (cx, cy) from angle a0 to a1 (radians, anticlockwise from +x)
const arc = (cx, cy, r, a0, a1) => {
  const n = Math.max(2, Math.ceil((Math.abs(a1 - a0) * r) / STEP))
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
  })
}

// Up from flat to h over `len`, level at both ends, steepest in the middle
// (max slope 2h/len)
const ease = (t) => t - Math.sin(TAU * t) / TAU

// A rounded bump (or dip, for negative h) `w` wide: max slope πh/w, and
// tightest curve (radius) w²/(2π²h), at its top (or bottom)
const bump = (x0, w, h) => range(x0, x0 + w, (x) => (h * (1 - Math.cos((TAU * (x - x0)) / w))) / 2)

// Rounds off the sharp corner at `at`, between the straight runs coming in
// from `from` and going out to `to`, over `r` metres each side
function corner(from, at, to, r) {
  const unit = ([x, y], [x2, y2]) => {
    const l = Math.hypot(x2 - x, y2 - y)
    return [(x2 - x) / l, (y2 - y) / l]
  }
  const [ix, iy] = unit(at, from)
  const [ox, oy] = unit(at, to)
  const a = [at[0] + ix * r, at[1] + iy * r]
  const b = [at[0] + ox * r, at[1] + oy * r]
  const n = Math.max(4, Math.ceil((2 * r) / STEP))
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    const u = 1 - t
    return [u * u * a[0] + 2 * u * t * at[0] + t * t * b[0], u * u * a[1] + 2 * u * t * at[1] + t * t * b[1]]
  })
}

// Nothing in the course bends tighter than Babo can roll over without his
// belly touching (about 0.9 m across 0.87 m between his axles, with his
// long-travel suspension squashed), and no corner is sharp

// A kicker: a circular transition rising from the ground at `at` to a lip
// `height` up at `angle`, rounded over `round` m each side of the lip (the
// arc stops where the rounding starts), then a back sloping down to the
// ground `run` m on, rounded into it. Not much steeper than 30° at the back,
// or he can't back up over it
function kicker({ at, angle, height, run, round = 0.7 }) {
  const r = height / (1 - Math.cos(angle))
  const lip = [at + r * Math.sin(angle), height]
  const foot = [lip[0] + run, 0]
  const curve = arc(at, r, r, 1.5 * Math.PI, 1.5 * Math.PI + angle - round / r)
  return {
    lip,
    points: [...curve, ...corner(curve.at(-1), lip, foot, round).slice(1), ...corner(lip, foot, [foot[0] + 2, 0], 0.5).slice(1)],
  }
}

// The kicker near the end: up to a 41° lip, 0.9 m up
const KICK = kicker({ at: 57, angle: Math.asin(2.4 / 3.65), height: 0.9, run: 1.6 })

// The end of the park (scene 5): a big hill, held A boosting him up it
// (engine.js), curving up from the ground into a long straight 32° climb that
// stops dead at the top: the edge of a cliff. He launches off it into the
// open, and the cliff's face drops away under him, out of sight. Stepped and
// jagged, a few ledges sticking out, all in the ground's dark
const HILL = { at: 63, curve: 6, angle: (32 * Math.PI) / 180, height: 4.5 }
const HILL_ARC = arc(HILL.at, HILL.curve, HILL.curve, 1.5 * Math.PI, 1.5 * Math.PI + HILL.angle)
const HILL_BEND = HILL_ARC.at(-1)
const EDGE = HILL_BEND[0] + (HILL.height - HILL_BEND[1]) / Math.tan(HILL.angle) // m ahead: the cliff's edge
const CLIFF_DEPTH = 70 // m: the face goes down this far below the ground (well past anything on screen)
// The face, from the edge down: [m further out past the edge, m down from
// the top]. Ledges every metre or two, some of them sticking out, the rest
// cut back under them; deterministic, the same every visit
function cliffFace() {
  let seed = 51
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const face = [[0, 0], [-0.12, 0.3], [0.08, 0.75], [-0.18, 1.05]]
  let down = 1.05
  let out = -0.18
  while (down < HILL.height + CLIFF_DEPTH) {
    const step = 0.9 + rand() * 1.6
    const ledge = rand() < 0.45
    // A ledge: out a little, flat, then cut back in under it
    if (ledge) {
      const lip = 0.2 + rand() * 0.35
      face.push([out + lip, down + 0.12], [out + lip - 0.05, down + 0.32])
      out = out + lip - 0.3 - rand() * 0.25
      face.push([out, down + 0.5])
      down += 0.5
    }
    out = Math.max(-0.7, Math.min(0.35, out + (rand() - 0.55) * 0.5))
    down += step
    face.push([out, down])
  }
  return face
}
export const CLIFF_FACE = cliffFace()

// The start: the right-hand edge of the screen, where the view stops
// scrolling. An invisible wall there keeps him from backing off it
export const START_X = 2.5

// The seesaw: a plank on a pivot (src/scene4/drive/props.js makes it).
// Where the pivot is, metres ahead, and the plank's shape
export const SEESAW = { at: 20.6, pivot: 0.6, half: 2.3, thick: 0.12, tip: 0.4, limit: (14.5 * Math.PI) / 180 }

// The jump into the floating half loop. A half ramp (no back to it: it
// curves up to its lip and stops) arcs up steeply; held, his key boosts him
// up it, and he flies off its lip high into the air. Where his flight tops
// out, going level, a loop floating in mid-air catches him at its bottom: up
// its far side, over its top upside down, down its near side, and there it
// ends, pointing straight down, and drops him back to the ground. Held, his
// key takes him round at the speed he flew in with (props.js); let go and he
// falls out, and lands on his wheels. It all floats well over his head, so he
// can drive back under it, and the half ramp is solid only from the front:
// coming back he drives through it
const deg = (d) => (d * Math.PI) / 180
export const LOOP = {
  ramp: 41.2, // m ahead: where the half ramp starts rising
  curve: 3.4, // m: the radius it curves up over
  angle: deg(52), // its lip's angle
  // The loop's bottom, from the lip: about where his flight tops out (and
  // its end, straight down, comes out ahead of the lip, over the ground)
  reach: 1.75, // m on
  rise: 0.75, // m up
  r: 1.25, // m: the loop's radius, inside
  tail: 0.35, // m: its end, straight down
  thick: 0.12, // m: everything floating is this thick
}
const RAMP = arc(LOOP.ramp, LOOP.curve, LOOP.curve, 1.5 * Math.PI, 1.5 * Math.PI + LOOP.angle)
const RAMP_LIP = RAMP.at(-1)
const LOOP_AT = RAMP_LIP[0] + LOOP.reach // the loop's bottom, metres ahead
LOOP.bottom = RAMP_LIP[1] + LOOP.rise // and how high it floats
LOOP.top = LOOP.bottom + 2 * (LOOP.r + LOOP.thick)

// The half ramp's face and the loop, in world x, each a polyline in the
// order he rides them heading left: the ramp's face (foot to lip), the loop
// from its bottom up its far (left) side, then over its top and down its near
// side to where it points straight down, and its end, straight down
export function loopPieces() {
  const cx = -LOOP_AT
  const cy = LOOP.bottom + LOOP.r
  const q = (a0, a1) => arc(cx, cy, LOOP.r, a0, a1)
  return {
    centre: [cx, cy],
    rampX: -LOOP.ramp,
    lipX: -RAMP_LIP[0],
    ramp: RAMP.map(([d, y]) => [-d, y]),
    up: q(1.5 * Math.PI, Math.PI), // the bottom round to the far side
    over: q(Math.PI, 0), // the far side over the top to the near side
    down: [[cx + LOOP.r, cy], [cx + LOOP.r, cy - LOOP.tail]], // the end, straight down
  }
}

// Distance ahead, laid out left to right. kind: 'up' grows up out of the
// ground · 'ramp' too, but isn't part of the ground (props.js makes it) ·
// 'dip' sinks into it · 'cones' drops its cones in · 'seesaw' and
// 'loop' put their pieces in (the ground stays as it is under them)
const AHEAD = [
  { id: 'roller-1', kind: 'up', points: bump(4.8, 2.3, 0.22) },
  { id: 'roller-2', kind: 'up', points: bump(7.5, 2.3, 0.22) },
  {
    id: 'funbox',
    kind: 'up',
    points: [
      ...range(10, 13, (x) => 0.8 * ease((x - 10) / 3)),
      ...range(13.6, 16.6, (x) => 0.8 * (1 - ease((x - 13.6) / 3))),
    ],
  },
  { id: 'seesaw', kind: 'seesaw', points: [[SEESAW.at - 2.4, 0], [SEESAW.at + 2.4, 0]] },
  { id: 'cones', kind: 'cones', points: [[24.6, 0], [26.5, 0]], cones: [25.0, 26.1] },
  { id: 'bowl', kind: 'dip', points: bump(27.3, 7.2, -1.3) },
  { id: 'whoop-1', kind: 'up', points: bump(35.6, 1.6, 0.14) },
  { id: 'whoop-2', kind: 'up', points: bump(37.25, 1.6, 0.14) },
  { id: 'whoop-3', kind: 'up', points: bump(38.9, 1.6, 0.14) },
  { id: 'half-ramp', kind: 'ramp', points: [...RAMP, [RAMP_LIP[0], 0]] },
  { id: 'loop', kind: 'loop', points: [[LOOP_AT - LOOP.r - LOOP.thick, 0], [LOOP_AT + LOOP.r + LOOP.thick, 0]] },
  { id: 'kicker', kind: 'up', points: KICK.points },
  { id: 'hill', kind: 'up', points: [...HILL_ARC, [EDGE, HILL.height]] },
  // From the edge down its face, to deep under the ground
  { id: 'cliff', kind: 'cliff', points: CLIFF_FACE.map(([out, down]) => [EDGE + out, HILL.height - down]) },
]

// Turned round to run off to the left: x = -distance ahead, still in order of x
export const FEATURES = AHEAD.map((f) => ({
  ...f,
  points: f.points.map(([d, y]) => [-d, y]).reverse(),
  cones: f.cones?.map((d) => -d),
})).reverse()
export const SEESAW_X = -SEESAW.at

for (const f of FEATURES) {
  const xs = f.points.map(([x]) => x)
  f.x0 = Math.min(...xs)
  f.x1 = Math.max(...xs)
}

// The hill and the cliff, in world x: where the hill starts rising, and the
// edge he launches off
export const FINALE = { footX: -HILL.at, edgeX: -EDGE, top: HILL.height, angle: HILL.angle }

// Babo's story (src/content/babo.js), set into the face of the ground: where
// each panel's centre sits, in metres ahead of the start, spread down the
// course (a panel is up to ~4.1 m wide, so keep them 5 m or more apart) and
// clear of the bowl (27.3–34.5 m), which cuts into the ground where they'd go
export const STORY_X = [9.5, 14.6, 19.7, 24.8, 38.8, 47.6, 53.6, 59.6].map((d) => -d)
export const STORY_TOP = -0.3 // m: their tops, below the surface

// How far the view may scroll each way: to well past the cliff's edge (the
// open air beyond it is in view as he comes up the hill), and no further
// right than the start
export const VIEW_MIN_X = -EDGE - 9
export const VIEW_MAX_X = START_X

// The ground's surface, from the foot of the cliff's face up it, then all
// the way to the start's (invisible) wall, for the physics: one chain
export function groundChain() {
  const points = []
  for (const f of FEATURES) if (f.kind === 'up' || f.kind === 'dip' || f.kind === 'cliff') points.push(...f.points)
  points.push([START_X, 0], [START_X, 40]) // the start's wall: taller than the screen
  // Box2D rejects vertices closer together than its slop
  return points.filter((p, i) => i === 0 || Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) > 0.01)
}

// A traffic cone, in its own frame (base centre at 0, 0): the base plate and
// the cone, and the reflective band round it
export const CONE = {
  base: { hw: 0.22, h: 0.05 },
  body: [[-0.17, 0.05], [0.17, 0.05], [0.045, 0.52], [-0.045, 0.52]],
  band: [0.22, 0.32], // heights of the band's bottom and top
}
