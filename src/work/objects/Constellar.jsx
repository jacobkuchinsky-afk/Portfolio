import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox, useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { scroll, cursor, local, smooth, easeInOut, easeOut } from '../scroll.js'
import { drop, reduced } from '../layout.js'
import { Slot } from './Table.jsx'

// Constellar: a screen on a stand playing the game (a cut of its Steam
// trailer, public/video/constellar.mp4). In its chapter one of the game's
// enemy ships comes out of the screen: the sprite's pixels, each one a little
// block that gains depth as it leaves the glass, so the 2D ship becomes a
// solid 3D one hovering beside the screen.

const SCREEN_W = 0.66
const SCREEN_H = SCREEN_W * 0.75
const VOX = 0.0075 // one sprite pixel, in units

// The sprite as blocks: one instance per solid pixel, coloured like it
function useVoxels() {
  const img = useTexture('/images/enemy.webp').image
  return useMemo(() => {
    const cv = document.createElement('canvas')
    cv.width = img.width
    cv.height = img.height
    const g = cv.getContext('2d', { willReadFrequently: true })
    g.drawImage(img, 0, 0)
    const { data } = g.getImageData(0, 0, img.width, img.height)
    const cells = []
    for (let y = 0; y < img.height; y++)
      for (let x = 0; x < img.width; x++) {
        const i = (y * img.width + x) * 4
        if (data[i + 3] < 128) continue
        cells.push({ x: x - img.width / 2, y: img.height / 2 - y, r: data[i] / 255, g: data[i + 1] / 255, b: data[i + 2] / 255 })
      }
    const geo = new THREE.BoxGeometry(VOX, VOX, VOX * 3)
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.08 })
    const mesh = new THREE.InstancedMesh(geo, mat, cells.length)
    const m4 = new THREE.Matrix4()
    const col = new THREE.Color()
    cells.forEach((c, i) => {
      m4.makeTranslation(c.x * VOX, c.y * VOX, 0)
      mesh.setMatrixAt(i, m4)
      mesh.setColorAt(i, col.setRGB(c.r, c.g, c.b, THREE.SRGBColorSpace))
    })
    mesh.castShadow = true
    mesh.receiveShadow = true
    return { mesh }
  }, [img])
}

function useGameVideo() {
  const poster = useTexture('/video/constellar-poster.webp')
  const video = useMemo(() => {
    const v = document.createElement('video')
    v.src = '/video/constellar.mp4'
    v.muted = true
    v.loop = true
    v.playsInline = true
    v.preload = 'none'
    v.setAttribute('aria-hidden', 'true')
    return v
  }, [])
  const tex = useMemo(() => {
    const t = new THREE.VideoTexture(video)
    t.colorSpace = THREE.SRGBColorSpace
    t.generateMipmaps = false
    return t
  }, [video])
  poster.colorSpace = THREE.SRGBColorSpace
  useEffect(() => () => video.pause(), [video])
  return { video, tex, poster }
}

export function Constellar() {
  const anchor = useRef()
  const ship = useRef()
  const screen = useRef()
  const { mesh } = useVoxels()
  const { video, tex, poster } = useGameVideo()
  const playing = useRef(false)
  const glass = useMemo(
    // Black and added on top: only the reflection of the studio shows, so the
    // screen reads as glass without dimming the game under it
    () => new THREE.MeshStandardMaterial({ color: '#000', roughness: 0.08, metalness: 0, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }),
    [],
  )

  useFrame((state) => {
    const t = state.clock.elapsedTime
    const c = cursor()
    const f = local(c, 'constellar')
    const d = drop(3, t)
    anchor.current.position.set(0, d.y, 0)
    anchor.current.rotation.z = d.tilt

    // Play only while it's anywhere near being looked at
    const near = scroll.enter > 0.5 && c > 2.55 && c < 4.45
    if (near && !playing.current) {
      playing.current = true
      video.play().then(() => (screen.current.material.map = tex), () => (playing.current = false))
    } else if (!near && playing.current) {
      playing.current = false
      video.pause()
    }

    // The ship: out of the glass, hover, back in as the chapter ends
    const inC = c > 2.9 && c < 4.1
    const out = inC ? easeInOut(smooth(0.16, 0.5, f)) * (1 - easeInOut(smooth(0.82, 0.97, f))) : 0
    const depth = inC ? easeOut(smooth(0.2, 0.5, f)) * (1 - smooth(0.85, 0.97, f)) : 0
    const s = ship.current
    s.visible = out > 0.001
    const bob = reduced ? 0 : Math.sin(t * 1.6) * 0.018 * out
    s.position.set(0.02 + 0.36 * out, SCREEN_H / 2 + 0.11 + 0.12 * out + bob, 0.03 + 0.5 * out)
    s.scale.set(0.45 + 0.75 * out, 0.45 + 0.75 * out, Math.max(0.04, depth))
    s.rotation.y = -0.95 * out + (reduced ? 0 : Math.sin(t * 0.7) * 0.12 * out)
    s.rotation.x = 0.1 * out
    s.rotation.z = (reduced ? 0 : Math.sin(t * 1.1) * 0.04) * out
  })

  return (
    <Slot id="constellar">
    <group ref={anchor}>
      {/* the stand */}
      <mesh position={[0, 0.012, -0.05]} castShadow receiveShadow>
        <boxGeometry args={[0.32, 0.024, 0.2]} />
        <meshStandardMaterial color="#25262a" roughness={0.42} metalness={0.4} />
      </mesh>
      <mesh position={[0, 0.07, -0.1]} rotation-x={-0.18} castShadow>
        <boxGeometry args={[0.05, 0.12, 0.018]} />
        <meshStandardMaterial color="#2c2d31" roughness={0.38} metalness={0.5} />
      </mesh>
      <group position={[0, 0.06 + SCREEN_H / 2 + 0.035, -0.02]} rotation-x={-0.12}>
        <RoundedBox args={[SCREEN_W + 0.05, SCREEN_H + 0.05, 0.035]} radius={0.016} smoothness={4} castShadow receiveShadow>
          <meshStandardMaterial color="#17181b" roughness={0.36} metalness={0.25} />
        </RoundedBox>
        <mesh ref={screen} position={[0, 0, 0.0181]}>
          <planeGeometry args={[SCREEN_W, SCREEN_H]} />
          <meshBasicMaterial map={poster} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0, 0.0186]} material={glass}>
          <planeGeometry args={[SCREEN_W, SCREEN_H]} />
        </mesh>
      </group>
      <group ref={ship} position={[0, SCREEN_H, 0]}>
        <primitive object={mesh} />
      </group>
    </group>
    </Slot>
  )
}

