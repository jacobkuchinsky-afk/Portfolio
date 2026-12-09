// Cuts the side-on photo of Babo (assets-src/images/babo.png, background
// already removed by scripts/cut-out-babo.py) into the pieces scene 4's
// physics drives, at WIDTH px across:
//
//   public/images/babo/body.webp         the robot without its wheels
//   public/images/babo/wheel-left.webp   each wheel, a disc centred on its hub,
//   public/images/babo/wheel-right.webp  so it spins true
//   src/scene4/drive/babo-rig.json       where the wheels sit on the body
//
//   npm run cut:babo
//
// Each wheel spins about the centre of its silver rim: a circle fitted to the
// rim's outer edge, where the black tyre meets it (cleaner than the tyre's
// outline, which is knobbly tread and a little contact shadow). Its radius is
// the tyre's, measured along its outline against the background. On the body, the top
// half of each wheel's disc is filled dark, like the shadow in a wheel well,
// so nothing shows through when the suspension lets a wheel hang lower; the
// bottom half is cleared.

import fs from 'node:fs'
import sharp from 'sharp'

const SRC = 'assets-src/images/babo.png'
// WIDTH, OUT and RIG can be overridden from the environment: the condensed
// portfolio (src/work/) cuts its own sharper copy with
//   WIDTH=1100 OUT=public/images/work/babo RIG=src/work/babo-rig.json npm run cut:babo
const OUT = process.env.OUT ?? 'public/images/babo'
const RIG = process.env.RIG ?? 'src/scene4/drive/babo-rig.json'
// Babo shows at up to ~350 CSS px wide on a big screen: enough for 2× displays
const WIDTH = Number(process.env.WIDTH ?? 720)
// The photo has him facing right; the site has him facing left
const MIRROR = true
const PAD = 3 // px of empty border kept round the robot
const WELL = [20, 18, 16] // the wheel-well shade
const KNOBS = 14 // px past the tyre's median radius its knobs can reach
const SPECK = 400 // px: smaller bits of the body, floating free, are specks

// Where the wheels roughly are, as fractions of the robot's bounds (x, y
// across and down, and radius by width), refined by the fit. Left and right
// as he's shown
const AS_SHOT = { left: [0.199, 0.844, 0.117], right: [0.744, 0.844, 0.117] }
const flip = ([fx, fy, fr]) => [1 - fx, fy, fr]
const GUESS = MIRROR ? { left: flip(AS_SHOT.right), right: flip(AS_SHOT.left) } : AS_SHOT

const { data, info } = await sharp(SRC)
  .flop(MIRROR)
  .resize({ width: WIDTH, kernel: 'lanczos3' })
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true })
const W = info.width
const H = info.height
const alpha = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : data[(y * W + x) * 4 + 3])
const SOLID = 128
const RIM = 115 // brightness where the black tyre turns to silver rim

const lumaPx = (x, y) => {
  const i = (y * W + x) * 4
  return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
}
// Bilinear, for sub-pixel steps
const luma = (x, y) => {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0
  return (
    lumaPx(x0, y0) * (1 - fx) * (1 - fy) + lumaPx(x0 + 1, y0) * fx * (1 - fy) +
    lumaPx(x0, y0 + 1) * (1 - fx) * fy + lumaPx(x0 + 1, y0 + 1) * fx * fy
  )
}

// Least-squares circle through points (Kåsa): x² + y² + Dx + Ey + F = 0
function fitCircle(points) {
  let sxx = 0, sxy = 0, syy = 0, sx = 0, sy = 0, sxz = 0, syz = 0, sz = 0
  const n = points.length
  for (const [x, y] of points) {
    const z = x * x + y * y
    sxx += x * x; sxy += x * y; syy += y * y; sx += x; sy += y
    sxz += x * z; syz += y * z; sz += z
  }
  // Normal equations for [D, E, F]
  const A = [
    [sxx, sxy, sx],
    [sxy, syy, sy],
    [sx, sy, n],
  ]
  const b = [-sxz, -syz, -sz]
  const det = (m) =>
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
  const d = det(A)
  const col = (i) => A.map((row, r) => row.map((v, c) => (c === i ? b[r] : v)))
  const [D, E, F] = [0, 1, 2].map((i) => det(col(i)) / d)
  const cx = -D / 2
  const cy = -E / 2
  return { x: cx, y: cy, r: Math.sqrt(cx * cx + cy * cy - F) }
}

// The outline, to sub-pixel accuracy, where it meets the background: the
// bottom of every column across the wheel, and the outer edge of every row
// across its lower half (the inner side and the top run into the chassis)
function outline([gx, gy, gr], side) {
  const points = []
  const edge = (a, b) => (SOLID - a) / (b - a) // where alpha crosses SOLID between two pixels
  for (let x = Math.round(gx - gr * 0.8); x <= Math.round(gx + gr * 0.8); x++) {
    for (let y = Math.round(gy + gr * 1.4); y > gy; y--) {
      if (alpha(x, y) >= SOLID) {
        points.push([x, y + edge(alpha(x, y), alpha(x, y + 1))])
        break
      }
    }
  }
  const dir = side === 'left' ? -1 : 1
  for (let y = Math.round(gy); y <= Math.round(gy + gr * 0.8); y++) {
    for (let x = Math.round(gx + dir * gr * 1.4); dir * (x - gx) > 0; x -= dir) {
      if (alpha(x, y) >= SOLID) {
        points.push([x + dir * edge(alpha(x, y), alpha(x + dir, y)), y])
        break
      }
    }
  }
  return points
}

// The robot's bounds
let minX = W, minY = H, maxX = 0, maxY = 0
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++)
    if (alpha(x, y) > 8) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x)
      minY = Math.min(minY, y); maxY = Math.max(maxY, y)
    }
const guess = ([fx, fy, fr]) => [minX + fx * (maxX - minX), minY + fy * (maxY - minY), fr * (maxX - minX)]

const residuals = (points, c) => points.map(([x, y]) => Math.hypot(x - c.x, y - c.y) - c.r)
const rmsOf = (rs) => Math.sqrt(rs.reduce((s, r) => s + r * r, 0) / rs.length)
const median = (vs) => [...vs].sort((a, b) => a - b)[vs.length >> 1]

// Walking in from the tread toward the hub along rays all the way round, the
// first place it turns bright is the rim's edge
function rimEdge(c) {
  const points = []
  const STEP = 0.25
  for (let deg = 0; deg < 360; deg += 1.5) {
    const a = (deg * Math.PI) / 180
    const dx = Math.cos(a)
    const dy = Math.sin(a)
    let d = c.r * 0.92
    let prev = luma(c.x + dx * d, c.y + dy * d)
    for (d -= STEP; d > c.r * 0.35; d -= STEP) {
      const v = luma(c.x + dx * d, c.y + dy * d)
      if (prev < RIM && v >= RIM) {
        const at = d + STEP * (1 - (RIM - prev) / (v - prev))
        points.push([c.x + dx * at, c.y + dy * at])
        break
      }
      prev = v
    }
  }
  return points
}

const wheels = {}
for (const side of ['left', 'right']) {
  // A first guess from the outline, then the rim, twice, dropping strays
  // (a spoke's highlight, a fleck on the tyre) between fits
  const tyre = outline(guess(GUESS[side]), side)
  let c = fitCircle(tyre)
  let rim
  for (let pass = 0; pass < 3; pass++) {
    rim = rimEdge(c)
    const fit = fitCircle(rim)
    const rs = residuals(rim, fit)
    const spread = 2.5 * median(rs.map(Math.abs)) + 0.3
    rim = rim.filter((_, i) => Math.abs(rs[i]) < spread)
    const tight = fitCircle(rim)
    c = { x: tight.x, y: tight.y, r: c.r, rim: tight.r }
  }
  const rimRms = rmsOf(residuals(rim, { x: c.x, y: c.y, r: c.rim }))
  // The tyre's radius about that centre: the median of its outline
  const r = median(tyre.map(([x, y]) => Math.hypot(x - c.x, y - c.y)))
  wheels[side] = { x: c.x, y: c.y, r, rim: c.rim }
  console.log(`${side}: centre (${c.x.toFixed(2)}, ${c.y.toFixed(2)}), rim r ${c.rim.toFixed(2)} (${rim.length} points, rms ${rimRms.toFixed(2)} px), tyre r ${r.toFixed(2)} px`)
}

// Cropped to the robot, padded
const left = Math.max(0, minX - PAD)
const top = Math.max(0, minY - PAD)
const bw = Math.min(W, maxX + PAD + 1) - left
const bh = Math.min(H, maxY + PAD + 1) - top

// Coverage of a pixel by a disc, antialiased over one pixel
const cover = (x, y, c, r) => Math.min(1, Math.max(0, r + 0.5 - Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y)))

// The body: the wheels' discs shaded (top half) or cleared (bottom half)
const body = Buffer.alloc(bw * bh * 4)
for (let y = 0; y < bh; y++)
  for (let x = 0; x < bw; x++) {
    const sx = x + left
    const sy = y + top
    const i = (sy * W + sx) * 4
    const o = (y * bw + x) * 4
    let [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]]
    for (const c of Object.values(wheels)) {
      // The tread's knobs and soft edge reach a few pixels past the median radius
      const k = cover(sx, sy, c, c.r + 4)
      if (!k) continue
      if (sy + 0.5 < c.y) {
        // Upper half: the well's shade, blended in at the disc's edge
        r = r + (WELL[0] - r) * k; g = g + (WELL[1] - g) * k; b = b + (WELL[2] - b) * k
        a = a + (255 - a) * k
      } else a = a * (1 - k)
    }
    // Lower half, further out: what's left of the tread's knobs (dark), which
    // would show as specks once the suspension lifts the wheel
    for (const c of Object.values(wheels))
      if (sy + 0.5 >= c.y && Math.hypot(sx + 0.5 - c.x, sy + 0.5 - c.y) < c.r + KNOBS && lumaPx(sx, sy) < 80) a = 0
    body[o] = r; body[o + 1] = g; body[o + 2] = b; body[o + 3] = Math.round(a)
  }

// ...and any specks left floating free of him
{
  const seen = new Uint8Array(bw * bh)
  const solid = (p) => body[p * 4 + 3] > 24
  for (let p0 = 0; p0 < bw * bh; p0++) {
    if (seen[p0] || !solid(p0)) continue
    const blob = [p0]
    seen[p0] = 1
    for (let j = 0; j < blob.length; j++) {
      const p = blob[j], x = p % bw, y = (p - x) / bw
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        const q = ny * bw + nx
        if (nx >= 0 && ny >= 0 && nx < bw && ny < bh && !seen[q] && solid(q)) {
          seen[q] = 1
          blob.push(q)
        }
      }
    }
    if (blob.length < SPECK) for (const p of blob) body[p * 4 + 3] = 0
  }
}

fs.mkdirSync(OUT, { recursive: true })
const webp = { quality: 90, alphaQuality: 100, effort: 6 }
await sharp(body, { raw: { width: bw, height: bh, channels: 4 } }).webp(webp).toFile(`${OUT}/body.webp`)

// Each wheel: a square around its centre, cut to a perfect disc so it spins
// round (the real tyre isn't quite: knobbly tread, a flattened bottom). Its
// centre lands exactly on the middle of the image, so rotating about the
// middle spins it true. Where the photo has no tyre inside the disc, the
// tread is borrowed from the nearest solid spot at the same radius; where it
// shows the desk through the spokes, that's filled dark
const HUB = [26, 24, 22]
const rig = { body: { width: bw, height: bh }, wheels: {} }
for (const [side, c] of Object.entries(wheels)) {
  const size = Math.ceil(c.r + 2) * 2
  const wheel = Buffer.alloc(size * size * 4)
  const at = (dx, dy) => [Math.round(c.x + dx - 0.5), Math.round(c.y + dy - 0.5)]
  const solid = ([sx, sy]) => alpha(sx, sy) >= 250
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const k = cover(x, y, { x: size / 2, y: size / 2 }, c.r)
      if (!k) continue
      const dx = x + 0.5 - size / 2
      const dy = y + 0.5 - size / 2
      let src = at(dx, dy)
      let rgb = null
      if (!solid(src)) {
        const rho = Math.hypot(dx, dy)
        if (rho < c.rim) rgb = HUB
        else {
          const theta = Math.atan2(dy, dx)
          for (let step = 1; step < 360 && !rgb; step++)
            for (const s of [1, -1]) {
              const t = theta + (s * step * Math.PI) / 360
              const p = at(rho * Math.cos(t), rho * Math.sin(t))
              if (solid(p)) {
                src = p
                break
              }
            }
          if (!solid(src)) rgb = HUB
        }
      }
      const i = (src[1] * W + src[0]) * 4
      const o = (y * size + x) * 4
      ;[wheel[o], wheel[o + 1], wheel[o + 2]] = rgb ?? [data[i], data[i + 1], data[i + 2]]
      wheel[o + 3] = Math.round(255 * k)
    }
  await sharp(wheel, { raw: { width: size, height: size, channels: 4 } }).webp(webp).toFile(`${OUT}/wheel-${side}.webp`)
  // In body-image px
  rig.wheels[side] = { x: +(c.x - left).toFixed(2), y: +(c.y - top).toFixed(2), r: +c.r.toFixed(2), size }
}

fs.writeFileSync(RIG, JSON.stringify(rig, null, 2) + '\n')
for (const f of fs.readdirSync(OUT)) console.log(`${OUT}/${f}: ${(fs.statSync(`${OUT}/${f}`).size / 1024).toFixed(1)} KB`)
console.log(RIG, JSON.stringify(rig))
