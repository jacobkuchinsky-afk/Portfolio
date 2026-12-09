import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { PROJECTS, LINKS, EMAIL } from './projects.js'
import { measure } from './scroll.js'
import { useFlight } from '../state/useFlight.js'

// The condensed portfolio: scrolled to from the opening, under it on the same
// nose-yellow paint (#boot is the scroller, its background stays put). One
// sticky 3D stage behind, chapters of copy over it: the lineup, each project
// most impressive first, then the way out. The 3D only downloads once the
// reader starts down the page.

const Stage = lazy(() => import('./Stage.jsx'))

const pad = (n) => String(n).padStart(2, '0')

export function Work({ scroller }) {
  const section = useRef(null)
  const chapters = useRef([])
  const [active, setActive] = useState(0)
  const [want3d, setWant3d] = useState(false)
  const [price, setPrice] = useState(null)

  useEffect(() => {
    let raf = 0
    const update = () => {
      raf = 0
      const s = measure(scroller, section.current, chapters.current)
      if (s.enter > 0.02) setWant3d(true)
      setActive(Math.min(chapters.current.length - 1, Math.floor(s.c + 0.08)))
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    addEventListener('resize', onScroll)
    update()
    // Checks and screenshots: window.__work.go(1.5) scrolls to halfway through chapter 1
    window.__work = {
      go(c) {
        const k = Math.floor(c)
        const el = chapters.current[k]
        if (!el) return
        const top = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
        scroller.scrollTo({ top: top + (c - k) * el.offsetHeight - scroller.clientHeight / 2, behavior: 'auto' })
      },
    }
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      removeEventListener('resize', onScroll)
      cancelAnimationFrame(raf)
    }
  }, [scroller])

  // Warm the 3D up once the flight has finished loading (its downloads come
  // first), so it's ready by the time anyone scrolls down
  const ready = useFlight((s) => s.phase === 'ready')
  const loaded = useFlight((s) => s.phase !== 'loading')
  useEffect(() => {
    if (!ready) return
    const warm = setTimeout(() => setWant3d(true), 1200)
    return () => clearTimeout(warm)
  }, [ready])

  // Constellar's live price, the same endpoint the flight's card uses.
  // Asked for once the flight's loaded, so it doesn't hold that up
  useEffect(() => {
    if (!loaded) return
    fetch('/api/steam')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.price?.final && setPrice(d.price.final))
      .catch(() => {})
  }, [loaded])

  const goTo = (k) => {
    const el = chapters.current[k]
    if (!el) return
    const top = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    scroller.scrollTo({ top: top + el.offsetHeight * 0.32, behavior: reduce ? 'auto' : 'smooth' })
  }

  const fly = () => {
    const begin = document.getElementById('boot-begin')
    scroller.scrollTo({ top: 0, behavior: 'auto' })
    if (begin && !begin.hidden) begin.click()
  }

  const ref = (k) => (el) => (chapters.current[k] = el)

  return (
    <section ref={section} className="work" aria-label="Selected work">
      <div className="work-stage" aria-hidden="true">
        {want3d && (
          <Suspense fallback={null}>
            <Stage />
          </Suspense>
        )}
      </div>

      <div className="work-chapters">
        <header ref={ref(0)} className={`work-ch work-ch--line${active === 0 ? ' is-active' : ''}`}>
          <div className="work-copy">
            <p className="work-eyebrow">The quick version</p>
            <h2 className="work-heading">
              <span className="work-nowrap">Everything I’ve built,</span>
              <br />
              best first.
            </h2>
            <ol className="work-index">
              {PROJECTS.map((p, i) => (
                <li key={p.id}>
                  <button type="button" onClick={() => goTo(i + 1)}>
                    <span className="work-num">{pad(i + 1)}</span>
                    <span className="work-index-name">{p.title}</span>
                    <span className="work-index-kind">{p.kind}</span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </header>

        {PROJECTS.map((p, i) => (
          <article
            key={p.id}
            ref={ref(i + 1)}
            className={`work-ch work-ch--project${active === i + 1 ? ' is-active' : ''}`}
            data-project={p.id}
            aria-labelledby={`work-${p.id}`}
          >
            <div className="work-copy">
              <p className="work-eyebrow">
                <span className="work-num">{pad(i + 1)}</span>
                <span>{p.kind}</span>
                {p.status && <span className="work-status">{p.status}</span>}
              </p>
              <h3 id={`work-${p.id}`} className="work-title">
                {p.title}
              </h3>
              <p className="work-line">{p.line}</p>
              <dl className="work-stats">
                {p.stats.map((s) => (
                  <div key={s.label}>
                    <dt>{s.live === 'price' && price ? price : s.value}</dt>
                    <dd>{s.label}</dd>
                  </div>
                ))}
              </dl>
              {(p.links.length > 0 || p.note) && (
                <p className="work-links">
                  {p.links.map((l) => (
                    <a key={l.href} href={l.href} target="_blank" rel="noreferrer">
                      {l.label}
                      <span aria-hidden="true"> ↗</span>
                    </a>
                  ))}
                  {p.note && <span className="work-note">{p.note}</span>}
                </p>
              )}
            </div>
          </article>
        ))}

        <footer ref={ref(PROJECTS.length + 1)} className={`work-ch work-ch--end${active === PROJECTS.length + 1 ? ' is-active' : ''}`}>
          <div className="work-copy">
            <p className="work-eyebrow">That’s the short version</p>
            <h2 className="work-heading">I’d love to connect.</h2>
            <p className="work-contact">
              <a className="work-email" href={`mailto:${EMAIL}`}>
                {EMAIL}
              </a>
            </p>
            <p className="work-links">
              {LINKS.map((l) => (
                <a key={l.href} href={l.href} target="_blank" rel="noreferrer">
                  {l.label}
                  <span aria-hidden="true"> ↗</span>
                </a>
              ))}
            </p>
            <button type="button" className="work-fly" onClick={fly}>
              Take the full flight
              <span aria-hidden="true"> ↑</span>
            </button>
          </div>
        </footer>
      </div>
    </section>
  )
}

