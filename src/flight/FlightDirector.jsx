import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useFlight } from '../state/useFlight.js'
import { sim, startEngine, isIdle, setThrust, stepSim, bankTimeScale, SLOW_FROM } from './sim.js'
import { startBoost, flameout, boostTime, sinceFlameout, ROLL_OUT_TIME, SPACE_FROM, SPACE_TIME, COUGHS } from './sim.js'
import { shoot, hit, crashTime, SHOT_TIME, HANG_TIME, FALL_TIME, TOUCHDOWN_AT, STOP_AT } from './sim.js'
import { engineAudio } from '../audio/engineAudio.js'
import { skip } from './skipToCrash.js'

// Scene 1: once MY PORTFOLIO is on, the engines start in airline order, seconds after the flip.
// Each takes ~1 s to catch, so you hear one start, then the next
const ENGINE_START = [
  ['L', 0.15],
  ['R', 0.65],
  ['C', 1.15],
]

// Scene 3. Time is stopped when the throttle hits 100%; it snaps back fast
const UNFREEZE_TIME = 0.35 // real seconds
const FLAMEOUT_AT = SPACE_FROM + SPACE_TIME + 0.6 // sim seconds after the boost: a beat once it's space
const DRIFT_AFTER = 1.6 // the coughs are over
const ENEMY_AFTER = 2.6 // about a second after the Constellar card has faded in
const BUTTON_AFTER = ENEMY_AFTER + 1.4 // once the enemy has flown in
const END_AFTER = 1.4 // it's stopped: hold on the close-up before scene 4 takes over

const smooth = (t) => t * t * (3 - 2 * t)

// Dev only: the store and sim on window, for poking at from the console
if (import.meta.env.DEV) window.__flight = { store: useFlight, sim }

// Runs the scene: once the visitor flips MY PORTFOLIO on, starts the engines,
// then flies the takeoff, the bank and the boost.
export function FlightDirector() {
  const switchedAt = useRef(null) // sim clock when MY PORTFOLIO went on
  const unfreeze = useRef(0)
  const coughs = useRef(0)
  const touchedDown = useRef(false)

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20)
    // Dev only: window.__ff = 8 runs the scene 8× faster, to get to the later scenes quickly.
    // ?scene=crash fast-forwards too
    const steps = Math.max(skip.steps, import.meta.env.DEV ? Math.round(window.__ff ?? 1) : 1)
    for (let i = 0; i < steps; i++) step(dt)
  })

  function step(dt) {
    const store = useFlight.getState()
    const { phase } = store
    // (In free flight the easter egg's own flight model flies it: src/freeflight/)
    if (phase === 'loading' || phase === 'ready' || phase === 'free') return

    if (phase === 'armed') switchedAt.current = null
    if (phase === 'go') {
      switchedAt.current ??= sim.clock
      const since = sim.clock - switchedAt.current
      for (const [id, at] of ENGINE_START) if (since >= at) startEngine(id)
      if (ENGINE_START.every(([id]) => isIdle(id))) {
        setThrust(1)
        store.setPhase('takeoff')
      }
    }

    if (phase === 'takeoff' && sim.airborne) store.setPhase('airborne')
    if (phase === 'airborne' && sim.bank >= SLOW_FROM) store.setPhase('slowmo')
    if (phase === 'slowmo') {
      sim.timeScale = bankTimeScale(sim.bank)
      if (sim.bank >= 1) {
        sim.timeScale = 0
        store.setPhase('paused')
      }
    }
    if (phase === 'paused') unfreeze.current = 0
    if (phase === 'boost' || phase === 'climb') {
      if (sim.boostAt === null) {
        startBoost()
        engineAudio.boost()
      }
      unfreeze.current = Math.min(1, unfreeze.current + dt / UNFREEZE_TIME)
      sim.timeScale = smooth(unfreeze.current)
      if (phase === 'boost' && boostTime() > ROLL_OUT_TIME) store.setPhase('climb')
      if (phase === 'climb' && boostTime() > FLAMEOUT_AT) {
        flameout()
        store.setPhase('flameout')
      }
    }
    if (sim.flameoutAt === null) coughs.current = 0
    else
      while (coughs.current < COUGHS.length && sinceFlameout() >= COUGHS[coughs.current][0])
        engineAudio.cough(COUGHS[coughs.current++][1])
    if (phase === 'flameout' && sinceFlameout() > DRIFT_AFTER) store.setPhase('drift')
    if (phase === 'drift' && sinceFlameout() > ENEMY_AFTER) store.setPhase('enemy')
    if (phase === 'enemy' && sinceFlameout() > BUTTON_AFTER) store.setPhase('fire')

    // The red button: the enemy shoots, the plane falls, and lands on the runway
    if (phase === 'shot') {
      if (sim.shotAt === null) {
        shoot()
        engineAudio.pew()
      }
      if (sim.clock - sim.shotAt >= SHOT_TIME) {
        hit()
        engineAudio.hit()
        store.setPhase('hit')
      }
    }
    if (phase === 'hit' && crashTime() >= HANG_TIME) {
      store.setPhase('fall')
      engineAudio.zip()
    }
    if (phase === 'fall' && crashTime() >= HANG_TIME + FALL_TIME) store.setPhase('landing')
    if (sim.hitAt === null) touchedDown.current = false
    else if (!touchedDown.current && crashTime() >= TOUCHDOWN_AT) {
      touchedDown.current = true
      engineAudio.touchdown()
    }
    if (phase === 'landing' && crashTime() >= STOP_AT + END_AFTER) store.setPhase('still')

    stepSim(dt * sim.timeScale, phase)
    engineAudio.update(sim)
  }
  return null
}
