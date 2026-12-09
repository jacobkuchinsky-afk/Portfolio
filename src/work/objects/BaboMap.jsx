import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { scroll, cursor, local, smooth } from '../scroll.js'
import { DRIVE, FRONT } from '../layout.js'

// The real map Babo's LiDAR made of the house (his dashboard's occupancy
// grid: walls, open floor, his planned route in green), laid on the paint
// under the stretch he drives. It only exists where he's been: everything
// within LiDAR range of his path so far is revealed, so it draws itself out
// as he goes. Pixels stay square: it's a grid of measurements, not a picture.

const W = 2.1 // along his drive (the map's long side)
const D = W * (448 / 642)

const vertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`
const fragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uStart;
  uniform float uCur;
  uniform float uZ;
  uniform float uRange;
  uniform float uFade;
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    // the map is portrait; it lies with its long side along x
    vec3 m = texture2D(uMap, vec2(1.0 - vUv.y, vUv.x)).rgb;
    float lum = dot(m, vec3(0.299, 0.587, 0.114));
    float wall = 1.0 - smoothstep(0.12, 0.3, lum);
    float free = smoothstep(0.62, 0.8, lum);
    float route = step(0.18, m.g - max(m.r, m.b));
    vec3 ink = vec3(0.165, 0.141, 0.086);
    // walls in ink, the open floor he measured as a pale grey wash
    vec3 col = ink;
    float a = wall * 0.92;
    a = max(a, free * 0.12);
    col = mix(col, vec3(0.16, 0.6, 0.33), route);
    a = max(a, route * 0.92);
    // seen so far: within range of the path he's driven
    float lo = min(uStart, uCur), hi = max(uStart, uCur);
    float dx = max(0.0, max(lo - vWorld.x, vWorld.x - hi));
    float d = length(vec2(dx, vWorld.z - uZ));
    float seen = 1.0 - smoothstep(uRange * 0.82, uRange, d);
    // soft edges where the map ends
    vec2 e = min(vUv, 1.0 - vUv);
    float edge = smoothstep(0.0, 0.04, min(e.x, e.y));
    gl_FragColor = vec4(col, a * seen * edge * uFade);
    #include <colorspace_fragment>
  }
`

export function BaboMap() {
  const map = useTexture('/images/babo-story/map.webp')
  const [x0, y0, z0] = FRONT
  const mat = useMemo(() => {
    // read as data: the grey levels are what the LiDAR measured
    map.colorSpace = THREE.NoColorSpace
    map.magFilter = THREE.NearestFilter
    map.minFilter = THREE.LinearMipmapLinearFilter
    return new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      uniforms: {
        uMap: { value: map },
        uStart: { value: x0 },
        uCur: { value: x0 },
        uZ: { value: z0 },
        uRange: { value: 0.75 },
        uFade: { value: 0 },
      },
    })
  }, [map, x0, z0])

  useFrame(() => {
    const c = cursor()
    const f = local(c, 'babo')
    // revealed along the way he's come; kept while he reverses back in
    const driven = f > 0.7 ? DRIVE : -(scroll.baboX ?? 0)
    mat.uniforms.uCur.value = x0 - Math.max(0, driven)
    // only while the table holds him at the front
    mat.uniforms.uFade.value = c > 1.9 && c < 3.1 ? smooth(0.08, 0.18, f) * (1 - smooth(0.86, 0.96, f)) : 0
  })

  return (
    <mesh rotation-x={-Math.PI / 2} position={[x0 - DRIVE / 2, y0 + 0.003, z0 - 0.05]} material={mat} renderOrder={1}>
      <planeGeometry args={[W, D]} />
    </mesh>
  )
}
