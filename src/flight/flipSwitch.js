import { useFlight } from '../state/useFlight.js'
import { engineAudio } from '../audio/engineAudio.js'

// The visitor's first action: MY PORTFOLIO on. The engines and the takeoff follow
export function flipSwitch() {
  if (useFlight.getState().phase !== 'armed') return
  engineAudio.click()
  useFlight.getState().flipSwitch()
}
