import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useFlight, SCENE_4 } from '../state/useFlight.js'
import { sim, crashTime, STOP_AT } from '../flight/sim.js'

// The end of scene 3: the plane skids right up to the runway camera until
// the frame is nothing but its nose, lit bright (see World.jsx), and stops.
// Once it's held still a moment, the frame is copied exactly and laid over
// the live picture, so it stays perfectly still (no smoke drifting through)
// and scene 4 has the very image to carry on from (see Scene4.jsx).

const SNAP_AT = STOP_AT + 0.45 // seconds after the hit: stopped and still, the frame's copied
const SHOWN = new Set(['landing', ...SCENE_4])

// The overlay's canvas, and which crash it holds the copy for
const snapshot = { canvas: null, hitAt: null }

// The copy, for scene 4 to carry on from (null until there is one)
export const closeUpFrame = () => (snapshot.canvas?.width ? snapshot.canvas : null)

// Copies the frame. Inside the <Canvas>, running after the effects have drawn
// it (they draw at priority 1), while it's still there to read
export function CloseUpSnapshot() {
  useFrame(({ gl }) => {
    const target = snapshot.canvas
    if (!target || sim.hitAt === null || snapshot.hitAt === sim.hitAt || crashTime() < SNAP_AT) return
    snapshot.hitAt = sim.hitAt
    const source = gl.domElement
    target.width = source.width
    target.height = source.height
    target.getContext('2d').drawImage(source, 0, 0)
  }, 2)
  return null
}

export function CloseUp() {
  const phase = useFlight((s) => s.phase)
  const canvas = useRef(null)

  useEffect(() => {
    snapshot.canvas = canvas.current
    return () => (snapshot.canvas = null)
  }, [])

  useEffect(() => {
    if (SHOWN.has(phase)) return
    // Not yet, or replayed: the last copy cleared
    snapshot.hitAt = null
    canvas.current.width = 0
  }, [phase])

  return <canvas ref={canvas} className="close-up" width={0} height={0} aria-hidden="true" />
}
