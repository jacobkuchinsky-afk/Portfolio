// The two cards that appear either side of the wing in scene 2.
// Left card first (behind the wing, over the tail), then right (over the nose).
// Each is a poster: its media fills the top, cut to the card's shape, and a
// band under it holds the title, the tagline, two numbers and the link.
//
// media:   'image' or 'video' (muted and looping while the cards are up;
//          `poster` shows until it plays), cropped to fill the card's top.
//          backdrop is the colour behind it while it loads. Small files from
//          scripts/optimize-assets.mjs; size is the file's [width, height].
// eyebrow: an optional line over the title.
// link:    opens in a new tab; null shows the note instead.
export const SHOWCASE = [
  {
    title: 'Peel',
    eyebrow: 'My biggest project to date',
    tagline: 'A home assistant you customize with your own tools.',
    stats: [
      { value: '3', label: 'AI models, all local' },
      { value: '24', label: 'tools, plus your own' },
    ],
    media: {
      kind: 'image',
      src: '/images/peel-exploded.webp',
      size: [1000, 417],
      backdrop: '#080702',
      alt: 'Peel taken apart in mid-air: its Raspberry Pi, its own circuit board, the ridged shell with the banana-peel logo, and the light ring',
    },
    link: null,
    note: 'On sale soon',
  },
  {
    title: 'Banana\u00adVinci', // soft hyphen: on a narrow card it breaks as Banana-/Vinci
    tagline: 'A video editor an AI edits alongside you.',
    stats: [
      { value: '0.2 s', label: 'for an AI’s edit to show' },
      { value: '1', label: 'file holds the edit' },
    ],
    media: {
      kind: 'video',
      src: '/video/bananavinci.mp4',
      poster: '/video/bananavinci-poster.webp',
      size: [960, 540],
      backdrop: '#2a2416',
      alt: 'BananaVinci: Claude Code writes a “make it move” animation while its timeline, keyframes and bounce curve update in the editor',
    },
    link: { label: 'Code on GitHub', href: 'https://github.com/jacobkuchinsky-afk/BananaVinci' },
  },
]

// Scene 3: the game card that fades in while the plane floats in space.
// Price and description are fetched live from Steam (see api/_steam.js);
// these are the fallbacks if that fails.
export const CONSTELLAR = {
  title: 'Constellar',
  kicker: 'My game · out now on Steam',
  image: '/images/constellar.webp',
  imageAlt: 'Constellar title art: a pixel-art space shuttle over a blue planet, surrounded by enemy ships',
  storeUrl: 'https://store.steampowered.com/app/4148950/Constellar/',
  description:
    'A reinterpretation of retro games like Space Invaders and Galaga with a modern twist. Battle through planetary sectors using elemental abilities that combine for powerful effects and make bosses vanish.',
  price: { final: '$3.99', initial: null, discount: 0 },
}
