import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { scroll, cursor, local, smooth, easeInOut } from '../scroll.js'
import { drop, reduced } from '../layout.js'
import { Slot } from './Table.jsx'

// BananaVinci: an editor window on a stand, drawn from the project's own demo
// (BananaVinci/projects/demo/demo.banana): its title frame in the preview,
// its real tracks and clips on the timeline. In its chapter the window comes
// apart: the preview steps forward, the tracks fan out one by one, and the
// .banana file the whole edit lives in rises from behind, its real text on it.
// Once there's a screen recording at public/video/bananavinci.mp4 it plays in
// the preview instead of the still frame.

const W = 0.86
const H = 0.6
const PREVIEW = { w: 0.6, h: 0.3375, y: 0.105 }
const TRACK_H = 0.052

const FILE_TEXT = `# BananaVinci project file (.banana)
# safe to edit by hand or by AI.
# The editor reloads when this file is saved.

format: 1

project:
  name: BananaVinci Demo
  width: 1920
  height: 1080
  fps: 30

markers:
  - { time: 4, name: drop, color: yellow }

tracks:
  - id: V2
    kind: video
    name: Titles
    objects:
      - id: title-1
        type: text
        start: 0.5
        duration: 3.5
        text: BANANA TIME
        color: "#FACC15"`

// The demo's tracks, from the file: [name, colour, [start, end, label]…]
const TRACKS = [
  ['V2 Titles', '#e7b416', [[0.5, 4, 'BANANA TIME'], [5, 9, 'lower third']]],
  ['V1 Background', '#3f73d8', [[0, 4, 'backdrop.png'], [4, 7.2, 'test_pattern'], [7.2, 10, 'test_pattern']]],
  ['A1 Music', '#2f9e6a', [[0, 12, 'music.mp3']]],
]
const SPAN = 12

function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  draw(cv.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function previewFrame() {
  return canvasTexture(1280, 720, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w * 0.8, h * 1.1)
    grad.addColorStop(0, '#fcd116')
    grad.addColorStop(0.55, '#4e5b55')
    grad.addColorStop(0.8, '#1f3868')
    g.fillStyle = grad
    g.fillRect(0, 0, w, h)
    g.font = '800 118px Inter, "Segoe UI", Arial, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineJoin = 'round'
    g.lineWidth = 16
    g.strokeStyle = '#000'
    g.strokeText('BANANA TIME', w / 2, h / 2 - 40)
    g.fillStyle = '#facc15'
    g.fillText('BANANA TIME', w / 2, h / 2 - 40)
  })
}

function trackStrip([name, color, clips], playhead) {
  return canvasTexture(1024, 96, (g, w, h) => {
    g.fillStyle = '#1b1c20'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#26272c'
    g.fillRect(0, 0, 190, h)
    g.fillStyle = '#c9c7c0'
    g.font = '600 26px Ubuntu, Arial, sans-serif'
    g.textBaseline = 'middle'
    g.fillText(name, 16, h / 2)
    const x0 = 200
    const sx = (w - x0 - 10) / SPAN
    for (const [a, b, label] of clips) {
      const x = x0 + a * sx
      const cw = (b - a) * sx - 4
      g.fillStyle = color
      g.beginPath()
      g.roundRect(x, 12, cw, h - 24, 8)
      g.fill()
      g.fillStyle = 'rgba(0,0,0,0.25)'
      if (name.startsWith('A')) {
        // a waveform for the audio
        for (let i = 0; i < cw; i += 5) {
          const v = (Math.sin(i * 0.11) * 0.5 + Math.sin(i * 0.037) * 0.5) * 0.5 + 0.5
          const hh = 8 + v * (h - 44)
          g.fillRect(x + i, h / 2 - hh / 2, 3, hh)
        }
      }
      g.fillStyle = 'rgba(10,10,12,0.85)'
      g.font = '600 22px Ubuntu, Arial, sans-serif'
      g.fillText(label, x + 12, h / 2)
    }
    g.fillStyle = '#ff5a4a'
    g.fillRect(x0 + playhead * sx, 0, 3, h)
  })
}

function fileCard() {
  return canvasTexture(768, 1024, (g, w, h) => {
    g.fillStyle = '#fbf7ea'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#ece4cc'
    g.fillRect(0, 0, w, 70)
    g.fillStyle = '#2a2416'
    g.font = '700 30px Ubuntu, Arial, sans-serif'
    g.fillText('demo.banana', 30, 46)
    g.font = '24px Menlo, Consolas, monospace'
    FILE_TEXT.split('\n').forEach((line, i) => {
      g.fillStyle = line.trim().startsWith('#') ? '#8a8270' : '#2a2416'
      g.fillText(line, 30, 118 + i * 35)
    })
  })
}

export function BananaVinci() {
  const anchor = useRef()
  const preview = useRef()
  const file = useRef()
  const strips = useRef([])
  const tag = useRef([])
  const tex = useMemo(
    () => ({ preview: previewFrame(), tracks: TRACKS.map((t) => trackStrip(t, 2)), file: fileCard() }),
    [],
  )
  // A real recording replaces the still frame when there is one
  const [clip, setClip] = useState(null)
  useEffect(() => {
    let cancelled = false
    fetch('/video/bananavinci.mp4', { method: 'HEAD' })
      .then((r) => {
        if (cancelled || !r.ok || !(r.headers.get('content-type') ?? '').startsWith('video')) return
        const v = document.createElement('video')
        Object.assign(v, { src: '/video/bananavinci.mp4', muted: true, loop: true, playsInline: true })
        const t = new THREE.VideoTexture(v)
        t.colorSpace = THREE.SRGBColorSpace
        setClip({ v, t })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])
  useEffect(() => {
    if (!clip) return
    clip.v.play().catch(() => {})
    return () => clip.v.pause()
  }, [clip])

  useFrame((state) => {
    const t = state.clock.elapsedTime
    const c = cursor()
    const f = local(c, 'bananavinci')
    const d = drop(4, t)
    anchor.current.position.set(0, d.y, 0)
    anchor.current.rotation.z = d.tilt
    const inC = c > 3.9 && c < 5.1
    const e = inC ? easeInOut(smooth(0.16, 0.58, f)) * (1 - easeInOut(smooth(0.8, 0.96, f))) : 0
    const hover = reduced ? 0 : Math.sin(t * 1.2) * 0.006 * e
    preview.current.position.set(0.06 * e, PREVIEW.y + 0.1 * e + hover, 0.02 + 0.2 * e)
    strips.current.forEach((s, i) => {
      if (!s) return
      // each track a little later than the one above it
      const ei = inC ? easeInOut(smooth(0.2 + i * 0.07, 0.6 + i * 0.05, f)) * (1 - easeInOut(smooth(0.8, 0.96, f))) : 0
      s.position.set(0.03 * ei * i, -0.14 - i * (TRACK_H + 0.008) - 0.05 * ei * (i + 1), 0.02 + (0.1 + 0.09 * i) * ei)
      s.rotation.x = -0.35 * ei
    })
    const fe = inC ? easeInOut(smooth(0.3, 0.68, f)) * (1 - easeInOut(smooth(0.78, 0.94, f))) : 0
    file.current.visible = fe > 0.005
    file.current.position.set(0.12 - 0.12 * fe, 0.05 + 0.58 * fe, -0.05 + 0.08 * fe)
    file.current.rotation.set(-0.12 * fe, 0, -0.04 + 0.04 * fe)
    const show = (inC ? smooth(0.5, 0.62, f) * (1 - smooth(0.74, 0.8, f)) : 0).toFixed(3)
    for (const el of tag.current) if (el) el.style.opacity = show
  })

  return (
    <Slot id="bananavinci">
    <group ref={anchor}>
      <mesh position={[0, 0.012, -0.06]} castShadow receiveShadow>
        <boxGeometry args={[0.34, 0.024, 0.2]} />
        <meshStandardMaterial color="#25262a" roughness={0.42} metalness={0.4} />
      </mesh>
      <mesh position={[0, 0.085, -0.11]} rotation-x={-0.12} castShadow>
        <boxGeometry args={[0.05, 0.15, 0.018]} />
        <meshStandardMaterial color="#2c2d31" roughness={0.38} metalness={0.5} />
      </mesh>
      <group position={[0, 0.07 + H / 2 + 0.03, -0.03]} rotation-x={-0.1}>
        {/* the .banana file, behind the window until the window comes apart */}
        <mesh ref={file} position={[0.3, 0.05, -0.05]} castShadow>
          <planeGeometry args={[0.36, 0.48]} />
          <meshStandardMaterial map={tex.file} roughness={0.85} side={THREE.DoubleSide} />
        </mesh>
        <RoundedBox args={[W, H, 0.03]} radius={0.014} smoothness={4} castShadow receiveShadow>
          <meshStandardMaterial color="#141519" roughness={0.38} metalness={0.2} />
        </RoundedBox>
        <mesh ref={preview} position={[0, PREVIEW.y, 0.02]} castShadow>
          <planeGeometry args={[PREVIEW.w, PREVIEW.h]} />
          <meshBasicMaterial map={clip ? clip.t : tex.preview} toneMapped={false} />
        </mesh>
        {TRACKS.map((tr, i) => (
          <mesh key={tr[0]} ref={(m) => (strips.current[i] = m)} position={[0, -0.14 - i * (TRACK_H + 0.008), 0.02]} castShadow>
            <planeGeometry args={[W - 0.06, TRACK_H]} />
            <meshStandardMaterial map={tex.tracks[i]} roughness={0.6} />
          </mesh>
        ))}
        <group position={[-W / 2 - 0.02, PREVIEW.y + 0.12, 0.3]}>
          <Html zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
            <span className="work-tag work-tag--left" ref={(el) => (tag.current[0] = el)} style={{ opacity: 0 }}>
              Preview
            </span>
          </Html>
        </group>
        <group position={[-W / 2 - 0.02, -0.3, 0.3]}>
          <Html zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
            <span className="work-tag work-tag--left" ref={(el) => (tag.current[1] = el)} style={{ opacity: 0 }}>
              Tracks
            </span>
          </Html>
        </group>
        <group position={[0.2, 0.75, 0.05]}>
          <Html zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
            <span className="work-tag" ref={(el) => (tag.current[2] = el)} style={{ opacity: 0 }}>
              The whole edit: one file
            </span>
          </Html>
        </group>
      </group>
    </group>
    </Slot>
  )
}
