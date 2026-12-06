import { Suspense, lazy, useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { EffectComposer, Bloom, DepthOfField, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { World } from './World.jsx'
import { Plane } from './Plane.jsx'
import { CameraRig } from './CameraRig.jsx'
import { ShowcaseAnchor } from './ShowcaseAnchor.jsx'
import { FlightDirector } from '../flight/FlightDirector.jsx'
import { sim } from '../flight/sim.js'
import { PaintPass } from './PaintPass.js'
import { Smoke } from './Smoke.jsx'
import { GameCard3D } from './GameCard3D.jsx'
import { ZoomBlurEffect } from './ZoomBlur.js'
import { planeCenter } from './Plane.jsx'
import { CloseUpSnapshot } from '../ui/CloseUp.jsx'
import { crashView } from './CameraRig.jsx'
import { useFlight } from '../state/useFlight.js'

// The free-flight easter egg: only downloaded once its keys are pressed
const FreeFlight = lazy(() => import('../freeflight/FreeFlight.jsx'))

const smooth = (t) => t * t * (3 - 2 * t)
const onScreen = new THREE.Vector3()

const AO = 2.2
const BOKEH = 2.5
const VIGNETTE = 0.4

function Effects() {
  const dof = useRef()
  const ao = useRef()
  const vignette = useRef()
  const camera = useThree((s) => s.camera)
  const paint = useMemo(() => new PaintPass(camera), [camera])
  const zoomBlur = useMemo(() => new ZoomBlurEffect(), [])
  useEffect(() => () => (paint.dispose(), zoomBlur.dispose()), [paint, zoomBlur])
  useFrame(() => {
    // Keep the plane in focus; the grass right in front of the lens goes soft
    planeCenter(onScreen)
    dof.current?.target?.copy(onScreen)
    // Speed blur, streaking out from the plane
    onScreen.project(camera)
    zoomBlur.uniforms.get('center').value.set(onScreen.x * 0.5 + 0.5, onScreen.y * 0.5 + 0.5)
    // (and while the camera dives after it as it falls)
    zoomBlur.uniforms.get('strength').value = sim.boost * THREE.MathUtils.smoothstep(sim.speed, 120, 420) * 0.07 + sim.rush * 0.045
    // Finer brush strokes in space, so the stars survive as dabs of paint
    paint.kuwaharaMaterial.uniforms.radius.value = 6 - 2.5 * smooth(sim.space)
    // The crash's last close-up on the nose: no darkened corners or creases, just the paint
    if (ao.current) ao.current.configuration.intensity = AO * (1 - crashView.closeUp)
    if (vignette.current) vignette.current.darkness = VIGNETTE * (1 - crashView.closeUp)
    // Flying free, the hills far off are the view: keep them sharp
    if (dof.current) dof.current.bokehScale = sim.free ? 0 : BOKEH
  })
  return (
    <EffectComposer multisampling={4}>
      {/* Contact shadows: where wheels, nacelles and fuselage meet light and each other */}
      <N8AO ref={ao} aoRadius={2.5} distanceFalloff={1} intensity={AO} halfRes />
      {/* Background only: hills, trees, clouds and sky become brush strokes.
          Painted from the sharp image, laid back on after depth of field */}
      <primitive object={paint} />
      <DepthOfField ref={dof} target={[0, 0, 0]} worldFocusRange={70} bokehScale={BOKEH} resolutionScale={0.5} />
      <primitive object={paint.composite} />
      <primitive object={zoomBlur} />
      <Bloom mipmapBlur intensity={0.7} luminanceThreshold={1} luminanceSmoothing={0.2} />
      {/* The composer turns off the renderer's tone mapping, so it's applied here */}
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette ref={vignette} offset={0.3} darkness={VIGNETTE} />
    </EffectComposer>
  )
}

// Scene 1: engine start and takeoff, seen from the runway edge.
// Scene 2 continues in the same world: the climb, the bank and the cards.
// Scene 3 too: the boost into space.
export function Scene1() {
  const free = useFlight((s) => s.phase === 'free')
  return (
    <>
      {/* First, so the flight model steps before anything reads the plane's pose */}
      {free && (
        <Suspense fallback={null}>
          <FreeFlight />
        </Suspense>
      )}
      <World />
      <Plane />
      {/* Before the sim steps, so the trail starts exactly where the plane is drawn */}
      <Smoke />
      <CameraRig />
      {/* After the camera, so the card is placed in this frame's shot */}
      <GameCard3D />
      {/* After the camera, before the sim steps: lays the cards out for exactly this frame */}
      <ShowcaseAnchor />
      <FlightDirector />
      <Effects />
      {/* Copies the frame, after the effects have drawn it */}
      <CloseUpSnapshot />
    </>
  )
}
