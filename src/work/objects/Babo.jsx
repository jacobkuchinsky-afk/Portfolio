import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import rig from '../babo-rig.json'
import { scroll, cursor, local, smooth, easeInOut } from '../scroll.js'
import { drop, reduced, DRIVE } from '../layout.js'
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

export function Babo() {
  const [body, left, right] = useTexture(['/images/work/babo/body.webp', '/images/work/babo/wheel-left.webp', '/images/work/babo/wheel-right.webp'])
  const mats = useMemo(
    () => ({
      body: photoMaterial(body),
      left: photoMaterial(left),
      right: photoMaterial(right),
      bodyDepth: shadowDepth(body),
      leftDepth: shadowDepth(left),
      rightDepth: shadowDepth(right),
    }),
    [body, left, right],
  )
  const anchor = useRef()
  const face = useRef()
  const chassis = useRef()
  const wl = useRef()
  const wr = useRef()
  const state0 = useRef({ x: 0, v: 0, roll: 0, pitch: 0 })

  // In the photo's pixels (y down) → units, origin on the floor between the wheels
  const cx = rig.body.width / 2
  const toX = (px) => (px - cx) * PX
  const toY = (py) => (FLOOR_PX - py) * PX
  const bodyY = toY(rig.body.height / 2)

  useFrame((state, dt) => {
    dt = Math.min(dt, 1 / 30)
    const t = state.clock.elapsedTime
    const c = cursor()
    const f = local(c, 'babo')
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
    chassis.current.position.y = bodyY + Math.abs(s.v) * 0.0025 * Math.sin(t * 38) * (reduced ? 0 : 1)
    // rolling left turns the wheels anticlockwise on screen
    const spin = -s.roll / WHEEL_R
    wl.current.rotation.z = spin
    wr.current.rotation.z = spin
  })

  const w = rig.wheels
  return (
    <Slot id="babo">
    <group ref={anchor} name="babo-anchor">
      <group ref={face}>
        {/* the cut has him facing left, the way he drives in the flight */}
        <group>
          <mesh ref={chassis} position={[0, bodyY, 0]} castShadow customDepthMaterial={mats.bodyDepth} material={mats.body} renderOrder={2}>
            <planeGeometry args={[rig.body.width * PX, rig.body.height * PX]} />
          </mesh>
          <mesh ref={wl} position={[toX(w.left.x), toY(w.left.y), 0.004]} castShadow customDepthMaterial={mats.leftDepth} material={mats.left} renderOrder={3}>
            <planeGeometry args={[w.left.size * PX, w.left.size * PX]} />
          </mesh>
          <mesh ref={wr} position={[toX(w.right.x), toY(w.right.y), 0.004]} castShadow customDepthMaterial={mats.rightDepth} material={mats.right} renderOrder={3}>
            <planeGeometry args={[w.right.size * PX, w.right.size * PX]} />
          </mesh>
        </group>
      </group>
    </group>
    </Slot>
  )
}
