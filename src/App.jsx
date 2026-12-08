import { Suspense, useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import { useFlight, SCENE_4 } from './state/useFlight.js'
import { engineAudio } from './audio/engineAudio.js'
import { loadScene1 } from './boot/assets.js'
import { bootScreen } from './boot/bootScreen.js'
import { DOWNLOAD_SHARE, Warmup, startBuilding } from './boot/Warmup.jsx'
import { Scene1 } from './scene/Scene1.jsx'
import { Controls } from './ui/Controls.jsx'
import { Preflight } from './ui/Preflight.jsx'
import { TapedPhoto } from './ui/TapedPhoto.jsx'
import { SceneEnd } from './ui/SceneEnd.jsx'
import { Showcase } from './ui/Showcase.jsx'
import { Enemy } from './ui/Enemy.jsx'
import { Bullet } from './ui/Bullet.jsx'
import { CloseUp } from './ui/CloseUp.jsx'
import { Scene4 } from './scene4/Scene4.jsx'

export default function App() {
  const modelUrl = useFlight((s) => s.modelUrl)
  const muted = useFlight((s) => s.muted)
  // Scene 4 is 2D and covers the canvas: stop drawing the 3D under it
  const scene4 = useFlight((s) => SCENE_4.has(s.phase))
  // Warmed up and waiting for "Begin pre-flight": the opening (src/intro/)
  // covers the canvas, so don't draw under that either. Drawing it anyway
  // took the GPU from the opening's animations and made them stutter. It
  // picks up again on Begin (the flight's time step is capped, so nothing jumps)
  const waiting = useFlight((s) => s.phase === 'ready')
  const [dpr, setDpr] = useState(() => Math.min(window.devicePixelRatio, 1.5))

  useEffect(() => {
    loadScene1((fraction, label) => bootScreen.progress(fraction * DOWNLOAD_SHARE, label))
      .then(({ modelUrl }) => {
        startBuilding()
        useFlight.getState().setModelUrl(modelUrl)
      })
      .catch((error) => {
        console.error(error)
        bootScreen.failed()
      })
  }, [])

  useEffect(() => engineAudio.setMuted(muted), [muted])

  return (
    <div className="app">
      <main className="sky">
        <Canvas
          shadows
          frameloop={scene4 || waiting ? 'never' : 'always'}
          dpr={dpr}
          camera={{ fov: 30, near: 0.5, far: 26000, position: [0, 3, 80] }}
          gl={{ antialias: false, powerPreference: 'high-performance' }}
        >
          <PerformanceMonitor
            onDecline={() => setDpr(1)}
            onIncline={() => setDpr(Math.min(window.devicePixelRatio, 1.75))}
          />
          <Suspense fallback={null}>
            {modelUrl !== undefined && (
              <>
                <Scene1 />
                <Warmup canvas="sky" />
              </>
            )}
          </Suspense>
        </Canvas>
        <Showcase />
        <CloseUp />
        <Bullet />
        <Enemy />
        <SceneEnd />
      </main>
      <Controls />
      <Scene4 />
      <Preflight />
      <TapedPhoto />
    </div>
  )
}
