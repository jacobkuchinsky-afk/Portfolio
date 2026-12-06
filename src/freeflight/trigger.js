import { useFlight } from '../state/useFlight.js'

// The free-flight easter egg's secret handshake: Ctrl + Option + Shift + Y
// (Ctrl + Alt + Shift + Y on Windows and Linux). Fn too, if you like:
// browsers never see the Fn key on a Mac, so it makes no difference.
//
// This and the terrain (which is the cutscene's backdrop too) are all that
// ship in the main bundle. Everything else (the flight model, the cockpit
// displays) is downloaded the first time the keys are pressed, so nobody
// else pays for it.

// Not while the flight's still loading, or while the ending is putting the
// opening screen's pieces back in their places
const BLOCKED = new Set(['loading', 'flight', 'fallout'])

let busy = false

export function listenForFreeFlight() {
  window.addEventListener(
    'keydown',
    (e) => {
      // By key position: Option turns Y into ¥ on a Mac
      if (e.code !== 'KeyY' || !e.ctrlKey || !e.altKey || !e.shiftKey || e.metaKey) return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (e.repeat || busy || BLOCKED.has(useFlight.getState().phase)) return
      busy = true
      import('./enter.js')
        .then(({ toggleFreeFlight }) => toggleFreeFlight())
        .catch((error) => console.error(error))
        .finally(() => (busy = false))
    },
    { capture: true },
  )
}
