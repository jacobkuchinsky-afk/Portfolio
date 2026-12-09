// The two cards that appear either side of the wing in scene 2.
// Left card first (behind the wing, over the tail), then right (over the nose).
// Each is a poster: its media fills the top, cut to the card's shape, and a
// band under it holds the title, the tagline, two numbers and the link.
//
// media:   'cutout' (a product shot on transparency, stood on `backdrop`) or
//          'video' (muted and looping while the cards are up; `poster` shows
//          until it plays). Small files from scripts/optimize-assets.mjs.
//          size is the file's [width, height] in pixels.
// sticker: an optional label slapped across the media's bottom edge, with a
//          short one for narrow cards.
// link:    opens in a new tab; null shows the note instead.
export const SHOWCASE = [
  {
    title: 'Peel',
    sticker: { full: 'My biggest project to date', short: 'Biggest project yet' },
    tagline: 'A home assistant you customize with your own tools.',
    stats: [
      { value: '3', label: 'AI models, all local' },
      { value: '24', label: 'tools, plus your own' },
    ],
    media: {
      kind: 'cutout',
      src: '/images/peel.webp',
      size: [327, 400],
      backdrop: '#ffd84d',
      alt: 'A 3D render of Peel: a round black speaker with wavy ridges, a red ring round its middle and a banana-peel logo',
    },
    link: null,
    note: 'On sale soon',
  },
  {
    title: 'Banana\u00adVinci', // soft hyphen: on a narrow card it breaks as Banana-/Vinci
    sticker: null,
    tagline: 'A video editor an AI edits alongside you.',
    stats: [
      { value: '0.2 s', label: 'for an AI’s edit to show' },
      { value: '1', label: 'file holds the edit' },
    ],
    media: {
      kind: 'video',
      src: '/video/bananavinci.mp4',
      poster: '/video/bananavinci-poster.webp',
      size: [1280, 720],
      backdrop: '#2a2416',
      alt: 'BananaVinci editing a video while an AI changes the edit',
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
