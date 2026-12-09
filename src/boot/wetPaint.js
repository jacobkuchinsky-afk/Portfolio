// Boarding, from the opening into the flight, as wet paint.
//
// On Board the stub's torn off (index.html, .is-torn) and, while it comes
// away, the opening is copied into a picture (snapshot below). A WebGL layer
// takes over from the page with that picture, the same pixels, and drags it
// off like a brush pulled through wet paint: rows of it shifted right by
// different amounts and smeared along the way, then wiped off in brush
// strokes from left to right, pigment pooling at the strokes' edges. The
// stub stays a real element, falling over it.
//
// Under it the flight starts out as wet paint too: PaintPass reads `wet` and,
// while it's above 0, paints the whole frame (not just the far background),
// in bigger strokes, smeared along rows the same way, and lets it dry into
// focus.
//
// All of it on the GPU: an SVG filter doing the same to the page took about
// 85 ms a frame. If the copy can't be made (Safari won't let a page read
// back HTML drawn into an image), the opening blurs and fades instead.

export const wet = { value: 0 }

const TEAR = 240 // ms: the stub comes away before the paint moves
const WIPE = 1300 // ms: dragged and wiped off
const DRY_FROM = 300 // ms after the paint starts moving: the flight starts drying...
const DRY_TO = 2100 // ...and is dry

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const smooth = (x) => x * x * (3 - 2 * x)

export function paintAway(boot, ticket, done) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return done(false)
  // (In development, window.__wetSlow = 10 plays it ten times slower, to look at)
  const slow = (import.meta.env.DEV && window.__wetSlow) || 1
  const clicked = performance.now()
  wet.value = 1
  boot.classList.add('is-boarding')
  ticket.classList.add('is-torn')

  const finish = () => {
    boot.classList.add('is-instant', 'is-gone')
    boot.classList.remove('is-boarding', 'is-painted')
    ticket.classList.remove('is-torn')
    ticket.querySelector('.ticket-tilt')?.style.removeProperty('transition')
    stale = true
    requestAnimationFrame(() => boot.classList.remove('is-instant'))
    done(true)
  }
  // The flight dries from `from` (performance.now()) on
  const dry = (from) => {
    const step = (now) => {
      wet.value = 1 - smooth(clamp01(((now - from) / slow - DRY_FROM) / (DRY_TO - DRY_FROM)))
      if (wet.value > 0) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }

  // Hold the pass still where the picture has it
  const tilt = ticket.querySelector('.ticket-tilt')
  tilt?.style.setProperty('transition', 'none')
  tilt?.style.setProperty('--rx', '0deg')
  tilt?.style.setProperty('--ry', '0deg')

  picture(boot)
    .then((picture) => {
      const layer = picture && overlay(picture)
      if (!layer) throw new Error('no picture')
      const wait = Math.max(0, TEAR * slow - (performance.now() - clicked))
      setTimeout(() => {
        const start = performance.now()
        dry(start)
        const frame = (now) => {
          const t = clamp01((now - start) / slow / WIPE)
          layer.draw(t, now / 1000)
          // The layer's first frame and the page stepping aside land together
          if (!boot.classList.contains('is-painted')) boot.classList.add('is-painted')
          if (t < 1) return requestAnimationFrame(frame)
          layer.remove()
          finish()
        }
        requestAnimationFrame(frame)
      }, wait)
    })
    .catch((error) => {
      if (import.meta.env.DEV) console.warn('wet paint: no picture of the opening', error)
      // No picture: blur it away instead
      dry(clicked)
      boot
        .animate(
          [
            { filter: 'blur(0px)', opacity: 1, transform: 'none' },
            { filter: 'blur(16px)', opacity: 0, transform: 'translateX(4%) scaleX(1.08)' },
          ],
          { duration: 750 * slow, delay: TEAR * slow, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' },
        )
        .finished.then((a) => {
          finish()
          a.cancel()
        })
    })
}

// ---------- The picture ----------
// The opening as it is on screen, drawn into a canvas: a copy of it with all
// of the page's styles inlined, its loaded fonts and pictures turned into
// data, and everything that's animating set where it is now, drawn as an
// SVG image (an HTML <foreignObject>). The stub's left out: it's falling.
//
// Making it takes a few hundred ms, too long to wait for on Board, so it's
// made beforehand (prepare): once the pass has landed and been written on,
// and again whenever the page may have changed (a click, a key, a resize,
// a scroll), when the browser's idle. On Board the one ready is used, if
// nothing's changed since.

let ready = null // the picture of the opening as it is
let making = null
let stale = true

let rearm = null

export function prepare(boot) {
  if (rearm) return rearm()
  if (!boot) return
  let timer = 0
  const later = () => {
    stale = true
    ready = null
    clearTimeout(timer)
    timer = setTimeout(make, 500)
  }
  const make = () => {
    // Only once the pass has landed and been written on, nothing else moving
    const settled =
      !boot.classList.contains('is-gone') &&
      boot.querySelector('.ticket-wrap.is-written') &&
      !boot.getAnimations({ subtree: true }).some((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity)
    if (!settled) return (timer = setTimeout(make, 400))
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1))
    idle(() => {
      stale = false
      const mine = (making = snapshot(boot).catch(() => null))
      mine.then((picture) => {
        if (making === mine && !stale) ready = picture
      })
    })
  }
  for (const type of ['pointerup', 'keyup', 'scroll']) boot.addEventListener(type, later, { passive: true })
  addEventListener('resize', later)
  rearm = later
  later()
}

// The picture for Board: the one made beforehand if it's still true, or a
// new one
function picture(boot) {
  if (ready && !stale) return Promise.resolve(ready)
  if (making && !stale) return making.then((p) => p || snapshot(boot))
  return snapshot(boot)
}

const dataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = reject
    r.readAsDataURL(blob)
  })

async function styles() {
  const loaded = new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/['"]/g, '')))
  const out = []
  for (const sheet of document.styleSheets) {
    let rules
    try {
      rules = sheet.cssRules
    } catch {
      continue
    }
    for (const rule of rules) {
      if (rule instanceof CSSFontFaceRule) {
        // Only the fonts already in use, as data
        const family = rule.style.getPropertyValue('font-family').replace(/['"]/g, '').trim()
        const src = rule.style.getPropertyValue('src').match(/url\(["']?([^"')]+)["']?\)/)
        if (!loaded.has(family) || !src) continue
        const data = await fetch(src[1]).then((r) => r.blob()).then(dataUrl)
        out.push(rule.cssText.replace(src[0], `url("${data}")`))
      } else out.push(rule.cssText)
    }
  }
  return out.join('\n')
}

async function snapshot(boot) {
  if (boot.scrollTop > 1) return null // scrolled into the work below: not worth copying
  const W = innerWidth
  const H = innerHeight
  const css = await styles()

  const clone = boot.cloneNode(true)
  const from = [boot, ...boot.querySelectorAll('*')]
  const to = [clone, ...clone.querySelectorAll('*')]
  const twin = new Map(from.map((el, i) => [el, to[i]]))
  // What's moving by animation is set where it is now
  for (const a of document.getAnimations()) {
    const el = a.effect?.target
    const c = el && twin.get(el)
    if (!c) continue
    const cs = getComputedStyle(el)
    for (const p of ['translate', 'rotate', 'scale', 'transform', 'opacity']) c.style.setProperty(p, cs.getPropertyValue(p))
  }
  // Whatever's off screen (the work further down) isn't copied
  for (const el of boot.children) {
    const r = el.getBoundingClientRect()
    if (r.bottom <= 0 || r.top >= H || r.right <= 0 || r.left >= W) twin.get(el)?.remove()
  }
  for (const [el, c] of twin) {
    if (!clone.contains(c)) continue
    if (el instanceof HTMLImageElement && el.complete && el.naturalWidth && el.offsetParent) {
      const k = document.createElement('canvas')
      k.width = el.naturalWidth
      k.height = el.naturalHeight
      k.getContext('2d').drawImage(el, 0, 0)
      c.setAttribute('src', k.toDataURL('image/webp', 0.92))
      c.removeAttribute('srcset')
    } else if (el instanceof HTMLCanvasElement && el.width && el.offsetParent) {
      const img = document.createElement('img')
      img.src = el.toDataURL()
      img.className = el.className
      img.style.cssText = el.style.cssText
      c.replaceWith(img)
    }
  }
  clone.querySelector('.stub')?.style.setProperty('visibility', 'hidden')
  // The pass held level, without the glare, as it is on Board (paintAway)
  clone.querySelector('.ticket-wrap')?.classList.add('is-torn')
  clone.querySelector('.ticket-tilt')?.style.setProperty('--rx', '0deg')
  clone.querySelector('.ticket-tilt')?.style.setProperty('--ry', '0deg')
  clone.classList.remove('is-boarding')
  clone.style.setProperty('position', 'absolute')
  clone.style.setProperty('overflow', 'hidden')

  const holder = document.createElement('div')
  holder.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml')
  holder.style.cssText = `position:relative;width:${W}px;height:${H}px;overflow:hidden`
  // What the page's <body> passes down, which the copy has no <body> to get from
  const body = getComputedStyle(document.body)
  for (const p of ['font-family', 'font-size', 'line-height', 'color', '-webkit-font-smoothing']) holder.style.setProperty(p, body.getPropertyValue(p))
  const style = document.createElement('style')
  // Nothing in the copy animates: everything is drawn as it is now
  style.textContent = `${css}\n*,*::before,*::after{animation:none!important;transition:none!important}`
  holder.append(style, clone)
  const html = new XMLSerializer().serializeToString(holder)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject x="0" y="0" width="100%" height="100%">${html}</foreignObject></svg>`

  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await img.decode()
  const dpr = Math.min(devicePixelRatio || 1, 2)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(W * dpr)
  canvas.height = Math.round(H * dpr)
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas
}

// ---------- The layer ----------

const VERT = `
attribute vec2 p;
varying vec2 uv;
void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }
`

const FRAG = `
precision highp float;
uniform sampler2D map;
uniform float t;
uniform float time;
varying vec2 uv;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; }
  return s / 0.9375;
}
float soft(vec2 p) {
  return (noise(p) + 0.5 * noise(p * 2.03 + 17.0)) / 1.5;
}

void main() {
  float e = t * t * (3.0 - 2.0 * t);
  // Bristle rows: thin along y, long along x, without hard steps between them
  float rows = soft(vec2(uv.x * 1.3, uv.y * 30.0));
  // Each row dragged right by its own amount, more as the brush goes
  vec2 p = uv - vec2(pow(t, 1.5) * (0.05 + 0.3 * rows), 0.0);
  p.y += t * t * 0.012 * (noise(vec2(uv.x * 3.0 + time * 0.5, uv.y * 6.0)) - 0.5);
  // ...and smeared along the way it was dragged
  float len = pow(t, 1.3) * (0.012 + 0.05 * rows);
  vec4 c = vec4(0.0);
  for (int i = 0; i < 8; i++) c += texture2D(map, clamp(p - vec2(len * float(i) / 7.0, 0.0), 0.0, 1.0));
  c /= 8.0;
  // Wiped off in brush strokes, left to right
  float strokes = fbm(vec2(uv.x * 3.0, uv.y * 30.0));
  float field = 0.6 * uv.x + 0.4 * strokes + 0.08 * rows;
  float front = mix(-0.15, 1.15, e);
  float a = smoothstep(front - 0.035, front + 0.035, field);
  // Pigment pools where a stroke's edge dries
  float rim = smoothstep(0.0, 0.35, a) * (1.0 - smoothstep(0.35, 1.0, a));
  c.rgb *= 1.0 - 0.22 * rim;
  gl_FragColor = vec4(c.rgb * a, a);
}
`

function overlay(picture) {
  const canvas = document.createElement('canvas')
  canvas.width = picture.width
  canvas.height = picture.height
  canvas.setAttribute('aria-hidden', 'true')
  // Just under the opening (index.html): the stub still falls over it
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:99;pointer-events:none'
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false })
  if (!gl) return null
  const shader = (type, src) => {
    const s = gl.createShader(type)
    gl.shaderSource(s, src)
    gl.compileShader(s)
    return s
  }
  const prog = gl.createProgram()
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT))
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG))
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null
  gl.useProgram(prog)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'p')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture) // throws if the picture's tainted
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  const uT = gl.getUniformLocation(prog, 't')
  const uTime = gl.getUniformLocation(prog, 'time')
  gl.viewport(0, 0, canvas.width, canvas.height)
  document.body.append(canvas)
  return {
    draw(t, time) {
      gl.uniform1f(uT, t)
      gl.uniform1f(uTime, time)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    remove() {
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      canvas.remove()
    },
  }
}
