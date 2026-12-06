import { useEffect } from 'react'
import { useFlight } from '../state/useFlight.js'
import { resetSim } from '../flight/sim.js'
import { engineAudio } from '../audio/engineAudio.js'
import { bootScreen } from '../boot/bootScreen.js'
import { crashOnly, skipToCrash } from '../flight/skipToCrash.js'
import { scene4Only, scene5Only, skipToScene4 } from '../scene4/skipToScene4.js'

// The boarding pass itself lives in index.html (see bootScreen.js). This
// hooks its button up once the scene is ready, and dismisses it on begin.
// The click also unlocks audio, which browsers only allow after a gesture.
// With ?scene=crash it skips straight to the end of scene 3 instead, and
// with ?scene=4 to the start of scene 4.
export function Preflight() {
  const phase = useFlight((s) => s.phase)

  useEffect(() => {
    if (phase !== 'ready') return
    if (crashOnly) {
      bootScreen.ready(() => {
        engineAudio.init()
        skipToCrash()
      }, 'Skip to the crash')
      return
    }
    if (scene4Only) {
      bootScreen.ready(() => {
        engineAudio.init()
        skipToScene4()
      }, scene5Only ? 'Skip to scene 5' : 'Skip to scene 4')
      return
    }
    bootScreen.ready(() => {
      engineAudio.init()
      engineAudio.setMuted(useFlight.getState().muted)
      resetSim()
      useFlight.getState().begin()
      bootScreen.hide()
    })
  }, [phase])

  return null
}
