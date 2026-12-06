import { useEffect, useRef, useState } from 'react'
import { fly, attitude, heading, stallSpeed, modelOrigin, groundAt, FLAP_DETENTS, IDLE, GROSS_WEIGHT } from './physics.js'
import { freeFlight } from './enter.js'
import * as THREE from 'three'

// The free-flight cockpit, in the dashboard strip where the switch was:
// a primary flight display (artificial horizon, speed and altitude tapes,
// vertical speed, heading) and an engine and systems display (N1 for each
// engine, flaps, gear, brakes). Drawn on canvases every frame, in the plain
// colours real glass cockpits use: white scales, green for normal, amber
// for caution, red for warning. No glow.

const KT = 1.94384
const FT = 3.28084
const DEG = 180 / Math.PI

const C = {
  bg: '#0b0c0d',
  sky: '#2f6fb8',
  ground: '#7b5130',
  white: '#f2f2ee',
  grey: '#3b3d40',
  tape: '#2a2c2f',
  green: '#4fd26b',
  cyan: '#5fd0e6',
  amber: '#f2b63c',
  red: '#ff4a3d',
  symbol: '#ffd84d', // the aircraft symbol, in the site's banana yellow (Airbus draws theirs yellow too)
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const origin = new THREE.Vector3()

function sizeCanvas(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = canvas.clientWidth
  const h = canvas.clientHeight
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  const ctx = canvas.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return { ctx, w, h }
}

const font = (px, weight = 600) => `${weight} ${px}px Ubuntu, system-ui, -apple-system, sans-serif`

function box(ctx, x, y, w, h, stroke = C.white, fill = C.bg) {
  ctx.fillStyle = fill
  ctx.fillRect(x, y, w, h)
  ctx.strokeStyle = stroke
  ctx.lineWidth = 1.5
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
}

// ---------- Primary flight display ----------

function drawPFD(canvas, data) {
  const { ctx, w, h } = sizeCanvas(canvas)
  ctx.fillStyle = C.bg
  ctx.fillRect(0, 0, w, h)
  const s = h / 200 // design units: the display is 200 tall
  const tapeW = 34 * s
  const vsiW = 18 * s
  const hdgH = 24 * s
  const adi = { x: tapeW + 6 * s, y: 6 * s, w: w - 2 * tapeW - vsiW - 18 * s, h: h - hdgH - 12 * s }
  drawAttitude(ctx, adi, data, s)
  drawSpeedTape(ctx, { x: 2 * s, y: adi.y, w: tapeW, h: adi.h }, data, s)
  drawAltTape(ctx, { x: adi.x + adi.w + 6 * s, y: adi.y, w: tapeW, h: adi.h }, data, s)
  drawVSI(ctx, { x: w - vsiW - 2 * s, y: adi.y + 10 * s, w: vsiW, h: adi.h - 20 * s }, data, s)
  drawHeading(ctx, { x: adi.x, y: h - hdgH - 3 * s, w: adi.w, h: hdgH }, data, s)
}

function drawAttitude(ctx, r, d, s) {
  const cx = r.x + r.w / 2
  const cy = r.y + r.h / 2
  const pxPerDeg = r.h / 46
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  // Sky and ground, rolled and pitched
  ctx.translate(cx, cy)
  ctx.rotate(-d.roll)
  ctx.translate(0, d.pitch * DEG * pxPerDeg)
  const big = r.w * 3
  ctx.fillStyle = C.sky
  ctx.fillRect(-big, -big * 2, big * 2, big * 2)
  ctx.fillStyle = C.ground
  ctx.fillRect(-big, 0, big * 2, big * 2)
  ctx.strokeStyle = C.white
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(-big, 0)
  ctx.lineTo(big, 0)
  ctx.stroke()
  // Pitch ladder
  ctx.fillStyle = C.white
  ctx.font = font(8 * s)
  ctx.textBaseline = 'middle'
  const nearest = Math.round(d.pitch * DEG / 2.5) * 2.5
  // (only round the middle, clear of the bank scale)
  for (let p = nearest - 17.5; p <= nearest + 17.5; p += 2.5) {
    if (p === 0 || Math.abs(p) > 90 || Math.abs(p - d.pitch * DEG) > 16) continue
    const y = -p * pxPerDeg
    const major = p % 10 === 0
    const half = (major ? 22 : p % 5 === 0 ? 12 : 5) * s
    ctx.beginPath()
    ctx.moveTo(-half, y)
    ctx.lineTo(half, y)
    ctx.stroke()
    if (major) {
      ctx.textAlign = 'right'
      ctx.fillText(Math.abs(p), -half - 3 * s, y)
      ctx.textAlign = 'left'
      ctx.fillText(Math.abs(p), half + 3 * s, y)
    }
  }
  ctx.restore()

  // Bank scale: fixed ticks, and the pointer turns with the horizon
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  const arc = Math.min(r.w, r.h) * 0.42
  ctx.translate(cx, cy)
  ctx.strokeStyle = C.white
  ctx.fillStyle = C.white
  ctx.lineWidth = 1.5
  for (const a of [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60]) {
    const t = (a * Math.PI) / 180
    const len = (Math.abs(a) === 30 || Math.abs(a) === 60 ? 7 : 4) * s
    ctx.beginPath()
    ctx.moveTo(Math.sin(t) * arc, -Math.cos(t) * arc)
    ctx.lineTo(Math.sin(t) * (arc + len), -Math.cos(t) * (arc + len))
    ctx.stroke()
  }
  triangle(ctx, 0, -arc - 1 * s, 4 * s, -1)
  ctx.rotate(-d.roll)
  ctx.fillStyle = Math.abs(d.roll * DEG) > 35 ? C.amber : C.white
  triangle(ctx, 0, -arc + 1 * s, 4 * s, 1)
  ctx.restore()

  // Flight path marker: where the plane is actually going
  if (d.speed > 20) {
    const fx = cx + THREE.MathUtils.clamp(d.drift * DEG * pxPerDeg, -r.w / 2 + 10, r.w / 2 - 10)
    const fy = cy + THREE.MathUtils.clamp((d.pitch - d.gamma) * DEG * pxPerDeg, -r.h / 2 + 10, r.h / 2 - 10)
    ctx.strokeStyle = C.green
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(fx, fy, 3.5 * s, 0, Math.PI * 2)
    ctx.moveTo(fx - 3.5 * s, fy)
    ctx.lineTo(fx - 9 * s, fy)
    ctx.moveTo(fx + 3.5 * s, fy)
    ctx.lineTo(fx + 9 * s, fy)
    ctx.moveTo(fx, fy - 3.5 * s)
    ctx.lineTo(fx, fy - 7 * s)
    ctx.stroke()
  }

  // The aircraft symbol, fixed in the middle
  ctx.fillStyle = C.symbol
  ctx.strokeStyle = C.bg
  ctx.lineWidth = 1
  for (const side of [-1, 1]) {
    ctx.beginPath()
    const x0 = cx + side * 10 * s
    const x1 = cx + side * 34 * s
    ctx.moveTo(x0, cy - 1.5 * s)
    ctx.lineTo(x1, cy - 1.5 * s)
    ctx.lineTo(x1, cy + 1.5 * s)
    ctx.lineTo(x0 + side * 3 * s, cy + 1.5 * s)
    ctx.lineTo(x0 + side * 3 * s, cy + 6 * s)
    ctx.lineTo(x0, cy + 6 * s)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  ctx.fillRect(cx - 2 * s, cy - 2 * s, 4 * s, 4 * s)

  // Radio altitude, low down
  if (d.radioAlt < 2500) {
    ctx.font = font(10 * s, 700)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = d.radioAlt < 200 && !d.gearDown ? C.amber : C.white
    ctx.fillText(Math.max(0, Math.round(d.radioAlt / 10) * 10), cx, r.y + r.h - 6 * s)
  }

  // Warnings, top middle: the most urgent one
  const warning = d.crashed ? ['CRASHED', C.red] : d.pullUp ? ['PULL UP', C.red] : d.stall ? ['STALL', C.red] : d.bankWarn ? ['BANK ANGLE', C.amber] : null
  if (warning) {
    ctx.font = font(10 * s, 700)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const tw = ctx.measureText(warning[0]).width + 10 * s
    box(ctx, cx - tw / 2, r.y + 18 * s, tw, 14 * s, warning[1])
    ctx.fillStyle = warning[1]
    ctx.fillText(warning[0], cx, r.y + 25 * s)
  }
}

function triangle(ctx, x, y, size, dir) {
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x - size, y + dir * size * 1.4)
  ctx.lineTo(x + size, y + dir * size * 1.4)
  ctx.closePath()
  ctx.fill()
}

function tape(ctx, r, value, step, labelEvery, pxPerUnit, format, align, s, bands = []) {
  ctx.save()
  ctx.fillStyle = C.tape
  ctx.fillRect(r.x, r.y, r.w, r.h)
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  const cy = r.y + r.h / 2
  for (const [from, to, color] of bands) {
    const y0 = cy - (to - value) * pxPerUnit
    const y1 = cy - (from - value) * pxPerUnit
    ctx.fillStyle = color
    ctx.fillRect(align === 'right' ? r.x + r.w - 4 * s : r.x, y0, 4 * s, y1 - y0)
  }
  ctx.strokeStyle = C.white
  ctx.fillStyle = C.white
  ctx.lineWidth = 1.2
  ctx.font = font(8.5 * s)
  ctx.textBaseline = 'middle'
  const span = r.h / 2 / pxPerUnit
  const first = Math.floor((value - span) / step) * step
  for (let v = first; v <= value + span; v += step) {
    if (v < 0 && align === 'right') continue
    const y = cy - (v - value) * pxPerUnit
    const tick = 5 * s
    ctx.beginPath()
    if (align === 'right') {
      ctx.moveTo(r.x + r.w, y)
      ctx.lineTo(r.x + r.w - tick, y)
    } else {
      ctx.moveTo(r.x, y)
      ctx.lineTo(r.x + tick, y)
    }
    ctx.stroke()
    if (Math.round(v) % labelEvery === 0) {
      ctx.textAlign = align === 'right' ? 'right' : 'left'
      ctx.fillText(format(v), align === 'right' ? r.x + r.w - tick - 2 * s : r.x + tick + 2 * s, y)
    }
  }
  ctx.restore()
  // The read-out box
  const bh = 16 * s
  box(ctx, r.x, cy - bh / 2, r.w, bh)
  ctx.fillStyle = C.white
  ctx.font = font(10.5 * s, 700)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(format(value, true), r.x + r.w / 2, cy + 0.5)
}

function drawSpeedTape(ctx, r, d, s) {
  // (In thin air the indicated speed falls to nothing: show true airspeed, labelled TAS)
  const thin = d.space > 0.5
  const vs = thin ? 0 : d.stallKt
  tape(ctx, r, thin ? d.tas : d.ias, 10, 20, r.h / 90, (v, readout) => (readout ? Math.max(0, Math.round(v)) : v < 30 ? '' : Math.round(v)), 'right', s, [
    [0, vs, C.red],
    [vs, vs * 1.13, C.amber],
  ])
  label(ctx, thin ? 'TAS' : 'KT', r.x + r.w / 2, r.y + r.h + 7 * s, s)
}

function drawAltTape(ctx, r, d, s) {
  tape(ctx, r, d.altFt, 100, 500, r.h / 900, (v, readout) => (readout ? Math.round(v / 10) * 10 : Math.round(v)), 'left', s)
  label(ctx, 'FT', r.x + r.w / 2, r.y + r.h + 7 * s, s)
}

function label(ctx, text, x, y, s) {
  ctx.fillStyle = '#9fa3a6'
  ctx.font = font(7 * s)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x, y)
}

function drawVSI(ctx, r, d, s) {
  ctx.fillStyle = C.tape
  ctx.fillRect(r.x, r.y, r.w, r.h)
  const cy = r.y + r.h / 2
  // Non-linear scale: fine near zero, ±6000 ft/min at the ends
  const at = (fpm) => cy - Math.sign(fpm) * Math.sqrt(Math.min(Math.abs(fpm), 6000) / 6000) * (r.h / 2 - 2 * s)
  ctx.strokeStyle = C.white
  ctx.lineWidth = 1
  for (const v of [-6000, -2000, -1000, -500, 0, 500, 1000, 2000, 6000]) {
    const y = at(v)
    ctx.beginPath()
    ctx.moveTo(r.x, y)
    ctx.lineTo(r.x + (v === 0 ? 8 : 4) * s, y)
    ctx.stroke()
  }
  ctx.strokeStyle = C.green
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(r.x + r.w, cy)
  ctx.lineTo(r.x + 2 * s, at(d.vsFpm))
  ctx.stroke()
  if (Math.abs(d.vsFpm) > 400) {
    ctx.fillStyle = C.green
    ctx.font = font(7.5 * s, 700)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(Math.round(Math.abs(d.vsFpm) / 100), r.x + r.w / 2, d.vsFpm > 0 ? r.y - 5 * s : r.y + r.h + 5 * s)
  }
}

function drawHeading(ctx, r, d, s) {
  ctx.save()
  ctx.fillStyle = C.tape
  ctx.fillRect(r.x, r.y, r.w, r.h)
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  const cx = r.x + r.w / 2
  const pxPerDeg = r.w / 60
  ctx.strokeStyle = C.white
  ctx.fillStyle = C.white
  ctx.lineWidth = 1.2
  ctx.font = font(8.5 * s)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  const first = Math.floor((d.heading - 35) / 5) * 5
  for (let hdg = first; hdg <= d.heading + 35; hdg += 5) {
    const x = cx + (hdg - d.heading) * pxPerDeg
    const major = hdg % 10 === 0
    ctx.beginPath()
    ctx.moveTo(x, r.y)
    ctx.lineTo(x, r.y + (major ? 6 : 3) * s)
    ctx.stroke()
    if (major) {
      const n = (((hdg % 360) + 360) % 360) / 10
      ctx.fillText({ 0: 'N', 9: 'E', 18: 'S', 27: 'W' }[n] ?? String(n).padStart(2, '0'), x, r.y + 8 * s)
    }
  }
  ctx.restore()
  const bw = 30 * s
  box(ctx, cx - bw / 2, r.y + 6 * s, bw, r.h - 7 * s)
  ctx.fillStyle = C.white
  ctx.font = font(10 * s, 700)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(String(Math.round(d.heading) % 360 || 360).padStart(3, '0'), cx, r.y + 6 * s + (r.h - 7 * s) / 2 + 0.5)
  ctx.fillStyle = C.white
  triangle(ctx, cx, r.y + 5 * s, 3 * s, -1)
}

// ---------- Engine and systems display ----------

function drawEICAS(canvas, d) {
  const { ctx, w, h } = sizeCanvas(canvas)
  ctx.fillStyle = C.bg
  ctx.fillRect(0, 0, w, h)
  const s = h / 200
  const dialR = Math.min(w / 6.6, 34 * s)
  const dialY = 12 * s + dialR
  ;['L', 'C', 'R'].forEach((id, i) => {
    const x = (w / 3) * (i + 0.5)
    dial(ctx, x, dialY, dialR, d.n1[id], d.lever, d.crashed || d.failed[id], s)
    ctx.fillStyle = d.failed[id] ? C.red : '#9fa3a6'
    ctx.font = font(7.5 * s, d.failed[id] ? 700 : 600)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(d.failed[id] ? 'FIRE' : i + 1, x - dialR * 0.55, dialY + dialR * 0.2 + 7 * s)
  })
  ctx.fillStyle = '#9fa3a6'
  ctx.font = font(8 * s, 700)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText('N1', 6 * s, 10 * s)

  // Systems, in rows
  const rows = []
  const flapsMoving = Math.abs(d.flaps - d.flapTarget) > 0.3
  rows.push(['FLAPS', `${Math.round(d.flaps)}`, flapsMoving ? C.cyan : C.green])
  const gear = d.gear <= 0.001 ? ['DOWN', C.green] : d.gear >= 0.999 ? ['UP', C.white] : ['TRANSIT', C.amber]
  rows.push(['GEAR', ...gear])
  if (d.boost > 0.05) rows.push(['BOOST', d.space > 0.98 && d.alt > 60000 ? 'LIMIT' : 'ON', C.cyan])
  else if (d.brakes) rows.push(['BRAKES', 'ON', C.amber])
  else if (d.space > 0.02) rows.push(['AIR', `${Math.round((1 - d.space) * 100)}%`, d.space > 0.6 ? C.amber : C.white])
  else rows.push(['GW', `${(GROSS_WEIGHT / 1000).toFixed(0)} t`, C.white])
  const top = dialY + dialR * 0.2 + 22 * s
  const rowH = Math.max(13 * s, (h - top - 6 * s) / rows.length)
  rows.forEach(([name, value, color], i) => {
    const y = top + rowH * (i + 0.5)
    ctx.font = font(9 * s, 600)
    ctx.textAlign = 'left'
    ctx.fillStyle = '#9fa3a6'
    ctx.fillText(name, 10 * s, y)
    ctx.font = font(10 * s, 700)
    ctx.textAlign = 'right'
    ctx.fillStyle = color
    ctx.fillText(value, w - 10 * s, y)
  })
}

function dial(ctx, x, y, r, n1, lever, crashed, s) {
  const pct = n1 * 100
  const from = Math.PI * 0.75
  const sweep = Math.PI * 1.25
  const at = (p) => from + (Math.min(p, 110) / 110) * sweep
  ctx.lineWidth = 1.5
  ctx.strokeStyle = C.white
  ctx.beginPath()
  ctx.arc(x, y, r, from, at(102))
  ctx.stroke()
  ctx.strokeStyle = C.red
  ctx.beginPath()
  ctx.arc(x, y, r, at(102), at(110))
  ctx.stroke()
  // The filled sector up to the needle
  ctx.fillStyle = '#3d4044'
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.arc(x, y, r - 1, from, at(pct))
  ctx.closePath()
  ctx.fill()
  // Where the lever has it going
  const cmd = (IDLE + (1 - IDLE) * (crashed ? 0 : lever)) * 100
  ctx.strokeStyle = C.cyan
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(x + Math.cos(at(cmd)) * (r - 4 * s), y + Math.sin(at(cmd)) * (r - 4 * s))
  ctx.lineTo(x + Math.cos(at(cmd)) * (r + 4 * s), y + Math.sin(at(cmd)) * (r + 4 * s))
  ctx.stroke()
  ctx.strokeStyle = C.white
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + Math.cos(at(pct)) * (r - 2 * s), y + Math.sin(at(pct)) * (r - 2 * s))
  ctx.stroke()
  // Read-out
  const bw = r * 1.25
  const bh = 14 * s
  box(ctx, x - bw / 2 + r * 0.25, y + r * 0.2, bw, bh, crashed ? C.red : C.white)
  ctx.fillStyle = crashed ? C.red : C.white
  ctx.font = font(9.5 * s, 700)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(pct.toFixed(1), x + r * 0.25, y + r * 0.2 + bh / 2 + 0.5)
}

// ---------- The readings, once a frame ----------

const v = new THREE.Vector3()
const fwd = new THREE.Vector3()
const cross = new THREE.Vector3()
function readings() {
  const { pitch, roll } = attitude()
  modelOrigin(origin)
  const speed = fly.v.length()
  const radioAlt = (origin.y - groundAt(origin.x, origin.z)) * FT
  const vsFpm = fly.v.y * 60 * FT
  // Flight path: its climb angle, and how far off the nose it's tracking
  const gamma = speed > 1 ? Math.asin(THREE.MathUtils.clamp(fly.v.y / speed, -1, 1)) : pitch
  v.copy(fly.v).setY(0)
  fwd.set(1, 0, 0).applyQuaternion(fly.q).setY(0)
  // (+ when it's tracking right of the nose)
  const drift = v.lengthSq() > 1 && fwd.lengthSq() > 0.01 ? Math.atan2(cross.crossVectors(v, fwd).y, v.dot(fwd)) : 0
  const airborne = fly.wheelsDown === 0
  return {
    pitch,
    roll,
    speed,
    gamma,
    drift,
    ias: fly.ias * KT,
    altFt: origin.y * FT,
    radioAlt,
    vsFpm,
    heading: heading(),
    stallKt: stallSpeed() * KT,
    stall: fly.stall > 0.05 && airborne && fly.space < 0.5, // (no wings to stall in space)
    pullUp: airborne && !fly.crashed && radioAlt < 2000 && vsFpm < -(1500 + radioAlt * 1.2),
    bankWarn: Math.abs(roll * DEG) > 35 && airborne,
    crashed: fly.crashed,
    gearDown: fly.gear < 0.02,
    n1: fly.n1,
    lever: fly.lever,
    flaps: fly.flaps,
    flapTarget: FLAP_DETENTS[fly.flapDetent],
    gear: fly.gear,
    brakes: fly.input.brakes,
    boost: fly.boost,
    space: fly.space,
    alt: origin.y,
    tas: speed * KT,
    failed: fly.failed,
  }
}

// The two screens, and the help card and messages over the dashboard
export default function Displays() {
  const pfd = useRef(null)
  const eicas = useRef(null)
  const [help, setHelp] = useState(true)
  const [crashed, setCrashed] = useState(false)

  useEffect(() => {
    let raf = 0
    const frame = () => {
      const d = readings()
      if (pfd.current) drawPFD(pfd.current, d)
      if (eicas.current) drawEICAS(eicas.current, d)
      setCrashed(d.crashed)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    freeFlight.toggleHelp = () => setHelp((shown) => !shown)
    // The card gets out of the way after a while
    const hide = setTimeout(() => setHelp(false), 16000)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(hide)
      freeFlight.toggleHelp = null
    }
  }, [])

  const leave = isMac ? 'Ctrl Option Shift Y' : 'Ctrl Alt Shift Y'
  return (
    <>
      <div className="ff-screens" aria-label="Flight displays" role="img">
        <span className="ff-bezel ff-bezel-pfd">
          <canvas ref={pfd} className="ff-screen" />
        </span>
        <span className="ff-bezel ff-bezel-eicas">
          <canvas ref={eicas} className="ff-screen" />
        </span>
      </div>
      <div className={`ff-help${help ? ' is-shown' : ''}`} aria-hidden={!help}>
        <p className="ff-help-title">Free flight</p>
        <dl>
          <dt>W S</dt>
          <dd>nose down / up</dd>
          <dt>A D</dt>
          <dd>roll</dd>
          <dt>Q E</dt>
          <dd>rudder, steering</dd>
          <dt>R F</dt>
          <dd>thrust</dd>
          <dt>Z X</dt>
          <dd>flaps</dd>
          <dt>G</dt>
          <dd>gear</dd>
          <dt>B</dt>
          <dd>brakes</dd>
          <dt>Space</dt>
          <dd>boost, to space and back</dd>
          <dt>Esc</dt>
          <dd>back to the runway</dd>
          <dt>H</dt>
          <dd>hide this</dd>
        </dl>
        <p className="ff-help-note">Drag to look around, scroll to zoom. A gamepad works too.</p>
        <p className="ff-help-note">{leave} to leave</p>
      </div>
      <p className={`go-hint ff-crashed${crashed ? ' is-shown' : ''}`} aria-hidden={!crashed}>
        Crashed. Esc to go again
      </p>
    </>
  )
}
