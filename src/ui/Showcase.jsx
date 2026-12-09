import { useEffect, useRef } from 'react'
import { useFlight, phases } from '../state/useFlight.js'
import { SHOWCASE } from '../content/portfolio.js'

const SHOWN = phases('slowmo', 'paused')
// From the takeoff roll the cards are coming: start fetching their video
const NEAR = phases('takeoff', 'paused')

// Scene 2's two portfolio cards, either side of the banked plane's raised
// wing; the lever clipped to the screen's edge takes it on from there. <ShowcaseAnchor>
// (inside the canvas) positions the cards and cuts them along the wing every
// frame, writing straight to these elements. Each is a poster: media on top,
// cut to the card's shape, and a band under it. They open from the wing's
// side, as if it sliced them open (styles.css).
export const showcaseLayout = { el: null, cards: [] }

function Media({ media, shown, near }) {
  const video = useRef(null)
  // Nothing downloads while the boarding pass waits on scene 1's files
  const loaded = useFlight((s) => s.phase !== 'loading')

  useEffect(() => {
    const v = video.current
    if (!v) return
    if (shown) v.play().catch(() => {}) // muted, so allowed; a refusal leaves the poster up
    else v.pause()
  }, [shown])

  if (media.kind === 'video') {
    return (
      <video
        ref={video}
        src={loaded ? media.src : undefined}
        poster={loaded ? media.poster : undefined}
        width={media.size[0]}
        height={media.size[1]}
        muted
        loop
        playsInline
        preload={near ? 'auto' : 'none'}
        aria-label={media.alt}
      />
    )
  }
  return (
    <img src={loaded ? media.src : undefined} width={media.size[0]} height={media.size[1]} alt={media.alt} decoding="async" />
  )
}

function Card({ item, index, shown, near }) {
  const register = (root) => {
    if (!root) return void (showcaseLayout.cards[index] = null)
    showcaseLayout.cards[index] = {
      root,
      svgs: root.querySelectorAll('svg'),
      paths: root.querySelectorAll('path'),
      media: root.querySelector('.card-media'),
    }
  }
  const { media } = item
  return (
    <article ref={register} className={`card is-${index === 0 ? 'left' : 'right'}`}>
      {/* The card's shape (cut along the wing): hard shadow and paper under everything... */}
      <svg className="card-frame" preserveAspectRatio="none" aria-hidden="true">
        <path className="card-shadow" />
        <path className="card-fill" />
      </svg>
      <div className={`card-media is-${media.kind}`} style={{ '--backdrop': media.backdrop }}>
        <Media media={media} shown={shown} near={near} />
        <span className="card-index" aria-hidden="true">
          0{index + 1}
        </span>
      </div>
      <div className="card-body">
        {item.eyebrow && <p className="card-eyebrow">{item.eyebrow}</p>}
        <h2 className="card-title">{item.title}</h2>
        <p className="card-tagline">{item.tagline}</p>
        <ul className="card-stats">
          {item.stats.map((stat) => (
            <li key={stat.label}>
              <strong>{stat.value}</strong> {stat.label}
            </li>
          ))}
        </ul>
        {item.link ? (
          <a className="card-link" href={item.link.href} target="_blank" rel="noopener noreferrer">
            {item.link.label}
          </a>
        ) : (
          <p className="card-note">{item.note}</p>
        )}
      </div>
      {/* ...and its outline over the top, so the media's edges get the ink line too */}
      <svg className="card-frame is-over" preserveAspectRatio="none" aria-hidden="true">
        <path className="card-line" />
      </svg>
    </article>
  )
}

export function Showcase() {
  const phase = useFlight((s) => s.phase)
  const ref = useRef(null)
  const shown = SHOWN.has(phase)
  const near = NEAR.has(phase)

  useEffect(() => {
    showcaseLayout.el = ref.current
    return () => (showcaseLayout.el = null)
  }, [])

  return (
    <div ref={ref} className={`showcase${shown ? ' is-shown' : ''}`} aria-hidden={!shown}>
      {SHOWCASE.slice(0, 2).map((item, i) => (
        <Card key={i} item={item} index={i} shown={shown} near={near} />
      ))}
    </div>
  )
}
