import { useFlight } from '../state/useFlight.js'

// The sound on/off pill. It rides above the dashboard in scenes 1–3 and
// sits in the top-right corner of scene 4 once the dashboard has dropped away
export function SoundToggle({ className = '' }) {
  const muted = useFlight((s) => s.muted)
  const toggleMuted = useFlight((s) => s.toggleMuted)
  return (
    <button className={`sound ${className}`.trim()} onClick={toggleMuted} aria-pressed={!muted}>
      Sound {muted ? 'off' : 'on'}
    </button>
  )
}
