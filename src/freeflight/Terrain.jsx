import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { NOISE } from '../scene/painted.js'
import { SUN_DIR, SUN_COLOR } from '../scene/sun.js'
import { TERRAIN_GLSL, viewScale } from './terrain.js'

// The free-flight ground, out to the horizon. (Higher up it stretches out,
// to keep reaching the horizon from space: the same mesh, coarser cells.) One mesh, one draw call: a grid
// centred under the camera, fine near the middle and coarse at the edges
// (its cells grow with distance), with the heights worked out on the GPU
// from the same function the physics uses. Painted like the old backdrop
// hills: fields and meadow, woods, rock on the steep faces, snow on top.
// The brush-stroke pass then paints over it like everything else.

const CELLS = 200 // per side
const RADIUS = 24000 // metres from the middle to the edge
const SPREAD = 1.8 // how much the cells grow toward the edge: about 6 m in the middle, 450 m out there

const FOG_NEAR = 1500
const FOG_FAR = 21000

// In the cutscene the rest of the world keeps its own close haze (scene.fog);
// the terrain alone hazes over this much farther, so the mountains behind
// the runway come through it. Scaled off scene.fog, so it follows the climb
// into space and the fall back down like everything else
const CUTSCENE_HAZE_NEAR = 2.5
const CUTSCENE_HAZE_FAR = 6

function gridGeometry() {
  const geometry = new THREE.PlaneGeometry(2, 2, CELLS, CELLS)
  geometry.rotateX(-Math.PI / 2)
  const p = geometry.attributes.position
  const warp = (u) => Math.sign(u) * Math.pow(Math.abs(u), SPREAD) * RADIUS
  for (let i = 0; i < p.count; i++) p.setXYZ(i, warp(p.getX(i)), 0, warp(p.getZ(i)))
  return geometry
}

const VERTEX = /* glsl */ `
  #include <common>
  uniform vec2 uCenter;
  uniform float uScale;
  varying vec3 vPosW;
  varying vec3 vNormalW;
  varying float vDepth;
  ${TERRAIN_GLSL}
  void main() {
    vec2 local = position.xz * uScale;
    vec2 p = local + uCenter;
    float h = terrainHeight(p);
    // Normal from the slope, sampled about as far apart as the cells here
    float e = max(3.0, length(local) * 0.012);
    float hx = terrainHeight(p + vec2(e, 0.0));
    float hz = terrainHeight(p + vec2(0.0, e));
    vNormalW = normalize(vec3(h - hx, e, h - hz));
    vPosW = vec3(p.x, h, p.y);
    vec4 mvPosition = viewMatrix * vec4(vPosW, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    vDepth = -mvPosition.z;
  }
`

const FRAGMENT = /* glsl */ `
  #include <common>
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSky;
  uniform vec3 uMeadow;
  uniform vec3 uMeadowDark;
  uniform vec3 uWheat;
  uniform vec3 uWoods;
  uniform vec3 uRock;
  uniform vec3 uSnow;
  varying vec3 vPosW;
  varying vec3 vNormalW;
  varying float vDepth;
  uniform vec3 uHazeColor;
  uniform float uHazeNear;
  uniform float uHazeFar;
  ${NOISE}
  void main() {
    vec3 n = normalize(vNormalW);
    float steep = 1.0 - n.y;
    vec2 q = vPosW.xz;
    // Meadow, in patches
    vec3 col = mix(uMeadow, uMeadowDark, smoothstep(0.38, 0.62, fbm(vec3(q * 0.004, 7.1))));
    // Fields on the flat ground, in blocks
    float fields = fbm(vec3(floor(q / 260.0) * 0.37, 1.3)) * 0.6 + 0.4 * fbm(vec3(q * 0.0011, 2.2));
    col = mix(col, uWheat, smoothstep(0.55, 0.58, fields) * (1.0 - smoothstep(0.04, 0.1, steep)));
    // Woods on the lower slopes
    float woods = fbm(vec3(q * 0.0025, 3.0));
    col = mix(col, uWoods, smoothstep(0.5, 0.56, woods + steep * 0.6) * (1.0 - smoothstep(900.0, 1300.0, vPosW.y)));
    // Rock where it's steep, or high
    col = mix(col, uRock, max(smoothstep(0.32, 0.5, steep), smoothstep(1100.0, 1500.0, vPosW.y) * 0.85));
    // Snow up top, where it can stick
    float snowLine = 1650.0 + 220.0 * fbm(vec3(q * 0.002, 5.0));
    col = mix(col, uSnow, smoothstep(snowLine, snowLine + 120.0, vPosW.y) * (1.0 - smoothstep(0.45, 0.65, steep)));
    // The low sun from behind the plane, and the sky's light
    float sun = max(dot(n, uSunDir), 0.0);
    col *= uSky * (0.55 + 0.45 * n.y) + uSunColor * sun * 1.1;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
    // Its own haze (like three's linear fog, but with its own range)
    gl_FragColor.rgb = mix(gl_FragColor.rgb, uHazeColor, smoothstep(uHazeNear, uHazeFar, vDepth));
  }
`

// cutscene: behind the cutscene, rather than for free flight (leaves the scene's fog alone)
export function Terrain({ cutscene = false }) {
  const ref = useRef()
  const geometry = useMemo(gridGeometry, [])
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        fog: false,
        // Behind the runway, its paint and the airport, which lie right on top of it
        polygonOffset: true,
        polygonOffsetFactor: 4,
        polygonOffsetUnits: 4,
        uniforms: {
          uHazeColor: { value: new THREE.Color() },
          uHazeNear: { value: FOG_NEAR },
          uHazeFar: { value: FOG_FAR },
          uCenter: { value: new THREE.Vector2() },
          uScale: { value: 1 },
          uSunDir: { value: SUN_DIR },
          uSunColor: { value: new THREE.Color(SUN_COLOR) },
          uSky: { value: new THREE.Color('#c9c3d8') },
          uMeadow: { value: new THREE.Color('#86a24f') },
          uMeadowDark: { value: new THREE.Color('#6b8a40') },
          uWheat: { value: new THREE.Color('#c2ae6a') },
          uWoods: { value: new THREE.Color('#3f5a2a') },
          uRock: { value: new THREE.Color('#8f8070') },
          uSnow: { value: new THREE.Color('#f4efe6') },
        },
      }),
    [],
  )
  useEffect(() => () => (geometry.dispose(), material.dispose()), [geometry, material])

  // (After <World>'s atmosphere has set the fog for the cutscene. Flying
  // free it's pushed out for everything, so the hills fade into haze only
  // near the horizon; in the cutscene only the terrain's is)
  useFrame(({ camera, scene }) => {
    const scale = viewScale(camera.position.y)
    const u = material.uniforms
    u.uCenter.value.set(camera.position.x, camera.position.z)
    u.uScale.value = scale
    if (!scene.fog) return
    u.uHazeColor.value.copy(scene.fog.color)
    if (cutscene) {
      u.uHazeNear.value = scene.fog.near * CUTSCENE_HAZE_NEAR
      // (fully hazed before the edge of the grid, or the camera's far plane)
      u.uHazeFar.value = Math.min(scene.fog.far * CUTSCENE_HAZE_FAR, RADIUS * scale, camera.far * 0.95)
    } else {
      scene.fog.near = u.uHazeNear.value = FOG_NEAR * scale
      scene.fog.far = u.uHazeFar.value = FOG_FAR * scale
    }
  })

  return <mesh ref={ref} geometry={geometry} material={material} frustumCulled={false} />
}
