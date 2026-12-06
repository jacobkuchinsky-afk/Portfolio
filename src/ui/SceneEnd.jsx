import { useFlight } from '../state/useFlight.js'
import { crashOnly, skipToCrash } from '../flight/skipToCrash.js'
import { scene4Only, scene5Only, skipToScene4 } from '../scene4/skipToScene4.js'

// For working on a scene: with ?scene=crash or ?scene=4, a button in the top
// left once Babo's driving, to watch it again. (The full flight has no end
// yet: scene 4 carries on from Babo's drive.)
export function SceneEnd() {
  const phase = useFlight((s) => s.phase)
  if (!crashOnly && !scene4Only) return null
  const shown = phase === 'drive'
  return (
    <div className={`scene-end${shown ? ' is-shown' : ''}`} aria-hidden={!shown}>
      <button onClick={crashOnly ? skipToCrash : skipToScene4} tabIndex={shown ? 0 : -1}>
        {crashOnly ? 'Watch the crash again' : scene5Only ? 'Watch scene 5 again' : 'Watch scene 4 again'}
      </button>
    </div>
  )
}
