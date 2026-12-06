import { useEffect, useLayoutEffect, useRef } from 'react'
import { useFlight, SCENE_4 } from '../state/useFlight.js'
import { SoundToggle } from '../ui/SoundToggle.jsx'
import { closeUpFrame } from '../ui/CloseUp.jsx'
import { Drive, advance } from './Drive.jsx'

// Scene 4 is 2D, drawn on this layer over the whole screen (the 3D canvas
// stops drawing under it, see App.jsx). Its background is the crash's last
// frame, the plane's yellow nose filling the screen (<CloseUp>), copied
// exactly: nothing changes on screen, it's just no longer 3D. Below it, where
// the dashboard is, the frame's bottom edge carries on, mirrored, so when the
// dashboard unlatches and drops off the bottom the picture simply continues.
// The sound pill it took with it comes back in the top-right corner. Then
// <Drive>: a skatepark builds itself in, Babo drops in from the ceiling, and
// the visitor drives.

const STILL_MS = 600 // the frame held still, now 2D, before the dashboard goes
const SKIPPED_MS = 1300 // jumped straight here: the boarding pass lifts (0.7 s), then a beat
export const DROP_MS = 950 // the dashboard's fall
const SETTLE_MS = 300 // it's gone: a moment before the course builds in

// Jumped straight to scene 4 (?scene=4) there's no crash frame to copy: this
// is one, made from a real run (with the dashboard's strip already filled)
const SAVED_FRAME = '/images/scene4/closeup.webp'
let saved = null
let savedImage = null
export const loadSavedFrame = () =>
  (saved ??= new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve((savedImage = img))
    img.onerror = reject
    img.src = SAVED_FRAME
  }))

// Lays the frame out on the background canvas, the same size and place it
// had in the sky, and fills the dashboard's strip below it
function compose(canvas) {
  const frame = closeUpFrame()
  const ctx = canvas.getContext('2d')
  if (!frame) {
    if (!savedImage) return
    canvas.width = savedImage.naturalWidth
    canvas.height = savedImage.naturalHeight
    ctx.drawImage(savedImage, 0, 0)
    return
  }
  const sky = document.querySelector('.sky').getBoundingClientRect()
  const scale = frame.width / sky.width // canvas px per CSS px
  const strip = Math.min(frame.height, Math.max(0, Math.round((canvas.clientHeight - sky.height) * scale)))
  canvas.width = frame.width
  canvas.height = frame.height + strip
  ctx.drawImage(frame, 0, 0)
  // The bottom of the frame, mirrored: it carries on without a seam
  ctx.save()
  ctx.translate(0, 2 * frame.height)
  ctx.scale(1, -1)
  ctx.drawImage(frame, 0, frame.height - strip, frame.width, strip, 0, frame.height - strip, frame.width, strip)
  ctx.restore()
}

export function Scene4() {
  const phase = useFlight((s) => s.phase)
  const on = SCENE_4.has(phase)
  const background = useRef(null)

  // Before the layer shows: the first frame it's on screen is the same picture
  useLayoutEffect(() => {
    if (phase === 'still') compose(background.current)
  }, [phase])

  // The timeline runs on timers (the 3D frame loop has stopped by now) until
  // the course takes over (see <Drive>)
  useEffect(() => {
    let timer
    const off = useFlight.subscribe((s, prev) => {
      if (s.phase === prev.phase) return
      clearTimeout(timer)
      if (s.phase === 'still') timer = setTimeout(() => advance('still', 'drop'), prev.phase === 'landing' ? STILL_MS : SKIPPED_MS)
      if (s.phase === 'drop') timer = setTimeout(() => advance('drop', 'course'), DROP_MS + SETTLE_MS)
    })
    return () => {
      off()
      clearTimeout(timer)
    }
  }, [])

  return (
    <div className={`scene4${on ? ' is-on' : ''}${phase === 'flight' || phase === 'fallout' ? ' is-falling' : ''}`} style={{ '--drop': `${DROP_MS}ms` }} aria-hidden={!on}>
      <canvas ref={background} className="scene4-bg" width={0} height={0} />
      <Drive />
      <SoundToggle className={on && phase !== 'still' ? 'is-shown' : ''} />
    </div>
  )
}
