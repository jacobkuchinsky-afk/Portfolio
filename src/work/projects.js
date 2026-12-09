// The condensed portfolio's content: Jacob's work, most impressive first.
// One entry per chapter of the scroll; src/work/Work.jsx lays the text out and
// src/work/Stage.jsx moves the 3D to match. Facts come from each project's own
// repo or store page (Peel: peel-mono/device/showcase; Constellar: Steam).

export const PROJECTS = [
  {
    id: 'peel',
    title: 'Peel',
    kind: 'Voice assistant · hardware + software',
    status: 'In progress',
    line: 'A home assistant you can customize with your own tools. Every AI model runs locally on the device, from the wake word to the reply, and I designed it from the circuit board up.',
    stats: [
      { value: '24', label: 'voice tools, from timers to Spotify' },
      { value: '80,720', label: 'voice clips, so replies play instantly' },
      { value: '3', label: 'AI models sharing 512 MB of RAM' },
    ],
    links: [],
    note: 'Repo private while it’s in progress.',
  },
  {
    id: 'babo',
    title: 'Babo',
    kind: 'Self-driving RC car',
    line: 'An AWS DeepRacer I rebuilt with a 3D-printed body and a spinning LiDAR. It maps a house on its own and drives to any point on the map, with no internet.',
    stats: [
      { value: '13 s', label: 'to work out where it is (it took over a minute)' },
      { value: '8', label: 'chassis versions printed' },
      { value: '0', label: 'internet needed' },
    ],
    links: [{ label: 'Code on GitHub', href: 'https://github.com/jacobkuchinsky-afk/Babo' }],
  },
  {
    id: 'constellar',
    title: 'Constellar',
    kind: 'Game · out on Steam',
    line: 'A retro space shooter. Four elements combo off each other: an Earth rock cracks a ship’s fuel lines and a Fire shot lights them.',
    stats: [
      { value: '$3.99', label: 'on Steam', live: 'price' },
      { value: '4', label: 'elements that combo' },
      { value: '6.8k', label: 'lines of GDScript' },
    ],
    links: [
      { label: 'Get it on Steam', href: 'https://store.steampowered.com/app/4148950/Constellar/' },
      { label: 'Code on GitHub', href: 'https://github.com/jacobkuchinsky-afk/Constellar' },
    ],
  },
  {
    id: 'bananavinci',
    title: 'BananaVinci',
    kind: 'Video editor an AI can drive',
    line: 'A video editor in the browser that an AI edits alongside you. The whole edit lives in one file, so a change lands on screen almost instantly.',
    stats: [
      { value: '0.2 s', label: 'for an AI’s edit to show' },
      { value: '1', label: 'file holds the whole edit' },
      { value: '13k', label: 'lines of code' },
    ],
    links: [{ label: 'Code on GitHub', href: 'https://github.com/jacobkuchinsky-afk/BananaVinci' }],
  },
]

// Chapter order of the scroll: the lineup, each project, then the way out
export const CHAPTERS = ['line', ...PROJECTS.map((p) => p.id), 'end']

export const LINKS = [
  { label: 'GitHub', href: 'https://github.com/jacobkuchinsky-afk' },
  { label: 'YouTube', href: 'https://www.youtube.com/@MrBanana3rd' },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/jacob-kuchinsky-ab3050369/' },
]
export const EMAIL = 'jacob.kuchinsky@gmail.com'
