import { Suspense, lazy, useEffect, useState } from 'react'
import { useFlight, SCENE_4 } from '../state/useFlight.js'
import { flipSwitch } from '../flight/flipSwitch.js'
import { Throttle, THROTTLE_PHASES } from './Throttle.jsx'
import { RedButton } from './RedButton.jsx'
import { SoundToggle } from './SoundToggle.jsx'
import { TapedPhoto } from './TapedPhoto.jsx'
import { DROP_MS } from '../scene4/Scene4.jsx'

// The free-flight easter egg's cockpit displays: only downloaded once its keys are pressed
const FreeDisplays = lazy(() => import('../freeflight/Displays.jsx'))

// Most visitors flip it straight away; the hint is only for anyone still looking around
const HINT_AFTER_MS = 3000

// One rocker switch, MY PORTFOLIO, dead centre: unlit red when off, lit
// banana yellow when on. It works the moment the boarding pass is gone, and
// flipping it starts the engines and the takeoff.
// In scene 3 a lever fades in to its left, then a big red button on its right.
// Scene 4 is 2D: the dashboard drops off the bottom.
// In free flight the switch gives way to a flight display and an engine
// display, with the lever beside them as a real thrust lever.
export function Dashboard() {
  const phase = useFlight((s) => s.phase)
  const on = useFlight((s) => s.switchOn)
  const armed = phase === 'armed'
  const throttle = THROTTLE_PHASES.has(phase)
  const free = phase === 'free'
  // still: here, on top of scene 4's picture · then it drops and is gone
  const scene4 = SCENE_4.has(phase) ? (phase === 'still' ? 'still' : 'gone') : undefined

  const [hint, setHint] = useState(false)
  useEffect(() => {
    setHint(false)
    if (!armed) return
    const timer = setTimeout(() => setHint(true), HINT_AFTER_MS)
    return () => clearTimeout(timer)
  }, [armed])

  return (
    <footer
      className="dash"
      data-mode={free ? 'free' : throttle ? 'throttle' : 'switches'}
      data-scene4={scene4}
      inert={scene4 === 'gone'}
      style={{ '--drop': `${DROP_MS}ms` }}
    >
      <div className="dash-row" inert={free}>
        <div className="col" data-state={on ? 'on' : 'off'}>
          <span className="rocker">
            <span className="rocker-key">
              <i className="light" />
              <i className="dots" />
              <i className="characters" />
              <i className="shine" />
              <i className="shadow" />
            </span>
            {/* Browsers flatten 3D inside a <button>, so the button lies over the switch instead of wrapping it */}
            <button className="rocker-hit" type="button" role="switch" aria-checked={on} aria-label="My portfolio: switch on" disabled={!armed} onClick={flipSwitch} />
          </span>
          <span className="rocker-label">MY PORTFOLIO</span>
        </div>
      </div>

      <p className={`go-hint switch-hint${armed && hint ? ' is-shown' : ''}`} aria-hidden="true">
        Flip to start
      </p>

      <Throttle />
      <RedButton />
      {free && (
        <Suspense fallback={null}>
          <FreeDisplays />
        </Suspense>
      )}

      <TapedPhoto />
      <SoundToggle />
    </footer>
  )
}
