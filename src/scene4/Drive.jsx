import { useEffect, useRef } from 'react'
import { useFlight, SCENE_4, SCENE_5, DRIVING, phases } from '../state/useFlight.js'
import { BABO_STORY } from '../content/babo.js'
import { bootScreen } from '../boot/bootScreen.js'
import { driveAudio } from '../audio/driveAudio.js'

// Scene 4's skatepark and Babo (src/scene4/drive/), on a canvas over the
// yellow, with the A / D keycaps that ride above him, and the story of how he
// was built (src/content/babo.js) set into the ground as real text and
// photos: crisp at any size, readable by screen readers, the link clickable.
// The engine moves them with the course. The physics engine and
// Babo's photos are fetched as soon as scene 4 starts, while the dashboard
// drops away, so the first load doesn't carry them.

const ACTIVE = phases('course', 'fallout')
const touch = typeof window !== 'undefined' && window.matchMedia('(hover: none) and (pointer: coarse)').matches

let loading = null
function load() {
  driveAudio.prefetch()
  loading ??= Promise.all([
    import('./drive/engine.js'),
    // The story's fonts (and the GO LEFT paint's, which the canvas can't wait for)
    Promise.all([
      document.fonts.load("1em 'Rubik Dirt'", 'GO LEFT'),
      document.fonts.load("1em 'Chewy'", 'Babo'),
      document.fonts.load("1em 'Ubuntu'"),
      document.fonts.load("700 1em 'Ubuntu'"),
    ]).catch(() => {}),
    import('./drive/babo.js').then(({ IMAGES }) =>
      Promise.all(
        Object.entries(IMAGES).map(async ([name, src]) => {
          const img = new Image()
          img.src = src
          await img.decode()
          return [name, img]
        }),
      ).then(Object.fromEntries),
    ),
  ]).catch((error) => {
    loading = null // try again next time
    throw error
  })
  return loading
}

// Moves the scene on, unless it's been replayed or skipped since
export const advance = (from, to) => {
  if (useFlight.getState().phase === from) useFlight.getState().setPhase(to)
}

const Chevron = ({ flip }) => (
  <svg viewBox="0 0 10 10" aria-hidden="true" style={flip ? { transform: 'scaleX(-1)' } : undefined}>
    <path d="M6.5 1.8 3.2 5l3.3 3.2" />
  </svg>
)

// Off the cliff the keys spin him: a curved arrow, clockwise (D) or, flipped,
// anticlockwise (A)
const Spin = ({ flip }) => (
  <svg viewBox="0 0 10 10" aria-hidden="true" style={flip ? { transform: 'scaleX(-1)' } : undefined}>
    <path d="M1.9 6.4A3.2 3.2 0 1 1 8.1 6.4" />
    <path d="M6.3 5.5 8.1 7.3 9.6 5.3" />
  </svg>
)

export function Drive() {
  const phase = useFlight((s) => s.phase)
  const active = ACTIVE.has(phase)
  const canvas = useRef(null)
  const wrap = useRef(null)
  const left = useRef(null)
  const right = useRef(null)
  const engine = useRef(null)
  const story = useRef([])
  const nameplate = useRef(null)

  // Fetch it all as soon as scene 4 starts
  useEffect(() => {
    if (SCENE_4.has(phase)) load().catch((error) => console.error(error))
  }, [phase])

  useEffect(() => {
    if (!active) return
    let cancelled = false
    load()
      .then(([{ createDrive }, , images]) => {
        if (cancelled) return
        engine.current = createDrive({
          canvas: canvas.current,
          keys: { wrap: wrap.current, left: left.current, right: right.current },
          story: story.current,
          nameplate: nameplate.current,
          images,
          onBuilt: () => advance('course', 'babo'),
          onLanded: () => advance('babo', 'drive'),
          onLaunch: () => advance('drive', 'flight'),
          onStop: () => advance('flight', 'fallout'),
          // He's fallen out of the bottom, the pieces are off the top and
          // the screen's been empty a moment: the opening plays again, as on
          // the first visit, ending ready to board
          onEnd: () => {
            if (useFlight.getState().phase !== 'fallout') return
            bootScreen.replay()
            useFlight.getState().setPhase('ready')
          },
        })
        engine.current.setPhase(useFlight.getState().phase)
      })
      .catch((error) => console.error(error))
    return () => {
      cancelled = true
      engine.current?.destroy()
      engine.current = null
    }
  }, [active])

  useEffect(() => {
    engine.current?.setPhase(phase)
  }, [phase])

  const flying = SCENE_5.has(phase) // the keys spin him (and keep saying so as they fade out)
  const driving = DRIVING.has(phase)
  return (
    <>
      <canvas ref={canvas} className={`drive${active ? ' is-on' : ''}`} aria-label="Babo's skatepark" role="img" />
      {/* Only while the course is up: the photos load as it builds */}
      {active && (
        <div className="story">
          <div ref={nameplate} className="story-name">
            <h2>Babo</h2>
            <p>A self-driving autonomous RC car</p>
          </div>
          {BABO_STORY.map(({ when, title, text, image, link }, i) => (
            <article key={title} ref={(el) => (story.current[i] = el)} className="story-panel">
              {image && (
                <img
                  src={image.src}
                  alt={image.alt}
                  width={image.width}
                  height={image.height}
                  className={image.pixelated ? 'is-pixelated' : undefined}
                  draggable={false}
                />
              )}
              <div className="story-text">
                {when && <p className="story-when">{when}</p>}
                <h3>{title}</h3>
                <p>{text}</p>
                {link && (
                  <a href={link.href} target="_blank" rel="noopener noreferrer">
                    {link.label}
                    <Chevron flip />
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      <div ref={wrap} className={`drive-keys${driving ? ' is-shown' : ''}`} aria-hidden={!driving}>
        <button ref={left} className="drive-key" type="button" aria-label={flying ? 'Spin anticlockwise (A)' : 'Drive left (A)'} tabIndex={-1}>
          {flying ? <Spin flip /> : <Chevron />}
          {!touch && <span>A</span>}
        </button>
        <button ref={right} className="drive-key" type="button" aria-label={flying ? 'Spin clockwise (D)' : 'Drive right (D)'} tabIndex={-1}>
          {!touch && <span>D</span>}
          {flying ? <Spin /> : <Chevron flip />}
        </button>
      </div>
    </>
  )
}
