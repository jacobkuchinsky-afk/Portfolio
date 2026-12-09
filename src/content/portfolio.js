// The two cards that appear either side of the wing in scene 2.
// Left card first (behind the wing, over the tail), then right (over the nose).
//
// image:     a path under public/ (small WebP, made by scripts/optimize-assets.mjs),
//            or null for none. imageSize is its [width, height] in pixels.
//            cutout: a product shot on transparency, shown whole and unframed.
// short:     the text for cards too narrow for the full one (phones).
// link:      opens in a new tab; null shows the note instead.
export const SHOWCASE = [
  {
    title: 'Peel',
    kicker: 'My biggest project to date',
    text: 'A smart speaker I designed from the circuit board up, and soon you’ll be able to buy one. Say “hey Peel” and the wake word, speech recognition and the reply all run on the device itself.',
    short: 'My biggest project: a smart speaker I’ll be selling.',
    image: '/images/peel.webp',
    imageSize: [327, 400],
    imageAlt: 'A 3D render of Peel: a round black speaker with wavy ridges, a red ring round its middle and a banana-peel logo',
    cutout: true,
    link: null,
    note: 'Coming soon · repo private until launch',
  },
  {
    title: 'Banana\u00adVinci', // soft hyphen: on a narrow card it breaks as Banana-/Vinci
    kicker: 'Video editor an AI can drive',
    text: 'A video editor in the browser that an AI edits alongside you. The whole edit lives in one file, so a change lands on screen almost instantly.',
    short: 'A video editor an AI edits alongside you.',
    image: null,
    imageAlt: '',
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
