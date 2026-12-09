// Where the projects stand, and how they arrive.
//
// They stand round a cream turntable on the opening's yellow paint, rank 1
// first. Scrolling turns the table to bring each one to the front for its
// chapter, so a close-up only ever has one project in it; the next one waits
// out of frame on the right and comes round in turn.
import { scroll, smooth, easeInOut } from './scroll.js'
import { CHAPTERS } from './projects.js'

export const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

export const ORDER = ['peel', 'babo', 'constellar', 'bananavinci']
export const RING = 1.85 // where they stand, from the table's centre
export const TABLE_R = 2.6
export const TABLE_H = 0.07
// Each one's place on the table: a quarter turn apart, facing out
export const SLOT = Object.fromEntries(ORDER.map((id, i) => [id, { angle: (i * Math.PI) / 2, n: i + 1 }]))
export const slotPosition = (id) => {
  const a = SLOT[id].angle
  return [Math.sin(a) * RING, TABLE_H, Math.cos(a) * RING]
}
// The front of the table, where the project being read about stands
export const FRONT = [0, TABLE_H, RING]

// How far Babo drives in his chapter: left, across the front of the table
export const DRIVE = 1.25

// The table's turn for a chapter: the lineup and the end show rank 1 in
// front, each project chapter shows its own. Between chapters it turns in
// the last stretch of the outgoing one, with the camera.
const TURN = CHAPTERS.map((id) => (SLOT[id] ? -SLOT[id].angle : 0))
// The lineup sees the table from a corner, so all four stand clear of each
// other; the end comes round to the same view a full turn on
TURN[0] = -Math.PI / 4
TURN[TURN.length - 1] = -2 * Math.PI - Math.PI / 4
export function tableTurn(c) {
  const i = Math.min(TURN.length - 1, Math.max(0, Math.floor(c)))
  const f = c - i
  const a = TURN[i]
  const b = TURN[Math.min(TURN.length - 1, i + 1)]
  const w = reduced ? (f > 0.86 ? 1 : 0) : easeInOut(smooth(0.7, 1, f))
  return a + (b - a) * w
}

// The entrance: once the section has nearly filled the screen, the table
// drops onto the paint, then each project drops onto the table one after
// another, like the opening's letters, landing with a short bounce. Height
// above its resting place for piece n (0 = the table) at time t.
const G = 15 // units/s²
const H = 3.6 // drop height
const STAGGER = 0.16
const REST = 0.28 // restitution
let dropAt = null
export function drop(n, now) {
  if (reduced) return { y: 0, tilt: 0 }
  if (dropAt === null) {
    if (scroll.enter < 0.72) return { y: H * 3, tilt: 0 }
    dropAt = now
  }
  let t = now - dropAt - (n === 0 ? 0 : 0.35 + n * STAGGER)
  if (t <= 0) return { y: H * 3, tilt: 0 }
  const tFall = Math.sqrt((2 * H) / G)
  if (t < tFall) return { y: H - 0.5 * G * t * t, tilt: 0 }
  t -= tFall
  let v = G * tFall * (n === 0 ? 0.12 : REST)
  for (let b = 0; b < 3; b++) {
    const tb = (2 * v) / G
    if (t < tb) return { y: v * t - 0.5 * G * t * t, tilt: Math.sin((t / tb) * Math.PI) * 0.05 * (b === 0 ? 1 : 0.4) }
    t -= tb
    v *= REST
  }
  return { y: 0, tilt: 0 }
}
// When the table landed (s after the drop began): the camera takes a small jolt
export const TABLE_LANDS = Math.sqrt((2 * H) / G)
export const dropStarted = () => dropAt
