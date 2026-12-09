import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useFlight, phases } from '../state/useFlight.js'

// On screen while the opening is (loading, then ready to board)
const SHOWN = phases('loading', 'ready')

// An old snapshot of the user taped to the opening's paint beside his name,
// in the space right of "I'm" above JACOB (src/intro/intro.css places it). Two strips of aged masking tape hold its
// top corners; the rest of it can be peeled up with the cursor (or a finger),
// folding over like real paper, to show what's written on the back: the
// free-flight easter egg's keys.
//
// The fold is real paper folding: grab a point G on the photo and drag it to
// C, and the paper creases along the perpendicular bisector of G and C. The
// side holding G flips over (it's mirrored across the crease) and shows its
// back; the other side stays flat. The crease may never cross the taped
// corners, so the tape is the hinge, and a pull too far just stops there.
// Let go before it's well open and it falls flat again; let go past that and it
// stays folded over so the note can be read. A click (or Enter) opens it or
// puts it back.
//
// Everything is drawn in the photo's own flat coordinates (W × H CSS px,
// before the tilt): the front is clipped to the flat side of the crease, and
// the back is the same rectangle mirrored across the crease and clipped to
// the folded side. Frames are written straight to the DOM, not through React.
//
// It lives in the opening's name pile (.intro-stage, src/intro/intro.js), so
// it's sized with the words on any screen and goes when the opening does.

const NOTE = ['Ctrl + Option', '+ Shift + Y', 'to fly the plane.']

// Taped corners, in units of W: the strips run diagonally across each top
// corner and cover the triangle inside x + y < TAPE
const TAPE = 0.27
// Fully open, the crease lies just under the tape, a touch off level
const OPEN_Y = 0.3
const OPEN_TILT = 0.05 // rad
const OPEN_AT = 0.4 // fraction of the paper folded over: past this, it stays open

// Seeded, so the torn ends look the same every visit
function rng(seed) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
}

// A strip of tape's outline: straight long edges, ragged torn ends
function tornTape(seed) {
  const r = rng(seed)
  const end = (x0, dir) =>
    Array.from({ length: 9 }, (_, i) => ({ x: x0 + dir * (r() * 4 + (i % 2) * 2.5), y: (i / 8) * 100 }))
  const right = end(100, -1) // top → bottom
  const left = end(0, 1).reverse() // bottom → top
  return `polygon(${[...right, ...left].map((p) => `${p.x.toFixed(1)}% ${p.y.toFixed(1)}%`).join(',')})`
}

// The scalloped (deckle) edge of an old print, as a mask: a rectangle whose
// edges are rows of little bumps, slightly uneven
function deckleMask(aspect) {
  const r = rng(7)
  const w = 100
  const h = 100 * aspect
  const inset = 1.1
  const edge = (x0, y0, x1, y1, n, ox, oy) => {
    let d = ''
    for (let i = 1; i <= n; i++) {
      const t0 = (i - 1) / n
      const t1 = i / n
      const tm = (t0 + t1) / 2
      const bump = inset * (0.75 + r() * 0.5)
      const mx = x0 + (x1 - x0) * tm + ox * bump
      const my = y0 + (y1 - y0) * tm + oy * bump
      d += ` Q${mx.toFixed(2)} ${my.toFixed(2)} ${(x0 + (x1 - x0) * t1).toFixed(2)} ${(y0 + (y1 - y0) * t1).toFixed(2)}`
    }
    return d
  }
  const a = inset
  const path =
    `M${a} ${a}` +
    edge(a, a, w - a, a, 17, 0, -1) +
    edge(w - a, a, w - a, h - a, Math.round(17 * aspect), 1, 0) +
    edge(w - a, h - a, a, h - a, 17, 0, 1) +
    edge(a, h - a, a, a, Math.round(17 * aspect), -1, 0) +
    'Z'
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h.toFixed(1)}' preserveAspectRatio='none'><path d='${path}'/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

const ASPECT = 1.24 // H / W: the print, with a wider border at the bottom
const MASK = deckleMask(ASPECT)
const TAPE_CLIP = [tornTape(11), tornTape(23)]

// ----- Geometry (plain {x, y} in the photo's flat px) -----
const dot = (a, b) => a.x * b.x + a.y * b.y
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y })

// Keep the part of a polygon where sign · (p − m) · n ≥ 0
function clipHalf(poly, m, n, sign) {
  const out = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const da = sign * dot(sub(a, m), n)
    const db = sign * dot(sub(b, m), n)
    if (da >= 0) out.push(a)
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db)
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
    }
  }
  return out
}

function area(poly) {
  let s = 0
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    s += a.x * b.y - b.x * a.y
  }
  return Math.abs(s) / 2
}

function inside(poly, p) {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit
  }
  return hit
}

const reflect = (p, m, n) => {
  const k = 2 * dot(sub(p, m), n)
  return { x: p.x - k * n.x, y: p.y - k * n.y }
}

// The crease for grabbing g and holding it at c, pulled back if it would
// cross the tape. null: lying flat
function crease(g, c, W, H) {
  const d = sub(c, g)
  const len = Math.hypot(d.x, d.y)
  if (len < 0.5) return null
  const n = { x: d.x / len, y: d.y / len }
  // The taped corners must stay on the flat side: (T − m) · n ≥ 0, with
  // m = g + t·d/2, gives t ≤ 2 (T − g) · n / |d|
  const t = W * TAPE
  let tMax = 1
  for (const T of [{ x: 0, y: 0 }, { x: t, y: 0 }, { x: 0, y: t }, { x: W, y: 0 }, { x: W - t, y: 0 }, { x: W, y: t }]) {
    tMax = Math.min(tMax, (2 * dot(sub(T, g), n)) / len)
  }
  if (tMax * len < 0.5) return null
  const m = { x: g.x + (d.x * tMax) / 2, y: g.y + (d.y * tMax) / 2 }
  const rect = [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }]
  const front = clipHalf(rect, m, n, 1)
  const back = clipHalf(rect, m, n, -1)
  return { m, n, front, back, folded: area(back) / (W * H) }
}

// The fully open crease, as the point g lands on when folded over it
function openTarget(g, W) {
  const n = { x: Math.sin(OPEN_TILT), y: -Math.cos(OPEN_TILT) }
  const m = { x: W / 2, y: W * OPEN_Y }
  return reflect(g, m, n)
}

const poly = (pts) => `polygon(${pts.map((p) => `${p.x.toFixed(2)}px ${p.y.toFixed(2)}px`).join(',')})`

export function TapedPhoto() {
  const phase = useFlight((s) => s.phase)
  const root = useRef(null)
  const front = useRef(null)
  const flap = useRef(null)
  const shade = useRef(null)
  const curl = useRef(null)
  const [open, setOpen] = useState(false)
  // The live fold: grabbed point g, where it's held c. Kept out of React
  const fold = useRef({ g: null, c: null, cur: null })
  const anim = useRef(0)
  const under = useRef(null)
  const flipside = useRef(null)

  // Only out on the opening screen; put back flat whenever it's left
  const shown = SHOWN.has(phase)

  // ----- Drawing one frame -----
  const draw = () => {
    const el = root.current
    if (!el) return
    const W = el.offsetWidth
    const H = el.offsetHeight
    const { g, c } = fold.current
    const k = g && c ? crease(g, c, W, H) : null
    fold.current.cur = k
    if (!k) {
      front.current.style.clipPath = ''
      flap.current.style.visibility = 'hidden'
      el.removeAttribute('data-lifted')
      return
    }
    const { m, n } = k
    front.current.style.clipPath = poly(k.front)
    const f = flap.current
    f.style.visibility = 'visible'
    f.style.clipPath = poly(k.back)
    // Mirror across the crease: p' = p − 2((p − m)·n)n
    const mn = 2 * dot(m, n)
    f.style.transform = `matrix(${1 - 2 * n.x * n.x},${-2 * n.x * n.y},${-2 * n.x * n.y},${1 - 2 * n.y * n.y},${mn * n.x},${mn * n.y})`
    // Shading bands laid along the crease: on the front, the flap's shadow
    // falling away from it (+n); on the back, the curl's dark crease and
    // highlight (−n, in the back's own unmirrored coordinates)
    const band = (node, nx, ny) => {
      node.style.left = `${m.x - 1.5 * W}px`
      node.style.top = `${m.y}px`
      node.style.width = `${3 * W}px`
      node.style.transform = `rotate(${Math.atan2(-nx, ny)}rad)`
    }
    band(shade.current, n.x, n.y)
    band(curl.current, -n.x, -n.y)
    // How far it's lifted: deepens the shadows a little
    el.style.setProperty('--lift', Math.min(1, k.folded / 0.5).toFixed(3))
    el.setAttribute('data-lifted', '')
  }

  // ----- Animating c to a target -----
  const animateTo = (target, ms, ease, done) => {
    cancelAnimationFrame(anim.current)
    const from = { ...fold.current.c }
    const t0 = performance.now()
    const step = (now) => {
      const t = Math.min(1, (now - t0) / ms)
      const e = ease(t)
      fold.current.c = { x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e }
      draw()
      if (t < 1) anim.current = requestAnimationFrame(step)
      else done?.()
    }
    anim.current = requestAnimationFrame(step)
  }
  const easeOut = (t) => 1 - Math.pow(1 - t, 3)
  // Falling flat: speeds up like it's dropping, with a small paper flop at the end
  const fallIn = (t) => (t < 0.8 ? Math.pow(t / 0.8, 2) : 1 - 0.06 * Math.sin(((t - 0.8) / 0.2) * Math.PI))

  const settleOpen = () => {
    const el = root.current
    animateTo(openTarget(fold.current.g, el.offsetWidth), 380, easeOut)
    setOpen(true)
  }
  const settleFlat = () => {
    if (!fold.current.g) return
    animateTo(fold.current.g, 300, fallIn, () => {
      fold.current = { g: null, c: null, cur: null }
      draw()
    })
    setOpen(false)
  }
  const toggle = () => {
    const el = root.current
    if (open) return settleFlat()
    const W = el.offsetWidth
    const H = el.offsetHeight
    if (!fold.current.g) fold.current = { g: { x: W * 0.55, y: H }, c: { x: W * 0.55, y: H }, cur: null }
    settleOpen()
  }

  // ----- Pointer → flat photo coordinates -----
  const local = (e) => {
    const el = root.current
    const r = el.getBoundingClientRect()
    const a = (-parseFloat(getComputedStyle(el).getPropertyValue('--tilt')) * Math.PI) / 180
    const x = e.clientX - (r.left + r.width / 2)
    const y = e.clientY - (r.top + r.height / 2)
    return {
      x: x * Math.cos(a) - y * Math.sin(a) + el.offsetWidth / 2,
      y: x * Math.sin(a) + y * Math.cos(a) + el.offsetHeight / 2,
    }
  }

  const drag = useRef(null)
  const onPointerDown = (e) => {
    if (e.button !== 0) return
    const el = root.current
    const W = el.offsetWidth
    const H = el.offsetHeight
    const p = local(e)
    const k = fold.current.cur
    const onPaper = p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H
    const onTape = p.x + p.y <= W * TAPE || W - p.x + p.y <= W * TAPE
    let g = null
    if (k && inside(k.back, reflect(p, k.m, k.n))) {
      // On the folded-over flap: the bit of paper under the cursor is the
      // mirror of p, and holding it at p is exactly the current crease
      g = reflect(p, k.m, k.n)
    } else if (!onPaper || (!k && onTape)) return
    else if (!k) g = p
    // (On the flat part of an opened photo: a click puts it back, a drag does nothing)
    cancelAnimationFrame(anim.current)
    e.preventDefault()
    el.setPointerCapture(e.pointerId)
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, folds: !!g }
    if (g) fold.current = { ...fold.current, g, c: p }
    el.setAttribute('data-held', '')
  }
  const onPointerMove = (e) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) d.moved = true
    if (!d.moved || !d.folds) return
    fold.current.c = local(e)
    draw()
  }
  const onPointerUp = (e) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    root.current.removeAttribute('data-held')
    if (!d.moved) return toggle()
    if (!d.folds) return
    const k = fold.current.cur
    if (k && k.folded > OPEN_AT) settleOpen()
    else settleFlat()
  }

  const onKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      toggle()
    }
  }

  // Put away (flat) whenever it's hidden; redraw on resize
  useEffect(() => {
    if (!shown && fold.current.g) {
      cancelAnimationFrame(anim.current)
      fold.current = { g: null, c: null, cur: null }
      draw()
      setOpen(false)
    }
  }, [shown])
  useEffect(() => () => cancelAnimationFrame(anim.current), [])

  // ----- Fluttering down with the opening -----
  // It falls in with the logos and words, timed to land as they come to rest
  // (window.__intro, src/intro/intro.js): drifting down like paper, swinging
  // side to side and tipping into each swing, flipping over end to end once
  // so its back shows for a moment, the note on it too blurred to read, then
  // face up again and flat on the paint, where the tape fades in. A click or
  // key that hurries the opening lands it at once; the opening replaying at
  // the end of the flight drops it again.
  useEffect(() => {
    const el = root.current
    if (!el) return
    let running = []
    const finish = () => running.forEach((a) => a.finish())
    const play = () => {
      running.forEach((a) => a.cancel())
      running = []
      const intro = window.__intro
      if (!intro?.settleMs || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        running.push(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'ease' }))
        return
      }
      const D = 1800
      const delay = Math.max(0, intro.startedAt + intro.settleMs - D - performance.now())
      const r = el.getBoundingClientRect()
      const fallFrom = -(r.bottom + 30) // px: from just above the top of the screen
      const tilt = parseFloat(getComputedStyle(el).getPropertyValue('--tilt')) || 0
      const swing = r.width * 0.6
      const N = 50 // keyframes; the flip passes edge-on exactly at 20/N and 32/N
      const path = []
      for (let i = 0; i <= N; i++) {
        const t = i / N
        const fall = 1 - (1 - t) ** 1.35 // falls fast, then drifts the last bit
        const x = swing * (1 - t) ** 1.3 * Math.sin(2 * Math.PI * 1.5 * t)
        const y = fallFrom * (1 - fall)
        const rz = tilt + 20 * (1 - t) ** 1.2 * Math.cos(2 * Math.PI * 1.5 * t)
        // over its top edge and back: face down from 0.40 to 0.64
        const rx = t < 0.34 ? 0 : t < 0.46 ? (180 * (t - 0.34)) / 0.12 : t < 0.58 ? 180 : t < 0.7 ? 180 + (180 * (t - 0.58)) / 0.12 : 360
        path.push({ offset: t, transform: `perspective(600px) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${rz.toFixed(2)}deg) rotateX(${rx.toFixed(1)}deg)` })
      }
      const faces = (from, to) => [
        { offset: 0, opacity: from },
        { offset: 0.4, opacity: from },
        { offset: 0.4, opacity: to },
        { offset: 0.64, opacity: to },
        { offset: 0.64, opacity: from },
        { offset: 1, opacity: from },
      ]
      const timing = { duration: D, delay, fill: 'backwards' }
      el.style.pointerEvents = 'none'
      const fall = el.animate(path, { ...timing, easing: 'linear' })
      fall.finished.then(() => el.style.removeProperty('pointer-events'), () => {})
      running.push(fall, under.current.animate(faces(1, 0), timing), flipside.current.animate(faces(0, 1), timing))
      for (const tape of el.querySelectorAll('.tape'))
        running.push(tape.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, delay: delay + D, easing: 'ease-out', fill: 'backwards' }))
    }
    play()
    addEventListener('intro-rush', finish)
    addEventListener('intro-replay', play)
    return () => {
      removeEventListener('intro-rush', finish)
      removeEventListener('intro-replay', play)
      running.forEach((a) => a.cancel())
    }
  }, [])

  const ticket = document.querySelector('#boot .intro-stage')
  if (!ticket) return null
  return createPortal(
    <div
      ref={root}
      className="taped"
      role="button"
      tabIndex={0}
      aria-pressed={open}
      aria-label={open ? `A photo of Jacob, peeled back. On the back: ${NOTE.join(' ')}` : 'A photo of Jacob taped beside his name. Peel it back'}
      style={{ '--mask': MASK }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
    >
      <div className="taped-under" ref={under}>
        <div className="taped-front" ref={front}>
          <div className="taped-paper">
            <img src="/images/jacob-photo.webp" alt="" draggable="false" decoding="async" />
            {/* Written on in pen: "me", with an arrow up to the face */}
            <svg className="taped-ink" viewBox="0 0 100 124" aria-hidden="true">
              <path d="M71 115.5 C 77 108, 83 98, 83 86 C 83 76, 80.5 68, 75.5 62.5" />
              <path d="M76.6 67.4 L 75.5 62.5 L 80.3 64" />
            </svg>
            <span className="taped-me" aria-hidden="true">me</span>
          </div>
          <i className="taped-shade" ref={shade} />
        </div>
      </div>

      {TAPE_CLIP.map((clip, i) => (
        <span key={i} className={`tape tape-${i ? 'r' : 'l'}`} aria-hidden="true">
          <i style={{ clipPath: clip }} />
        </span>
      ))}

      {/* Its back, seen only as it flips over on the way down */}
      <div className="taped-flipside" ref={flipside} aria-hidden="true">
        <div className="taped-paper taped-back">
          <p className="taped-note">
            {NOTE.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </p>
        </div>
      </div>

      <div className="taped-lifted">
        <div className="taped-flap" ref={flap}>
          <div className="taped-paper taped-back">
            {/* Written the right way up for the photo flipped over its top edge */}
            <p className="taped-note" aria-hidden="true">
              {NOTE.map((line) => (
                <span key={line}>{line}</span>
              ))}
            </p>
          </div>
          <i className="taped-curl" ref={curl} />
        </div>
      </div>
    </div>,
    ticket,
  )
}
