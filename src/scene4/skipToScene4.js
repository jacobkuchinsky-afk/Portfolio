import { useFlight } from '../state/useFlight.js'
import { engineAudio } from '../audio/engineAudio.js'
import { bootScreen } from '../boot/bootScreen.js'
import { loadSavedFrame } from './Scene4.jsx'

// ?scene=4: straight to the start of scene 4, the dashboard under the
// crash's last frame, about to drop away. Scene 4 is 2D, so nothing has to
// be flown first: the frame is a saved copy, the dashboard is set the way
// the crash leaves it (every switch on, the lever up at FAIL, the red button
// pressed in, all from the phase) and the boarding pass lifts off it. Works
// in production builds too.

// ?scene=5 is the same, with Babo dropped in short of the big hill (engine.js)
const scene = new URLSearchParams(window.location.search).get('scene')
export const scene4Only = scene === '4' || scene === '5'
export const scene5Only = scene === '5'

export async function skipToScene4() {
  await loadSavedFrame().catch((error) => console.error(error)) // without it, the layer's flat yellow shows
  useFlight.setState({ phase: 'still', switchOn: true })
  engineAudio.setMuted(useFlight.getState().muted)
  bootScreen.hide()
}
