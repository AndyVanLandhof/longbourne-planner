import * as THREE from 'three'
import { dress } from './aperture.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Long, slightly wandering fibres run parallel to the first UV axis.
function oakGrain(random) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#dddddd'
  ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 8000; i++) {
    const x = random() * 680 - 168, y = random() * 512
    ctx.strokeStyle = random() < 0.52 ? '#31251926' : '#ffffff71'
    ctx.lineWidth = random() ** 4 * 3 + 0.45
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + 80, y + random() * 6 - 3, x + 170, y)
    ctx.stroke()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 4
  return map
}

// The architect supplied a plain wall and the first three dormer shells.
// These photo-derived details sit on the exterior, leaving the BIM intact.
// Local X runs along the drive elevation (+Z), local Z points outwards (−X).
export function addCottage(model) {
  const group = new THREE.Group()
  group.name = 'Cottage and garages · south elevation study'
  group.position.x = -22.512
  group.rotation.y = -Math.PI / 2
  let seed = 4961
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296
  const map = oakGrain(random)
  const material = (name, options) => new THREE.MeshStandardMaterial({ name, vertexColors: true, ...options })
  const oak = material('Weatherboards and carriage doors', { map, bumpMap: map, bumpScale: 0.003, roughness: 0.76 })
  const trim = material('Cottage joinery and leadwork', { roughness: 0.62 })
  const iron = material('Rainwater goods and ironmongery', { roughness: 0.39, metalness: 0.43 })
  const glass = material('Cottage glazing', { userData: { glazing: true, furnished: true } })
  const batches = new Map()
  const ink = 0x282727, lead = 0x615e5c, frame = 0xd6cfc2, beam = 0xb69d7f
  const sides = [-1, 1]

  function part(g, x, y, z, colour, surface = trim, vertical = false) {
    const p = g.attributes.position, uv = g.attributes.uv
    const c = new THREE.Color(colour)
    const rgb = new Float32Array(p.count * 3)
    if (surface === oak) {
      const u = random(), v = random()
      c.multiplyScalar(0.82 + 0.34 * random())
      for (let i = 0; i < p.count; i++) {
        const a = p.getX(i), b = p.getY(i)
        uv.setXY(i, u + (vertical ? b : a) / 2.8, v + (vertical ? a : b) / 0.85)
      }
    }
    for (let i = 0; i < p.count; i++) c.toArray(rgb, 3 * i)
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
    g.translate(x, y, z)
    if (!batches.has(surface)) batches.set(surface, [])
    batches.get(surface).push(g)
  }
  function box(x, y, z, w, h, d, colour, surface, angle = 0) {
    part(new THREE.BoxGeometry(w, h, d).rotateZ(angle), x, y, z, colour, surface, h > w)
  }
  function windowLight(x, y, z, w, h, cols, rows, paint = frame, drop = 0) {
    box(x, y, z, w + 0.07, h + 0.07, 0.07, 0x453f38)
    part(dress(new THREE.PlaneGeometry(w, h), [0, 0, drop]), x, y, z + .046, 0x3e5057, glass)
    for (let i = 0; i <= cols; i++) {
      const stile = !i || i === cols ? 0.055 : cols === 4 && i === 2 ? 0.062 : 0.019
      box(x + w * (i / cols - 0.5), y, z + 0.055, stile, h + 0.05, 0.045, paint)
    }
    for (let i = 0; i <= rows; i++) {
      box(x, y + h * (i / rows - 0.5), z + 0.056, w, !i || i === rows ? 0.054 : 0.02, 0.04, paint)
    }
    box(x, y - h / 2 - 0.045, z + 0.05, w + 0.12, 0.055, 0.15, paint)
  }
  function oculus(x, y, z, radius, paint) {
    part(dress(new THREE.CircleGeometry(radius, 48)), x, y, z, 0x28383c, glass)
    for (const scale of [0.18, 0.62, 1]) {
      part(new THREE.TorusGeometry(radius * scale, scale === 1 ? 0.034 : 0.009, 8, 48), x, y, z + 0.015, paint)
    }
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4
      box(x + 0.59 * radius * Math.cos(a), y + 0.59 * radius * Math.sin(a), z + 0.015,
        0.82 * radius, 0.018, 0.02, paint, trim, a)
    }
  }

  // Rounded, overlapping clay caps along the hips and short ridges.
  function ridge(a, b) {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b)
    const direction = to.clone().sub(from)
    const count = Math.ceil(direction.length() / 0.24)
    const length = direction.length() / count
    const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
    for (let i = 0; i < count; i++) {
      const p = from.clone().lerp(to, (i + 0.5) / count)
      const cap = new THREE.CylinderGeometry(0.051, 0.069, length + 0.019, 10)
      part(cap.applyQuaternion(rotation), p.x, p.y, p.z, random() < 0.5 ? 0x824937 : 0x915843)
    }
  }

  // Match the original hipped tile geometry, including the roof intersection.
  const hoods = []
  model.traverse(node => {
    if (!['1EF4D8DF', '8FA864CF', 'B1672DA0'].includes(node.userData.guid?.slice(0, 8))) return
    node.traverse(child => {
      if (!child.isMesh || child.material.name !== 'tiles') return
      const g = child.geometry
      for (const offset of [6.192, 9.288, 12.384]) {
        const roof = g.index ? g.toNonIndexed() : g.clone()
        roof.translate(22.512, 0, offset).rotateY(Math.PI / 2)
        hoods.push(roof)
      }
      batches.set(child.material, hoods)
    })
  })
  for (let i = 0; i < 6; i++) {
    const x = 2.704 + 3.096 * i
    const hood = x - 0.008
    ridge([hood, 5.497, -1.648], [hood, 5.497, -2.76])
    box(x, 4.055, -1.02, 1.435, 1.06, 0.18, lead)
    for (const s of sides) {
      const corner = i ? [hood + s * 0.816, 4.65, -0.965] : [hood + s * 0.745, 4.728, -1.036]
      ridge(corner, [hood, 5.497, -1.648])
      for (const z of [-1.11, -1.51, -1.91]) box(x + s * 0.729, 4.052, z, 0.027, 1.04, 0.029, 0x716d69)
      box(x + s * 0.706, 4.052, -1.58, 0.042, 1.04, 1.16, lead)
      box(x + s * 0.698, 4.042, -0.921, 0.036, 1.02, 0.038, 0x77716c)
    }
    box(x, 3.565, -0.907, 1.47, 0.119, 0.18, 0x817d79)
    box(x, i ? 4.518 : 4.589, -1.05, i ? 1.62 : 1.49, 0.081, 0.35, 0x3d3733)
    windowLight(x, 4.064, -0.9, 1.05, 0.76, 4, 3, frame, [.98, .37, .52, .14, .82, .25][i])
  }

  // A brick plinth remains visible below the lapped, silvered boarding.
  function boards(start, end, depth, colour) {
    const w = end - start, x = (start + end) / 2
    box(x, 1.19, depth / 2, w, 2.19, depth, 0x463b32)
    for (let i = 0; i < 16; i++) {
      box(x, 0.104 + i * 0.136, depth + 0.029, w, 0.013, 0.023, 0x433933)
      const g = new THREE.BoxGeometry(w, 0.133, 0.039).rotateX(-0.157)
      part(g, x, 0.168 + i * 0.136, depth + 0.013, colour, oak)
    }
  }
  boards(3.47, 10.47, 0.107, 0x938172)
  boards(10.47, 13.57, 0.025, 0x99806b)
  for (const x of [4.34, 5.8, 7.67, 11.13, 12.91]) {
    const porch = x > 10
    windowLight(x, porch ? 1.62 : 1.56, porch ? 0.076 : 0.161, porch ? 0.64 : 0.81,
      porch ? 0.78 : 1.05, 3, 3, porch ? 0x847568 : frame, porch ? 0 : .16)
  }
  box(6.737, 1.06, 0.166, 0.96, 2.17, 0.09, frame)
  box(6.737, 0.524, 0.214, 0.73, 0.752, 0.024, 0xbab2a6)
  windowLight(6.737, 1.56, 0.215, 0.74, 1.05, 3, 3)
  oculus(8.9, 1.5, 0.165, 0.523, frame)
  box(12.02, 1.052, 0.079, 1.035, 2.13, 0.117, 0x604936, oak)
  for (let i = -3; i <= 3; i++) box(12.02 + i * 0.129, 1.04, 0.15, 0.126, 2.06, 0.059, 0xbe966c, oak)
  for (const y of [0.107, 1.028, 1.978]) box(12.02, y, 0.19, 0.91, 0.14, 0.039, 0xb68e66, oak)
  oculus(12.02, 1.513, 0.189, 0.236, ink)
  for (const x of [6.35, 11.647]) {
    box(x, 0.943, 0.239, 0.043, 0.156, 0.068, ink, iron)
    box(x + 0.058, 0.973, 0.284, 0.135, 0.027, 0.025, ink, iron)
  }

  // Lead porch canopy occupies the notch in the imported eaves.
  box(12.02, -0.081, 0.46, 3.06, 0.17, 0.94, 0xb7ac97)
  box(12.02, 2.272, -0.047, 3.49, 0.175, 1.77, 0x524e49)
  box(12.02, 2.397, -0.047, 3.38, 0.099, 1.69, 0x77706c)
  // Fold the flashing down the slope, just under the tile caps either side.
  const flashing = new THREE.BoxGeometry(1, 1, 1)
  const p = flashing.attributes.position
  for (let i = 0; i < p.count; i++) {
    const rise = p.getY(i) > 0 ? 0.51 : 0
    p.setXYZ(i, Math.sign(p.getX(i)) * (1.78 + rise * 0.95), rise, p.getZ(i) > 0 ? 0.24 - rise * 0.95 : -0.87)
  }
  flashing.computeVertexNormals()
  part(flashing, 12.02, 2.342, 0, lead)
  box(12.02, 2.805, -0.46, 4.23, 0.057, 0.54, 0x867d74)
  for (const s of sides) {
    ridge([12.02 + s * 1.713, 2.36, 0.267], [12.02 + s * 2.33, 3.01, -0.35])
  }
  for (let i = -4; i <= 4; i++) {
    box(12.02 + i * 0.407, 2.449, 0.424, 0.032, 0.026, 0.72, 0x827971)
  }
  for (const x of [5.16, 8.31, 10.47, 13.57, 16.666, 19.724]) {
    const z = x === 10.47 || x === 13.57 ? 0.54 : 0.19
    box(x, -0.014, z, 0.285, 0.285, 0.285, 0xc5b597)
    box(x, 1.18, z, 0.215, 2.119, 0.224, beam, oak)
    box(x, 2.145, z, 0.274, 0.1, 0.271, beam, oak)
  }

  // Both pairs of carriage doors have a shallow elliptical head. Shape each
  // board to the arch and leave the recessed joints and dark reveal visible.
  for (const x of [15.118, 18.214]) {
    const half = 1.418, pitch = half / 12
    box(x, 1.047, 0.052, 3.05, 2.43, 0.126, beam, oak)
    const head = t => 1.668 + 0.438 * Math.sqrt(Math.max(0, 1 - (t / half) ** 2))
    for (let i = -12; i < 12; i++) {
      const a = i * pitch, b = a + pitch
      const g = new THREE.BoxGeometry(pitch - 0.005, 1, 0.053)
      const p = g.attributes.position
      for (let j = 0; j < p.count; j++) {
        p.setY(j, p.getY(j) < 0 ? -0.145 : head(p.getX(j) < 0 ? a : b))
      }
      g.computeVertexNormals()
      part(g, x + (a + b) / 2, 0, 0.168, 0xb4a491, oak, true)
    }
    for (let i = 0; i < 32; i++) {
      const a = i * Math.PI / 32, b = (i + 1) * Math.PI / 32
      const x1 = half * Math.cos(a), x2 = half * Math.cos(b)
      const y1 = head(x1), y2 = head(x2)
      box(x + (x1 + x2) / 2, (y1 + y2) / 2, 0.193, Math.hypot(x2 - x1, y2 - y1) + 0.009,
        0.042, 0.035, 0x765942, oak, Math.atan2(y2 - y1, x2 - x1))
    }
    box(x, 0.977, 0.197, 0.039, 2.25, 0.027, 0x776451, oak)
    for (const s of sides) {
      box(x + s * half, 0.76, 0.163, 0.044, 1.81, 0.098, 0x785e47, oak)
      for (const y of [0.081, 1.527]) {
        box(x + s * 1.023, y, 0.223, 0.821, 0.063, 0.032, ink, iron)
        box(x + s * 1.421, y, 0.24, 0.075, 0.175, 0.061, ink, iron)
        for (const r of [0.61, 0.85, 1.11, 1.34]) {
          part(new THREE.SphereGeometry(r === 0.61 ? 0.035 : 0.015, 8, 5), x + s * r, y, 0.238, ink, iron)
        }
      }
    }
  }
  for (const [a, b] of [[3.47, 10.38], [13.66, 20.04]]) {
    box((a + b) / 2, 2.172, 0.159, b - a, 0.127, 0.21, 0x574238, oak)
    part(new THREE.CylinderGeometry(0.067, 0.067, b - a, 12).rotateZ(Math.PI / 2),
      (a + b) / 2, 2.209, 0.285, ink, iron)
  }
  for (const x of [10.337, 13.702, 19.864]) {
    part(new THREE.CylinderGeometry(0.043, 0.043, 2.361, 12), x, 1.03, 0.287, ink, iron)
    for (const y of [0.161, 1.83]) box(x, y, 0.246, 0.105, 0.049, 0.18, ink, iron)
  }
  // One draw per finish for the whole elevation.
  for (const [surface, pieces] of batches) {
    const mesh = new THREE.Mesh(mergeGeometries(pieces), surface)
    mesh.name = pieces === hoods ? 'Additional tiled dormer roofs' : surface.name
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  }
  model.add(group)
  return group
}
