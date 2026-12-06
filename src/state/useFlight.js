import { create } from 'zustand'

export const SCENE_4 = new Set(['still', 'drop', 'course', 'babo', 'drive', 'flight', 'fallout'])

// Scene 1 phases, in order:
// loading   → assets are loading behind the boarding pass
// ready     → boarding pass shows "Begin pre-flight"
// armed     → the plane sits dark at the end of the runway, engines off; the one
//             switch, MY PORTFOLIO, waits for the visitor
// go        → switched on: engines 1, 3 and 2 start one after another
// takeoff   → full thrust, takeoff roll
// airborne  → wheels up, climbing, and slowly rolling into the bank
// Scene 2:
// slowmo    → the portfolio cards fade in and time slows to a stop
// paused    → frozen mid-bank; the throttle appears and waits to be pushed to 100%
// Scene 3:
// boost     → cards fade, smoke pours out, the plane snaps level and surges
// climb     → pulls up hard while the sky turns to space
// flameout  → in space the engines cough and die
// drift     → zero g: it floats up and slowly tumbles in silence; the Constellar card fades in
// enemy     → an enemy from Constellar flies in on the right and patrols up and down
// fire      → a big red button appears in the dashboard, waiting to be pressed
// shot      → pressed: the enemy fires an 8-bit bullet at the near wing engine
// hit       → the engine catches fire, and the plane hangs there a beat...
// fall      → ...then drops like a cartoon; the camera dives after it
// landing   → cut to the runway: it pulls out, plops onto its belly and skids to a stop
// Scene 4 (2D, see src/scene4/):
// still     → the nose close-up, held exactly as it is, becomes a 2D picture: the 3D stops drawing
// drop      → the dashboard unlatches and drops off the bottom of the screen
// course    → a skatepark builds itself in: the ground rises, the ramps grow out of it
// babo      → Babo, the self-driving robot, drops in from the ceiling onto his suspension
// drive     → A / D keys appear above him, and the visitor drives him round the course
// Scene 5 (the end of the course, src/scene4/drive/finale.js):
// flight    → boosted up the big hill, he flies off the cliff (A / D flip him) onto a ground
//             heaped up out of the opening screen's pieces; it bursts and they all fall
//             together
// fallout   → the camera stops, he falls out of the bottom, the pieces are left behind off
//             the top; a moment of empty screen, then the opening plays again (src/intro/)
//             and it's 'ready'
// The easter egg (src/freeflight/, Ctrl + Option + Shift + Y from almost anywhere):
// free      → the visitor flies the plane: real flight physics, cockpit displays on
//             the dashboard, terrain out to the horizon. The keys again: back to 'ready'
// Dev: a hot-swapped store would restart at 'loading' under a scene that's
// mid-flight. Reload the page instead
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload())

export const useFlight = create((set, get) => ({
  phase: 'loading',
  switchOn: false, // MY PORTFOLIO, the dashboard's one switch
  muted: false,
  // undefined while we check for the real model, null = use the stand-in
  modelUrl: undefined,

  setModelUrl: (modelUrl) => set({ modelUrl }),
  setPhase: (phase) => set({ phase }),
  markReady: () => {
    if (get().phase === 'loading') set({ phase: 'ready' })
  },
  begin: () => set({ phase: 'armed', switchOn: false }),
  flipSwitch: () => {
    if (get().phase === 'armed') set({ phase: 'go', switchOn: true })
  },
  boost: () => {
    if (get().phase === 'paused') set({ phase: 'boost' })
  },
  // The big red button: the enemy shoots
  pressRed: () => {
    if (get().phase === 'fire') set({ phase: 'shot' })
  },
  toggleMuted: () => set((s) => ({ muted: !s.muted })),
}))
