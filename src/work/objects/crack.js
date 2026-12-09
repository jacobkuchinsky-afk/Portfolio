import * as THREE from 'three'

// The paint cracked open where Babo went in: a dark split along the line he
// entered on, with jagged cracks running out from it and a few chips of
// paint knocked loose. Drawn once on a canvas, 2:1, the split running across.
export function inkCrack() {
  const W = 512
  const H = 256
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const g = cv.getContext('2d')
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const ink = (a) => `rgba(46, 30, 3, ${a})`

  // the split itself, widest in the middle
  g.fillStyle = ink(0.78)
  g.beginPath()
  const half = W * 0.27
  g.moveTo(W / 2 - half, H / 2)
  for (let i = 0; i <= 12; i++) {
    const x = W / 2 - half + (i / 12) * half * 2
    g.lineTo(x, H / 2 - Math.sin((i / 12) * Math.PI) * 9 - rnd() * 3)
  }
  for (let i = 12; i >= 0; i--) {
    const x = W / 2 - half + (i / 12) * half * 2
    g.lineTo(x, H / 2 + Math.sin((i / 12) * Math.PI) * 8 + rnd() * 3)
  }
  g.fill()

  // cracks: jagged, thinning as they run out
  g.lineCap = 'round'
  g.lineJoin = 'miter'
  for (let n = 0; n < 15; n++) {
    const side = n % 2 ? 1 : -1
    let x = W / 2 + (rnd() - 0.5) * half * 1.8
    let y = H / 2 + side * 6
    let a = side * (Math.PI / 2) + (rnd() - 0.5) * 1.9
    const steps = 4 + Math.floor(rnd() * 5)
    const len = 9 + rnd() * 13
    for (let s = 0; s < steps; s++) {
      const nx = x + Math.cos(a) * len
      const ny = y + Math.sin(a) * len * 0.75
      g.strokeStyle = ink(0.62 * (1 - s / steps) + 0.12)
      g.lineWidth = 3.2 * (1 - s / steps) + 0.6
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(nx, ny)
      g.stroke()
      x = nx
      y = ny
      a += (rnd() - 0.5) * 0.9
      if (x < 8 || x > W - 8 || y < 8 || y > H - 8) break
    }
  }

  // chips of paint knocked loose
  for (let n = 0; n < 11; n++) {
    const a = rnd() * Math.PI * 2
    const r = half * (0.7 + rnd() * 0.6)
    const x = W / 2 + Math.cos(a) * r
    const y = H / 2 + Math.sin(a) * r * 0.45
    const s = 2 + rnd() * 4
    g.fillStyle = ink(0.45)
    g.beginPath()
    g.moveTo(x, y - s)
    g.lineTo(x + s * 1.2, y + s * 0.4)
    g.lineTo(x - s * 0.6, y + s)
    g.fill()
  }

  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
