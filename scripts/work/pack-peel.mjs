// Peel for the condensed portfolio: the exploded-view model from the Peel
// website (PeelWebsite/scenes/blowout), cut down to a web budget. Keeps the
// G_* part groups and their `explode` travel extras.
//   node scripts/work/pack-peel.mjs
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { dedup, prune, weld, simplify, textureCompress, quantize, meshopt, join } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

const [src, out] = ['assets-src/models/work/peel-blowout.glb', 'public/models/work/peel.glb']
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder,
  'meshopt.encoder': MeshoptEncoder,
})
const doc = await io.read(src)
await doc.transform(
  dedup(),
  // Draw calls are what this model costs (measured: ~165 of a frame's ~200),
  // so meshes in the same part group that share a material are joined into
  // one. Materials stay as they are (the LED ring and the boards are found by
  // name in src/work/objects/Peel.jsx), and the G_* group nodes stay
  // separate, so the parts still come apart.
  join({ keepNamed: false }),
  weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio: 0.18, error: 0.0008, lockBorder: false }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 82 }),
  prune(),
  quantize(),
  meshopt({ encoder: MeshoptEncoder, level: 'high' }),
)
await io.write(out, doc)
console.log('wrote', out)
