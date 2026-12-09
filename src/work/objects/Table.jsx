import { useEffect, useMemo, useRef } from 'react'
import { cursor, smooth } from '../scroll.js'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ORDER, SLOT, RING, TABLE_R, TABLE_H, slotPosition, drop } from '../layout.js'
import { PROJECTS } from '../projects.js'

// The turntable: a low cream disc, fine concentric rings in its glaze like a
// record's, and each project's number and name set into the rim in front of
// its place. It drops onto the paint first; everything else lands on it.

function topTexture() {
  const S = 2048
  const cv = document.createElement('canvas')
  cv.width = cv.height = S
  const g = cv.getContext('2d')
  const c = S / 2
  const px = (u) => (u / TABLE_R) * c // table units → texture px
  g.fillStyle = '#f2e8cf'
  g.fillRect(0, 0, S, S)
  // the glaze: very fine rings, a little uneven
  for (let r = 6; r < c; r += 3) {
    g.strokeStyle = `rgba(120, 96, 50, ${0.035 + 0.03 * Math.sin(r * 0.37) ** 2})`
    g.lineWidth = 1
    g.beginPath()
    g.arc(c, c, r, 0, Math.PI * 2)
    g.stroke()
  }
  // a cut groove the projects stand inside, and one near the rim
  for (const [r, w] of [[px(RING + 0.3), 4], [px(TABLE_R - 0.1), 3]]) {
    g.strokeStyle = 'rgba(60, 44, 14, 0.5)'
    g.lineWidth = w
    g.beginPath()
    g.arc(c, c, r, 0, Math.PI * 2)
    g.stroke()
  }
  // numbers and names, set in front of each place, reading from outside
  ORDER.forEach((id, i) => {
    const a = SLOT[id].angle
    const p = PROJECTS.find((q) => q.id === id)
    g.save()
    g.translate(c + Math.sin(a) * px(RING + 0.46), c + Math.cos(a) * px(RING + 0.46))
    g.rotate(-a)
    g.fillStyle = '#2a2416'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = '700 40px Ubuntu, sans-serif'
    g.fillText(`${String(i + 1).padStart(2, '0')}  ${p.title.toUpperCase()}`, 0, 0)
    g.restore()
  })
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

export function Table() {
  const ref = useRef()
  const top = useMemo(() => topTexture(), [])
  // the names are drawn once Ubuntu is there to draw them with
  useEffect(() => {
    document.fonts?.load('700 46px Ubuntu').then(() => {
      const fresh = topTexture()
      top.image = fresh.image
      top.needsUpdate = true
    })
  }, [top])
  useFrame((state) => {
    const d = drop(0, state.clock.elapsedTime)
    ref.current.position.y = d.y
  })
  return (
    <group ref={ref}>
      <mesh position-y={TABLE_H / 2} castShadow receiveShadow>
        <cylinderGeometry args={[TABLE_R, TABLE_R * 0.985, TABLE_H, 128, 1]} />
        <meshStandardMaterial color="#d9cca8" roughness={0.6} />
      </mesh>
      <mesh position-y={TABLE_H + 0.0005} rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[TABLE_R, 128]} />
        <meshStandardMaterial map={top} roughness={0.42} metalness={0} />
      </mesh>
    </group>
  )
}

// A project's place on the table: at its slot, facing out. While the whole
// line is in view (the lineup, and the end) each one turns on its spot to
// face you, and turns back out as the table starts to go round.
const wp = new THREE.Vector3()
export function Slot({ id, children }) {
  const ref = useRef()
  useFrame((state) => {
    const g = ref.current
    const c = cursor()
    const o = Math.max(1 - smooth(0.5, 0.95, c), smooth(5.25, 5.7, c))
    g.getWorldPosition(wp)
    const cam = state.camera.position
    const parentYaw = g.parent.rotation.y
    let toCam = Math.atan2(cam.x - wp.x, cam.z - wp.z) - parentYaw - SLOT[id].angle
    toCam = Math.atan2(Math.sin(toCam), Math.cos(toCam)) // the short way round
    g.rotation.y = SLOT[id].angle + toCam * o
  })
  return (
    <group ref={ref} position={slotPosition(id)} rotation-y={SLOT[id].angle}>
      {children}
    </group>
  )
}
