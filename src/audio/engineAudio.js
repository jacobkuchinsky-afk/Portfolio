// The flight's sound: real recordings (CC0, from Freesound; see CREDITS.md),
// cut by scripts/audio/build.py into public/audio/ and played through the
// shared mixer. Loops follow the sim; one-shots are fired by the story.
// Browsers only allow audio after a click, which is why init() is called
// from the "Begin pre-flight" button. The files are fetched before that,
// once scene 1 is ready (src/boot/Warmup.jsx): on a first visit they'd
// otherwise take bandwidth from the files the boarding pass waits on.

import { IDLE_N1 } from '../flight/sim.js'
import { fetchSounds, init, loop, play, set, setMuted } from './mixer.js'

const NAMES = [
  'engine-idle', 'engine-roar', 'rocket', 'wind', 'grind',
  'click', 'tick', 'press', 'boost', 'pew', 'hit', 'zip', 'touchdown', 'cough',
]

const engines = {}
let rocket = null // the boost into space
let wind = null // the fall: air rushing back
let grind = null // the skid: metal on runway

const clamp01 = (v) => Math.min(1, Math.max(0, v))

export const engineAudio = {
  prefetch() {
    fetchSounds(NAMES)
  },

  init() {
    fetchSounds(NAMES)
    if (!init() || rocket) return
    // Three engines, each starting its loops at a different point so they don't phase
    for (const [id, pan, offset] of [['L', -0.35, 0], ['C', 0, 0.37], ['R', 0.35, 0.71]])
      engines[id] = { idle: loop('engine-idle', { pan, offset }), roar: loop('engine-roar', { pan, offset: 1 - offset }) }
    rocket = loop('rocket')
    wind = loop('wind')
    grind = loop('grind')
  },

  update(sim) {
    if (!rocket) return
    // Slow motion drags everything down to a low drone, like a tape slowing.
    // Pushing the throttle winds it back up while time is still frozen
    const live = Math.max(sim.timeScale, sim.lever)
    const pitch = 0.45 + 0.55 * live
    // ...and in space it dies away to nothing
    const level = (0.6 + 0.4 * live) * (1 - sim.silence)
    for (const [id, engine] of Object.entries(engines)) {
      const { started } = sim.engines[id]
      const n1 = Math.max(sim.engines[id].n1, sim.lever)
      const spool = clamp01(n1 / IDLE_N1) // 0 → 1 as it lights and comes up to idle
      const power = clamp01((n1 - IDLE_N1) / (1 - IDLE_N1)) // 0 at idle, 1 at full thrust
      const on = started ? 1 : 0
      set(engine.idle, on * 0.55 * spool * (1 - 0.6 * power) * level, (0.55 + 0.45 * spool + 0.2 * power) * pitch)
      set(engine.roar, on * 0.6 * power ** 1.3 * level, (0.88 + 0.17 * power) * pitch, 0.12)
    }
    set(rocket, 0.7 * sim.boost * (1 - sim.silence), pitch, 0.15)

    // Diving back into the air, the wind comes up; it cuts with the cut to the runway
    set(wind, 0.75 * sim.rush, 0.8 + 0.35 * sim.rush, sim.rush > 0 ? 0.12 : 0.02)
    // Grinding down the runway on its engines, dying away as it slows
    set(grind, 0.8 * sim.scrape, 0.75 + 0.3 * sim.scrape, 0.05)
  },

  // The toggle switch going over
  click() {
    play('click', 0.5)
  },

  // The lever clicking through a notch: small and dry
  tick() {
    play('tick', 0.35)
  },

  // The big red button going down: a heavy, damped thunk
  press() {
    play('press', 0.9)
  },

  // The throttle hits 100%: the boost lights with a deep whump
  boost() {
    play('boost', 1)
  },

  // The enemy fires
  pew() {
    play('pew', 0.55)
  },

  // It hits: the engine goes up
  hit() {
    play('hit', 1.1)
  },

  // It drops: a quick whoosh
  zip() {
    play('zip', 0.7)
  },

  // Belly first onto the runway
  touchdown() {
    play('touchdown', 1.1)
  },

  // A dying engine's cough
  cough(strength = 1) {
    play('cough', 0.8 * strength, 0.85 + 0.15 * strength)
  },

  setMuted,
}
