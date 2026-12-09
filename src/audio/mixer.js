// The one audio graph every scene plays through: the recordings in
// public/audio/ (cut by scripts/audio/build.py), one master volume and mute.
// Browsers only allow sound after a click or key press: init() can be called
// any time, and a context that starts suspended resumes on the next one.

import layout from './loops.json'

const LEVEL = 0.7 // master volume

let ctx = null
let master = null
let muted = false
const files = {} // name → Promise<ArrayBuffer | null>
const buffers = {}
const loops = [] // every loop voice, so one asked for early starts when its file arrives

const resumeOnGesture = () => {
  const resume = () => ctx?.resume()
  for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, resume, { once: true, capture: true })
}

// Starts downloading the files now; they're decoded once there's a context
export function fetchSounds(names) {
  for (const name of names) {
    files[name] ??= fetch(`/audio/${name}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null)
    if (ctx) decode(name)
  }
}

function decode(name) {
  if (buffers[name] || !files[name] || files[name].decoding) return
  files[name].decoding = files[name]
    .then((data) => data && ctx.decodeAudioData(data))
    .then((buffer) => {
      if (!buffer) return
      buffers[name] = buffer
      for (const voice of loops) if (voice.name === name && !voice.source) startLoop(voice)
    })
    .catch(() => {})
}

export function init() {
  if (ctx) {
    ctx.resume()
    return true
  }
  const AudioContext = window.AudioContext || window.webkitAudioContext
  if (!AudioContext) return false
  ctx = new AudioContext()
  if (ctx.state !== 'running') resumeOnGesture()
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
  master.gain.setTargetAtTime(muted ? 0 : LEVEL, ctx.currentTime, 0.4)
  for (const name of Object.keys(files)) decode(name)
  return true
}

export const now = () => ctx?.currentTime ?? 0

export function setMuted(on) {
  muted = on
  if (ctx) master.gain.setTargetAtTime(muted ? 0 : LEVEL, ctx.currentTime, 0.15)
}

// A looping recording through its own gain (and pan), silent until set().
// offset: where in the loop it starts, 0 → 1, so copies of one don't phase
export function loop(name, { pan = 0, offset = 0 } = {}) {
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
  const voice = { name, gain, out, offset, source: null, rate: 1 }
  loops.push(voice)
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

// Eases a loop toward a level and playback rate
export function set(voice, level, rate, smoothing = 0.08) {
  const t = ctx.currentTime
  voice.gain.gain.setTargetAtTime(level, t, smoothing)
  voice.rate = rate
  voice.source?.playbackRate.setTargetAtTime(rate, t, smoothing)
}

// Fades a loop out and lets it go
export function release(voice, fade = 0.15) {
  voice.gain.gain.setTargetAtTime(0, ctx.currentTime, fade)
  loops.splice(loops.indexOf(voice), 1)
  setTimeout(() => {
    voice.source?.stop()
    voice.out.disconnect()
  }, fade * 6000)
}

// A one-shot recording, a touch different in pitch each time so repeats don't sound canned
export function play(name, level, rate = 1) {
  if (!ctx || !buffers[name] || level <= 0) return
  const source = ctx.createBufferSource()
  source.buffer = buffers[name]
  source.playbackRate.value = rate * (0.97 + Math.random() * 0.06)
  const gain = ctx.createGain()
  gain.gain.value = level
  source.connect(gain).connect(master)
  source.start()
}
