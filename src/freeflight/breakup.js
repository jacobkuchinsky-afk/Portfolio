import * as THREE from 'three'
import { terrainHeight } from './terrain.js'

// A hard crash breaks the plane apart. Procedural and cheap, done once at
// the moment of impact: the big airframe mesh is cut into about ten chunks
// (nose, front and back fuselage, inner and outer wing each side, the
// nacelles, the tail) by which region each triangle sits in. Whole
// triangles, so the cut edges come out ragged, like torn metal. Small parts
// (gear legs, fans, the rudder and elevators) go with whichever chunk
// they're over. The insides render dark, so a torn piece shows an
// interior, not a hole.
//
// Each chunk then flies on its own: it carries the plane's motion at that
// spot plus a kick outward, tumbles, bounces on the real terrain and slides
// to a stop. No collisions between pieces, which is what keeps it cheap:
// about ten extra draw calls (plus the small parts), and only after a crash.

const SPLIT_SIZE = 15 // metres: a mesh bigger than this gets cut up; smaller ones go whole
const GRAVITY = 9.81
const BOUNCE = 0.3
const GROUND_FRICTION = 1.4 // 1/s, sliding along the ground
const GROUND_SPIN = 2.2 // 1/s, tumbling stops on the ground
const AIR_DRAG = 0.04 // 1/s
const MAIN = 'front' // the chunk the camera, fire and smoke stay with
// Where <Smoke> burns from, in model space (the near wing engine's nacelle):
// lined up on the main chunk, so the wreck's fire sits on it and not wherever
// the tumbling chunk's frame would put that spot (often underground)
const FIRE_AT = new THREE.Vector3(5.7, 2.9, 8.8)
const FIRE_ABOVE = 1.5 // metres over the main chunk's middle

// Which piece a point (model space: nose +x, up +y, right wing +z) belongs to
function region(c) {
  const az = Math.abs(c.z)
  const side = c.z < 0 ? 'L' : 'R'
  if (c.x < -15.5) return 'tail'
  if (az > 6.3 && az < 10.3 && c.y < 4.6 && c.x > 2 && c.x < 16) return `nac${side}`
  if (az > 3.4 && c.y < 9) return `${az < 14 ? 'wingIn' : 'wingOut'}${side}`
  if (c.x > 17) return 'nose'
  if (c.x > 0) return 'front'
  return 'rear'
}

// The same material, but double-sided with its back faces dark: the inside of a torn piece
const insides = new Map()
function inside(material) {
  if (!insides.has(material)) {
    const m = material.clone()
    m.side = THREE.DoubleSide
    m.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        '#include <dithering_fragment>\n  if (!gl_FrontFacing) gl_FragColor.rgb *= 0.12;',
      )
    }
    m.customProgramCacheKey = () => 'torn-inside'
    insides.set(material, m)
  }
  return insides.get(material)
}

// Copy the given triangles of a geometry into a new, non-indexed one
function pick(geometry, triangles) {
  const index = geometry.index
  const out = new THREE.BufferGeometry()
  for (const [name, attr] of Object.entries(geometry.attributes)) {
    const size = attr.itemSize
    const array = new Float32Array(triangles.length * 3 * size)
    let o = 0
    for (const t of triangles) {
      for (let k = 0; k < 3; k++) {
        const i = index ? index.getX(t * 3 + k) : t * 3 + k
        array[o++] = attr.getX(i)
        if (size > 1) array[o++] = attr.getY(i)
        if (size > 2) array[o++] = attr.getZ(i)
        if (size > 3) array[o++] = attr.getW(i)
      }
    }
    out.setAttribute(name, new THREE.BufferAttribute(array, size))
  }
  return out
}

const rand = (a, b) => a + Math.random() * (b - a)
const v3 = new THREE.Vector3()
const box = new THREE.Box3()

// Break the plane (`root`: the model's root, model space = its local
// space) apart. `motion`: { v: world velocity, w: world rotation rate,
// cg: world centre of gravity, impact: m/s }. Returns the wreck, to step
// with updateBreakup() and clear with clearBreakup()
export function breakApart(scene, root, motion) {
  root.updateWorldMatrix(true, true)
  const toModel = root.matrixWorld.clone().invert()
  const parts = new Map() // region → [{ geometry, material, matrix (model space), shared }]
  const add = (name, piece) => {
    if (!parts.has(name)) parts.set(name, [])
    parts.get(name).push(piece)
  }
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()

  root.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.visible || !mesh.geometry?.attributes.position) return
    const matrix = toModel.clone().multiply(mesh.matrixWorld) // mesh → model space
    const geometry = mesh.geometry
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    box.copy(geometry.boundingBox).applyMatrix4(matrix)
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
    if (box.getSize(v3).length() < SPLIT_SIZE) {
      // Small: whole, with whichever piece it's over
      add(region(box.getCenter(v3)), { geometry, material, matrix, shared: true })
      return
    }
    // Big: sort its triangles into the pieces by where their middles are
    const pos = geometry.attributes.position
    const index = geometry.index
    const count = (index ? index.count : pos.count) / 3
    const sorted = new Map()
    for (let t = 0; t < count; t++) {
      const at = (k) => (index ? index.getX(t * 3 + k) : t * 3 + k)
      a.fromBufferAttribute(pos, at(0)).applyMatrix4(matrix)
      b.fromBufferAttribute(pos, at(1)).applyMatrix4(matrix)
      c.fromBufferAttribute(pos, at(2)).applyMatrix4(matrix)
      const name = region(a.add(b).add(c).divideScalar(3))
      if (!sorted.has(name)) sorted.set(name, [])
      sorted.get(name).push(t)
    }
    for (const [name, triangles] of sorted) {
      const piece = pick(geometry, triangles)
      piece.applyMatrix4(matrix)
      add(name, { geometry: piece, material, matrix: new THREE.Matrix4(), shared: false })
    }
  })

  const group = new THREE.Group()
  group.name = 'wreck'
  const chunks = []
  const wWorld = motion.w
  for (const [name, pieces] of parts) {
    // The chunk's middle, model space
    box.makeEmpty()
    for (const p of pieces) {
      if (!p.geometry.boundingBox) p.geometry.computeBoundingBox()
      box.union(new THREE.Box3().copy(p.geometry.boundingBox).applyMatrix4(p.matrix))
    }
    const center = box.getCenter(new THREE.Vector3())
    const radius = Math.max(1, box.getSize(new THREE.Vector3()).length() / 2)
    const chunk = new THREE.Group()
    const toCenter = new THREE.Matrix4().makeTranslation(-center.x, -center.y, -center.z)
    for (const p of pieces) {
      const mesh = new THREE.Mesh(p.geometry, inside(p.material))
      mesh.matrixAutoUpdate = false
      mesh.matrix.copy(toCenter).multiply(p.matrix)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.userData.shared = p.shared
      chunk.add(mesh)
    }
    // Where it is now, in the world
    const world = root.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(center.x, center.y, center.z))
    world.decompose(chunk.position, chunk.quaternion, chunk.scale)
    // Its motion: the plane's at that spot, and a kick outward (more, the harder it hit)
    const r = chunk.position.clone().sub(motion.cg)
    const velocity = motion.v.clone().add(new THREE.Vector3().crossVectors(wWorld, r))
    const hard = THREE.MathUtils.clamp((motion.impact - 25) / 120, 0.15, 1)
    const out = r.lengthSq() > 1 ? r.clone().normalize() : new THREE.Vector3(rand(-1, 1), 0, rand(-1, 1)).normalize()
    out.y = Math.abs(out.y) + 0.7
    velocity.addScaledVector(out.normalize(), rand(4, 16) * hard * (name === MAIN ? 0.3 : 1))
    const spin = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(0.6, 2.4) * hard * (name === MAIN ? 0.4 : 1))
    group.add(chunk)
    chunks.push({ name, object: chunk, center, radius, velocity, spin, settled: false })
  }
  scene.add(group)
  root.visible = false
  // Its heading as it hit, level: the frame the fire and the camera keep
  const ahead = new THREE.Vector3(1, 0, 0).transformDirection(root.matrixWorld)
  const heading = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-ahead.z, ahead.x))
  return { group, chunks, root, heading, main: chunks.find((ch) => ch.name === MAIN) ?? chunks[0] }
}

const dq = new THREE.Quaternion()
const axis = new THREE.Vector3()

export function updateBreakup(wreck, dt) {
  if (!wreck || dt <= 0) return
  for (const ch of wreck.chunks) {
    if (ch.settled) continue
    const o = ch.object
    ch.velocity.y -= GRAVITY * dt
    ch.velocity.multiplyScalar(Math.exp(-AIR_DRAG * dt))
    o.position.addScaledVector(ch.velocity, dt)
    const rate = ch.spin.length()
    if (rate > 0) {
      dq.setFromAxisAngle(axis.copy(ch.spin).divideScalar(rate), rate * dt)
      o.quaternion.premultiply(dq)
    }
    // On the ground: it bounces, slides and stops tumbling. (Its bottom is
    // taken as a little under its middle, so pieces lie half bedded in)
    const ground = terrainHeight(o.position.x, o.position.z)
    const bottom = o.position.y - ch.radius * 0.35
    if (bottom < ground) {
      o.position.y += ground - bottom
      if (ch.velocity.y < 0) ch.velocity.y *= -BOUNCE
      const slide = Math.exp(-GROUND_FRICTION * dt)
      ch.velocity.x *= slide
      ch.velocity.z *= slide
      ch.spin.multiplyScalar(Math.exp(-GROUND_SPIN * dt))
      if (ch.velocity.lengthSq() < 0.3 && ch.spin.lengthSq() < 0.01) ch.settled = true
    }
  }
}

// A model frame (origin, attitude) for the camera, the fire and the smoke to
// follow: level, on the heading it hit at, placed so the fire burns just
// over the main chunk's middle wherever it ends up
export function wreckFrame(wreck, origin, quaternion) {
  quaternion.copy(wreck.heading)
  origin.copy(FIRE_AT).applyQuaternion(quaternion).negate().add(wreck.main.object.position)
  origin.y += FIRE_ABOVE
}

export function clearBreakup(wreck) {
  if (!wreck) return
  wreck.group.removeFromParent()
  wreck.group.traverse((o) => {
    if (o.isMesh && !o.userData.shared) o.geometry.dispose()
  })
  wreck.root.visible = true
}
