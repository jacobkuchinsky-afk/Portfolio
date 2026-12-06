import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { sim } from '../flight/sim.js'
import { planeCenter, ROLL_AXIS_Y } from '../scene/Plane.jsx'
import { engineAudio } from '../audio/engineAudio.js'
import { fly, stepFlight, modelOrigin, groundAt } from './physics.js'
import { listen, readControls } from './controls.js'
import { viewScale } from './terrain.js'
import { freeFlight, respawn } from './enter.js'
import { breakApart, updateBreakup, wreckFrame, clearBreakup } from './breakup.js'

// The free-flight easter egg, in the 3D scene: steps the flight model, poses
// the plane from it (through the same sim fields the cutscene uses, so the
// model, its smoke and fire, its gear and control surfaces, its lights and
// the engine sound all just follow), flies a chase camera behind it, and
// lays the terrain out to the horizon.

const CHASE_DIST = 120 // metres behind
const CHASE_TILT = 0.17 // radians above
const LOOK_ABOVE = 4
const BLEND_TIME = 1.6 // seconds to swing from the cutscene's shot into the chase
const FOV = { landscape: 50, portrait: 66 }
const NEAR = 1
const FAR = 26000
const FIRE_FADE = 18 // seconds for a wreck's fire to burn down to a smoulder
const ENGINE_FIRE_FADE = 40 // ...and for a shot-up engine's (taken over mid-crash) to burn down to a smoke trail
const BOOST_SHAKE = 0.5 // metres the camera jitters at full boost
// A crash this hard breaks it apart; anything softer (a belly landing, a scrape) leaves it in one piece
const BREAK_SINK = 7 // m/s into the ground...
const BREAK_SPEED = 85 // ...or this fast at all

const smooth = (t) => t * t * (3 - 2 * t)
const UP = new THREE.Vector3(0, 1, 0)

const origin = new THREE.Vector3()
const lift = new THREE.Vector3()
const euler = new THREE.Euler()
const target = new THREE.Vector3()
const look = new THREE.Vector3()
const horiz = new THREE.Vector3()
const offset = new THREE.Vector3()
const pos = new THREE.Vector3()
const aim = new THREE.Matrix4()
const aimQ = new THREE.Quaternion()

const poseQ = new THREE.Quaternion()

// A pose (the model's origin, its attitude) → the sim fields <Plane> and <Smoke> read
function setPose(at, q) {
  euler.setFromQuaternion(q, 'YZX')
  const yaw = euler.y
  const pitch = euler.z
  const roll = euler.x
  // <Plane> pitches and yaws about the model's origin but rolls about the
  // fuselage's centre line, ROLL_AXIS_Y up: undo that offset so the model
  // lands exactly where the flight model has it
  lift.set(0, ROLL_AXIS_Y * (1 - Math.cos(roll)), -ROLL_AXIS_Y * Math.sin(roll)).applyEuler(euler.set(0, yaw, pitch))
  sim.x = at.x - lift.x
  sim.y = at.y - lift.y
  sim.z = at.z - lift.z
  sim.yaw = yaw
  sim.pitch = pitch
  sim.roll = roll
}

// The flight model → the sim fields <Plane>, <Smoke>, the rig and the audio
// read. Broken apart, the camera, fire and smoke follow the main piece instead
function poseSim(dt, wreck) {
  const velocity = wreck ? wreck.main.velocity : fly.v
  if (wreck) wreckFrame(wreck, origin, poseQ)
  else modelOrigin(origin)
  setPose(origin, wreck ? poseQ : fly.q)
  sim.vx = velocity.x
  sim.vy = velocity.y
  sim.vz = velocity.z
  sim.speed = velocity.length()
  sim.clock += dt
  const airborne = fly.wheelsDown === 0
  if (airborne && !sim.airborne) sim.airborneAt = sim.clock
  sim.airborne = airborne
  sim.gear = fly.gear
  sim.rudder = -0.4 * fly.controls.rudder
  sim.elevator[0] = sim.elevator[1] = -0.35 * fly.controls.elevator
  sim.scrape = wreck ? 0 : fly.scrape
  // Space: the sky, the light and the sound follow the height, as in the cutscene's climb. No sound up there
  sim.space = fly.space
  sim.silence = fly.space
  sim.boost = fly.boost
  for (const id of ['L', 'C', 'R']) {
    const e = sim.engines[id]
    e.n1 = fly.n1[id]
    e.started = true
    e.starting = false
  }
  // A wreck burns, then smoulders
  if (fly.crashed) {
    const burning = fly.time - fly.crashedAt
    sim.fire = burning < 0.2 ? 1 : 0.15 + 0.85 * Math.max(0, 1 - burning / FIRE_FADE)
    if (burning < 0.1) sim.lever = 0
  } else if (fly.engineFireAt !== undefined) {
    sim.fire = 0.15 + 0.85 * Math.max(0, 1 - (fly.time - fly.engineFireAt) / ENGINE_FIRE_FADE)
  } else sim.fire = 0
}

export default function FreeFlight() {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const view = useRef({ dir: new THREE.Vector3(1, 0, 0), yaw: 0, pitch: 0, dist: CHASE_DIST, dragging: false, released: 0, blend: 0, from: null, boosting: false, scale: 1, wreck: null })

  useEffect(() => {
    const v = view.current
    const saved = { near: camera.near, far: camera.far, fov: camera.fov }
    v.scale = viewScale(camera.position.y)
    camera.near = Math.min(NEAR * v.scale, 6)
    camera.far = FAR * v.scale
    camera.updateProjectionMatrix()
    // (A respawn clears away any wreck, and the plane's whole again)
    const startBlend = () => {
      clearBreakup(v.wreck)
      v.wreck = null
      v.blend = 0
      // Where the camera is, relative to the plane: the swing moves with it, so a fast plane can't fly past the lens
      planeCenter(target)
      v.from = { offset: camera.position.clone().sub(target), quat: camera.quaternion.clone() }
      v.dir.set(1, 0, 0).applyQuaternion(fly.q).setY(0)
      if (v.dir.lengthSq() < 0.01) v.dir.set(1, 0, 0)
      v.dir.normalize()
    }
    startBlend()
    freeFlight.onRespawn = startBlend

    // Drag to look around (it swings back when you let go); scroll to zoom
    const el = gl.domElement
    let last = null
    const down = (e) => {
      if (e.button !== 0) return
      v.dragging = true
      last = { x: e.clientX, y: e.clientY }
    }
    const move = (e) => {
      if (!v.dragging) return
      v.yaw -= (e.clientX - last.x) * 0.006
      v.pitch = THREE.MathUtils.clamp(v.pitch + (e.clientY - last.y) * 0.004, -0.4, 1.2)
      last = { x: e.clientX, y: e.clientY }
    }
    const up = () => {
      v.dragging = false
      v.released = performance.now()
    }
    const wheel = (e) => {
      e.preventDefault()
      v.dist = THREE.MathUtils.clamp(v.dist * Math.exp(e.deltaY * 0.0012), 45, 700)
    }
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    el.addEventListener('wheel', wheel, { passive: false })
    const unlisten = listen({ reset: respawn, help: () => freeFlight.toggleHelp?.() })
    return () => {
      unlisten()
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      el.removeEventListener('wheel', wheel)
      freeFlight.onRespawn = null
      clearBreakup(v.wreck)
      v.wreck = null
      Object.assign(camera, saved)
      camera.updateProjectionMatrix()
    }
  }, [camera, gl])

  // Before everything else this frame (priority -1), so the plane, its smoke
  // and the effects all see the new pose and the new camera
  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20)
    const v = view.current
    readControls(dt, { reset: respawn })
    stepFlight(dt)
    // A hard crash: the plane breaks apart (the real model only: not the stand-in)
    if (fly.crashed && !v.wreck && (fly.impactSink > BREAK_SINK || fly.impact > BREAK_SPEED)) {
      const root = scene.getObjectByName('Trijet')
      if (root) v.wreck = breakApart(scene, root, { v: fly.impactV, w: fly.impactW, cg: fly.p, impact: fly.impact })
    }
    updateBreakup(v.wreck, dt)
    poseSim(dt, v.wreck)
    engineAudio.update(sim)
    // The boost's thump as it lights (there's nothing to carry it in space)
    if (fly.input.boost && !v.boosting && fly.space < 0.5 && !fly.crashed) engineAudio.boost()
    v.boosting = fly.input.boost

    // The chase camera: behind the plane's heading (or its track, pointing
    // straight up or down), a little above, catching up with its turns
    planeCenter(target)
    horiz.set(1, 0, 0).applyQuaternion(fly.q).setY(0)
    if (horiz.lengthSq() < 0.04) horiz.set(fly.v.x, 0, fly.v.z)
    if (horiz.lengthSq() > 0.01 && !fly.crashed) v.dir.lerp(horiz.normalize(), 1 - Math.exp(-dt * 2.2)).normalize()
    if (!v.dragging && performance.now() - v.released > 900) {
      v.yaw *= Math.exp(-dt * 1.6)
      v.pitch *= Math.exp(-dt * 1.6)
    }
    const tilt = CHASE_TILT + v.pitch
    offset.copy(v.dir).applyAxisAngle(UP, v.yaw).multiplyScalar(-Math.cos(tilt) * v.dist)
    offset.y = Math.sin(tilt) * v.dist
    pos.copy(target).add(offset)
    pos.y = Math.max(pos.y, groundAt(pos.x, pos.z) + 3)
    if (fly.boost > 0.01) pos.addScaledVector(offset.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5), BOOST_SHAKE * fly.boost)
    // See farther the higher it goes (only redoing the projection when it's changed by a few percent)
    const scale = viewScale(camera.position.y)
    if (Math.abs(scale / v.scale - 1) > 0.03) {
      v.scale = scale
      camera.far = FAR * scale
      camera.near = Math.min(NEAR * scale, 6)
      camera.updateProjectionMatrix()
    }
    look.copy(target).addScaledVector(UP, LOOK_ABOVE)

    const portrait = state.size.width < state.size.height
    const fov = portrait ? FOV.portrait : FOV.landscape
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }

    if (v.blend < 1 && v.from) {
      v.blend = Math.min(1, v.blend + dt / BLEND_TIME)
      const s = smooth(v.blend)
      aimQ.setFromRotationMatrix(aim.lookAt(pos, look, UP))
      camera.position.copy(target).add(lift.copy(v.from.offset).lerp(offset.subVectors(pos, target), s))
      camera.quaternion.slerpQuaternions(v.from.quat, aimQ, s)
    } else {
      camera.position.copy(pos)
      camera.up.copy(UP)
      camera.lookAt(look)
    }
    camera.updateMatrixWorld()
  }, -1)

  // (The terrain's already there: <World> keeps it, and switches it to free flight's haze)
  return null
}
