// Prepares the user's portrait for the photo taped to the dashboard
// (src/ui/TapedPhoto.jsx):
//
//   node scripts/age-photo.mjs
//
// assets-src/images/jacob-photo.png (800 × 800) → public/images/jacob-photo.webp
//
// Just cropped to head and shoulders and sized for the screen: the colours are
// the original's (the user dropped the old-print filter: no fade, tint, grain,
// vignette or dust). The white deckle-edged border is drawn by CSS, not here.
import sharp from 'sharp'
import fs from 'node:fs'

const SRC = 'assets-src/images/jacob-photo.png'
const OUT = 'public/images/jacob-photo.webp'
const CROP = { left: 100, top: 40, width: 600, height: 700 } // head and shoulders, 0.86 : 1
const W = 320 // shown ≤ ~150 CSS px wide: 2× covers it

await sharp(SRC)
  .flatten({ background: '#6b6b6b' })
  .extract(CROP)
  .resize({ width: W })
  .webp({ quality: 80 })
  .toFile(OUT)
const { width, height } = await sharp(OUT).metadata()
console.log(`${SRC} → ${OUT} (${width} × ${height}, ${(fs.statSync(OUT).size / 1024).toFixed(1)} KB)`)
