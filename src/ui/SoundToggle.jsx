import { useFlight } from '../state/useFlight.js'

// The sound on/off pill, in the top-right corner. Scene 4's layer has its
// own, exactly over the flight's
export function SoundToggle({ className = '' }) {
  const muted = useFlight((s) => s.muted)
  const toggleMuted = useFlight((s) => s.toggleMuted)
  return (
    <button className={`sound ${className}`.trim()} onClick={toggleMuted} aria-pressed={!muted}>
      Sound {muted ? 'off' : 'on'}
    </button>
  )
}
