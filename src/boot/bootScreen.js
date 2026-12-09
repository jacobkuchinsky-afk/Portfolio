// Drives the boarding pass in index.html, which doubles as the loading screen.
// It's plain HTML so it paints before any JavaScript arrives; this module
// takes it over once the bundle runs.
//
// Before any of that, the opening (src/intro/, inlined in index.html) plays
// over it, and is told how loading is going: window.__intro, which is
// missing for ?scene=… shortcuts.

import { paintAway, prepare } from './wetPaint.js'

const $ = (id) => document.getElementById(id)
const intro = () => window.__intro

let shown = 0

export const bootScreen = {
  // fraction 0–1. Never moves backwards, so the bar can't jitter.
  progress(fraction, label) {
    shown = Math.max(shown, Math.min(1, fraction))
    const pct = Math.round(shown * 100)
    $('boot-bar').style.transform = `scaleX(${shown})`
    $('boot-progress').setAttribute('aria-valuenow', String(pct))
    $('boot-status').textContent = `${label} · ${pct}%`
    intro()?.progress(shown)
  },

  ready(onBegin, label) {
    $('boot-loader').hidden = true
    $('boot-progress').hidden = true
    $('boot-status').hidden = true
    $('boot-hint').hidden = false
    const button = $('boot-begin')
    if (label) button.textContent = label
    button.hidden = false
    button.onclick = onBegin
    intro()?.ready()
    // A picture of the opening for boarding, made while it's looked at
    prepare($('boot'))
  },

  // Back over the scene with a message and the spinner, while it skips ahead
  cover(label) {
    $('boot-begin').hidden = true
    $('boot-hint').hidden = true
    $('boot-loader').hidden = false
    $('boot-status').hidden = false
    $('boot-status').textContent = label
    $('boot').classList.remove('is-gone')
    $('boot').removeAttribute('aria-hidden')
  },

  // Back to the start, at the end of the flight (src/scene4/drive/finale.js)
  // or from free flight (src/freeflight/): the opening plays again from the
  // empty screen (src/intro/intro.js), exactly as on the first visit, ending
  // ready to board
  replay() {
    $('boot').classList.remove('is-gone')
    $('boot').removeAttribute('aria-hidden')
    intro()?.replay()
  },

  failed() {
    $('boot-loader').hidden = true
    $('boot-status').textContent = "Couldn't load the flight. Check your connection and refresh."
    intro()?.failed()
  },

  // Boarded: the stub tears off and the opening is wiped away like wet
  // paint, the flight drying into focus under it (wetPaint.js)
  hide() {
    const boot = $('boot')
    boot.setAttribute('aria-hidden', 'true')
    intro()?.hidden()
    // (Reduced motion: it just fades)
    paintAway(boot, boot.querySelector('.ticket-wrap'), (wiped) => wiped || boot.classList.add('is-gone'))
  },
}
