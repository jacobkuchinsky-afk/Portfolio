// The free-flight ground: one height function, written twice, once in JS for
// the physics (wheels, crashes, the radio altimeter) and once in GLSL for the
// terrain mesh, from the same table, so what you see is what you hit.
//
// A sum of rotated sine × cosine waves, no textures and no lookups: hills
// everywhere, mountains where the waves pile up, and the airfield and the
// meadow round it pressed flat.

// [wavelength m, amplitude, angle rad, phase x, phase z]
const WAVES = [
  [9000, 1.0, 0.3, 1.7, 4.1],
  [5100, 0.55, 1.4, 0.2, 2.9],
  [2900, 0.32, 2.3, 3.3, 0.7],
  [1650, 0.18, 0.9, 5.1, 1.9],
  [950, 0.1, 2.8, 2.2, 5.6],
  [540, 0.055, 1.9, 4.4, 3.2],
  [310, 0.03, 0.5, 0.9, 2.4],
]

// Rolling ground everywhere, and mountains where the sum climbs past MOUNTAIN_FROM
const ROLLING = 30
const ROLLING_OFFSET = 1.2
const MOUNTAIN = 1600
const MOUNTAIN_FROM = -0.05
const MOUNTAIN_POWER = 1.8

// A valley along the runway's line, both ways, so the climb out and the
// approach are over low ground with the mountains either side: no mountains
// within VALLEY_IN of the centre line, all of them past VALLEY_OUT, along
// VALLEY_FROM → VALLEY_TO
const VALLEY_IN = 1500
const VALLEY_OUT = 5000
const VALLEY_FROM = -14000
const VALLEY_TO = 18000
const VALLEY_END = 4000 // metres for the valley to close at each end

// The airfield, runway, terminal and trees: flat (y = 0, like the old ground)
// inside this box, rising into the hills over FLAT_FADE metres outside it
const FLAT = { x0: -1000, x1: 3400, z0: -700, z1: 300 }
const FLAT_FADE = 2600

// Seen from the airfield, no ridge rises much more than SKYLINE above the
// horizon (a soft cap that grows with distance): the cutscene's runway shot
// keeps its sky and the low sun (about 11.5° up) clears the peaks. Low
// hills nearby, the big snowy ranges farther out
const SKYLINE = Math.tan((7 * Math.PI) / 180)
const SKYLINE_FROM = [1200, -200]

const TAU = Math.PI * 2
const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

const waves = WAVES.map(([length, amp, angle, px, pz]) => ({ k: TAU / length, amp, c: Math.cos(angle), s: Math.sin(angle), px, pz }))

export function terrainHeight(x, z) {
  let raw = 0
  for (const w of waves) {
    const u = x * w.c - z * w.s
    const v = x * w.s + z * w.c
    raw += w.amp * Math.sin(u * w.k + w.px) * Math.cos(v * w.k + w.pz)
  }
  const along = smoothstep(VALLEY_FROM - VALLEY_END, VALLEY_FROM, x) * (1 - smoothstep(VALLEY_TO, VALLEY_TO + VALLEY_END, x))
  const valley = 1 - along * (1 - smoothstep(VALLEY_IN, VALLEY_OUT, Math.abs(z)))
  const h = ROLLING * (raw + ROLLING_OFFSET) + MOUNTAIN * Math.pow(Math.max(raw - MOUNTAIN_FROM, 0), MOUNTAIN_POWER) * valley
  const cap = 1 + SKYLINE * Math.hypot(x - SKYLINE_FROM[0], z - SKYLINE_FROM[1])
  const capped = h / Math.pow(1 + Math.pow(Math.max(h, 0) / cap, 4), 0.25)
  const dx = Math.max(FLAT.x0 - x, 0, x - FLAT.x1)
  const dz = Math.max(FLAT.z0 - z, 0, z - FLAT.z1)
  return capped * smoothstep(0, FLAT_FADE, Math.hypot(dx, dz))
}

// The higher it is, the farther there is to see: the camera's range, the
// terrain and the haze all grow with height, so it reaches the horizon even from space
export const viewScale = (alt) => 1 + Math.max(0, alt) / 6000

const f = (n) => (Number.isInteger(n) ? `${n}.0` : `${n}`)

// The same function in GLSL
export const TERRAIN_GLSL = /* glsl */ `
  float terrainHeight(vec2 p) {
    float raw = 0.0;
    ${waves
      .map(
        (w) => `{
      float u = p.x * ${f(w.c)} - p.y * ${f(w.s)};
      float v = p.x * ${f(w.s)} + p.y * ${f(w.c)};
      raw += ${f(w.amp)} * sin(u * ${f(w.k)} + ${f(w.px)}) * cos(v * ${f(w.k)} + ${f(w.pz)});
    }`,
      )
      .join('\n    ')}
    float along = smoothstep(${f(VALLEY_FROM - VALLEY_END)}, ${f(VALLEY_FROM)}, p.x) * (1.0 - smoothstep(${f(VALLEY_TO)}, ${f(VALLEY_TO + VALLEY_END)}, p.x));
    float valley = 1.0 - along * (1.0 - smoothstep(${f(VALLEY_IN)}, ${f(VALLEY_OUT)}, abs(p.y)));
    float h = ${f(ROLLING)} * (raw + ${f(ROLLING_OFFSET)}) + ${f(MOUNTAIN)} * pow(max(raw - ${f(MOUNTAIN_FROM)}, 0.0), ${f(MOUNTAIN_POWER)}) * valley;
    float cap = 1.0 + ${f(SKYLINE)} * length(p - vec2(${f(SKYLINE_FROM[0])}, ${f(SKYLINE_FROM[1])}));
    h /= pow(1.0 + pow(max(h, 0.0) / cap, 4.0), 0.25);
    float dx = max(max(${f(FLAT.x0)} - p.x, 0.0), p.x - ${f(FLAT.x1)});
    float dz = max(max(${f(FLAT.z0)} - p.y, 0.0), p.y - ${f(FLAT.z1)});
    return h * smoothstep(0.0, ${f(FLAT_FADE)}, length(vec2(dx, dz)));
  }
`
