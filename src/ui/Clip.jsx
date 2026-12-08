import { useEffect, useLayoutEffect, useRef } from 'react'
import { engineAudio } from '../audio/engineAudio.js'

// A housing that clips onto the edge of the screen, as if the screen were the
// cockpit's windshield and the control were clamped to its frame. Each
// control lives in one, and only while its scene needs it:
//   'off'   → parked past the edge, out of sight
//   'on'    → slides in on a spring, its jaw hooking over the edge, and seats
//             with a click
//   'loose' → a jolt knocks it off (looseAfter ms in): it pops off the edge
//             and falls out of the bottom of the screen
// Leaving normally ('on' → 'off'), it slides back out the way it came.
// <Controls> rattles every clip that's on with the camera's shake.

const SEAT_MS = 330 // into the spring, where it first reaches the edge: the click
export const FALL_MS = 950

const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function Clip({ name, state, edge = 'right', delay = 0, looseAfter = 0, label, children }) {
  const root = useRef(null)
  const prev = useRef(state)

  // Before paint, so the frame it's knocked loose it's already falling
  useLayoutEffect(() => {
    const was = prev.current
    prev.current = state
    const el = root.current
    if (state !== 'loose') {
      // A clip that fell is put back, unseen, before it can come in again
      el.getAnimations().forEach((a) => a.cancel())
      return
    }
    if (was !== 'on') return
    if (reducedMotion) {
      el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'none' }], { duration: 150, delay: looseAfter, fill: 'both' })
      return
    }
    // The jaw lets go: it springs off the edge, up and out, tipping over,
    // then drops like anything else would
    const out = edge === 'right' ? 1 : 0
    el.animate(
      [
        // Thrown up, slowing to the top of its hop...
        { transform: 'none', offset: 0, easing: 'cubic-bezier(.33,.67,.67,1)' },
        // ...then a fall from still: exactly ½gt²
        { transform: `translate(${12 * out}px, -24px) rotate(${-8 * out}deg)`, offset: 0.2, easing: 'cubic-bezier(.333,0,.667,.333)' },
        { transform: `translate(${44 * out}px, 115vh) rotate(${36 * out}deg)`, offset: 1 },
      ],
      { duration: FALL_MS, delay: looseAfter, fill: 'both' },
    )
  }, [state, edge, looseAfter])

  useEffect(() => {
    if (state !== 'on') return
    const timer = setTimeout(() => engineAudio.click(), delay + (reducedMotion ? 0 : SEAT_MS))
    return () => clearTimeout(timer)
  }, [state, delay])

  return (
    <div className={`clip-slot clip-${name}`} data-edge={edge}>
      <div ref={root} className="clip" data-state={state} style={{ '--delay': `${delay}ms`, '--loose-after': `${looseAfter}ms` }} inert={state !== 'on'} role="group" aria-label={label}>
        {children}
      </div>
    </div>
  )
}
