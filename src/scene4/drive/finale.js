import { World, Box, Vec2 } from 'planck'

// Scene 5. At the foot of the cliff is a band of the course's dark dirt with
// the opening screen's pieces buried in it every which way (every letter of
// "Hi.", "I'm" and "Jacob" on its own, the three logos and the boarding pass,
// all at their real size): bunched up and overlapping at random, any angle,
// some just poking out, some half in, some lying on top.
//
// Babo smashes into the middle of it: the dirt bursts into clods that drop
// away below, and the pieces burst out of it. For a while they
// all fall together: the camera falls with him, the pieces tumbling round
// him, knocking into each other and into him, streaks of air rushing past.
// Then the camera brakes; he's the heaviest, so he drops away out of the
// bottom of the screen, and the pieces, lighter, are left behind, rising off
// the top of it. Half a second of the empty screen, and the opening plays
// again (src/intro/intro.js, replay): its own animation, exactly as on the
// first visit, everything falling back in from above.
//
// The pieces are copies of the real elements, in a layer of #boot under the
// course's canvas, placed in screen px. Before he hits, the heap is anchored
// in the world vertically (the engine says how far it's below its place:
// setOffset) and to the screen across. After, they're simulated on screen,
// in the falling camera's frame, with Box2D (planck): no gravity there, just
// the wind, each other and him.

const SCALE = 100 // px per physics unit
const HIM = 0x0002 // Babo's collision category in the pieces' world (the pass never touches him)
const SHOCK = 2400 // px/s: how fast the burst spreads out from where he hit
const DIRT = 0.15 // of the screen's height: how thick the dirt is they're buried in (more if they need it)
const INK = '#2a2416' // the course's dark ground
const LEFT_BEHIND = 0.7 // s before the camera brakes that he starts to pull away from them
// The wind tossing them, px/s² (per 800 px of screen), and a gust every so often
const WIND = 1100
const GUST = [350, 900] // px/s
// Streaks of air rushing past while the camera falls, flakes, and chips of
// ink, paper and paint thrown out when he hits
const STREAKS = 34
const FLAKES = 30
const CHIPS = 40
const FLAKE_COLOURS = ['#f4dc8a', '#b8891c', '#efd47a', '#2a2416', '#2a2416', '#f6efdc', '#a87d16']

const pick = (lo, hi) => lo + Math.random() * (hi - lo)
const deg = (d) => (d * Math.PI) / 180
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const TAU = Math.PI * 2
// "12.5px -3px" (a computed `translate`) → [12.5, -3]
const parseTranslate = (t) => {
  if (!t || t === 'none') return [0, 0]
  const [x = 0, y = 0] = t.split(' ').map(parseFloat)
  return [x, y]
}
// An outline's sub-paths (absolute M Q L H V Z, as scripts/intro/glyphs.py
// writes them), each with how far it reaches each way
function subpaths(d) {
  return d.split(/(?=M)/).map((sp) => {
    const toks = sp.match(/[A-Za-z]|-?[\d.]+/g)
    let cmd = 'M'
    let x = 0
    let y = 0
    const xs = []
    const ys = []
    for (let i = 0; i < toks.length; ) {
      if (/[A-Za-z]/.test(toks[i])) {
        cmd = toks[i++]
        if (cmd === 'Z') continue
      }
      if (cmd === 'H') x = +toks[i++]
      else if (cmd === 'V') y = +toks[i++]
      else {
        x = +toks[i++]
        y = +toks[i++]
      }
      xs.push(x)
      ys.push(y)
    }
    return { d: sp, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
  })
}

export function createFloor() {
  const boot = document.getElementById('boot')
  const q = (sel) => boot?.querySelector(sel)
  const words = q('.intro-words')
  const stage = q('.intro-stage')
  const name = q('.intro-name')
  const ticket = q('.ticket-wrap')
  const ok = !!(boot?.classList.contains('intro') && words && stage && name && ticket)

  let layer = null
  let off = 0 // px: how far below its place the ground is now
  let pieces = []
  let world = null
  let him = null // Babo, in the pieces' world: he knocks them about
  let himSize = ''
  let t = null // s since he hit
  let plan = null
  let nextGust = 0
  let dirt = null // the ground they're buried in: its outline, then its clods
  const air = { streaks: [], flakes: [], ref: 1, alpha: 0 }

  const svgOf = (el) => el.querySelector('svg')
  const H = () => window.innerHeight
  const W = () => window.innerWidth

  // ---------- The pieces ----------

  // A word's or logo's placing in the opening (its baked fall, ended)
  const placing = (el) => {
    const cs = getComputedStyle(el)
    const [tx, ty] = parseTranslate(cs.translate)
    const rot = cs.rotate && cs.rotate !== 'none' ? parseFloat(cs.rotate) : 0
    return { tx, ty, rot: deg(rot) }
  }
  // A copy of a word or logo (`el`), with its outline `d` if given: placed,
  // in the layer, the way the real one is, turned about (px, py) in its
  // own frame and moved by (dx, dy) on screen. Returns its middle in the
  // opening and how to place it
  function copy(el, kind, d, box) {
    const c = el.cloneNode(true)
    c.removeAttribute('href')
    c.removeAttribute('aria-label')
    c.removeAttribute('data-letters')
    c.setAttribute('aria-hidden', 'true')
    c.tabIndex = -1
    c.style.cssText = ''
    if (d) c.querySelector('path').setAttribute('d', d)
    layer.append(c)
    const svg = svgOf(el)
    const vb = svg.viewBox.baseVal
    const cs = getComputedStyle(svg)
    const [L, T, Wd, Ht] = [cs.left, cs.top, cs.width, cs.height].map(parseFloat)
    const sx = Wd / vb.width
    const sy = Ht / vb.height
    // Its box in its own px: the given outline's, or the whole svg's
    const x0 = box ? L + (box.x0 - vb.x) * sx : L
    const x1 = box ? L + (box.x1 - vb.x) * sx : L + Wd
    const y0 = box ? T + (box.y0 - vb.y) * sy : T
    const y1 = box ? T + (box.y1 - vb.y) * sy : T + Ht
    const px = (x0 + x1) / 2
    const py = (y0 + y1) / 2
    const { tx, ty, rot } = placing(el)
    const o = name.getBoundingClientRect() // the stage's origin, on screen
    const ox = o.left + tx
    const oy = o.top + ty
    const base = `rotate(${rot}rad) translate(${px}px, ${py}px)`
    return {
      el: c,
      kind,
      home: { x: ox + px * Math.cos(rot) - py * Math.sin(rot), y: oy + px * Math.sin(rot) + py * Math.cos(rot), a: rot, w: x1 - x0, h: y1 - y0 },
      place: (dx, dy, a) => `translate(${(ox + dx).toFixed(1)}px, ${(oy + dy).toFixed(1)}px) ${base} rotate(${a.toFixed(4)}rad) translate(${-px}px, ${-py}px)`,
    }
  }

  // Each word into its letters: the same outline, just that letter's
  // sub-paths, so in place they're exactly the word
  function letters(word) {
    const svg = svgOf(word)
    const vb = svg.viewBox.baseVal
    const spans = JSON.parse(word.dataset.letters || '[[0,1]]')
    const parts = spans.map(() => [])
    for (const sp of subpaths(svg.querySelector('path').getAttribute('d'))) {
      const a = (sp.x0 - vb.x) / vb.width
      const b = (sp.x1 - vb.x) / vb.width
      let best = 0
      let most = -Infinity
      spans.forEach(([s0, s1], i) => {
        const o = Math.min(b, s1) - Math.max(a, s0)
        if (o > most) [most, best] = [o, i]
      })
      parts[best].push(sp)
    }
    return parts
      .filter((ps) => ps.length)
      .map((ps) => {
        const box = { x0: Math.min(...ps.map((p) => p.x0)), x1: Math.max(...ps.map((p) => p.x1)), y0: Math.min(...ps.map((p) => p.y0)), y1: Math.max(...ps.map((p) => p.y1)) }
        return copy(word, 'letter', ps.map((p) => p.d).join(''), box)
      })
  }

  function pass() {
    const c = ticket.cloneNode(true)
    c.removeAttribute('id')
    for (const n of c.querySelectorAll('[id]')) n.removeAttribute('id')
    c.inert = true
    c.classList.remove('is-calm') // not its fade-in again
    c.classList.add('is-dropped')
    const w = ticket.offsetWidth
    const h = ticket.offsetHeight
    // Its own type size, not the layer's (which is the words')
    c.style.cssText = `position:absolute;left:0;top:0;width:${w}px;margin:0;animation:none;transform-origin:50% 50%;font-size:${getComputedStyle(ticket).fontSize}`
    layer.append(c)
    const base = getComputedStyle(ticket).transform
    const zoom = base.startsWith('matrix(') ? Math.hypot(...base.slice(7).split(',').slice(0, 2).map(parseFloat)) : 1
    const r = ticket.getBoundingClientRect()
    const hx = r.left + r.width / 2
    const hy = r.top + r.height / 2
    return {
      el: c,
      kind: 'pass',
      home: { x: hx, y: hy, a: 0, w: w * zoom, h: h * zoom },
      place: (dx, dy, a) => `translate(${(hx - w / 2 + dx).toFixed(1)}px, ${(hy - h / 2 + dy).toFixed(1)}px) rotate(${a.toFixed(4)}rad) scale(${zoom})`,
    }
  }

  // Shown where it is: (x, y) its middle on screen, a its angle
  const put = (p) => {
    p.el.style.transform = p.place(p.x - p.home.x, p.y - p.home.y, p.a - p.home.a)
    p.el.style.visibility = p.hidden ? 'hidden' : ''
  }

  // ---------- The ground ----------

  // Off the cliff: the copies made and heaped up as the ground, its top
  // `surface` px down the screen when it's in its place (setOffset 0).
  // Returns where across the screen to aim him: its middle
  function show(surface) {
    if (!ok || layer) return null
    layer = document.createElement('div')
    layer.className = 'floor-layer'
    layer.style.fontSize = getComputedStyle(words).fontSize // the copies are sized in its ems
    boot.append(layer)
    boot.classList.add('is-floor')
    pieces = [
      ...[...stage.querySelectorAll('.intro-link')].map((l) => copy(l, 'logo')),
      ...[...name.querySelectorAll('.intro-word')].flatMap((w) => letters(w)),
      pass(),
    ]

    // Buried in a band of dirt, every which way: each piece at a random spot
    // across the screen (bunched up here, gaps there, overlapping), at any
    // angle, sunk in by a random amount: some only poking out, some half in,
    // some lying on top. The dirt is heaped up a little round each, and
    // covers whatever of them is under it (it's drawn on the canvas, over
    // them)
    const w = W()
    const h = H()
    const order = [...pieces].sort(() => Math.random() - 0.5)
    const share = w / order.length
    const top = surface + h * 0.05 // the dirt's top, roughly
    order.forEach((p, i) => {
      p.gx = clamp((i + 0.5) * share + pick(-1.6, 1.6) * share, w * 0.02, w * 0.98)
      // The pass, always about half buried: it's big (on a phone, nearly the
      // screen's width), and stood up out of the dirt it would be all you saw
      const pass = p.kind === 'pass'
      p.ga = deg(pass ? pick(-22, 22) : pick(-180, 180))
      const tall = Math.abs(p.home.w * Math.sin(p.ga)) + Math.abs(p.home.h * Math.cos(p.ga))
      p.tall = tall
      p.gy = top + (pass ? pick(0.02, 0.18) : pick(-0.55, 0.2)) * tall
    })
    const thick = Math.max(DIRT * h, Math.max(...pieces.map((p) => p.tall)) * 0.55)
    const tops = []
    for (let x = -60; x <= w + 60; x += 14) {
      // Heaped up a little round what's buried (the biggest heap, where they
      // meet, not all of them on top of each other)
      let heap = 0
      for (const p of pieces) {
        const d = (x - p.gx) / (p.home.w * 0.7)
        if (Math.abs(d) < 1) heap = Math.max(heap, p.tall * 0.1 * (1 - d * d))
      }
      tops.push([x, top + 5 * Math.sin(x * 0.031) + 3 * Math.sin(x * 0.11 + 2) + pick(-2, 2) - heap])
    }
    const unders = []
    for (let x = w + 60; x >= -60; x -= pick(12, 30)) unders.push([x, top + thick + pick(0, 0.2) * thick + (Math.random() < 0.15 ? pick(0.2, 0.5) * thick : 0)])
    dirt = { tops, unders, top, thick, clods: null }

    for (const p of pieces) Object.assign(p, { x: p.gx, y: p.gy + off, a: p.ga })
    for (const p of pieces) put(p)
    return { x: w / 2 }
  }

  // Before he hits: the ground moves with the world (`y` px below its place)
  function setOffset(y) {
    off = y
    if (t !== null) return
    for (const p of pieces) {
      p.y = p.gy + off
      put(p)
    }
  }

  // Its top, where he'll hit (on screen, px): the dirt, or what's sticking out of it
  const surfaceAt = (x) => {
    let top = dirt ? dirtAt(x) + off : Infinity
    for (const p of pieces) if (Math.abs(p.x - x) < p.home.w * 0.5) top = Math.min(top, p.y - p.tall / 2)
    return top
  }
  const dirtAt = (x) => {
    const pts = dirt.tops
    const i = clamp(Math.floor((x - pts[0][0]) / 14), 0, pts.length - 2)
    const [ax, ay] = pts[i]
    const [bx, by] = pts[i + 1]
    return ay + (by - ay) * clamp((x - ax) / (bx - ax), 0, 1)
  }

  // The dirt broken into clods where he hit, narrower near him: each a slab
  // from its top down to its ragged underside, the cuts slanting and kinked.
  // In screen px, as it is now
  function breakDirt(hitX) {
    const w = W()
    const cuts = []
    for (let x = -70; x < w + 70; ) {
      cuts.push({ x, slant: pick(-18, 18), kink: pick(-12, 12) })
      x += Math.abs(x - hitX) < 120 ? pick(30, 60) : pick(60, 130)
    }
    const underAt = (x) => {
      const u = dirt.unders
      let best = u[0]
      for (const pt of u) if (Math.abs(pt[0] - x) < Math.abs(best[0] - x)) best = pt
      return best[1]
    }
    const line = (c) => [[c.x, dirtAt(c.x)], [c.x + c.slant / 2 + c.kink, dirt.top + dirt.thick * 0.5], [c.x + c.slant, underAt(c.x + c.slant)]]
    dirt.clods = []
    for (let i = 0; i < cuts.length - 1; i++) {
      const L = line(cuts[i])
      const R = line(cuts[i + 1])
      const topPts = dirt.tops.filter(([x]) => x > L[0][0] && x < R[0][0])
      const underPts = dirt.unders.filter(([x]) => x > L[2][0] && x < R[2][0]).sort((a, b) => b[0] - a[0])
      const poly = [L[0], ...topPts, R[0], R[1], R[2], ...underPts, L[2], L[1]].map(([x, y]) => [x, y + off])
      const cx = poly.reduce((a, q2) => a + q2[0], 0) / poly.length
      const cy = poly.reduce((a, q2) => a + q2[1], 0) / poly.length
      dirt.clods.push({ poly, cx, cy, dx: 0, dy: 0, a: 0, vx: 0, vy: 0, va: 0, at: Math.abs(cx - hitX) / SHOCK, go: false })
    }
  }

  // ---------- Breaking up ----------

  // He hit at (x, y) on screen, coming down at `speed` px/s. `timing`: how
  // long they fall together (fall), and how long the camera then takes to
  // stop (stop), s
  function smash({ x, y }, speed, timing) {
    if (!ok) return
    t = 0
    world = new World({ gravity: new Vec2(0, 0) })
    const unit = H() / 800
    for (const p of pieces) {
      const d = Math.hypot(p.x - x, p.y - y)
      const near = 1 / (1 + d / 260)
      const ux = d > 1 ? (p.x - x) / d : 0
      const uy = d > 1 ? (p.y - y) / d : -1
      const light = p.kind === 'pass'
      p.body = world.createBody({ type: 'dynamic', position: new Vec2(p.x / SCALE, p.y / SCALE), angle: p.a, linearDamping: light ? 2.4 : 1.1, angularDamping: light ? 0.8 : 0.35, bullet: true })
      p.body.createFixture({ shape: Box(Math.max(4, p.home.w * 0.46) / SCALE, Math.max(4, p.home.h * 0.46) / SCALE), density: light ? 0.25 : 1, friction: 0.3, restitution: 0.45, filterMaskBits: light ? 0xffff & ~HIM : 0xffff })
      p.body.setActive(false)
      p.wakeAt = d / SHOCK
      // The tension let go: the ones by him knocked down and out, the rest
      // springing apart and up
      p.kick = new Vec2((ux * (350 + 900 * near) * pick(0.7, 1.2) * unit) / SCALE, ((uy * 450 * near - pick(250, 700) * (1 - near) + speed * 0.25 * near * near) * unit) / SCALE)
      // The pass is thrown aside and up, never down under him: pinned there,
      // it looked as if he were stood on it all the way down
      if (light) {
        p.side = Math.sign(ux) || (Math.random() < 0.5 ? -1 : 1) // the way it's blown off, away from him
        p.kick = new Vec2((p.side * pick(700, 1000) * unit) / SCALE, (-pick(150, 350) * unit) / SCALE)
      }
      p.spinKick = pick(-1, 1) * (3 + 9 * near) * (light ? 0.4 : 1)
      p.phase = pick(0, TAU)
      p.state = 'ground'
    }
    him = world.createBody({ type: 'kinematic' })
    himSize = ''

    // When he starts to pull away from them, and they're left behind
    plan = { behind: timing.fall - LEFT_BEHIND }
    // The dirt bursts into clods; they're heavier than everything, and drop
    // away below
    breakDirt(x)
    for (const c of dirt.clods) {
      const d = c.cx - x
      const near = 1 / (1 + Math.abs(d) / 200)
      c.vx = Math.sign(d) * pick(80, 380) * (0.4 + near) * unit
      c.vy = (pick(120, 420) + speed * 0.35 * near) * unit
      c.va = Math.sign(d || 1) * pick(0.8, 3.5) * (0.5 + near) + pick(-0.6, 0.6)
    }
    nextGust = 0.3

    // Chips thrown out from where he hit
    for (let i = 0; i < CHIPS; i++) {
      const a = pick(-Math.PI, 0)
      const v = pick(250, 1100) * unit
      air.flakes.push(flake(x + pick(-90, 90), y + pick(-20, 20), Math.cos(a) * v, Math.sin(a) * v * 0.7 + speed * 0.2, true))
    }
  }

  // Babo's box in their world, from where he's drawn: his middle (x, y),
  // turned a (screen, radians clockwise), w × h px
  function moveHim({ x, y, a, w, h }, dt) {
    const size = `${Math.round(w)}x${Math.round(h)}`
    if (size !== himSize) {
      himSize = size
      for (let f = him.getFixtureList(); f; f = him.getFixtureList()) him.destroyFixture(f)
      him.createFixture({ shape: Box(w / 2 / SCALE, h / 2 / SCALE), restitution: 0.5, filterCategoryBits: HIM })
      him.setTransform(new Vec2(x / SCALE, y / SCALE), a)
      return
    }
    const p = him.getPosition()
    him.setLinearVelocity(new Vec2((x / SCALE - p.x) / dt, (y / SCALE - p.y) / dt))
    const da = a - him.getAngle()
    him.setAngularVelocity(Math.atan2(Math.sin(da), Math.cos(da)) / dt)
  }

  // ---------- Air ----------

  // A flake (or a chip thrown from the hit), on screen, going (vx, vy)
  function flake(x, y, vx, vy, chip = false) {
    const z = pick(0.5, 1.8) // how near: nearer ones are bigger and rush past faster
    const n = 4 + Math.floor(Math.random() * 3)
    return {
      x,
      y,
      vx,
      vy,
      z,
      chip,
      a: pick(0, TAU),
      va: pick(-9, 9),
      flip: pick(2, 7),
      size: (chip ? pick(4, 12) : pick(3, 8)) * z,
      lift: pick(0.15, 0.6),
      sway: pick(10, 40),
      phase: pick(0, TAU),
      colour: FLAKE_COLOURS[Math.floor(Math.random() * FLAKE_COLOURS.length)],
      shape: Array.from({ length: n }, (_, i) => {
        const ang = (i / n) * TAU + pick(0, 0.7)
        const s = pick(0.55, 1)
        return [Math.cos(ang) * s, Math.sin(ang) * s * pick(0.45, 1)]
      }),
    }
  }

  // `fall`: how fast the camera's falling now, px/s
  function updateAir(dt, fall) {
    const h = H()
    const w = W()
    air.ref = Math.max(air.ref, fall)
    const speed = clamp(fall / air.ref, 0, 1)
    air.alpha = speed
    while (air.streaks.length < STREAKS) air.streaks.push({ x: pick(0, w), y: pick(0, h * 1.6), z: pick(0.6, 1.8), len: pick(40, 140), w: pick(0.6, 1.6) })
    for (const s of air.streaks) {
      s.y -= fall * s.z * dt
      if (s.y + s.len * s.z < 0) {
        s.y = h + pick(0, h * 0.4)
        s.x = pick(0, w)
      }
    }
    if (speed > 0.3 && air.flakes.length < FLAKES + CHIPS && Math.random() < dt * 25 * speed) air.flakes.push(flake(pick(0, w), h + 20, 0, -fall * 0.3))
    for (const f of air.flakes) {
      const target = (air.ref * (1 - f.lift) - fall) * f.z
      f.vy += (target - f.vy) * (1 - Math.exp(-dt * (f.chip ? 1.2 : 2.5)))
      f.vx *= Math.exp(-dt * 1.4)
      f.phase += dt * 2
      f.x += (f.vx + Math.sin(f.phase) * f.sway) * dt
      f.y += f.vy * dt
      f.a += f.va * dt
    }
    air.flakes = air.flakes.filter((f) => f.y > -80 && f.y < h + 120 && f.x > -80 && f.x < w + 80)
  }

  // The air, behind Babo (`front` false) or in front of him
  function drawAir(ctx, front) {
    if (!front) drawDirt(ctx)
    if (!front && air.alpha > 0.02) {
      ctx.save()
      ctx.strokeStyle = '#fff6dc'
      ctx.lineCap = 'round'
      for (const s of air.streaks) {
        ctx.globalAlpha = air.alpha * (0.22 + 0.26 * (s.z - 0.6))
        ctx.lineWidth = s.w * s.z * 1.2
        ctx.beginPath()
        ctx.moveTo(s.x, s.y)
        ctx.lineTo(s.x, s.y + s.len * s.z)
        ctx.stroke()
      }
      ctx.restore()
    }
    for (const f of air.flakes) {
      if (f.z > 1.15 !== front) continue
      ctx.save()
      ctx.translate(f.x, f.y)
      ctx.rotate(f.a)
      ctx.scale(1, 0.25 + 0.75 * Math.abs(Math.cos(f.phase * f.flip * 0.3)))
      ctx.globalAlpha = f.z < 0.8 ? 0.75 : 1
      ctx.fillStyle = f.colour
      ctx.beginPath()
      f.shape.forEach(([u, v], i) => ctx[i ? 'lineTo' : 'moveTo'](u * f.size, v * f.size))
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }
  }

  // The dirt: whole before he hits, its clods after
  function drawDirt(ctx) {
    if (!dirt) return
    ctx.save()
    ctx.fillStyle = INK
    const fill = (pts) => {
      ctx.beginPath()
      pts.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y))
      ctx.closePath()
      ctx.fill()
    }
    if (!dirt.clods) fill([...dirt.tops, ...dirt.unders].map(([x, y]) => [x, y + off]))
    else
      for (const c of dirt.clods) {
        const cos = Math.cos(c.a)
        const sin = Math.sin(c.a)
        fill(c.poly.map(([x, y]) => [c.cx + c.dx + (x - c.cx) * cos - (y - c.cy) * sin, c.cy + c.dy + (x - c.cx) * sin + (y - c.cy) * cos]))
      }
    ctx.restore()
  }

  // ---------- Each frame ----------

  // `fall`: how fast the camera's falling, px/s. `babo`: where he's drawn
  // (see moveHim)
  function update(dt, fall, babo) {
    if (!dt) return
    updateAir(dt, fall)
    if (t === null || !ok) return
    t += dt
    const h = H()
    const w = W()
    const unit = h / 800
    if (babo) moveHim(babo, dt)
    const behind = t > plan.behind // he's falling away from them: they're left above
    // Falling away, he's clear of them: nothing of theirs can catch on him
    if (behind && him?.isActive()) him.setActive(false)
    for (const c of dirt?.clods ?? []) {
      if (t < c.at) continue
      c.vy += 1300 * unit * dt
      c.dx += c.vx * dt
      c.dy += c.vy * dt
      c.a += c.va * dt
    }

    if (t > nextGust && !behind) {
      const loose = pieces.filter((p) => p.state === 'free')
      const p = loose[Math.floor(Math.random() * loose.length)]
      if (p) {
        const a = pick(0, TAU)
        const v = (pick(...GUST) * unit) / SCALE
        p.body.setLinearVelocity(p.body.getLinearVelocity().add(new Vec2(Math.cos(a) * v, Math.sin(a) * v)))
        p.body.setAngularVelocity(p.body.getAngularVelocity() + pick(-6, 6))
      }
      nextGust = t + pick(0.2, 0.5)
    }
    for (const p of pieces) {
      if (p.state === 'ground' && t >= p.wakeAt) {
        p.state = 'free'
        p.body.setActive(true)
        p.body.setLinearVelocity(p.kick)
        p.body.setAngularVelocity(p.spinKick)
      }
      if (p.state !== 'free') continue
      const pos = p.body.getPosition()
      const x = pos.x * SCALE
      const y = pos.y * SCALE
      const vy = p.body.getLinearVelocity().y * SCALE
      const k = WIND * unit
      let ax = k * (Math.sin(1.3 * t + p.phase + y * 0.004) + 0.6 * Math.sin(2.9 * t + 1.7 * p.phase))
      let ay = k * 0.8 * (Math.sin(1.1 * t + 2 * p.phase + x * 0.003) + 0.5 * Math.sin(3.3 * t + p.phase))
      // Kept on screen by their edges, not just their middles (the pass is big)
      const edge = Math.min(w * 0.25, w * 0.04 + Math.max(p.home.w, p.home.h) * 0.4)
      if (p.kind !== 'pass' && x < edge) ax += 40 * (edge - x)
      if (p.kind !== 'pass' && x > w - edge) ax -= 40 * (x - (w - edge))
      if (behind) {
        // Left behind as he falls away: rising up the screen, faster and
        // faster, and off the top (the pass first: it's the lightest)
        const rise = (p.kind === 'pass' ? 1.5 : 1.1) * h * Math.min(1, (t - plan.behind) / 0.5 + 0.3)
        ay += (-rise - vy) * 3
      } else if (p.kind === 'pass') {
        // The pass, all lift and drag: the wind takes it straight away, off
        // the side of the screen, away from him (up past him, it'd look as if
        // he were stood on it)
        ax = p.side * 2600 * unit
        ay += (-0.12 * h - vy) * 1.2
      } else {
        const low = h * 0.86
        if (y > low) ay -= 40 * (y - low)
        if (y < h * 0.05) ay += 40 * (h * 0.05 - y)
        ay += (-0.05 * h - vy) * 0.5
      }
      const mass = p.body.getMass()
      p.body.applyForceToCenter(new Vec2((ax / SCALE) * mass, (ay / SCALE) * mass), true)
    }
    const steps = Math.max(1, Math.ceil(dt * 120))
    for (let i = 0; i < steps; i++) world.step(dt / steps, 8, 3)

    for (const p of pieces) {
      if (p.state !== 'free') continue
      const pos = p.body.getPosition()
      p.x = pos.x * SCALE
      p.y = pos.y * SCALE
      p.a = p.body.getAngle()
      // Off the screen: gone, for good
      const r = Math.hypot(p.home.w, p.home.h) / 2
      if ((behind || p.kind === 'pass') && (p.y < -r || p.y > h + r || p.x < -r || p.x > w + r)) {
        p.state = 'gone'
        p.hidden = true
        p.body.setActive(false)
      }
      put(p)
    }
  }

  // They've all gone off the screen
  const gone = () => t !== null && pieces.every((p) => p.state === 'gone') && (dirt?.clods ?? []).every((c) => c.cy + c.dy - 300 > H())

  // The copies, done with
  function reset() {
    layer?.remove()
    layer = null
    pieces = []
    world = null
    him = null
    t = null
    plan = null
    dirt = null
    air.streaks = []
    air.flakes = []
    air.ref = 1
    air.alpha = 0
    boot?.classList.remove('is-floor')
  }

  return { ok, show, setOffset, surfaceAt, smash, update, drawAir, gone, reset }
}
