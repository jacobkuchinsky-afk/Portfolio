// Two lines scratched into the opening's paint, like the GO LEFT groove in
// scene 4: by the boarding pass, a loopy arrow into it and "click the pass
// for the full animated experience"; at the bottom of the screen, the way
// down to the condensed portfolio. They show once the pass has landed.

const NS = 'http://www.w3.org/2000/svg'

function arrow(d, cls) {
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('class', cls)
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('viewBox', '0 0 120 90')
  const path = document.createElementNS(NS, 'path')
  path.setAttribute('d', d)
  path.setAttribute('pathLength', '1')
  svg.append(path)
  return svg
}

export function scratchHints(boot) {
  const ticket = boot.querySelector('.ticket-wrap')
  if (!ticket) return

  const pass = document.createElement('div')
  pass.className = 'scratch scratch--pass'
  pass.innerHTML = '<span>click the pass for the</span><span>full animated experience</span>'
  // From the words, a loop, then down and right into the pass
  pass.append(arrow('M8 14 C 40 4, 70 10, 66 34 C 63 52, 40 50, 44 36 C 49 20, 82 24, 96 52 L 104 78 M 92 70 L 104 80 L 110 66', 'scratch-arrow'))

  const down = document.createElement('div')
  down.className = 'scratch scratch--down'
  down.innerHTML = '<span><span>condensed:</span> <span>a quick walk through my work</span></span>'
  down.append(arrow('M60 6 C 52 30, 70 44, 60 76 M 48 64 L 60 80 L 72 64', 'scratch-arrow scratch-arrow--down'))

  boot.append(pass, down)

  // Above the pass's top-left corner, in the scroller's own coordinates so it
  // scrolls away with the opening
  const place = () => {
    const r = ticket.getBoundingClientRect()
    if (!r.width) return
    const top = r.top + boot.scrollTop
    // Phones: no room round the pass, so both go small, tucked against it:
    // one just above its top-right corner, one just under it on the right
    const narrow = innerWidth < 700
    boot.classList.toggle('scratch-narrow', narrow)
    if (narrow) {
      pass.style.left = 'auto'
      pass.style.right = `${Math.max(10, innerWidth - r.right + 6)}px`
      pass.style.top = `${top - pass.offsetHeight - 2}px`
      // clear of the taped photo, which hangs off the pass's bottom-left
      const photo = document.querySelector('.taped')?.getBoundingClientRect()
      const left = photo?.width ? photo.right + 10 : r.left + 8
      down.style.right = 'auto'
      down.style.left = `${left}px`
      down.style.maxWidth = `${Math.max(120, r.right - 6 - left)}px`
      down.style.top = `${top + r.height + 6}px`
    } else {
      pass.style.right = down.style.right = 'auto'
      down.style.left = down.style.top = ''
      pass.style.left = `${Math.max(12, r.left - r.width * 0.02)}px`
      pass.style.top = `${Math.max(8, top - pass.offsetHeight - 6)}px`
    }
  }
  const show = () => {
    place()
    pass.classList.add('is-on')
    down.classList.add('is-on')
  }
  const watch = new MutationObserver(() => {
    if (ticket.classList.contains('is-dropped')) setTimeout(show, 700)
    else {
      pass.classList.remove('is-on')
      down.classList.remove('is-on')
    }
  })
  watch.observe(ticket, { attributes: true, attributeFilter: ['class'] })
  if (ticket.classList.contains('is-dropped')) show()
  addEventListener('resize', place)
}
