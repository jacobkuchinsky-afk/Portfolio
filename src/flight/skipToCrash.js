import { useFlight } from '../state/useFlight.js'
import { sim, resetSim } from './sim.js'
import { engineAudio } from '../audio/engineAudio.js'
import { bootScreen } from '../boot/bootScreen.js'

// ?scene=crash: straight to the end of scene 3, to watch the crash again and
// again. The whole flight runs fast-forward behind the boarding pass (sound
// off), stops as the plane starts floating in space, and holds there while
// the camera settles; then the pass lifts, just before the enemy flies in.

export const crashOnly = new URLSearchParams(window.location.search).get('scene') === 'crash'

const STEPS = 40 // sim steps per frame while skipping
const SETTLE_MS = 1800 // the camera eases on real time: give it this long to catch up

// Dev: reload the page rather than hot-swap this, like sim.js
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload())

// Read by <FlightDirector>: how many sim steps it runs each frame. And by
// <CameraRig>: the plane stopped dead within a frame or two, far faster than
// the camera's follow spring (on real time) can, so it snaps onto it
export const skip = { steps: 1, snapCamera: false }

// Resolves once the scene reaches `phase`. `now` runs the instant it does,
// in the middle of the frame's fast-forward steps, so they stop right there
const until = (phase, now = () => {}) =>
  new Promise((resolve) => {
    if (useFlight.getState().phase === phase) return resolve(now())
    const off = useFlight.subscribe((s) => {
      if (s.phase !== phase) return
      off()
      resolve(now())
    })
  })

export async function skipToCrash() {
  const store = useFlight.getState
  bootScreen.cover('Skipping to the crash')
  engineAudio.setMuted(true)
  resetSim()
  store().begin()
  skip.steps = STEPS
  await until('armed')
  store().flipSwitch()
  await until('paused')
  store().boost()
  await until('drift', () => {
    skip.steps = 1
    skip.snapCamera = true
    sim.timeScale = 0
  })
  await new Promise((resolve) => setTimeout(resolve, SETTLE_MS))
  sim.timeScale = 1
  engineAudio.setMuted(store().muted)
  bootScreen.hide()
}
