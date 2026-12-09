import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { cursor, local, smooth, easeInOut } from '../scroll.js'
import { drop, reduced } from '../layout.js'
import { Slot } from './Table.jsx'

// Peel, from its real CAD (the Peel website's exploded-view model, cut down by
// scripts/work/pack-peel.mjs). In its chapter it lifts off the table, leans
// toward you and comes apart upward into its 16 parts, each on its own spring
// so a fast scroll makes them trail and settle, with the main ones named.
// Then it stacks back together and sets down.

const URL = '/models/work/peel.glb'
const MM = 0.0058 // the model is in millimetres; Peel stands ~0.56 units tall
const TRAVEL = 0.45 // of the parts' real exploded-view spacing, so the stack fits the shot
const LABELS = {
  Pi4: 'Raspberry Pi',
  HAT: 'Peel HAT · my circuit board',
  Ring: 'LED light ring',
  Speaker: 'Speaker',
  Grille: 'Grille',
}

// Peel's light ring: a slow rainbow running round it, as on the real one
const RAINBOW = /* glsl */ `
  vec3 peelRainbow(float a) {
    vec3 c = 0.5 + 0.5 * cos(6.2831853 * (a + vec3(0.0, 0.333, 0.667)));
    return pow(c, vec3(1.5)) * vec3(1.0, 0.85, 1.1);
  }
`
function ledMaterial(m, uTime) {
  m.emissive = new THREE.Color('#ffffff')
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLed;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLed = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLed;\nuniform float uTime;\n' + RAINBOW)
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance = peelRainbow(atan(vLed.z, vLed.x) / 6.2831853 + uTime * 0.12) * 1.6;',
      )
  }
}

export function Peel() {
  const { scene } = useGLTF(URL)
  const anchor = useRef()
  const pose = useRef()
  const uTime = useMemo(() => ({ value: 0 }), [])

  const parts = useMemo(() => {
    const out = []
    for (const node of scene.children) {
      if (!node.name.startsWith('G_')) continue
      const key = node.name.slice(2)
      out.push({
        key,
        node,
        base: node.position.y,
        explode: node.userData.explode ?? 0,
        mid: ((node.userData.z_min ?? 0) + (node.userData.z_max ?? 0)) / 2,
        e: 0,
        v: 0,
      })
    }
    out.sort((a, b) => a.explode - b.explode)
    out.forEach((p, i) => {
      p.k = 70 - i * 2.4 // later parts are a touch lazier
      // mm: evens the stack out so the thin parts don't hide in the thick ones,
      // with a clear gap over the HAT (Peel's own board) so the shell never hides it
      p.gap = i * 7 + (p.explode > 150 ? 26 : 0)
    })
    return out
  }, [scene])

  useEffect(() => {
    scene.traverse((o) => {
      if (!o.isMesh) return
      o.castShadow = true
      o.receiveShadow = true
      const mats = Array.isArray(o.material) ? o.material : [o.material]
      for (const m of mats) {
        if (m.name.startsWith('M_LED_Ring')) ledMaterial(m, uTime)
        // the board exports' solder mask and core come out see-through; the
        // real boards aren't (the Peel website does the same)
        if (/^M_K_(mask|fr4)/.test(m.name)) {
          m.transparent = false
          m.opacity = 1
        } else if (m.name.startsWith('M_K_') && m.transparent) m.depthWrite = false
        m.envMapIntensity = 1
      }
    })
  }, [scene, uTime])

  const labels = useRef({})

  useFrame((state, dt) => {
    dt = Math.min(dt, 1 / 30)
    const t = state.clock.elapsedTime
    uTime.value = t
    const c = cursor()
    const f = local(c, 'peel')
    const inChapter = c > 0.9 && c < 2.1
    // lifts a little off the table and leans toward you, then comes apart
    // upward into the open air above the table, each part on its own spring
    const lift = inChapter ? smooth(0.05, 0.28, f) * (1 - smooth(0.82, 0.97, f)) : 0
    const target = inChapter ? easeInOut(smooth(0.18, 0.6, f)) * (1 - smooth(0.76, 0.93, f)) : 0

    const d = drop(1, t)
    const a = anchor.current
    a.position.y = d.y + 0.12 * lift + (reduced ? 0 : Math.sin(t * 1.3) * 0.01 * lift)
    a.rotation.z = d.tilt
    const p = pose.current
    p.rotation.x = 0.2 * easeInOut(lift)
    p.rotation.y = -0.5 * lift + (reduced ? 0 : Math.sin(t * 0.4) * 0.12 * lift)

    for (const part of parts) {
      if (reduced) part.e = target
      else {
        const acc = part.k * (target - part.e) - 2 * Math.sqrt(part.k) * 0.8 * part.v
        part.v += acc * dt
        part.e += part.v * dt
      }
      part.node.position.y = part.base + (part.explode * TRAVEL + part.gap) * part.e
      // labels ride beside their part, out to the right of the axis
      part.tag?.position.set(part.node.position.x + 70, part.node.position.y + part.mid, part.node.position.z)
    }
    const show = smooth(0.52, 0.64, f) * (1 - smooth(0.74, 0.8, f)) * (inChapter ? 1 : 0)
    for (const k in labels.current) {
      const el = labels.current[k]
      if (el) el.style.opacity = show.toFixed(3)
    }
  })

  return (
    <Slot id="peel">
    <group ref={anchor}>
      <group ref={pose}>
        <group scale={MM} position={[-0.002, 0, 0]}>
          <primitive object={scene} />
          {parts
            .filter((p) => LABELS[p.key])
            .map((p) => (
              <group key={p.key} ref={(g) => (p.tag = g)}>
                <Html zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
                  <span className="work-tag" ref={(el) => (labels.current[p.key] = el)} style={{ opacity: 0 }}>
                    {LABELS[p.key]}
                  </span>
                </Html>
              </group>
            ))}
        </group>
      </group>
    </group>
    </Slot>
  )
}

useGLTF.preload(URL)
