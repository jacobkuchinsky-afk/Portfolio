// The flight's sound: real recordings (CC0, from Freesound; see CREDITS.md),
// cut by scripts/audio/build.py into public/audio/. Loops are played with
// their rate and level following the sim; one-shots are fired by the story.
// Browsers only allow audio after a click, which is why init() is called
// from the "Begin pre-flight" button. The files are fetched before that,
// once the page has loaded, so they're ready when the engines start.

import { IDLE_N1 } from '../flight/sim.js'
import layout from './loops.json'

const NAMES = [
  ...Object.keys(layout.loops),
  'click', 'tick', 'press', 'boost', 'pew', 'hit', 'zip', 'touchdown', 'cough',
]
const LEVEL = 0.7 // master volume

let ctx = null
let master = null
const buffers = {}
let files = null // name → Promise<ArrayBuffer>
const engines = {}
let rocket = null // the boost into space
let wind = null // the fall: air rushing back
let grind = null // the skid: metal on runway

const clamp01 = (v) => Math.min(1, Math.max(0, v))

function fetchFiles() {
  files ??= Object.fromEntries(
    NAMES.map((name) => [name, fetch(`/audio/${name}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null)]),
  )
  return files
}

if (typeof window !== 'undefined') {
  const later = () => (window.requestIdleCallback ?? setTimeout)(fetchFiles)
  if (document.readyState === 'complete') later()
  else window.addEventListener('load', later, { once: true })
}

function decodeAll() {
  for (const [name, file] of Object.entries(fetchFiles())) {
    file
      .then((data) => data && ctx.decodeAudioData(data))
      .then((buffer) => {
        if (!buffer) return
        buffers[name] = buffer
        // A loop asked for before its file arrived starts now
        for (const voice of [...Object.values(engines).flatMap((e) => [e.idle, e.roar]), rocket, wind, grind])
          if (voice?.name === name && !voice.source) startLoop(voice)
      })
      .catch(() => {})
  }
}

// A looping recording through its own gain (and pan), silent until turned up
function loop(name, { pan = 0, offset = 0 } = {}) {
  const gain = ctx.createGain()
  gain.gain.value = 0
  let out = gain
  if (pan) {
    const panner = ctx.createStereoPanner()
    panner.pan.value = pan
    gain.connect(panner)
    out = panner
  }
  out.connect(master)
  const voice = { name, gain, offset, source: null, rate: 1 }
  if (buffers[name]) startLoop(voice)
  return voice
}

function startLoop(voice) {
  const source = ctx.createBufferSource()
  source.buffer = buffers[voice.name]
  source.loop = true
  // The files carry a bit of their own tail and head around the loop: see build.py
  source.loopStart = layout.pad
  source.loopEnd = layout.pad + layout.loops[voice.name]
  source.playbackRate.value = voice.rate
  source.connect(voice.gain)
  source.start(0, layout.pad + voice.offset * layout.loops[voice.name])
  voice.source = source
}

function set(voice, level, rate, t, smoothing = 0.08) {
  voice.gain.gain.setTargetAtTime(level, t, smoothing)
  voice.rate = rate
  voice.source?.playbackRate.setTargetAtTime(rate, t, smoothing)
}

// A one-shot recording, a touch different in pitch each time so repeats don't sound canned
function play(name, level, rate = 1) {
  if (!ctx || !buffers[name]) return
  const source = ctx.createBufferSource()
  source.buffer = buffers[name]
  source.playbackRate.value = rate * (0.97 + Math.random() * 0.06)
  const gain = ctx.createGain()
  gain.gain.value = level
  source.connect(gain).connect(master)
  source.start()
}

export const engineAudio = {
  init() {
    if (ctx) {
      ctx.resume()
      return
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext
    if (!AudioContext) return
    ctx = new AudioContext()
    // Takes the edge off anything bright, then evens out the peaks
    const soften = ctx.createBiquadFilter()
    soften.type = 'highshelf'
    soften.frequency.value = 4000
    soften.gain.value = -4
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -18
    compressor.ratio.value = 4
    master = ctx.createGain()
    master.gain.value = 0
    master.connect(soften).connect(compressor).connect(ctx.destination)
    master.gain.setTargetAtTime(LEVEL, ctx.currentTime, 0.4)
    // Three engines, each starting its loops at a different point so they don't phase
    for (const [id, pan, offset] of [['L', -0.35, 0], ['C', 0, 0.37], ['R', 0.35, 0.71]])
      engines[id] = { idle: loop('engine-idle', { pan, offset }), roar: loop('engine-roar', { pan, offset: 1 - offset }) }
    rocket = loop('rocket')
    wind = loop('wind')
    grind = loop('grind')
    decodeAll()
  },

  update(sim) {
    if (!ctx) return
    const t = ctx.currentTime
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
      set(engine.idle, on * 0.55 * spool * (1 - 0.6 * power) * level, (0.55 + 0.45 * spool + 0.2 * power) * pitch, t)
      set(engine.roar, on * 0.6 * power ** 1.3 * level, (0.88 + 0.17 * power) * pitch, t, 0.12)
    }
    set(rocket, 0.7 * sim.boost * (1 - sim.silence), pitch, t, 0.15)

    // Diving back into the air, the wind comes up; it cuts with the cut to the runway
    set(wind, 0.75 * sim.rush, 0.8 + 0.35 * sim.rush, t, sim.rush > 0 ? 0.12 : 0.02)
    // Grinding down the runway on its engines, dying away as it slows
    set(grind, 0.8 * sim.scrape, 0.75 + 0.3 * sim.scrape, t, 0.05)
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

  setMuted(muted) {
    if (!ctx) return
    master.gain.setTargetAtTime(muted ? 0 : LEVEL, ctx.currentTime, 0.15)
  },
}
