import { useEffect, useRef, useState } from 'react'
import { useFlight } from '../state/useFlight.js'
import { engineAudio } from '../audio/engineAudio.js'

// The big red button, clipped to the screen's right edge under the enemy
// (see <Controls>). A domed cap sitting in a hole in a black bezel, seen head
// on, and spring-loaded like a real one: pressed, it travels into the hole
// (shrinking a little as it moves away, its side wall disappearing, the rim's
// shadow swallowing its edge) and registers with a thunk at the bottom; let
// go, it springs back out, overshooting a touch, with a clack.

const TRAVEL_MS = 70 // in, before it registers

const touch = typeof window !== 'undefined' && window.matchMedia('(hover: none) and (pointer: coarse)').matches

export function RedButton() {
  const phase = useFlight((s) => s.phase)
  const armed = phase === 'fire'
  const timer = useRef(0)
  const isDown = useRef(false) // pointerup and lostpointercapture both fire: act once
  const [down, setDown] = useState(false)

  useEffect(() => () => clearTimeout(timer.current), [])

  const pressIn = () => {
    if (!armed || isDown.current) return
    isDown.current = true
    setDown(true)
    // Registers at the bottom of its travel
    timer.current = setTimeout(() => {
      engineAudio.press()
      navigator.vibrate?.(15)
      useFlight.getState().pressRed()
    }, TRAVEL_MS)
  }
  const release = () => {
    if (!isDown.current) return
    isDown.current = false
    setDown(false)
    engineAudio.click()
  }

  return (
    <>
      <div className="red" data-state={armed ? 'armed' : 'pressed'} data-pos={down ? 'in' : 'out'}>
        <span className="red-bezel">
          <button
            className="red-cap"
            type="button"
            aria-label="The big red button"
            disabled={!armed && !down}
            tabIndex={armed ? 0 : -1}
            onPointerDown={(e) => {
              if (e.button !== 0) return
              e.currentTarget.setPointerCapture(e.pointerId)
              pressIn()
            }}
            onPointerUp={release}
            onPointerCancel={release}
            onLostPointerCapture={release}
            onClick={(e) => {
              // Keyboard (Enter / Space) and assistive tech: a full press and release
              if (e.detail !== 0) return
              pressIn()
              setTimeout(release, 160)
            }}
          />
        </span>
      </div>
      <p className={`go-hint red-hint${armed ? ' is-shown' : ''}`} aria-hidden="true">
        {touch ? 'Tap the red button' : 'Press the red button'}
      </p>
    </>
  )
}
