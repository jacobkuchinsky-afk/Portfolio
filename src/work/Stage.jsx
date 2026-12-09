import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, PerformanceMonitor } from '@react-three/drei'
import * as THREE from 'three'
import { scroll, smooth } from './scroll.js'
import { CHAPTERS } from './projects.js'
import { FRONT, reduced, tableTurn, dropStarted, TABLE_LANDS } from './layout.js'
import { Table } from './objects/Table.jsx'
import { Peel } from './objects/Peel.jsx'
import { Babo, StuckBabo } from './objects/Babo.jsx'
import { BaboMap } from './objects/BaboMap.jsx'
import { Constellar } from './objects/Constellar.jsx'
import { BananaVinci } from './objects/BananaVinci.jsx'

// The condensed portfolio's 3D: the projects stand round a turntable on the
// opening's yellow paint, and scrolling turns it to bring each one to the
// front while the camera moves in for that one's chapter. The canvas is
// transparent: the paint is #boot's CSS background, so the 3D only adds the
// objects, their light and their shadows.

// Camera shots per chapter: where it stands and what it looks at. While a
// chapter plays the camera holds its shot (with a slow drift); in its last
// stretch it moves on to the next, as the table turns.
const [, , Z] = FRONT
const SHOTS = {
  line: { pos: [0.1, 3.0, 8.7], look: [0, 0.3, 0.15] },
  peel: { pos: [0.3, 2.6, Z + 4.95], look: [0.02, 1.32, Z], phone: 1.6 },
  babo: { pos: [-0.05, 1.95, Z + 2.85], look: [-0.15, 0.3, Z] },
  constellar: { pos: [0.26, 0.86, Z + 2.6], look: [0.16, 0.58, Z] },
  bananavinci: { pos: [0.12, 0.95, Z + 3.25], look: [-0.06, 0.66, Z] },
  end: { pos: [0.1, 3.2, 9.2], look: [0, 0.3, 0.15] },
}
const SHOT_LIST = CHAPTERS.map((id) => SHOTS[id])

const vA = new THREE.Vector3()
const vB = new THREE.Vector3()
const lA = new THREE.Vector3()
const lB = new THREE.Vector3()

function Director() {
  const { camera, size } = useThree()
  const look = useRef(new THREE.Vector3(...SHOTS.line.look))
  const pointer = useRef({ x: 0, y: 0, sx: 0, sy: 0 })
  const cur = useRef({ c: 0 })

  useEffect(() => {
    const move = (e) => {
      pointer.current.x = (e.clientX / innerWidth) * 2 - 1
      pointer.current.y = (e.clientY / innerHeight) * 2 - 1
    }
    addEventListener('pointermove', move, { passive: true })
    return () => removeEventListener('pointermove', move)
  }, [])

  // The subject sits right of the copy on wide screens, above it on narrow ones
  useEffect(() => {
    const narrow = size.width < 861
    const ox = narrow ? 0 : -size.width * 0.205
    const oy = narrow ? size.height * 0.2 : 0
    camera.setViewOffset(size.width, size.height, ox, oy, size.width, size.height)
    camera.fov = narrow ? 42 : 30
    camera.updateProjectionMatrix()
  }, [camera, size])

  useFrame((state, dt) => {
    dt = Math.min(dt, 1 / 20)
    const k = reduced ? 1 : 1 - Math.exp(-dt * 5.5)
    cur.current.c += (scroll.c - cur.current.c) * k
    scroll.cs = cur.current.c // the smoothed cursor everything else follows
    const c = cur.current.c
    const i = Math.min(SHOT_LIST.length - 1, Math.floor(c))
    const f = c - i
    const a = SHOT_LIST[i]
    const b = SHOT_LIST[Math.min(SHOT_LIST.length - 1, i + 1)]
    const w = reduced ? (f > 0.86 ? 1 : 0) : smooth(0.7, 1, f)
    vA.fromArray(a.pos).lerp(vB.fromArray(b.pos), w)
    lA.fromArray(a.look).lerp(lB.fromArray(b.look), w)
    // phones: the same shots from a step further back, so tall moves fit
    if (state.size.width < 861) {
      const back = (a.phone ?? 1.25) * (1 - w) + (b.phone ?? 1.25) * w
      vA.sub(lA).multiplyScalar(back).add(lA)
    }
    // Babo's shot rides along with him
    const follow = i === 2 ? 1 - w : 0
    const dx = (scroll.baboX ?? 0) * follow * 0.9
    vA.x += dx
    lA.x += dx
    const p = pointer.current
    p.sx += (p.x - p.sx) * (1 - Math.exp(-dt * 2.5))
    p.sy += (p.y - p.sy) * (1 - Math.exp(-dt * 2.5))
    const t = state.clock.elapsedTime
    const live = reduced ? 0 : 1
    vA.x += (p.sx * 0.18 + Math.sin(t * 0.21) * 0.05) * live
    vA.y += (-p.sy * 0.09 + Math.sin(t * 0.17) * 0.03) * live
    // a small jolt as the table lands on the paint
    const at = dropStarted()
    if (at !== null && !reduced) {
      const s = t - at - TABLE_LANDS
      if (s > 0 && s < 0.45) vA.y += Math.sin(s * 60) * 0.035 * (1 - s / 0.45)
    }
    // and a smaller one as Babo goes into the paint at the end
    if (scroll.thud) {
      const s = t - scroll.thud
      if (s > 0 && s < 0.35) vA.y += Math.sin(s * 70) * 0.025 * (1 - s / 0.35)
    }
    camera.position.copy(vA)
    look.current.lerp(lA, reduced ? 1 : 1 - Math.exp(-dt * 10))
    camera.lookAt(look.current)
  })
  return null
}

// A studio for reflections only: a warm key softbox up left (where the
// opening's paint has its glints), cool strips behind, and the yellow paint
// bouncing back up from below.
function useStudio() {
  const { gl, scene } = useThree()
  useEffect(() => {
    const env = new THREE.Scene()
    env.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.MeshBasicMaterial({ color: 0x1a1610, side: THREE.BackSide })))
    const panel = (w, h, hex, k, pos) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide }),
      )
      m.position.set(...pos)
      m.lookAt(0, 0, 0)
      env.add(m)
    }
    panel(10, 7, '#fff1dc', 4.2, [-7, 7, 7])
    panel(1.4, 12, '#eef3ff', 2.6, [9, 2, -6])
    panel(1.0, 10, '#ffffff', 1.6, [-10, 1, -4])
    panel(12, 12, '#fffaf0', 0.8, [0, 12, 0])
    panel(30, 30, '#e6be4c', 0.55, [0, -9, 0])
    const pmrem = new THREE.PMREMGenerator(gl)
    const tex = pmrem.fromScene(env, 0.02).texture
    pmrem.dispose()
    scene.environment = tex
    scene.environmentIntensity = 0.85
    return () => {
      scene.environment = null
      tex.dispose()
    }
  }, [gl, scene])
}

function Lights() {
  useStudio()
  const key = useRef()
  useEffect(() => {
    const l = key.current
    l.target.position.set(0, 0, 0.8)
    l.parent.add(l.target)
  }, [])
  return (
    <>
      <directionalLight
        ref={key}
        position={[-4.2, 7.2, 5.6]}
        intensity={2.8}
        color="#fff0d8"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-4.2}
        shadow-camera-right={4.2}
        shadow-camera-top={4.2}
        shadow-camera-bottom={-4.2}
        shadow-camera-near={2}
        shadow-camera-far={20}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={4}
        shadow-blurSamples={12}
      />
      <directionalLight position={[4, 2.6, -4.5]} intensity={1.35} color="#e4ecff" />
      <hemisphereLight args={['#fff7e4', '#d9a93a', 0.55]} />
    </>
  )
}

// Shadows only: the floor itself is the CSS paint behind the canvas
function Floor() {
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0} receiveShadow>
      <planeGeometry args={[24, 24]} />
      <shadowMaterial color="#5a3b06" opacity={0.36} transparent />
    </mesh>
  )
}

// The turntable and everything on it
function Turntable() {
  const g = useRef()
  useFrame((state) => {
    const c = scroll.cs ?? scroll.c
    // a slow sway while the whole line is in view
    const o = Math.max(1 - smooth(0.5, 0.95, c), smooth(5.25, 5.7, c))
    g.current.rotation.y = tableTurn(c) + (reduced ? 0 : Math.sin(state.clock.elapsedTime * 0.3) * 0.1 * o)
  })
  return (
    <group ref={g} name="table">
      <Table />
      {!OFF.includes('contact') && <ContactShadows position={[0, 0.071, 0]} scale={6} resolution={512} blur={2} far={0.8} opacity={0.5} color="#3a2604" frames={Infinity} />}
      {!OFF.includes('peel') && <Peel />}
      <Babo />
      <Constellar />
      <BananaVinci />
    </group>
  )
}

// Draw only while the section's on screen and the opening hasn't boarded
// Dev only: ?work-off=contact,shadow,peel,video,labels switches parts off, and
// window.__work.stage times frames, to see what each one costs
const OFF = import.meta.env.DEV ? new URLSearchParams(location.search).get('work-off')?.split(',') ?? [] : []
function Probe() {
  const get = useThree((s) => s.get)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    window.__work = window.__work ?? {}
    window.__work.stage = {
      // ms per frame (the frame's JS and its draw, waited out), over n frames
      time(n = 60) {
        const s = get()
        const gl = s.gl.getContext()
        const t0 = performance.now()
        for (let i = 0; i < n; i++) {
          s.advance(performance.now())
          gl.finish()
        }
        return +((performance.now() - t0) / n).toFixed(2)
      },
      calls: () => get().gl.info.render,
      scene: () => get().scene,
    }
  }, [get])
  return null
}

function Gate() {
  const { invalidate } = useThree()
  useEffect(() => {
    let raf
    const boot = document.getElementById('boot')
    const loop = () => {
      if (scroll.enter > 0.01 && !boot?.classList.contains('is-gone')) invalidate()
      raf = requestAnimationFrame(loop)
    }
    loop()
    return () => cancelAnimationFrame(raf)
  }, [invalidate])
  return null
}

export default function Stage() {
  // Full sharpness by default; steps down only on a machine that can't keep up
  const top = useMemo(() => (OFF.includes('dpr') ? 1 : Math.min(devicePixelRatio, 1.75)), [])
  const [dpr, setDpr] = useState(top)
  return (
    <Canvas
      frameloop="demand"
      shadows={OFF.includes('shadow') ? false : { type: THREE.PCFShadowMap }}
      dpr={dpr}
      camera={{ fov: 30, near: 0.05, far: 80, position: SHOTS.line.pos }}
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.02 }}
      style={{ position: 'absolute', inset: 0 }}
      onCreated={({ gl }) => (gl.localClippingEnabled = true)}
    >
      <PerformanceMonitor onDecline={() => setDpr(Math.min(top, 1.25))} onIncline={() => setDpr(top)} />
      <Gate />
      <Probe />
      <Director />
      <Lights />
      <Floor />
      <Turntable />
      <BaboMap />
      <StuckBabo />
    </Canvas>
  )
}

