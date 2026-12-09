// The opening. The GitHub, YouTube and LinkedIn logos drop onto the screen,
// and "Hi. I'm Jacob" lands in a pile on top of them,
// then the roof starts to give over on the right while scene 1 loads behind
// it: dust, grit and flakes of paint sift down from the top edge, more the
// further the loading gets. When the scene is ready the boarding pass
// crashes through the top, already falling fast, as if it had come off a
// cliff, and lands with a thump that shakes everything.
//
// Inlined into index.html (scripts/intro/inline.mjs) so it starts with the
// first paint, not after the app's JavaScript arrives. Everything moves with
// the Web Animations API on transform and opacity only: the browser plays
// those on its compositor thread, so they stay smooth while the main thread
// is busy building the 3D scene. The app talks to it through window.__intro
// (src/boot/bootScreen.js). Skipped for ?scene=… shortcuts.
//
// Called with the word outlines (scripts/intro/glyphs.py), the logos and
// their links (logos.json) and the baked physics (scripts/intro/bake.mjs).

// eslint-disable-next-line no-unused-vars
function intro({ glyphs, baked, logos }) {
  const boot = document.getElementById('boot')
  const ticket = boot && boot.querySelector('.ticket-wrap')
  if (!ticket) return
  // The ?scene=… shortcuts skip the opening: everything is put straight where
  // it ends up, for the last scene to smash through (src/scene4/drive/finale.js)
  const skipped = new URLSearchParams(location.search).has('scene')

  // ---------- Timing (ms from when this runs, about the first paint) ----------

  const BEAT = 250 // a moment of the empty screen before the first word drops
  const RUMBLE_AT = BEAT + baked.words.settled * 1000 - 250 // as the pile comes to rest
  const BUILD = 800 // the rumble takes at least this long to reach full strength...
  const FINALE = 240 // ...holds there this long...
  const MIN_RUMBLE = BUILD + FINALE // ...then breaks, if the scene is ready by then
  const GIVE_UP = 30000 // still loading after this long: drop the pass anyway, with its progress bar

  const STROKE = 0.02 // of the font size: thickens the marker strokes a touch (the font has no bold)
  const PASS_W = 820 // the boarding pass's full width (index.html)
  const QUAD = 'cubic-bezier(.333,0,.667,.333)' // exactly ½gt²: a fall from still

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  let start = performance.now()
  const since = () => performance.now() - start
  const el = (tag, cls, parent) => {
    const e = document.createElement(tag)
    if (cls) e.className = cls
    if (parent) parent.append(e)
    return e
  }
  const f2 = (n) => +n.toFixed(2)
  // The same debris every visit
  let seed = 20261104
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = (lo, hi) => lo + rand() * (hi - lo)

  // ---------- Layout ----------
  // #boot becomes two halves: the words on the left, the boarding pass on
  // the right under the stretch of roof it'll come through. Stacked on
  // narrow screens, where the roof is the whole top edge.

  boot.classList.add('intro')
  const words = el('div', 'intro-words')
  words.style.setProperty('--pile-w', baked.words.width)
  words.style.setProperty('--pile-h', baked.words.height)
  const stage = el('div', 'intro-stage', words)
  const side = el('div', 'intro-side')
  boot.insertBefore(words, ticket)
  boot.insertBefore(side, ticket)
  side.append(ticket)
  const roof = el('div', 'intro-roof', boot)
  let sift = null // made with the debris (makeBits), which the roof's cleared of when it's done

  // The pass keeps its full desktop layout and is scaled down to fit its
  // half; the debris comes down over a little more than its width
  const fit = () => {
    ticket.style.setProperty('--pass-zoom', Math.min(1, (side.clientWidth - 8) / PASS_W).toFixed(3))
    const pass = ticket.getBoundingClientRect().width
    sift?.style.setProperty('--sift-w', `${Math.round(Math.min(roof.clientWidth, pass * 1.15))}px`)
  }
  addEventListener('resize', fit)

  // ---------- The pile ----------
  // Every piece flies along its baked path. Its element sits at its physics
  // body's origin (the centre of its ink), so the keyframes are the body's
  // position and angle as they are

  const NS = 'http://www.w3.org/2000/svg'
  const pose = ([, x, y, a]) => ({ translate: `${x}em ${-y}em`, rotate: `${-a}deg` })
  const play = (target, keys) => {
    const first = keys[0][0]
    const span = keys[keys.length - 1][0] - first
    if (reduced) {
      Object.assign(target.style, pose(keys[keys.length - 1]))
      return target.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: BEAT + first * 1000, fill: 'both' })
    }
    const frames = keys.map((k) => ({ offset: span ? (k[0] - first) / span : 1, ...pose(k) }))
    return target.animate(frames, { duration: span * 1000, delay: BEAT + first * 1000, fill: 'both' })
  }
  // An outline drawn over a piece's ink box (ems, y up from its origin)
  const outline = (parent, viewBox, d, [ix, iy, iw, ih]) => {
    const svg = document.createElementNS(NS, 'svg')
    const path = document.createElementNS(NS, 'path')
    svg.setAttribute('viewBox', viewBox)
    svg.setAttribute('aria-hidden', 'true')
    svg.style.cssText = `left:${ix}em;top:${-(iy + ih)}em;width:${iw}em;height:${ih}em`
    path.setAttribute('d', d)
    svg.append(path)
    parent.append(svg)
    return path
  }

  // The logos, the base of the pile: links to GitHub, YouTube and LinkedIn.
  // In the name's ink; each turns its own colour when pointed at (intro.css)
  const falls = baked.words.logos.map((b, i) => {
    const logo = logos.logos[i]
    const link = el('a', `intro-link is-${logo.shape}`, stage)
    link.href = logo.href
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    link.setAttribute('aria-label', logo.name)
    link.style.setProperty('--brand', logo.color)
    const [x0, y0, x1, y1] = logo.box
    outline(link, `${x0} ${y0} ${x1 - x0} ${y1 - y0}`, logo.d, b.ink)
    return play(link, b.keys)
  })

  // The words, outlines straight from the font. One picture to a screen reader
  const name = el('div', 'intro-name', stage)
  name.setAttribute('role', 'img')
  name.setAttribute('aria-label', 'Hi. I’m Jacob')
  const u = glyphs.grid // ems per outline unit
  const wordEls = baked.words.words.map((w, i) => {
    const g = glyphs.words[i]
    const word = el('div', 'intro-word', name)
    const [x0, y0, x1, y1] = g.box
    const viewBox = [-g.originX / u, -y1 / u, (x1 - x0) / u, (y1 - y0) / u].map(f2).join(' ')
    outline(word, viewBox, g.d, w.ink).setAttribute('stroke-width', (STROKE / u).toFixed(2))
    // Where each letter starts and ends across the word (0–1), for the
    // finale to break it into its letters
    word.dataset.letters = JSON.stringify(g.letters.map(([a, , b]) => [f2((a - x0) / (x1 - x0)), f2((b - x0) / (x1 - x0))]))
    falls.push(play(word, w.keys))
    return word
  })

  // ---------- The wait ----------
  // Only if the scene isn't ready by the time the pass would have come
  // through (a slow first visit): a small bar where it'll land, so the
  // rumble doesn't just go on with nothing happening. Gone as the pass drops

  const wait = el('div', 'intro-wait', side)
  wait.setAttribute('role', 'progressbar')
  wait.setAttribute('aria-label', 'Printing your boarding pass')
  wait.setAttribute('aria-valuemin', '0')
  wait.setAttribute('aria-valuemax', '100')
  el('p', 'intro-wait-label', wait).textContent = 'Printing your boarding pass'
  const waitTrack = el('div', 'intro-wait-track', wait)
  const waitBar = el('i', '', waitTrack)
  const waitPct = el('span', 'intro-wait-pct', wait)
  const showWait = (fraction) => {
    const pct = Math.round(fraction * 100)
    // Nothing reported yet (the app's still downloading): it sweeps instead
    wait.classList.toggle('is-sweeping', pct < 1)
    waitBar.style.transform = `scaleX(${Math.max(fraction, 0.02)})`
    waitPct.textContent = pct < 1 ? '' : `${pct}%`
    wait.setAttribute('aria-valuenow', String(pct))
  }
  const hideWait = () => wait.classList.remove('is-on')

  // ---------- The email ----------
  // In the bottom corner once the pass is down. A click opens the mail app
  // and also copies the address, for anyone whose mail is in a browser tab

  const EMAIL = 'jacob.kuchinsky@gmail.com'
  const mail = el('p', 'intro-email', boot)
  const mailLink = el('a', '', mail)
  mailLink.href = `mailto:${EMAIL}`
  mailLink.textContent = EMAIL
  const copied = el('span', 'intro-copied', mail)
  copied.setAttribute('role', 'status')
  let copiedTimer = 0
  mailLink.addEventListener('click', () => {
    navigator.clipboard?.writeText(EMAIL).then(
      () => {
        copied.textContent = 'Copied'
        copied.classList.add('is-on')
        clearTimeout(copiedTimer)
        copiedTimer = setTimeout(() => copied.classList.remove('is-on'), 1800)
      },
      () => {},
    )
  })
  const showEmail = () => mail.classList.add('is-shown')

  // ---------- The debris ----------
  // Each bit comes down from its own spot just above the top edge, on a
  // loop, with a pause of its own between falls, so it sifts down unevenly.
  // The middle goes first and it spreads outward as the rumble grows; each
  // kind waits until it's strong enough: dust first, then grit, flakes of
  // paint, and finally chunks

  const KINDS = {
    dust: { n: 40, min: 0, size: [0.16, 0.3], fall: [2300, 3400], wait: [150, 1300] },
    pale: { n: 14, min: 0.15, size: [0.16, 0.28], fall: [2600, 3600], wait: [300, 1600] },
    grit: { n: 26, min: 0.3, size: [0.24, 0.46], fall: [800, 1000], wait: [300, 1800] },
    flake: { n: 22, min: 0.45, size: [0.55, 1.15], fall: [1700, 2500], wait: [500, 2200] },
    chunk: { n: 10, min: 0.7, size: [0.9, 1.6], fall: [700, 860], wait: [700, 2400] },
  }
  // The bits with corners are uneven polygons, drawn as little SVG pictures,
  // eight of each kind, shared. (Cut out with clip-path instead, every bit
  // had to be masked again on every frame: about a third of the opening's
  // GPU time.) Grit is solid; flakes show the paint's face and its broken
  // edge, chunks a thicker edge. Angles as in CSS: 0 is up, 90 to the right
  const FILLS = {
    grit: [0, [['#5e4812', 0, 1]]],
    flake: [165, [['#f4dc8a', 0, 0.58], ['#b8891c', 0.58, 1]]],
    chunk: [160, [['#efd47a', 0, 0.46], ['#a87d16', 0.46, 0.64], ['#6b4f10', 0.64, 1]]],
  }
  const shapes = {}
  for (const [kind, [deg, bands]] of Object.entries(FILLS)) {
    const sides = kind === 'grit' ? 5 : 6
    const dx = Math.sin((deg * Math.PI) / 180) / 2
    const dy = -Math.cos((deg * Math.PI) / 180) / 2
    const stops = bands.map(([c, a, b]) => `<stop offset="${a}" stop-color="${c}"/><stop offset="${b}" stop-color="${c}"/>`).join('')
    shapes[kind] = []
    for (let v = 0; v < 8; v++) {
      const p = []
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2 + rand() * 0.6
        const s = 0.6 + rand() * 0.4
        p.push(`${Math.round(50 + Math.cos(a) * 50 * s)},${Math.round(50 + Math.sin(a) * 50 * s)}`)
      }
      const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none">` +
        `<linearGradient id="g" x1="${f2(0.5 - dx)}" y1="${f2(0.5 - dy)}" x2="${f2(0.5 + dx)}" y2="${f2(0.5 + dy)}">${stops}</linearGradient>` +
        `<polygon points="${p.join(' ')}" fill="url(#g)"/></svg>`
      shapes[kind].push(`url("data:image/svg+xml,${encodeURIComponent(svg)}")`)
    }
  }
  const bit = (kind, parent, x, y, size) => {
    const b = el('i', `intro-bit is-${kind}`, parent)
    const w = size
    const h = kind === 'flake' || kind === 'chunk' ? size * pick(0.5, 0.85) : size * pick(0.75, 1.1)
    b.style.cssText = `left:${x};top:${y};width:${f2(w)}em;height:${f2(h)}em;margin:${f2(-h / 2)}em 0 0 ${f2(-w / 2)}em`
    if (shapes[kind]) b.style.backgroundImage = shapes[kind][Math.floor(rand() * 8)]
    return b
  }

  const bits = []
  function makeBits() {
    bits.length = 0
    sift = el('div', 'intro-sift', roof)
    fit()
    for (const [kind, k] of Object.entries(KINDS)) {
      for (let i = 0; i < k.n; i++) {
        // Across the span, more of them towards the middle
        const x = 0.5 + (rand() + rand() - 1) * 0.5
        const at = Math.max(0.02 + 0.8 * Math.abs(x * 2 - 1) ** 1.15, k.min)
        const size = pick(...k.size)
        const b = bit(kind, sift, `${f2(x * 100)}%`, `${-f2(size)}em`, size)
        const fall = pick(...k.fall)
        const wait = pick(...k.wait)
        const w = wait / (wait + fall)
        const r0 = Math.round(rand() * 360)
        const frames = [
          { offset: 0, opacity: 0, translate: '0 0', rotate: `${r0}deg` },
          { offset: w, opacity: 0, translate: '0 0', rotate: `${r0}deg` },
        ]
        const DROP = 108 // vh: out through the bottom of the screen
        if (kind === 'grit' || kind === 'chunk') {
          // Heavy: straight down, speeding up, tumbling
          const spin = pick(-1, 1) * pick(200, 520)
          frames.push(
            { offset: w + 0.002, opacity: 1, translate: '0 0', rotate: `${r0}deg`, easing: QUAD },
            { offset: 1, opacity: 1, translate: `${f2(pick(-0.6, 0.6))}em ${DROP}vh`, rotate: `${Math.round(r0 + spin)}deg` },
          )
        } else {
          // Light: soon at its slowest fall, swaying; flakes flip over as they go
          const sway = kind === 'flake' ? pick(0.8, 2.2) : pick(0.3, 1)
          const turns = pick(1, 2.2)
          const phase = rand() * Math.PI * 2
          const drift = pick(-1.5, 1.5)
          for (let j = 0; j <= 8; j++) {
            const t = j / 8
            const a = phase + t * turns * Math.PI * 2
            const frame = {
              offset: w + 0.002 + (1 - w - 0.002) * t,
              opacity: kind === 'flake' ? 1 : 0.9 - 0.5 * t,
              translate: `${f2(Math.sin(a) * sway + drift * t)}em ${f2(DROP * t ** 1.18)}vh`,
              rotate: `${Math.round(r0 + Math.sin(a) * 40)}deg`,
            }
            if (kind === 'flake') frame.scale = `1 ${f2(0.3 + 0.7 * Math.abs(Math.cos(a)))}`
            frames.push(frame)
          }
        }
        bits.push({ el: b, frames, wait, duration: wait + fall, at, anim: null })
      }
    }
  }
  makeBits()

  const playing = []
  // The first fall comes within a quarter of a second; the pauses are for later
  const startBit = (p) => {
    p.anim = p.el.animate(p.frames, { duration: p.duration, iterations: Infinity })
    p.anim.currentTime = Math.max(0, p.wait - pick(0, 260))
    playing.push(p.anim)
  }
  // Everything on screen trembles with it, a little
  const trembles = []
  const tremble = (amp) => {
    const frames = []
    for (let k = 0; k < 9; k++) frames.push({ translate: `${f2((rand() * 2 - 1) * amp)}px ${f2((rand() * 2 - 1) * amp * 0.7)}px` })
    frames.push(frames[0])
    const duration = 300 + rand() * 120
    for (const target of [words, roof]) trembles.push(target.animate(frames, { duration, iterations: Infinity }))
  }

  // ---------- Sequence ----------

  let state = 'words' // → rumble → dropped
  let progress = 0
  let ready = false
  let failed = false
  let rushed = false // clicked through: no waiting on the minimum rumble
  let rumbleAt = 0
  let fullAt = null
  let shakes = 0
  let timer = 0

  const startRumble = () => {
    if (state !== 'words') return
    state = 'rumble'
    rumbleAt = since()
    tick()
  }
  let startTimer = setTimeout(startRumble, RUMBLE_AT)

  // Every 80 ms while it rumbles: a third of the way at once (so it's
  // plainly going, however early the loading is), then as strong as the
  // loading has got, but never building faster than BUILD allows
  function tick() {
    clearTimeout(timer)
    if (state !== 'rumble') return
    const t = since() - rumbleAt
    const loaded = ready ? 1 : progress
    let level = Math.min(0.32 + 0.68 * loaded, 0.08 + (0.92 * t) / BUILD)
    // Clicked through, or kept waiting with the bar up: it comes the moment it can
    const hurry = rushed || wait.classList.contains('is-on')
    if (hurry && ready) level = 1
    for (const p of bits) if (!p.anim && p.at <= level) startBit(p)
    const want = level >= 0.85 ? 2 : level >= 0.6 ? 1 : 0
    while (shakes < want) tremble([1.1, 1.6][shakes++])
    if (level >= 1 && fullAt === null) fullAt = since()
    const finale = fullAt !== null && since() - fullAt >= (hurry ? 120 : FINALE)
    if ((ready && finale && (t >= MIN_RUMBLE || rushed)) || failed || since() >= GIVE_UP) return drop()
    // It would have come by now: say it's still coming
    if (!ready && (t >= MIN_RUMBLE || rushed) && !wait.classList.contains('is-on')) {
      showWait(progress)
      wait.classList.add('is-on')
    }
    timer = setTimeout(tick, 80)
  }

  // A one-off bit thrown from (x, y) px in `parent` at (vx, vy) px/s, falling
  // under g px/s² with some drag, for `life` s; it fades out if `fade`
  const throwBit = (kind, parent, x, y, size, vx, vy, g, life, fade) => {
    const b = bit(kind, parent, `${f2(x)}px`, `${f2(y)}px`, size)
    const spin = pick(-1, 1) * pick(240, 720)
    const r0 = Math.round(rand() * 360)
    const frames = []
    for (let k = 0; k <= 8; k++) {
      const t = (k / 8) * life
      const d = (1 - Math.exp(-1.6 * t)) / 1.6 // horizontal speed bleeds off
      frames.push({
        opacity: fade ? Math.min(1, 2.2 * (1 - k / 8)) : 1,
        translate: `${f2(vx * d)}px ${f2(vy * t + 0.5 * g * t * t)}px`,
        rotate: `${Math.round(r0 + spin * t)}deg`,
      })
    }
    playing.push(b.animate(frames, { duration: life * 1000, fill: 'forwards' }))
  }

  function drop() {
    if (state === 'dropped') return
    clearTimeout(startTimer)
    clearTimeout(timer)
    for (const a of falls) a.finish()
    for (const a of trembles) a.cancel()
    state = 'dropped'
    hideWait()
    ticket.inert = false
    ticket.classList.add('is-dropped')
    if (reduced) {
      ticket.classList.add('is-written')
      return showEmail()
    }

    const box = roof.getBoundingClientRect()
    const H = box.height
    const G = 3 * H // px/s²: a fall through the screen takes about 0.8 s
    const rest = ticket.getBoundingClientRect()
    const width = rest.width

    // What was sifting down finishes falling
    for (const p of bits) {
      if (!p.anim) continue
      const it = p.anim.effect.getComputedTiming().currentIteration || 0
      p.anim.effect.updateTiming({ iterations: it + 1 })
    }

    // The pass comes through the top, already falling fast: its bottom edge
    // starts just above the top of the screen. The baked fall is stretched
    // to fit, up to the moment it lands (the timing stays the same)
    const height = (rest.bottom - box.top) / width + 0.05
    const keys = baked.pass.keys
    const land = keys.findIndex((k, n) => n > 0 && k[2] <= 0.02) // first touch
    const stretch = height / keys[0][2]
    const span = keys[keys.length - 1][0]
    ticket.animate(
      keys.map(([t, x, y, a], n) => ({
        offset: t / span,
        translate: `${(x * width).toFixed(1)}px ${(-(n < land ? y * stretch : y) * width).toFixed(1)}px`,
        rotate: `${-a}deg`,
      })),
      { duration: span * 1000 },
    )
    const landMs = keys[land][0] * 1000
    const speed = (height * width) / keys[land][0] // px/s, on average, coming down

    // Pieces of the roof break away with it: a spray from the top edge over
    // the pass, some knocked ahead of it, some trailing it
    const cx = box.width / 2
    for (let k = 0; k < 30; k++) {
      const kind = k % 3 === 0 ? 'chunk' : k % 3 === 1 ? 'flake' : rand() < 0.5 ? 'grit' : 'dust'
      const x = cx + pick(-0.5, 0.5) * width
      const out = (x - cx) / (width / 2)
      const size = kind === 'chunk' ? pick(0.9, 1.8) : kind === 'flake' ? pick(0.5, 1.1) : pick(0.15, 0.4)
      throwBit(kind, roof, x, pick(-4, 14), size, out * pick(120, 520), speed * pick(0.15, 0.85), G, Math.sqrt((2 * H) / G) + 0.25, false)
    }

    // It hits: everything jolts, the small words hop, dust kicks out from
    // under the corner that touched first, then the other as it slaps flat.
    // The email shows up in the corner, and the pass gets filled in by hand:
    // the route drawn on, "You" written in, the seat circled (index.html)
    setTimeout(() => {
      showEmail()
      ticket.classList.add('is-written')
      const jolt = [
        { translate: '0 0' },
        { translate: '-3px 8px' },
        { translate: '4px -5px' },
        { translate: '-2px 3px' },
        { translate: '1px -1px' },
        { translate: '0 0' },
      ]
      for (const target of [words, side, roof]) target.animate(jolt, { duration: 300, easing: 'ease-out' })
      stage.animate([{ translate: '0 0' }, { translate: '0 0.07em' }, { translate: '0 -0.02em' }, { translate: '0 0' }], { duration: 320, easing: 'ease-out' })
      wordEls.forEach((word, i) => {
        if (i === 2) return // Jacob's too heavy to hop
        const lean = i ? 1.4 : -1.1
        word.animate(
          [{ transform: 'none' }, { transform: `translateY(-0.05em) rotate(${lean}deg)`, easing: 'ease-in' }, { transform: `rotate(${-lean * 0.3}deg)` }, { transform: 'none' }],
          { duration: 360, easing: 'ease-out' },
        )
      })
      cornerDust()
    }, landMs)

    // Once the dust has settled, the roof's done
    setTimeout(stop, landMs + 3200)
  }

  // Dust kicked out from under the pass's corners as it comes down: the
  // corner that touched first, then the other as it slaps flat
  function cornerDust() {
    const box = roof.getBoundingClientRect()
    const now = ticket.getBoundingClientRect()
    const width = now.width
    const bottom = now.bottom - box.top
    const corner = (x, dir, n, delay) =>
      setTimeout(() => {
        for (let k = 0; k < n; k++) {
          const kind = rand() < 0.65 ? 'dust' : 'grit'
          throwBit(kind, roof, x, bottom - pick(0, 6), pick(0.15, 0.35), dir * pick(120, 520), -pick(40, 260), 1400, pick(0.45, 0.75), true)
        }
      }, delay)
    corner(now.right - box.left - width * 0.02, 1, 10, 0)
    corner(now.left - box.left + width * 0.02, -1, 8, 70)
  }

  // The roof's animations, done with
  function stop() {
    for (const a of playing) a.cancel()
    for (const a of trembles) a.cancel()
    playing.length = 0
    roof.replaceChildren()
  }

  // A click or key press hurries it along: the words drop into place, and the
  // pass comes as soon as the scene is ready (clicks on the pass itself excepted)
  const rush = (e) => {
    // (A key held down from before, Babo's A or D at the end of the flight
    // say, repeating, isn't a press)
    if (state === 'dropped' || e.key === 'Tab' || e.repeat) return
    // Using the pass, a logo or the email is no reason to hurry
    if (e.target instanceof Element && e.target.closest('.ticket-wrap, a')) return
    rushed = true
    for (const a of falls) a.finish()
    dispatchEvent(new Event('intro-rush'))
    if (state === 'words') {
      clearTimeout(startTimer)
      startRumble()
    } else tick()
  }
  boot.addEventListener('pointerdown', rush)
  addEventListener('keydown', rush)

  // No rumble: the pass is there from the start, with its progress bar.
  // Skipped: all of it is, already where it ends up
  const calm = () => {
    clearTimeout(startTimer)
    if (skipped) for (const a of falls) a.finish()
    stop()
    state = 'dropped'
    ticket.inert = false
    ticket.classList.add('is-dropped', 'is-calm', 'is-written')
    showEmail()
  }
  if (reduced || skipped) calm()

  // ---------- Driven by the app (src/boot/bootScreen.js) ----------

  window.__intro = {
    // When the pile started falling, and how long after that it comes to
    // rest: the taped photo (src/ui/TapedPhoto.jsx) times its fall to land with it
    get startedAt() {
      return start
    },
    settleMs: reduced || skipped ? 0 : BEAT + baked.words.settled * 1000,
    // Loading, 0–1: how hard it rumbles
    progress(fraction) {
      progress = fraction
      if (wait.classList.contains('is-on')) showWait(fraction)
    },
    // Scene 1 is ready: the pass can come
    ready() {
      ready = true
      tick()
    },
    // Couldn't load: show the pass now, with the error on it
    failed() {
      failed = true
      drop()
    },
    // Boarded: the intro fades away with the pass
    hidden() {
      setTimeout(stop, 800)
    },
    // Back to the start (bootScreen.replay: the end of the flight, or
    // leaving free flight): all of this plays again from the empty screen,
    // the logos and words dropping in,
    // the roof rumbling and the pass coming through it. The scene's still
    // loaded, so the pass comes as soon as the rumble's had its moment
    replay() {
      clearTimeout(startTimer)
      clearTimeout(timer)
      stop()
      trembles.length = 0
      start = performance.now()
      state = 'words'
      progress = 1
      ready = false
      failed = false
      rushed = false
      fullAt = null
      shakes = 0
      hideWait()
      ticket.classList.remove('is-dropped', 'is-calm', 'is-written')
      ticket.inert = true
      mail.classList.remove('is-shown')
      makeBits()
      for (const a of falls) {
        a.cancel()
        a.play()
      }
      dispatchEvent(new Event('intro-replay'))
      if (reduced) calm()
      else startTimer = setTimeout(startRumble, RUMBLE_AT)
    },
  }
}
