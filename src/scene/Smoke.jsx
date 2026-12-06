import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { sim, sinceFlameout, crashTime, hangPose, fallX, diveLine, COUGHS, HANG_TIME, FALL_TIME, TOUCHDOWN_AT } from '../flight/sim.js'
import { planePose } from './Plane.jsx'
import { SUN_DIR } from './sun.js'

// Scene 3's boost smoke: yellow, orange, grey and blue puffs pouring
// out of all three engines. One instanced draw. Each puff is written once,
// when it's emitted (where, when, how fast, what colour); the GPU works out
// where it's drifted to and how big it's grown from its age, so the CPU only
// touches new puffs. Puffs are solid, alpha-tested shapes with ragged edges
// and three flat values of shading like the painted hills, not soft sprites;
// far down the trail the brush-stroke pass paints them.
//
// So the trail reads as one plume, not a string of beads: young puffs are
// stretched along the trail and overlap a lot, they're shaded as a tube
// (across the trail only) rather than as balls, and their lumps come from
// noise in world space, so neighbouring puffs share one texture. They relax
// into round billows as they age.
//
// Scene 3's end uses the same puffs: fire and black smoke from the engine
// the enemy shot, and sparks and dust where the engines scrape down the
// runway. Fire and sparks light themselves, and every puff can change
// colour as it ages (fire cools from yellow to red). And the clouds it
// plunges through on the way down: the same puffs, much bigger and drawn
// out sideways into wisps, coloured like the painted sky's streaky clouds.

const MAX = 4096

// Exhaust nozzles in model space (nose +X): the wing engines and the tail engine
const NOZZLES = [
  new THREE.Vector3(3.2, 2.7, -8.25),
  new THREE.Vector3(-27.6, 9.9, 0),
  new THREE.Vector3(3.2, 2.7, 8.25),
]

// Yellow → orange → grey → blue: warm out of the engine, cooling along the bands
const PALETTE = ['#ffd84d', '#ff9a3c', '#a8a6a3', '#5f9cf0'].map((c) => new THREE.Color(c))
const BAND_RATE = 1.7 // colour bands per second along each trail
const SPACING = 0.9 // metres between puffs near the nozzle...
const MAX_PER_FRAME = 8 // ...until the plane's too fast to see them that close anyway
const STRETCH = 2.6 // how long a fresh puff is along the trail, in widths

// What a puff is (aFade.w): lit smoke, fire, a spark, or cloud
const SMOKE = 0
const FIRE = 1
const SPARK = 2
const CLOUD = 3
// The engine the enemy shot, model space: out of its exhaust and the hole in its side
const BURNING = [new THREE.Vector3(3.6, 2.7, 8.25), new THREE.Vector3(7.8, 3.1, 9.4)]
// Gear up, the engine nacelles are what it skids on
const SCRAPING = [new THREE.Vector3(7.5, 1.3, 8.25), new THREE.Vector3(7.5, 1.3, -8.25)]
// Orange to red, so they don't melt into the yellow paint (the shader adds the pale hot core)
const FLAME = [new THREE.Color('#ff9a2e'), new THREE.Color('#e0300c')] // when it's born, and as it dies
const SOOT = [new THREE.Color('#6e5d52'), new THREE.Color('#3b3637')]
const SPARKS = [new THREE.Color('#fff6d0'), new THREE.Color('#ff9a30')]
const DUST = [new THREE.Color('#b9ad9c'), new THREE.Color('#91897f')]
// When it drops, it leaves a puff of smoke in its shape hanging where it was,
// like Wile E. Coyote: puffs along the fuselage, fin, tailplane and wings
const PUFF = [new THREE.Color('#ece6dc'), new THREE.Color('#b8b0a6')]
const SHAPE = (() => {
  const points = []
  const line = (a, b, n) => {
    for (let i = 0; i <= n; i++) points.push(new THREE.Vector3().lerpVectors(a, b, i / n))
  }
  const v = (x, y, z) => new THREE.Vector3(x, y, z)
  line(v(-26, 6.5, 0), v(30, 5, 0), 18) // fuselage, nose to tail
  line(v(-21, 10, 0), v(-27, 17, 0), 3) // fin
  for (const side of [-1, 1]) {
    line(v(3, 4.5, side * 4), v(-13, 6.5, side * 25), 6) // wing
    line(v(-23, 8.5, side * 2), v(-28, 9.5, side * 9), 2) // tailplane
  }
  return points
})()
// Layers of cloud wisps on the way down, so the speed reads: they rush up
// past the camera. In each, a few right in the plane's path (it punches
// through), a few between it and the camera (wiping across the shot), a few
// in the camera's path, the rest scattered. They're there from the drop and
// gone by the cut to the runway
const CLOUD_LAYERS = [
  { y: 1250, spread: 420, wisps: 46 },
  { y: 660, spread: 320, wisps: 40 },
  { y: 400, spread: 300, wisps: 36 },
]
const CHASE_Z = 95 // about where the chase camera flies, toward the camera from the plane
const CLOUDS = [new THREE.Color('#f6e6dc'), new THREE.Color('#f6e6dc')]
const across = new THREE.Vector3()
const back = new THREE.Vector3()
const TRAIL_BACK = 260 // metres of trail laid behind it at the cut to the runway

const VERTEX = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  uniform float uTime;
  attribute vec4 aStart; // xyz where, w when
  attribute vec4 aVel; // xyz initial velocity, w lifetime
  attribute vec4 aShape; // seed, start size, end size, drag
  attribute vec4 aDir; // xyz which way the trail runs, w how stretched it starts
  attribute vec3 aColor;
  attribute vec4 aFade; // rgb the colour it ages to, w what it is: smoke, fire or spark
  varying vec2 vUv;
  varying vec2 vAlong;
  varying float vRound;
  varying vec3 vWorld;
  varying vec3 vColor;
  varying vec3 vFade;
  varying float vKind;
  varying float vLife;
  varying float vSeed;
  varying float vSize;
  void main() {
    float age = uTime - aStart.w;
    vLife = age / aVel.w;
    if (age < 0.0 || vLife > 1.0) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // dead: off screen
      return;
    }
    float k = aShape.w;
    vec3 p = aStart.xyz + aVel.xyz * (1.0 - exp(-k * age)) / k;
    // Sparks fall, and skitter along the runway once they're down
    bool spark = aFade.w > 1.5 && aFade.w < 2.5;
    if (spark) p.y = max(p.y - 9.0 * age * age, 0.06);
    // Billows out fast, then slowly
    float size = mix(aShape.y, aShape.z, 1.0 - exp(-age * 3.5 / aVel.w));
    // Long along the trail on screen while it's fresh, relaxing to round as it billows
    vec2 along = (viewMatrix * vec4(aDir.xyz, 0.0)).xy;
    float onScreen = length(along); // short when the trail points at the camera
    along = onScreen > 0.05 ? along / onScreen : vec2(1.0, 0.0);
    // (Sparks stay streaks, clouds stay wisps)
    float relax = aFade.w > 1.5 ? 0.0 : smoothstep(0.0, 0.55, vLife);
    float stretch = 1.0 + (aDir.w - 1.0) * smoothstep(0.05, 0.5, onScreen) * (1.0 - relax);
    vec2 across = vec2(-along.y, along.x);
    vec2 offset = (along * position.x * stretch + across * position.y) * size;
    vec4 mvPosition = viewMatrix * vec4(p, 1.0);
    mvPosition.xy += offset;
    gl_Position = projectionMatrix * mvPosition;
    vUv = position.xy * 2.0;
    vAlong = along;
    vRound = 1.0 / stretch;
    vWorld = p + (vec4(offset, 0.0, 0.0) * viewMatrix).xyz; // back to world: the view rotation's inverse
    vColor = aColor;
    vFade = aFade.rgb;
    vKind = aFade.w;
    vSeed = aShape.x;
    vSize = size;
    #include <fog_vertex>
  }
`

const FRAGMENT = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform vec3 uSunView;
  uniform vec3 uShade;
  uniform vec3 uCloudShade;
  uniform vec3 uCloudRim;
  varying vec2 vUv;
  varying vec2 vAlong;
  varying float vRound;
  varying vec3 vWorld;
  varying vec3 vColor;
  varying vec3 vFade;
  varying float vKind;
  varying float vLife;
  varying float vSeed;
  varying float vSize;

  float hash2(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + 1.0), f.x), f.y);
  }
  float lumps(vec2 p) {
    return 0.55 * noise2(p) + 0.3 * noise2(p * 2.1 + 7.0) + 0.15 * noise2(p * 4.3 + 3.0);
  }
  float hash3(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise3(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + 1.0), f.x), f.y),
      f.z);
  }

  void main() {
    float r = length(vUv);
    vec3 base = mix(vColor, vFade, smoothstep(0.0, 0.85, vLife));
    if (vKind > 1.5 && vKind < 2.5) {
      // A spark: a hard little streak, lit by its own heat
      if (r > 1.0) discard;
      gl_FragColor = vec4(base * 1.6, 1.0);
      #include <colorspace_fragment>
      return;
    }
    float n = lumps(vUv * 1.7 + vSeed * 37.0);
    // Lumps shared by every puff, fixed in the world, so the plume has one
    // texture. Clouds are lumpy at their own (much bigger) scale
    bool cloud = vKind > 2.5;
    float f = cloud ? 2.5 / vSize : 0.28;
    float w = 0.65 * noise3(vWorld * f) + 0.35 * noise3(vWorld * f * 2.5 + 11.0);
    // A lumpy outline that erodes away as the puff dies, instead of fading.
    // Clouds hold their shape until the very end
    float erode = smoothstep(cloud ? 0.93 : 0.45, 1.0, vLife) * 1.05;
    if (1.0 - r + (n - 0.5) * 0.8 + (w - 0.5) * 0.55 - erode < 0.0) discard;

    vec3 col;
    if (vKind > 0.5 && !cloud) {
      // Fire lights itself: hottest in the middle, in flat bands, cooling as it dies
      float heat = 1.0 - r + (n - 0.5) * 0.6 + (w - 0.5) * 0.5 - vLife * 0.6;
      col = mix(base * 0.8, base, step(0.18, heat));
      col = mix(col, mix(base, vec3(1.0, 0.96, 0.75), 0.75) * 1.25, step(0.5, heat));
    } else {
      // Fresh, it's lit like a tube (round across the trail, flat along it);
      // aged, like a ball. Roughed up by the shared lumps, in three flat values
      vec2 across = vec2(-vAlong.y, vAlong.x);
      vec2 nxy = across * vUv.y + vAlong * vUv.x * vRound;
      vec3 N = vec3(nxy, sqrt(max(0.0, 1.0 - dot(nxy, nxy))));
      float l = dot(N, uSunView) * 0.5 + 0.5 + (w - 0.5) * 0.95 + (n - 0.5) * 0.2;
      // Kept light: the sun is often behind the plume, and dark shadows turn the colours muddy.
      // Clouds take the painted sky's lavender shade and sunset rim
      vec3 shadow = cloud ? mix(base, uCloudShade, 0.7) : mix(base * 0.66, uShade, 0.22);
      vec3 lit = cloud ? mix(base, uCloudRim, 0.55) : base * 1.18 + 0.06;
      col = mix(shadow, base, smoothstep(0.36, 0.42, l));
      col = mix(col, lit, smoothstep(0.7, 0.76, l));
    }
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

const rand = (a, b) => a + Math.random() * (b - a)
const blendColor = new THREE.Color()

export function Smoke() {
  const { mesh, attrs, material } = useMemo(() => {
    const geometry = new THREE.InstancedBufferGeometry()
    const quad = new THREE.PlaneGeometry(1, 1)
    geometry.index = quad.index
    geometry.setAttribute('position', quad.attributes.position)
    const attrs = {
      aStart: new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4).fill(-1e6), 4),
      aVel: new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4).fill(1), 4),
      aShape: new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4).fill(1), 4),
      aDir: new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4).fill(1), 4),
      aColor: new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3),
      aFade: new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4),
    }
    for (const [name, a] of Object.entries(attrs)) {
      a.setUsage(THREE.DynamicDrawUsage)
      geometry.setAttribute(name, a)
    }
    geometry.instanceCount = MAX
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uTime: { value: 0 },
          uSunView: { value: new THREE.Vector3() },
          uShade: { value: new THREE.Color('#4a4f63') },
          uCloudShade: { value: new THREE.Color('#a983a3') }, // the painted sky's
          uCloudRim: { value: new THREE.Color('#ffc890') },
        },
      ]),
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.frustumCulled = false // the puffs are placed in the shader
    return { mesh, attrs, material }
  }, [])
  useEffect(() => () => (mesh.geometry.dispose(), material.dispose()), [mesh, material])

  const emitter = useMemo(
    () => ({
      next: 0,
      dirtyFrom: Infinity,
      dirtyTo: -1,
      wrapped: false,
      clock: -1,
      boostAt: null,
      coughs: 0,
      prev: NOZZLES.map(() => new THREE.Vector3()),
      acc: [0, 0, 0],
      hitAt: null,
      dropped: false,
      cut: false,
      touchedDown: false,
      burnPrev: BURNING.map(() => new THREE.Vector3()),
      burnAcc: [0, 0, 0, 0], // flames and soot from each spot
      scrapeAcc: [0, 0, 0, 0], // sparks and dust from each nacelle
      vel: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      pose: new THREE.Matrix4(),
      shape: new THREE.Matrix4(),
      cur: new THREE.Vector3(),
      at: new THREE.Vector3(),
      nose: new THREE.Vector3(),
      planeVel: new THREE.Vector3(),
      trail: new THREE.Vector3(),
    }),
    [],
  )

  useFrame(({ camera }) => {
    const e = emitter
    // Replay: sim time went backwards, so every puff's birthday is in the future. Clear them
    if (sim.clock < e.clock || sim.boostAt !== e.boostAt) {
      attrs.aStart.array.fill(-1e6)
      attrs.aStart.clearUpdateRanges()
      attrs.aStart.needsUpdate = true
      e.boostAt = sim.boostAt
      e.coughs = 0
      e.acc.fill(0)
      e.clock = sim.clock
    }
    const dt = sim.clock - e.clock
    e.clock = sim.clock
    material.uniforms.uTime.value = sim.clock
    material.uniforms.uSunView.value.copy(SUN_DIR).transformDirection(camera.matrixWorldInverse)
    // (Free flight, the easter egg: no boost, but a wreck still burns and a scrape still throws sparks)
    if (sim.boostAt === null && !sim.free) return

    planePose(e.pose, sim.x, sim.y, sim.pitch, sim.roll, sim.yaw, sim.z)
    e.nose.set(1, 0, 0).transformDirection(e.pose)
    e.planeVel.set(sim.vx ?? sim.speed, sim.vy, sim.vz ?? 0)
    // The trail lies along the path the plane flew
    if (e.planeVel.lengthSq() > 1) e.trail.copy(e.planeVel).normalize()
    else e.trail.copy(e.nose)
    const firstFrame = dt <= 0 && e.acc.every((a) => a === 0)
    const flameoutAt = sim.flameoutAt === null ? Infinity : sinceFlameout()

    NOZZLES.forEach((nozzle, i) => {
      e.cur.copy(nozzle).applyMatrix4(e.pose)
      if (firstFrame || dt <= 0) {
        e.prev[i].copy(e.cur)
        if (dt <= 0) return
      }
      if (flameoutAt === Infinity && sim.boost > 0.01) {
        // Evenly along the path the nozzle took this frame, so the trail has no gaps
        const travelled = e.cur.distanceTo(e.prev[i])
        e.acc[i] += (travelled / SPACING + dt * 30) * sim.boost
        const n = Math.min(MAX_PER_FRAME, Math.floor(e.acc[i]))
        e.acc[i] -= Math.floor(e.acc[i])
        for (let k = 0; k < n; k++) {
          const f = (k + Math.random()) / n
          e.at.lerpVectors(e.prev[i], e.cur, f)
          emit(e.at, sim.clock - dt * (1 - f), i, {
            inherit: 0.12,
            jet: 14,
            spread: 3,
            life: rand(2.2, 3),
            size: [rand(2.6, 3.2), rand(11, 16)],
            drag: 1.4,
            jitter: 0.35,
            stretch: STRETCH,
          })
        }
      }
      e.prev[i].copy(e.cur)
    })

    // The last coughs: big puffs that carry on with the plane, then hang in zero g
    while (sim.flameoutAt !== null && e.coughs < COUGHS.length && flameoutAt >= COUGHS[e.coughs][0]) {
      const [, strength] = COUGHS[e.coughs++]
      NOZZLES.forEach((nozzle, i) => {
        e.cur.copy(nozzle).applyMatrix4(e.pose)
        for (let k = 0; k < Math.round(12 * strength); k++) {
          emit(e.cur, sim.clock, i, {
            inherit: 0.95,
            jet: 4,
            spread: 4 * strength,
            life: rand(16, 22),
            size: [rand(2, 3.2) * (0.6 + 0.4 * strength), rand(7, 11) * (0.6 + 0.4 * strength)],
            drag: 3.5, // same as the plane, so they come to rest around it
            jitter: 1.4,
            stretch: 1.4,
          })
        }
      })
      // Colour bands move on, so each cough is a different mix
      e.bandShift = (e.bandShift ?? 0) + 1.3
    }

    if (sim.hitAt !== e.hitAt) {
      e.hitAt = sim.hitAt
      e.dropped = false
      e.cut = false
      e.touchedDown = false
      e.burnAcc.fill(0)
      e.scrapeAcc.fill(0)
      BURNING.forEach((at, i) => e.burnPrev[i].copy(at).applyMatrix4(e.pose))
      // The hit: a burst of flame out of the side of the engine
      if (sim.hitAt !== null) {
        e.cur.copy(BURNING[1]).applyMatrix4(e.pose)
        for (let k = 0; k < 18; k++) emit(e.cur, sim.clock, 0, flame(10, rand(2.5, 3.5), rand(7, 10)))
      }
    }
    // It's dropped: the puff in its shape, where it was hanging
    if (sim.hitAt !== null && !e.dropped && crashTime() >= HANG_TIME) {
      e.dropped = true
      const { x, y, pitch, roll } = hangPose()
      planePose(e.shape, x, y, pitch, roll)
      for (const point of SHAPE) {
        e.cur.copy(point).applyMatrix4(e.shape)
        emit(e.cur, sim.hitAt + HANG_TIME, 0, {
          inherit: 0,
          jet: 0,
          spread: 0.7,
          life: rand(1.6, 2.3),
          size: [rand(4.2, 5.2), rand(6.5, 8)],
          drag: 2,
          jitter: 0.5,
          stretch: 1,
          colors: PUFF,
        })
      }
      clouds(sim.hitAt + HANG_TIME)
    }
    // The cut to the runway camera: the fall's smoke would hang there in a
    // column with the dive's trail kinking out of the bottom, as if the plane
    // had jumped. So it starts afresh: the old smoke cleared, and a trail laid
    // behind the plane along its dive, aged as if it had come that way
    if (sim.hitAt !== null && !e.cut && crashTime() >= HANG_TIME + FALL_TIME) {
      e.cut = true
      attrs.aStart.array.fill(-1e6)
      e.wrapped = true // so the whole buffer goes up
      const line = diveLine()
      back.set(line.dx, line.dy, 0)
      BURNING.forEach((at, i) => {
        e.cur.copy(at).applyMatrix4(e.pose)
        e.burnPrev[i].copy(e.cur)
        for (let d = 3; d < TRAIL_BACK; d += 3.5) {
          e.at.copy(e.cur).addScaledVector(back, -d)
          const born = sim.clock - d / line.speed
          emit(e.at, born, 0, soot(2))
          if (d < 14) emit(e.at, born, 0, flame(2.5, rand(1.6, 2.2), rand(4.5, 6.5)))
        }
      })
    }
    // Free flight: the wreck catches fire with a burst of flame, like the hit
    const freeFire = sim.free && sim.fire > 0
    if (freeFire && !e.freeFire) {
      BURNING.forEach((at, i) => e.burnPrev[i].copy(at).applyMatrix4(e.pose))
      e.cur.copy(BURNING[1]).applyMatrix4(e.pose)
      for (let k = 0; k < 18; k++) emit(e.cur, sim.clock, 0, flame(10, rand(2.5, 3.5), rand(7, 10)))
    }
    e.freeFire = freeFire
    if ((sim.hitAt !== null || sim.free) && dt > 0) {
      const landed = sim.hitAt === null || crashTime() >= TOUCHDOWN_AT
      // It burns: flames close round the engine, black smoke trailing off it,
      // evenly along the way it went (it falls fast). Once it's down, the
      // smoke rises; dying away, it's only a wisp
      BURNING.forEach((at, i) => {
        e.cur.copy(at).applyMatrix4(e.pose)
        if (!sim.fire) return e.burnPrev[i].copy(e.cur)
        const along = e.cur.distanceTo(e.burnPrev[i])
        const flames = sim.fire > 0.3 ? stream(e.burnAcc, 2 * i, (dt * 55 + along / 2) * sim.fire) : 0
        const smoke = stream(e.burnAcc, 2 * i + 1, (dt * 10 + along / 3.5) * sim.fire)
        for (let k = 0; k < flames; k++) {
          e.at.lerpVectors(e.burnPrev[i], e.cur, (k + Math.random()) / flames)
          emit(e.at, sim.clock, 0, flame(2.5, rand(1.6, 2.2), rand(4.5, 6.5)))
        }
        for (let k = 0; k < smoke; k++) {
          // From the tips of the flames
          e.at.lerpVectors(e.burnPrev[i], e.cur, (k + Math.random()) / smoke).addScaledVector(e.nose, -5)
          emit(e.at, sim.clock, 0, soot(2, landed ? 2.5 : 0))
        }
        e.burnPrev[i].copy(e.cur)
      })

      // Belly down on the runway: a thump of dust, then sparks and grit off the nacelles as it slides
      const thump = landed && !e.touchedDown
      if (thump) e.touchedDown = true
      if (sim.scrape > 0.02 || thump) {
        SCRAPING.forEach((at, i) => {
          e.cur.copy(at).applyMatrix4(e.pose)
          e.cur.y = Math.max(0.15, e.cur.y)
          const out = Math.sign(at.z) // away from the fuselage
          const sparks = thump ? 26 : stream(e.scrapeAcc, 2 * i, dt * 150 * sim.scrape)
          const dust = thump ? 14 : stream(e.scrapeAcc, 2 * i + 1, dt * 26 * sim.scrape)
          for (let k = 0; k < sparks; k++) {
            // Flung forward with the plane and out to the side, falling back onto the runway
            e.vel.set(e.planeVel.x * rand(0.4, 0.95) + rand(-4, 6), rand(1.5, 7), out * rand(3, 13))
            emit(e.cur, sim.clock, 0, {
              inherit: 0,
              jet: 0,
              spread: 0,
              push: e.vel,
              dir: e.dir.copy(e.vel).normalize(),
              life: rand(0.25, 0.55),
              size: [rand(0.1, 0.15), rand(0.08, 0.12)],
              drag: 0.4,
              jitter: 0.5,
              stretch: 7,
              colors: SPARKS,
              kind: SPARK,
            })
          }
          for (let k = 0; k < dust; k++) {
            e.vel.set(0, rand(0.5, 2.5), out * rand(0, 3))
            emit(e.cur, sim.clock, 0, {
              inherit: 0.35,
              jet: 0,
              spread: thump ? 9 : 2.5,
              push: e.vel,
              life: rand(1.6, 2.6),
              size: [rand(1.4, 2.2), rand(5, 8) * (thump ? 1.4 : 1)],
              drag: 1.8,
              jitter: 0.8,
              stretch: 1.3,
              colors: DUST,
            })
          }
        })
      }
    }

    if (e.dirtyTo >= 0) {
      for (const a of Object.values(attrs)) {
        a.clearUpdateRanges()
        if (e.wrapped) a.addUpdateRange(0, MAX * a.itemSize)
        else a.addUpdateRange(e.dirtyFrom * a.itemSize, (e.dirtyTo - e.dirtyFrom + 1) * a.itemSize)
        a.needsUpdate = true
      }
      e.dirtyFrom = Infinity
      e.dirtyTo = -1
      e.wrapped = false
    }
  })

  // The cloud layers, laid out round where the plane's going to fall
  function clouds(dropAt) {
    const e = emitter
    for (const { y, spread, wisps } of CLOUD_LAYERS) {
      const x = fallX(y)
      for (let i = 0; i < wisps; i++) {
        // Three each in its path, between it and the camera, and in the camera's path; then anywhere
        const placed = i < 9
        const z = placed ? [rand(-8, 8), CHASE_Z * rand(0.4, 0.7), CHASE_Z + rand(5, 25)][i % 3] : rand(-spread * 0.7, CHASE_Z + 60)
        e.cur.set(x + (placed ? rand(-40, 40) : rand(-spread, spread)), y + rand(-35, 35), z)
        // Long and flat, lying roughly along the shot
        const turn = rand(-0.3, 0.3)
        const size = rand(12, 24)
        emit(e.cur, dropAt, 0, {
          inherit: 0,
          jet: 0,
          spread: 0,
          dir: across.set(Math.cos(turn), rand(-0.04, 0.04), Math.sin(turn)),
          life: FALL_TIME - 0.05,
          size: [size, size * 1.05],
          drag: 1,
          jitter: 0,
          stretch: rand(4, 7.5),
          colors: CLOUDS,
          kind: CLOUD,
        })
      }
    }
  }

  // How many puffs are due from one source this frame, keeping the fraction for next time
  function stream(acc, i, due) {
    acc[i] += due
    const n = Math.min(MAX_PER_FRAME, Math.floor(acc[i]))
    acc[i] -= Math.floor(acc[i])
    return n
  }

  // Flames: they mostly keep up with the plane, so they stay close round the engine
  const flame = (spread, from, to) => ({
    inherit: 0.97,
    jet: 7,
    spread,
    life: rand(0.45, 0.75),
    size: [from, to],
    drag: 2,
    jitter: 0.4,
    stretch: 1.8,
    colors: FLAME,
    kind: FIRE,
  })
  // Black smoke off the fire: it falls behind into a trail
  const soot = (spread, rise = 0) => ({
    inherit: 0.6,
    jet: 10,
    spread,
    push: rise ? emitter.dir.set(0, rise, 0) : null,
    life: rand(1.6, 2.4),
    size: [rand(1.8, 2.4), rand(6, 9)],
    drag: 1.2,
    jitter: 0.5,
    stretch: 1.6,
    colors: SOOT,
  })

  function emit(at, time, engine, { inherit, jet, spread, life, size, drag, jitter, stretch, push, dir, colors, kind = SMOKE }) {
    const e = emitter
    const j = e.next
    e.next = (e.next + 1) % MAX
    if (e.next === 0) e.wrapped = true
    e.dirtyFrom = Math.min(e.dirtyFrom, j)
    e.dirtyTo = Math.max(e.dirtyTo, j)

    attrs.aStart.setXYZW(j, at.x + rand(-jitter, jitter), at.y + rand(-jitter, jitter), at.z + rand(-jitter, jitter), time)
    // Out the back of the engine, slowed fast by the air, with a little of the plane's speed
    const v = e.planeVel
    attrs.aVel.setXYZW(
      j,
      v.x * inherit - e.nose.x * jet + rand(-spread, spread) + (push?.x ?? 0),
      v.y * inherit - e.nose.y * jet + rand(-spread, spread) + (push?.y ?? 0),
      v.z * inherit - e.nose.z * jet + rand(-spread, spread) + (push?.z ?? 0),
      life,
    )
    attrs.aShape.setXYZW(j, Math.random(), size[0], size[1], drag)
    const along = dir ?? e.trail
    attrs.aDir.setXYZW(j, along.x, along.y, along.z, stretch)
    if (colors) {
      // A colour of its own, which it changes to as it ages
      attrs.aColor.setXYZ(j, colors[0].r, colors[0].g, colors[0].b)
      attrs.aFade.setXYZW(j, colors[1].r, colors[1].g, colors[1].b, kind)
      return
    }
    // Each trail runs through the colours in solid bands, the three engines
    // out of step, each band blending into the next over its last stretch
    const band = time * BAND_RATE + engine * 1.7 + (e.bandShift ?? 0) + rand(-0.06, 0.06)
    const i = Math.floor(band)
    const blend = THREE.MathUtils.smoothstep(band - i, 0.65, 1)
    const at0 = PALETTE[((i % PALETTE.length) + PALETTE.length) % PALETTE.length]
    const at1 = PALETTE[(((i + 1) % PALETTE.length) + PALETTE.length) % PALETTE.length]
    blendColor.copy(at0).lerp(at1, blend)
    attrs.aColor.setXYZ(j, blendColor.r, blendColor.g, blendColor.b)
    attrs.aFade.setXYZW(j, blendColor.r, blendColor.g, blendColor.b, kind)
  }

  return <primitive object={mesh} />
}
