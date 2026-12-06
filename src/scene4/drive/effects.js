import { Vec2 } from 'planck'

// What makes driving Babo feel physical: a little map in the corner of what
// his LiDAR sees, built from real ray casts the way his SLAM maps are, tyre
// scuffs along the ground, and a thump of the camera on big landings. World
// things are in metres; toScreen maps them to CSS px and k is CSS px per metre.

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

// ---------- LiDAR map ----------

// His LiDAR spins and casts rays across the course. Each ray marks the cells it
// passes through as free and the cell it hits as a wall: an occupancy grid,
// coloured like the maps in his dashboard (grey unknown, light free space,
// dark walls), shown round him in a small panel in the top-right corner with
// his live rays and a green dot for him. No label
const LIDAR = {
  at: new Vec2(-0.62, 0.84), // where it sits on him: the black puck on top, at his front
  range: 8, // m
  turns: 2, // per second
  rays: 360, // per turn
  live: 90, // latest rays drawn in the panel
}
const GRID = { cell: 0.1, x0: -80, x1: 4, y0: -3, y1: 14 } // m: the whole park
const MAP = { span: 14, fade: 0.6 } // m across the panel; s to fade in
const COLOURS = { unknown: '#6e6e6e', free: [216, 216, 216], wall: [24, 24, 24], ray: 'rgba(110, 220, 130, 0.28)', robot: '#5fd36e', border: '#2a2416' }

export function createLidarMap(world, ignore) {
  const cols = Math.round((GRID.x1 - GRID.x0) / GRID.cell)
  const rows = Math.round((GRID.y1 - GRID.y0) / GRID.cell)
  const cells = new Uint8Array(cols * rows) // 0 unknown, 1 free, 2 wall
  const grid = document.createElement('canvas')
  grid.width = cols
  grid.height = rows
  const g = grid.getContext('2d')
  const image = g.createImageData(cols, rows)
  let dirty = null // [c0, r0, c1, r1] changed since the last draw
  let angle = Math.PI // starts pointing ahead of him, left
  let carry = 0
  let origin = null
  let heading = 0
  let shownAt = null
  const live = [] // [x0, y0, x1, y1]

  const col = (x) => Math.floor((x - GRID.x0) / GRID.cell)
  const row = (y) => Math.floor((GRID.y1 - y) / GRID.cell) // row 0 at the top
  function mark(c, r, value) {
    if (c < 0 || r < 0 || c >= cols || r >= rows) return
    const i = r * cols + c
    if (cells[i] === value || (value === 1 && cells[i] === 2)) return // a wall stays a wall
    cells[i] = value
    const [R, G, B] = value === 2 ? COLOURS.wall : COLOURS.free
    image.data.set([R, G, B, 255], i * 4)
    dirty = dirty ? [Math.min(dirty[0], c), Math.min(dirty[1], r), Math.max(dirty[2], c), Math.max(dirty[3], r)] : [c, r, c, r]
  }

  return {
    scan(body, dt, now) {
      shownAt ??= now
      origin = body.getWorldPoint(LIDAR.at)
      heading = body.getAngle()
      carry += dt * LIDAR.turns * LIDAR.rays
      const n = Math.floor(carry)
      carry -= n
      for (let i = 0; i < n; i++) {
        angle -= (Math.PI * 2) / LIDAR.rays
        const dx = Math.cos(angle)
        const dy = Math.sin(angle)
        const end = new Vec2(origin.x + dx * LIDAR.range, origin.y + dy * LIDAR.range)
        let hit = null
        world.rayCast(origin, end, (fixture, point, normal, fraction) => {
          if (ignore(fixture)) return -1
          hit = { x: point.x, y: point.y, f: fraction }
          return fraction
        })
        const reach = (hit ? hit.f : 1) * LIDAR.range
        for (let d = 0; d < reach - GRID.cell; d += GRID.cell * 0.8) mark(col(origin.x + dx * d), row(origin.y + dy * d), 1)
        if (hit) mark(col(hit.x), row(hit.y), 2)
        live.push([origin.x, origin.y, hit ? hit.x : end.x, hit ? hit.y : end.y])
      }
      if (live.length > LIDAR.live) live.splice(0, live.length - LIDAR.live)
    },
    // In screen space, top right, under the sound pill
    draw(ctx, view, now) {
      if (!origin || shownAt === null) return
      if (dirty) {
        const [c0, r0, c1, r1] = dirty
        g.putImageData(image, 0, 0, c0, r0, c1 - c0 + 1, r1 - r0 + 1)
        dirty = null
      }
      const size = Math.round(clamp(view.w * 0.14, 116, 190))
      const left = view.w - size - 14
      const top = 52
      const per = size / MAP.span // panel px per metre
      // The window of the grid round him
      const sw = MAP.span / GRID.cell
      const sx = (origin.x - GRID.x0) / GRID.cell - sw / 2
      const sy = (GRID.y1 - origin.y) / GRID.cell - sw / 2
      ctx.save()
      ctx.globalAlpha = clamp((now - shownAt) / MAP.fade, 0, 1)
      ctx.beginPath()
      ctx.roundRect(left, top, size, size, 8)
      ctx.fillStyle = COLOURS.unknown
      ctx.fill()
      ctx.save()
      ctx.clip()
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(grid, sx, sy, sw, sw, left, top, size, size)
      // Where each live ray went, from him
      const cx = left + size / 2
      const cy = top + size / 2
      const at = (x, y) => [cx + (x - origin.x) * per, cy - (y - origin.y) * per]
      ctx.strokeStyle = COLOURS.ray
      ctx.lineWidth = 1
      ctx.beginPath()
      for (const [x0, y0, x1, y1] of live) {
        const [a, b] = at(x0, y0)
        const [c, d] = at(x1, y1)
        ctx.moveTo(a, b)
        ctx.lineTo(c, d)
      }
      ctx.stroke()
      // Him: a dot, and a tick the way he's facing (left, turned with him)
      const face = Math.PI + heading
      ctx.strokeStyle = ctx.fillStyle = COLOURS.robot
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.lineTo(cx + Math.cos(face) * 9, cy - Math.sin(face) * 9)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(cx, cy, 3.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      ctx.lineWidth = 1.5
      ctx.strokeStyle = COLOURS.border
      ctx.stroke()
      ctx.restore()
    },
    count: () => cells.reduce((n, c) => n + (c === 2), 0),
  }
}

// ---------- Tyre tracks ----------

// Light scuffs just under the surface where his tyres have been, fading over a
// few seconds; heavier where he lands or spins his wheels
const TRACK = { every: 0.035, gap: 0.25, fade: 4, width: 2.5 }

export function createTracks() {
  const marks = [] // [x, y, time, strength, segment]
  const last = new Map() // wheel → [x, y, time, segment]
  let segments = 0
  return {
    note(wheel, x, y, now, strength) {
      const prev = last.get(wheel)
      if (prev && Math.hypot(x - prev[0], y - prev[1]) < TRACK.every) return
      const joined = prev && Math.hypot(x - prev[0], y - prev[1]) < TRACK.gap && now - prev[2] < 0.12
      const segment = joined ? prev[3] : ++segments
      marks.push([x, y, now, strength, segment])
      last.set(wheel, [x, y, now, segment])
    },
    lift(wheel) {
      last.delete(wheel)
    },
    draw(ctx, toScreen, k, now, left, right) {
      while (marks.length && now - marks[0][2] > TRACK.fade) marks.shift()
      ctx.lineWidth = TRACK.width
      ctx.lineCap = 'round'
      const down = TRACK.width * 0.8 // just under the surface, on the dark ground
      for (let i = 1; i < marks.length; i++) {
        const a = marks[i - 1]
        const b = marks[i]
        if (a[4] !== b[4] || b[0] < left || b[0] > right) continue
        const alpha = (1 - (now - a[2]) / TRACK.fade) * Math.min(a[3], b[3]) * 0.45
        if (alpha <= 0) continue
        const [ax, ay] = toScreen(a[0], a[1])
        const [bx, by] = toScreen(b[0], b[1])
        ctx.strokeStyle = `rgba(235, 230, 216, ${alpha.toFixed(3)})`
        ctx.beginPath()
        ctx.moveTo(ax, ay + down)
        ctx.lineTo(bx, by + down)
        ctx.stroke()
      }
    },
  }
}

// ---------- Shake ----------

// A thump of the whole picture: kicks add up to `max` px, and die away fast
export function createShake(max = 14) {
  let amp = 0
  const offset = { x: 0, y: 0 }
  return {
    offset,
    kick(px) {
      amp = Math.min(max, amp + px)
    },
    update(dt) {
      amp *= Math.exp(-dt * 10)
      if (amp < 0.2) amp = 0
      offset.x = (Math.random() * 2 - 1) * amp * 0.6
      offset.y = (Math.random() * 2 - 1) * amp
    },
  }
}
