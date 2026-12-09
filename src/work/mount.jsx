import { createRoot } from 'react-dom/client'
import { Work } from './Work.jsx'
import { scratchHints } from './hints.js'
import './work.css'

// Puts the condensed portfolio under the opening: #boot (the opening's own
// full-screen layer, index.html) becomes a scroller, and the section sits
// just below its first screen. The ?scene= shortcuts skip the opening, so
// they skip this too.
export function mountWork() {
  const boot = document.getElementById('boot')
  if (!boot || new URLSearchParams(location.search).has('scene')) return
  boot.classList.add('has-work')
  const host = document.createElement('div')
  host.className = 'work-root'
  boot.append(host)
  createRoot(host).render(<Work scroller={boot} />)
  scratchHints(boot)

  // Boarding (or the flight coming back round to the opening) always finds
  // the page at its top
  let gone = boot.classList.contains('is-gone')
  new MutationObserver(() => {
    const now = boot.classList.contains('is-gone')
    if (now === gone) return
    gone = now
    if (gone) setTimeout(() => (boot.scrollTop = 0), 750)
    else boot.scrollTop = 0
  }).observe(boot, { attributes: true, attributeFilter: ['class'] })
}
