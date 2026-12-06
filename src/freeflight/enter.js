import * as THREE from 'three'
import { useFlight, SCENE_4 } from '../state/useFlight.js'
import { sim, resetSim, IDLE_N1, crashTime, TOUCHDOWN_AT } from '../flight/sim.js'
import { planePose } from '../scene/Plane.jsx'
import { crashView } from '../scene/CameraRig.jsx'
import { bootScreen } from '../boot/bootScreen.js'
import { engineAudio } from '../audio/engineAudio.js'
import { fly, place, spawnOnRunway, FLAP_DETENTS, altForSpace } from './physics.js'

// Into and out of free flight (Ctrl + Option + Shift + Y; src/freeflight/trigger.js).
//
// You take the plane over wherever the animation has it, as it is:
// - on the runway, taking off, banking, frozen at the knife edge, boosting:
//   right there, at its speed (at the knife edge the ailerons get extra bite
//   for a few seconds, to roll it out before it hits the ground)
// - in space (the cutscene's space is only a few kilometres up, so it's
//   lifted to the same point in free flight's space band, where the sky
//   looks the same)
// - shot and falling: the burning plane, mid-fall, on two engines. Save it
// - belly-down on the runway (the end of the crash, scene 4, the boarding
//   pass after the ending): where it stopped, patched up on its gear
// Before the flight's begun it's on the runway where the scene opens.
// Pressed again, it's back to the boarding pass, as at the end of the flight.

const KNIFE_EDGE = 0.8 // radians of bank (about 45°) that count as a knife edge
const ON_THE_WAY_UP = new Set(['go', 'takeoff', 'airborne', 'slowmo', 'paused', 'boost', 'climb'])
const FALLING = new Set(['shot', 'hit', 'fall', 'landing'])

// Shared with the 3D and the dashboard while flying
export const freeFlight = { onRespawn: null, toggleHelp: null }

export function toggleFreeFlight() {
  if (useFlight.getState().phase === 'free') leave()
  else enter()
}

const pose = new THREE.Matrix4()
const Y = new THREE.Vector3(0, 1, 0)

function takeOver(phase) {
  planePose(pose, sim.x, sim.y, sim.pitch, sim.roll, sim.yaw, sim.z)
  const at = new THREE.Vector3().setFromMatrixPosition(pose)
  const q = new THREE.Quaternion().setFromRotationMatrix(pose)
  const shot = sim.hitAt !== null
  // Belly-down on the runway: patched up, on its gear, where it stopped
  if ((shot && crashTime() >= TOUCHDOWN_AT) || SCENE_4.has(phase) || (phase === 'ready' && shot)) {
    place(at.setY(0), new THREE.Quaternion().setFromAxisAngle(Y, sim.yaw))
    fly.gearDown = true
    fly.gear = 0
    fly.flapDetent = 1
    fly.flaps = FLAP_DETENTS[1]
    sim.lever = 0
    return
  }

  // Everywhere else, as it is: where, which way, how fast
  const moving = shot || sim.boostAt !== null
  const v = new THREE.Vector3(moving ? sim.vx : sim.speed, sim.airborne || moving ? sim.vy : 0, 0)
  place(at, q, v)
  // In space: up into free flight's space, to the same point in it
  if (sim.space > 0.002) fly.p.y += Math.max(0, altForSpace(sim.space) - at.y)
  for (const id of ['L', 'C', 'R']) fly.n1[id] = Math.max(IDLE_N1, sim.engines[id].n1)
  fly.gearDown = sim.gear < 0.5
  fly.gear = sim.gear
  // Takeoff flaps for the climb out; clean once it's going fast
  fly.flapDetent = v.length() > 120 ? 0 : 1
  fly.flaps = FLAP_DETENTS[fly.flapDetent]
  // The lever: full from GO until the engines quit in space, and full again to try and save it falling
  sim.lever = ON_THE_WAY_UP.has(phase) || FALLING.has(phase) ? 1 : 0
  if (shot) {
    // The engine the enemy hit is out, and on fire
    fly.failed.R = true
    fly.n1.R = sim.engines.R.n1
    fly.engineFireAt = fly.time
  }
  if (Math.abs(sim.roll) > KNIFE_EDGE && sim.airborne && sim.space < 0.05) fly.rollAssist = 1
}

function enter() {
  const { phase, muted } = useFlight.getState()
  engineAudio.init()
  engineAudio.setMuted(muted)
  if (phase === 'loading') spawnOnRunway()
  else takeOver(phase)

  // Stop everything the cutscene was doing. (Not the boost: its smoke trail stays in the sky)
  Object.assign(sim, {
    hitAt: null,
    crash: null,
    shotAt: null,
    flameoutAt: null,
    boost: 0,
    rush: 0,
    scrape: 0,
    smear: 1,
    smearY: 0,
    timeScale: 1,
    tumble: { pitch: 0, roll: 0 },
  })
  sim.free = true
  crashView.runway = false
  crashView.closeUp = 0
  crashView.lift = 0
  if (phase === 'ready') bootScreen.hide()
  useFlight.setState({ phase: 'free', switchOn: true })
}

// Esc: back to the start of the runway
export function respawn() {
  spawnOnRunway()
  sim.lever = 0
  sim.fire = 0
  freeFlight.onRespawn?.()
}

function leave() {
  resetSim()
  sim.free = false
  sim.vz = 0
  engineAudio.update(sim) // engines off: quiet
  useFlight.setState({ phase: 'ready', switchOn: false })
  // The opening plays again and it's ready to board, as at the end of the flight.
  // (replay() puts the boarding pass back first, so even if the opening can't
  // replay, it's still there to board)
  try {
    bootScreen.replay()
  } catch (error) {
    console.warn("The opening couldn't replay:", error)
  }
}

// So the fly object can be poked at from the console in development
if (import.meta.env.DEV) window.__fly = fly
