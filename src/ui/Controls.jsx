import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { useFlight } from '../state/useFlight.js'
import { flipSwitch } from '../flight/flipSwitch.js'
import { crashView } from '../scene/CameraRig.jsx'
import { Clip } from './Clip.jsx'
import { Throttle } from './Throttle.jsx'
import { RedButton } from './RedButton.jsx'
import { SoundToggle } from './SoundToggle.jsx'

// The free-flight easter egg's cockpit displays: only downloaded once its keys are pressed
const FreeDisplays = lazy(() => import('../freeflight/Displays.jsx'))

// Most visitors flip it straight away; the hint is only for anyone still looking around
const HINT_AFTER_MS = 3000
// The cards settle before the lever comes for them
const LEVER_DELAY_MS = 600
// The lever clunks home at 100% and holds a beat before the kick knocks it off
const LEVER_LOOSE_MS = 280

// No dashboard: the flight fills the screen, and each scene's one control
// clips onto the screen's right edge when it's needed, then goes.
// Scene 1: the switch, MY PORTFOLIO. Flipped, it starts the engines one by
//   one and slides back out as the takeoff roll begins.
// Scene 2: the lever, once the cards are up. Pushed to 100%, the boost's
//   kick shakes it loose and it falls away.
// Scene 3: the big red button, under the enemy. The hit knocks it off too.
// Free flight: the lever is a thrust lever, and the flight displays clip
// onto the bottom edge.

const SWITCH_ON = new Set(['armed', 'go'])
const LEVER_LOOSE = new Set(['boost', 'climb', 'flameout', 'drift', 'enemy', 'fire', 'shot', 'hit', 'fall', 'landing'])
const RED_ON = new Set(['fire', 'shot'])
const RED_LOOSE = new Set(['hit', 'fall', 'landing'])

// How hard a clip rattles for the camera's shake (px per metre of jitter at the look point)
const RATTLE = 5

export function Controls() {
  const phase = useFlight((s) => s.phase)
  const on = useFlight((s) => s.switchOn)
  const armed = phase === 'armed'
  const free = phase === 'free'
  const root = useRef(null)

  const [hint, setHint] = useState(false)
  useEffect(() => {
    setHint(false)
    if (!armed) return
    const timer = setTimeout(() => setHint(true), HINT_AFTER_MS)
    return () => clearTimeout(timer)
  }, [armed])

  // Clipped on, not bolted: the camera's shake rattles them in their jaws
  useEffect(() => {
    let raf = 0
    let t = 0
    let last = performance.now()
    const frame = (now) => {
      t += Math.min(0.05, (now - last) / 1000)
      last = now
      const r = crashView.rattle * RATTLE
      const x = r ? (Math.sin(t * 43) * 0.6 + Math.sin(t * 29 + 1) * 0.4) * r * 0.5 : 0
      const y = r ? (Math.sin(t * 37 + 2) * 0.6 + Math.sin(t * 23) * 0.4) * r : 0
      for (const el of root.current.querySelectorAll('.clip[data-state="on"], .clip[data-state="loose"]')) {
        el.style.translate = r ? `${x.toFixed(2)}px ${y.toFixed(2)}px` : ''
        el.style.rotate = r ? `${(x * 0.12).toFixed(3)}deg` : ''
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  const switchState = SWITCH_ON.has(phase) ? 'on' : 'off'
  const leverState = phase === 'paused' || free ? 'on' : LEVER_LOOSE.has(phase) ? 'loose' : 'off'
  const redState = RED_ON.has(phase) ? 'on' : RED_LOOSE.has(phase) ? 'loose' : 'off'

  return (
    <div ref={root} className="controls">
      <Clip name="switch" state={switchState} label="My portfolio switch">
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
          <span className="clip-mark">MY PORTFOLIO</span>
        </div>
        <p className={`go-hint${armed && hint ? ' is-shown' : ''}`} aria-hidden="true">
          Flip to start
        </p>
      </Clip>

      <Clip name="lever" state={leverState} delay={free ? 0 : LEVER_DELAY_MS} looseAfter={LEVER_LOOSE_MS} label={free ? 'Thrust lever' : 'Boost lever'}>
        <Throttle />
      </Clip>

      <Clip name="red" state={redState} label="The big red button">
        <RedButton />
      </Clip>

      <Clip name="screens" edge="bottom" state={free ? 'on' : 'off'} label="Flight displays">
        {free && (
          <Suspense fallback={null}>
            <FreeDisplays />
          </Suspense>
        )}
      </Clip>

      <SoundToggle />
    </div>
  )
}
