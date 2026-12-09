import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import rig from '../babo-rig.json'
import { scroll, cursor, local, smooth, easeInOut } from '../scroll.js'
import { drop, reduced, DRIVE } from '../layout.js'
import { inkCrack } from './crack.js'
import { Slot } from './Table.jsx'

// Babo from the real photo (assets-src/images/babo.png, cut by
// scripts/cut-babo.mjs into a body and two wheels that spin true). He stands
// side-on, turned to face the camera, so he always reads as the photo he is.
// His shadow is cast from the photo's own outline. In his chapter he drives
// out along the floor in front of the line, and the map his LiDAR built of
// the house draws itself out under him (BaboMap); then he reverses back in.

const WIDTH = 0.86 // units across the body
const PX = WIDTH / rig.body.width
const FLOOR_PX = Math.max(rig.wheels.left.y + rig.wheels.left.r, rig.wheels.right.y + rig.wheels.right.r)
const WHEEL_R = rig.wheels.left.r * PX
const wp = new THREE.Vector3()
const wq = new THREE.Quaternion()
const ye = new THREE.Euler()

function photoMaterial(map) {
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  // Unlit: the photo already has its light in it. A touch darker and warmer
  // so it sits in the same light as the lit models beside it.
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.02, color: new THREE.Color('#f2ead8'), toneMapped: false })
  return m
}
function shadowDepth(map) {
  return new THREE.MeshDepthMaterial({ map, alphaTest: 0.5, depthPacking: THREE.RGBADepthPacking })
}

// Everything below the paint is cut away, for the Babo stuck in it
const UNDER_PAINT = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)]

function useRig(clip) {
  const [body, left, right] = useTexture(['/images/work/babo/body.webp', '/images/work/babo/wheel-left.webp', '/images/work/babo/wheel-right.webp'])
  return useMemo(() => {
    const m = {
      body: photoMaterial(body),
      left: photoMaterial(left),
      right: photoMaterial(right),
      bodyDepth: shadowDepth(body),
      leftDepth: shadowDepth(left),
      rightDepth: shadowDepth(right),
    }
    if (clip) for (const k in m) m[k].clippingPlanes = UNDER_PAINT
    return m
  }, [body, left, right, clip])
}

// In the photo's pixels (y down) → units, origin on the floor between the wheels
const toX = (px) => (px - rig.body.width / 2) * PX
const toY = (py) => (FLOOR_PX - py) * PX
const BODY_Y = toY(rig.body.height / 2)

// The cut photo: a body and two wheels, the cut has him facing left
function Rig({ mats, chassis, wl, wr }) {
  const w = rig.wheels
  return (
    <>
      <mesh ref={chassis} position={[0, BODY_Y, 0]} castShadow customDepthMaterial={mats.bodyDepth} material={mats.body} renderOrder={2}>
        <planeGeometry args={[rig.body.width * PX, rig.body.height * PX]} />
      </mesh>
      <mesh ref={wl} position={[toX(w.left.x), toY(w.left.y), 0.004]} castShadow customDepthMaterial={mats.leftDepth} material={mats.left} renderOrder={3}>
        <planeGeometry args={[w.left.size * PX, w.left.size * PX]} />
      </mesh>
      <mesh ref={wr} position={[toX(w.right.x), toY(w.right.y), 0.004]} castShadow customDepthMaterial={mats.rightDepth} material={mats.right} renderOrder={3}>
        <planeGeometry args={[w.right.size * PX, w.right.size * PX]} />
      </mesh>
    </>
  )
}

// c: Babo leaves the table halfway through the turn into BananaVinci, while
// the table has him round the back and out of frame
const GONE = 3.85

export function Babo() {
  const mats = useRig(false)
  const anchor = useRef()
  const face = useRef()
  const chassis = useRef()
  const wl = useRef()
  const wr = useRef()
  const state0 = useRef({ x: 0, v: 0, roll: 0, pitch: 0 })

  useFrame((state, dt) => {
    dt = Math.min(dt, 1 / 30)
    const t = state.clock.elapsedTime
    const c = cursor()
    const f = local(c, 'babo')
    // Gone from the table by the end: he's the one stuck in the paint
    // (StuckBabo). He leaves while the table has him round the back.
    anchor.current.visible = c < GONE
    // He drives out forward in his chapter (the table has him at the front,
    // square to the world, so his -x is the world's) and stays out as the
    // table carries him round. He only rolls back into his place once he's
    // gone round out of sight behind the copy, so nobody sees him reverse.
    let out = 0
    if (c > 1.9 && c < 3.5) out = easeInOut(smooth(0.14, 0.66, f))
    if (c >= 3.5 && c < 3.7) out = 1 - smooth(3.5, 3.7, c)
    const s = state0.current
    const x = -out * DRIVE // he faces left, as in the flight's scene 4
    const vNew = dt > 0 ? (x - s.x) / dt : 0
    const acc = dt > 0 ? (vNew - s.v) / dt : 0
    s.roll += x - s.x
    s.x = x
    s.v = vNew
    scroll.baboX = x
    // the body squats back as he pulls away and dips as he brakes
    const targetPitch = reduced ? 0 : THREE.MathUtils.clamp(-acc * 0.004, -0.05, 0.05)
    s.pitch += (targetPitch - s.pitch) * (1 - Math.exp(-dt * 10))

    const d = drop(2, t)
    anchor.current.position.set(x, d.y, 0)
    anchor.current.rotation.z = d.tilt
    // Turn the photo square to the camera, so it never shows its edge
    anchor.current.getWorldPosition(wp)
    const cam = state.camera.position
    anchor.current.getWorldQuaternion(wq)
    const parentYaw = ye.setFromQuaternion(wq, 'YXZ').y
    face.current.rotation.y = Math.atan2(cam.x - wp.x, cam.z - wp.z) - parentYaw
    face.current.rotation.x = -Math.atan2(cam.y - 0.3, Math.hypot(cam.x - wp.x, cam.z - wp.z)) * 0.55
    chassis.current.rotation.z = s.pitch
    chassis.current.position.y = BODY_Y + Math.abs(s.v) * 0.0025 * Math.sin(t * 38) * (reduced ? 0 : 1)
    // rolling left turns the wheels anticlockwise on screen
    const spin = -s.roll / WHEEL_R
    wl.current.rotation.z = spin
    wr.current.rotation.z = spin
  })

  return (
    <Slot id="babo">
      <group ref={anchor} name="babo-anchor">
        <group ref={face}>
          <Rig mats={mats} chassis={chassis} wl={wl} wr={wr} />
        </group>
      </group>
    </Slot>
  )
}

// The end's easter egg. The page comes back round to the view it opened on,
// where everything dropped onto the table, and Babo drops in again: too hard
// this time. He goes nose first into the paint and stays there, back wheel
// still turning. In world space, in front of the table, off the turntable.
const ARRIVE = 5.06 // c: the end's view has settled, so he falls
const SINK = [4.8, 5.0] // c: scrolling back up, he sinks out of sight down his hole
const AT = [0.85, 3.2] // x, z on the paint
const NOSE = new THREE.Vector2(-0.12, 0.26) // where he goes in, in the photo's units
const TILT = 0.9 // nose down, steep enough that the back wheel's off the paint
const FROM = 3.6 // he falls from this high
const FALL = Math.sqrt((2 * FROM) / 15)

export function StuckBabo() {
  const mats = useRig(true)
  const crack = useMemo(() => inkCrack(), [])
  const root = useRef()
  const face = useRef()
  const tilt = useRef()
  const mark = useRef()
  const wl = useRef()
  const wr = useRef()
  const st = useRef({ at: null, hit: false })

  useFrame((state) => {
    const t = state.clock.elapsedTime
    const c = cursor()
    const s = st.current
    // Back up out of the end and he's gone down his hole, ready to fall again
    if (c < SINK[0] && s.at !== null) {
      Object.assign(s, { at: null, hit: false })
      scroll.thud = 0
    } else if (s.at === null && c > ARRIVE) s.at = reduced ? -1e3 : t
    root.current.visible = s.at !== null
    if (s.at === null) return

    const k = t - s.at
    let y = 0
    let wobble = 0
    let pitch = TILT
    if (k < FALL) {
      // pitching over as he falls, wheels still going from the drive
      const p = k / FALL
      y = FROM * (1 - p * p)
      pitch = TILT - 0.9 * (1 - p) ** 2
      mark.current.scale.setScalar(0.001)
    } else {
      const a = k - FALL
      if (!s.hit) {
        s.hit = true
        if (!reduced) scroll.thud = t
      }
      // stops dead, shudders, sinks a hair further in
      wobble = Math.exp(-a * 6) * Math.sin(a * 32) * 0.07
      y = -0.035 * (1 - Math.exp(-a * 18))
      mark.current.scale.setScalar(0.35 + 0.65 * (1 - Math.exp(-a * 22)))
    }
    const under = 1 - smooth(SINK[0], SINK[1], c)
    y -= under * 1.1
    root.current.position.set(AT[0], y, AT[1])
    mark.current.position.y = 0.003 - y // the crack stays on the paint as he sinks
    mark.current.material.opacity = 1 - under
    tilt.current.rotation.z = pitch + wobble
    // square to the camera like the one on the table, upright so his nose
    // goes into the paint and not along it
    const cam = state.camera.position
    face.current.rotation.y = Math.atan2(cam.x - AT[0], cam.z - AT[1])
    // the front wheel's stuck; the back one keeps driving him nowhere
    wr.current.rotation.z = -t * 9
    wl.current.rotation.z = k < FALL ? -t * 9 : wl.current.rotation.z
  })

  return (
    <group ref={root} name="babo-stuck" visible={false}>
      <group ref={face}>
        <mesh ref={mark} rotation-x={-Math.PI / 2} renderOrder={1}>
          <planeGeometry args={[1.1, 0.55]} />
          <meshBasicMaterial map={crack} transparent depthWrite={false} toneMapped={false} />
        </mesh>
        <group ref={tilt}>
          <group position={[-NOSE.x, -NOSE.y, 0]}>
            <Rig mats={mats} wl={wl} wr={wr} />
          </group>
        </group>
      </group>
    </group>
  )
}
