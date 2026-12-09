import { loadLog } from './boot/loadLog.js'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles.css'
import { listenForFreeFlight } from './freeflight/trigger.js'
import { mountWork } from './work/mount.jsx'

// Everything above has been downloaded, parsed and run by this point
loadLog.mark('bundle running')

// The free-flight easter egg's keys (the rest of it only downloads when they're pressed)
listenForFreeFlight()

// The condensed portfolio, scrolled to from under the opening (src/work/)
mountWork()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
