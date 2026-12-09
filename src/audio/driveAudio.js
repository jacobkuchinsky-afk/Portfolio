// Scene 4's sound, Babo's skatepark: recordings (CC0, from Freesound; see
// CREDITS.md) cut by scripts/audio/build.py, through the shared mixer. His
// motor and wheels follow him; the rest is fired by the drive engine
// (src/scene4/drive/engine.js). Fetched when scene 4 starts, with its photos.

import { fetchSounds, init, loop, play, release, set, now } from './mixer.js'

const NAMES = ['babo-motor', 'babo-roll', 'wind', 'babo-rise', 'babo-pop', 'babo-land', 'babo-cone', 'babo-slam', 'babo-smash']

let voices = null
const last = {} // when each kind of one-shot last played, so a pile-up of them plays once

const clamp01 = (v) => Math.min(1, Math.max(0, v))

// Plays unless the same sound played less than `gap` seconds ago
function once(name, gap, level, rate) {
  const t = now()
  if (t - (last[name] ?? -1) < gap) return
  last[name] = t
  play(name, level, rate)
}

export const driveAudio = {
  prefetch() {
    fetchSounds(NAMES)
  },

  // The course is up: his motor and wheels, and the air for the flight off the cliff
  start() {
    fetchSounds(NAMES)
    if (voices || !init()) return
    voices = { motor: loop('babo-motor'), roll: loop('babo-roll', { offset: 0.4 }), air: loop('wind', { offset: 0.5 }) }
  },

  // Every frame he's in: speed in m/s, throttle -1 → 1, wheels down 0 → 2,
  // flying (off the cliff's edge) and how fast he's falling then, m/s
  update({ speed, throttle, grounded, flying, fall }) {
    if (!voices) return
    const pace = clamp01(speed / 10)
    // An electric hum that winds up with his speed, louder while it's driving him
    set(voices.motor, flying ? 0.1 : 0.06 + 0.3 * Math.abs(throttle) + 0.2 * pace, 0.7 + 0.9 * pace, 0.06)
    set(voices.roll, grounded ? 0.7 * clamp01(speed / 5) : 0, 0.8 + 0.5 * pace, grounded ? 0.05 : 0.02)
    set(voices.air, flying ? 0.6 * clamp01(fall / 9) : 0, 0.75 + 0.4 * clamp01(fall / 9), 0.15)
  },

  // The ground rising up from below the screen
  rise() {
    play('babo-rise', 0.8)
  },

  // A piece growing up out of the ground
  pop() {
    once('babo-pop', 0.06, 0.45, 0.9 + Math.random() * 0.25)
  },

  // On his wheels: dropped in, or back down off a jump. strength 0 → 1
  land(strength = 1) {
    once('babo-land', 0.1, 0.25 + 0.75 * clamp01(strength), 1.05 - 0.15 * clamp01(strength))
  },

  // A cone knocked flying
  cone(strength = 1) {
    once('babo-cone', 0.05, 0.4 + 0.6 * clamp01(strength))
  },

  // The seesaw's plank slamming down
  slam(power = 1) {
    once('babo-slam', 0.15, 0.4 + 0.25 * Math.min(power, 2.4))
  },

  // Through the ground at the foot of the cliff
  smash() {
    play('babo-smash', 1.2)
  },

  stop() {
    if (!voices) return
    for (const voice of Object.values(voices)) release(voice, 0.2)
    voices = null
  },
}
