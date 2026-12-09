import { useEffect, useRef } from 'react'
import { useFlight, phases } from '../state/useFlight.js'
import { sim, SHOT_TIME } from '../flight/sim.js'
import { crashView } from '../scene/CameraRig.jsx'
import { enemyView } from './Enemy.jsx'

// The enemy's shot: an 8-bit bullet out of its nose, and a pixel burst where
// it hits the engine. Drawn on the enemy's own pixel grid (a canvas of
// sprite-sized pixels stretched over the sky), so it steps and stays crisp
// like the enemy does. It flies at wherever the engine is on screen this
// frame; the fire after the burst is real 3D smoke. Runs on sim time, so it
// lands exactly when the plane is hit.

const COLORS = { W: '#fffbe6', y: '#ffd84d', o: '#ff8a1e', r: '#d8242a' }
// Two frames, flickering
const BULLET = [
  [
    '....ooo....',
    '..ooyyyoo..',
    '.oyyyyyyyo.',
    '.oyyWWWyyo.',
    'oyyWWWWWyyo',
    'oyyWWWWWyyo',
    'oyyWWWWWyyo',
    '.oyyWWWyyo.',
    '.oyyyyyyyo.',
    '..ooyyyoo..',
    '....ooo....',
  ],
  [
    '....rrr....',
    '..rrooorr..',
    '.rooooooor.',
    '.rooyyyoor.',
    'rooyyWyyoor',
    'rooyWWWyoor',
    'rooyyWyyoor',
    '.rooyyyoor.',
    '.rooooooor.',
    '..rrooorr..',
    '....rrr....',
  ],
]
const TRAIL = [
  ['.o.', 'ooo', '.o.'],
  ['rr', 'rr'],
] // two dots behind it, smaller and redder
const FLICKER = 0.06 // seconds per bullet frame

// The burst, drawn from a rule for each pixel: a white flash, a ring
// breaking up, then scattered embers. Each pixel also gets a fixed random
// 0-7, to break the ring and scatter the embers
const R = 10
const noise = (x, y) => (Math.imul(x + 11, 374761393) ^ Math.imul(y + 17, 668265263)) >>> 29
function sprite(paint) {
  const rows = []
  for (let y = -R; y <= R; y++) {
    let row = ''
    for (let x = -R; x <= R; x++) row += paint(x, y, Math.hypot(x, y), noise(x, y)) ?? '.'
    rows.push(row)
  }
  return rows
}
const BURST = [
  sprite((x, y, d) => {
    if (d < 2.5) return 'W'
    if (d < 4.6) return 'y'
    if ((x === 0 || y === 0) && d < 7.5) return d < 6 ? 'W' : 'y'
    if (Math.abs(x) === Math.abs(y) && d < 6) return 'o'
  }),
  sprite((x, y, d, n) => {
    if (d < 1.5) return 'y'
    if (d > 5 && d < 7.6) return n < 2 ? null : d < 6.3 ? 'y' : 'o'
    if ((x === 0 || y === 0 || Math.abs(x) === Math.abs(y)) && d > 8 && d < 10) return 'o'
  }),
  sprite((x, y, d, n) => {
    if (d > 7 && d < 10.5 && n < 2) return d < 9 ? 'o' : 'r'
    if (d > 4 && d < 6 && n === 5) return 'r'
  }),
]
const BURST_FRAME = 0.08 // seconds per burst frame
const SHOWN = phases('shot', 'hit')

// A sprite centred on (x, y), in grid pixels
function draw(ctx, sprite, x, y) {
  const left = Math.round(x - sprite[0].length / 2)
  const top = Math.round(y - sprite.length / 2)
  sprite.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === '.') continue
      ctx.fillStyle = COLORS[row[i]]
      ctx.fillRect(left + i, top + j, 1, 1)
    }
  })
}

export function Bullet() {
  const phase = useFlight((s) => s.phase)
  const shown = SHOWN.has(phase)
  const ref = useRef(null)

  useEffect(() => {
    if (!shown) return
    const el = ref.current
    const sky = el.parentElement
    const ctx = el.getContext('2d')
    let from = null
    let raf = 0
    const frame = () => {
      raf = requestAnimationFrame(frame)
      const s = enemyView.scale
      const cw = Math.ceil(sky.clientWidth / s)
      const ch = Math.ceil(sky.clientHeight / s)
      if (el.width !== cw || el.height !== ch) {
        el.width = cw
        el.height = ch
      }
      el.style.width = `${cw * s}px`
      el.style.height = `${ch * s}px`
      ctx.clearRect(0, 0, cw, ch)

      const t = sim.shotAt === null ? -1 : sim.clock - sim.shotAt
      const to = crashView.engine
      if (t < 0) return
      if (t < SHOT_TIME) {
        // Straight from where it left the enemy's nose to the engine, arriving as the plane's hit
        from ??= { ...enemyView.muzzle }
        const at = (f) => [(from.x + (to.x - from.x) * f) / s, (from.y + (to.y - from.y) * f) / s]
        const f = t / SHOT_TIME
        TRAIL.forEach((dot, i) => f > 0.08 * (i + 1) && draw(ctx, dot, ...at(f - 0.06 * (i + 1))))
        draw(ctx, BULLET[Math.floor(t / FLICKER) % 2], ...at(f))
      } else {
        const i = Math.floor((t - SHOT_TIME) / BURST_FRAME)
        if (i < BURST.length) draw(ctx, BURST[i], to.x / s, to.y / s)
      }
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      ctx.clearRect(0, 0, el.width, el.height)
    }
  }, [shown])

  return <canvas ref={ref} className="bullet" aria-hidden="true" />
}
