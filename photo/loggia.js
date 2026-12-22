import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { sin, cos, PI } = Math

// The Archicad set already includes the cane chairs, tables, crockery, mirrors
// and pots. Dress those pieces in place, keeping the centre bay open.
export function dressLoggia(model) {
  const group = new THREE.Group()
  group.name = 'Spring loggia'
  if (!model.children.some(n => n.userData.guid?.startsWith('804D5C41'))) return group
  let seed = 346
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const batches = new Map()
  function add(material, geometry, x, y, z, tint = 0xffffff) {
    geometry.translate(x, y, z)
    const color = new THREE.Color(tint), count = geometry.attributes.position.count
    const rgb = new Float32Array(count * 3)
    for (let i = 0; i < count; ++i) color.toArray(rgb, i * 3)
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
    if (!batches.has(material)) batches.set(material, [])
    batches.get(material).push(geometry)
  }
  function surface(options = {}) {
    return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78, ...options })
  }
  function paint(size, draw) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    draw(canvas.getContext('2d'))
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    return texture
  }
  const matte = surface()
  const bronze = surface({ color: 0x554132, roughness: .39, metalness: .73 })
  const light = surface({ emissive: 0xffbb6a, emissiveIntensity: 3.8 })
  const shadow = new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, vertexColors: true,
    map: paint(64, c => {
      const gradient = c.createRadialGradient(32, 32, 0, 32, 32, 32)
      gradient.addColorStop(0, '#241403a0')
      gradient.addColorStop(.53, '#24140360')
      gradient.addColorStop(1, '#24140300')
      c.fillStyle = gradient
      c.fillRect(0, 0, 64, 64)
    })
  })
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d)
  const disc = (r, h, base = r) => new THREE.CylinderGeometry(r, base, h, 24)
  const shade = (x, y, z, w, d = w) =>
    add(shadow, new THREE.PlaneGeometry(w, d).rotateX(-PI / 2), x, y + .003, z)

  // The soffit climbs two degrees from the piers towards the rear wall.
  const oak = paint(512, c => {
    c.fillStyle = '#b47d52'
    c.fillRect(0, 0, 512, 512)
    for (let j = 0; j < 1800; ++j) {
      const v = random() * 512
      c.strokeStyle = random() < .52 ? '#5024090e' : '#ffe1b414'
      c.lineWidth = random() * 3
      c.beginPath()
      c.moveTo(0, v)
      c.bezierCurveTo(190, v - random() * 9, 370, v + random() * 12, 512, v)
      c.stroke()
    }
  })
  oak.wrapS = oak.wrapT = THREE.RepeatWrapping
  const boards = surface({ map: oak, bumpMap: oak, bumpScale: .003 })
  const pitch = PI / 90
  const soffit = z => 2.607 + (z + 5.645) * Math.tan(pitch)
  for (let i = 0; i < 67; ++i) {
    const x = -15.724 + i * .18
    const panel = box(4.106, .022, .174).rotateY(PI / 2).rotateX(-pitch)
    const uv = panel.attributes.uv, offset = random()
    for (let j = 0; j < uv.count; ++j) uv.setXY(j, uv.getX(j) + offset, uv.getY(j) * .17 + offset)
    add(boards, panel, x, soffit(-3.49) - .012, -3.49, new THREE.Color().setScalar(.86 + random() * .41))
    add(matte, box(4.106, .005, .007).rotateY(PI / 2).rotateX(-pitch), x - .09, soffit(-3.49) - .014, -3.49, 0x482614)
  }
  for (const x of [-5.36, -7.86, -10.32, -12.76, -15.18]) {
    for (const z of [-4.59, -2.37]) {
      add(bronze, disc(.056, .014).rotateX(-pitch), x, soffit(z) - .027, z)
      add(light, disc(.032, .005).rotateX(-pitch), x, soffit(z) - .035, z)
    }
  }
  // Narrow lanterns fit between the three doors. Warm glass catches the
  // daylight without a dynamic light and shadow pass for every fitting.
  const glazing = surface({ color: 0xffcf87, roughness: .16, transparent: true, opacity: .22, depthWrite: false })
  for (const x of [-4.01, -7.857, -11.557, -15.48]) {
    const z = -1.565
    add(bronze, box(.097, .41, .025), x, 1.71, -1.45)
    for (const y of [1.58, 1.841]) add(bronze, box(.187, .017, .187), x, y, z)
    for (const dx of [-.078, .078]) {
      for (const dz of [-.078, .078]) add(bronze, box(.012, .263, .012), x + dx, 1.71, z + dz)
    }
    add(bronze, new THREE.CylinderGeometry(.039, .143, .086, 4).rotateY(PI / 4), x, 1.89, z)
    add(bronze, disc(.018, .063, .031), x, 1.96, z)
    add(bronze, disc(.03, .075), x, 1.62, z)
    add(light, new THREE.SphereGeometry(.036, 12, 9).scale(1, 1.8, 1), x, 1.711, z)
    add(glazing, box(.155, .241, .155), x, 1.71, z)
  }
  const mirror = surface({ color: 0xd5dbce, metalness: .94, roughness: .085, envMapIntensity: 1.65 })
  for (const [x, z, r, side] of [[-3.79, -3.923, .3, -1], [-3.79, -2.623, .4, -1],
    [-15.784, -3.923, .4, 1], [-15.784, -2.623, .25, 1]]) {
    add(bronze, new THREE.TorusGeometry(r, .018, 8, 48).rotateY(PI / 2), x + side * .009, 1.2 + r, z)
    add(mirror, new THREE.CircleGeometry(r, 48).rotateY(side * PI / 2), x + side * .006, 1.2 + r, z)
  }

  // Jute weave, with a bound edge and small variations along each thread.
  const jute = paint(512, c => {
    c.fillStyle = '#a98153'
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 512; i += 2) {
      c.fillStyle = random() < .5 ? '#58310f52' : '#ffe5a868'
      c.fillRect(i, 0, 1, 512)
      c.fillRect(0, i, 512, 1)
    }
    c.strokeStyle = '#69462c'
    c.lineWidth = 4
    c.strokeRect(6, 6, 500, 500)
    c.strokeRect(17, 17, 478, 478)
  })
  add(surface({ map: jute, bumpMap: jute, bumpScale: .003 }), box(4.34, .021, 3.26), -6.14, -.01, -3.54)
  shade(-6.46, .001, -3.72, 3.3, 1.96)
  shade(-4.3, .001, -4.15, 1.52, 3.1)
  shade(-12.61, -.02, -3.31, 5.05, 2.78)
  const ticking = paint(128, c => {
    c.fillStyle = '#e5d6bc'
    c.fillRect(0, 0, 128, 128)
    for (let i = 0; i < 128; i += 32) {
      c.fillStyle = '#6c7355'
      c.fillRect(i, 0, 15, 128)
      c.fillRect(i + 18, 0, 1, 128)
    }
  })
  const stripe = surface({ map: ticking, roughness: .98 })
  // Linen runner and folded napkins between the existing place settings.
  const linen = paint(256, c => {
    c.fillStyle = '#d9c6a6'
    c.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 256; i += 3) {
      c.fillStyle = '#fff8e353'
      c.fillRect(i, 0, 1, 256)
      c.fillStyle = '#54341235'
      c.fillRect(0, i, 256, 1)
    }
    for (const y of [5, 10, 244, 249]) {
      c.fillStyle = '#83674d'
      c.fillRect(0, y, 256, 2)
    }
  })
  const flax = surface({ map: linen, bumpMap: linen, bumpScale: .001 })
  add(flax, box(2.69, .003, .32), -12.607, .752, -3.376)
  for (const x of [-13.49, -12.6, -11.71]) {
    for (const z of [-3.723, -3.019]) {
      add(flax, box(.238, .018, .138), x, .761, z)
      add(bronze, new THREE.TorusGeometry(.077, .006, 6, 28).scale(1, .29, 1).rotateY(PI / 2), x, .762, z)
    }
  }
  // Gently pinched corners on the back cushions of the rattan chairs.
  for (const [i, x] of [-5.377, -6.327, -7.277].entries()) {
    const pad = new THREE.SphereGeometry(1, 20, 14)
    const p = pad.attributes.position
    const puff = v => Math.sign(v) * Math.pow(Math.abs(v), .61)
    for (let j = 0; j < p.count; ++j) {
      const dx = puff(p.getX(j)), dy = puff(p.getY(j))
      p.setXYZ(j, dx * (.183 + .017 * dy * dy), dy * (.158 + .024 * dx * dx), p.getZ(j) * .077)
    }
    pad.computeVertexNormals()
    pad.rotateX(.25).rotateZ((i - 1) * .18)
    add(i === 1 ? stripe : matte, pad, x, .553, -2.243, i === 1 ? 0xffffff : 0x824456)
    shade(x, .001, -2.44, 1.2, 1)
  }
  for (const [x, z] of [[-7.827, -4.161], [-7.827, -3.361], [-6.827, -4.761], [-5.827, -4.761]]) {
    shade(x, .001, z, .93)
  }
  for (const [i, cover] of [0x304a4c, 0x725040, 0x6d795b].entries()) {
    const y = .35 + .037 * i
    for (const h of [0, .034]) add(matte, box(.35, .003, .225).rotateY(i * .06), -7, y + h, -3.47, cover)
    add(matte, box(.343, .032, .218).rotateY(i * .06), -7, y + .017, -3.47, 0xf5e6ca)
  }

  // Turned terracotta sleeves sit around the four architect's pots. The
  // sprigs use folded, two-sided leaves to stay solid from any direction.
  const stems = surface({ side: THREE.DoubleSide })
  const leaves = [], colors = []
  function blade(x, y, z, angle, reach, h, width, tint) {
    const dx = cos(angle), dz = sin(angle)
    const c = new THREE.Color(tint).multiplyScalar(.6 + random() * .74)
    const vertex = (t, w, bend) => {
      leaves.push(x + dx * reach * t - dz * width * w, y + h * t + bend * width, z + dz * reach * t + dx * width * w)
      colors.push(c.r, c.g, c.b)
    }
    for (const side of [-1, 1]) {
      vertex(0, 0, 0); vertex(.58, side, .84); vertex(.52, 0, 1.21)
      vertex(.52, 0, 1.21); vertex(.58, side, .84); vertex(1, 0, 0)
    }
  }
  // A lilac floret has a dark throat and four pale lobes. Rotate the cup
  // gradually towards the sky at the tip of each flower panicle.
  function floret(x, y, z, a, tilt, size, tint) {
    const c = new THREE.Color(tint).multiplyScalar(.75 + random() * .72)
    const spin = random() * PI * .5
    const petal = (angle, depth, edge) => {
      const u = size * sin(angle) * edge, v = size * cos(angle) * edge
      const radial = size * depth * cos(tilt) - v * sin(tilt)
      leaves.push(x + cos(a) * radial - sin(a) * u, y + size * depth * sin(tilt) + v * cos(tilt), z + sin(a) * radial + cos(a) * u)
      const lightness = edge ? 1.16 : .5
      colors.push(c.r * lightness, c.g * lightness, c.b * lightness)
    }
    for (let k = 0; k < 4; k++) {
      const b = spin + k * PI / 2
      for (const side of [-1, 1]) {
        petal(0, 0, 0); petal(b + .63 * side, .68, .8); petal(b, .73, 1)
      }
    }
  }
  function vessel(x, y, z, r, h, tint) {
    const profile = [[0, 0], [.68, 0], [.69, .12], [.92, .83], [1, .85], [1, .98],
      [.98, 1], [.88, 1], [.87, .88], [0, .88]].map(([u, v]) => new THREE.Vector2(u * r, v * h))
    add(matte, new THREE.LatheGeometry(profile, 32), x, y, z, tint)
    add(matte, disc(r * .87, .01), x, y + h * .88, z, 0x443027)
    shade(x, y, z, r * 3.8)
  }
  for (const [x, z] of [[-4.021, -6.512], [-7.857, -6.425], [-11.557, -6.425], [-15.141, -6.425]]) {
    vessel(x, -.15, z, .256, .472, 0xb56742)
    for (let i = 0; i < 245; ++i) {
      const a = i * 2.4, reach = random() * .315
      blade(x + .106 * cos(a), .268, z + .106 * sin(a), a + random() - .5,
        reach, (.44 + random() * .44) * (1 - reach * 2.44), .013 + random() * .026, i % 3 ? 0x738346 : 0x435f39)
    }
  }
  // Lilacs on the dining table and a small herb pot beside the books.
  for (const [x, y, z, s, tint] of [[-12.615, .751, -3.316, 1, 0x8e916a], [-5.59, .351, -3.43, .64, 0xb68c68]]) {
    vessel(x, y, z, .129 * s, .232 * s, tint)
    for (let i = 0; i < 54; ++i) {
      const a = i * 2.4, reach = (.09 + random() * .18) * s
      blade(x, y + .206 * s, z, a, reach, (.04 + random() * .245) * s, .036 * s, 0x4f6b37)
    }
    for (let i = 0; i < 15; ++i) {
      const a = i * 2.4, reach = .19 * s * Math.sqrt(i / 15)
      const h = (.44 + random() * .116) * s - reach * .57
      blade(x, y + .2 * s, z, a, reach, h - .2 * s, .006 * s, 0x658134)
      for (let j = 0; j < 52; ++j) {
        const t = random(), r = .057 * (1 - .6 * t) * s, b = j * 2.4
        const dx = x + cos(a) * reach + cos(b) * r, dz = z + sin(a) * reach + sin(b) * r
        floret(dx, y + h + t * .115 * s, dz, b, .1 + t, (.012 + random() * .011) * s, i % 3 ? 0xbf87ab : 0xe7ced9)
      }
    }
  }
  // The two OBJ-30 planters at the west doors sit just outside the
  // opening. Dress their existing stems with white flowers and leaves.
  for (const x of [-.957, 2.757]) {
    const z = -11.083
    vessel(x, -.15, z, .229, .31, 0xac6949)
    for (let j = 0; j < 96; j++) {
      const a = 2.4 * j, r = .1 + random() * .17
      blade(x, .17 + .42 * random(), z, a, r, .19 - r * .96, .038,
        [0x47562c, 0x738040, 0x7c9235, 0x879544][j % 4])
    }
    for (let j = 0; j < 7; j++) {
      const a = 2.4 * j, reach = Math.sqrt(j / 7) * .231
      const y = .69 - reach * .78
      blade(x, .15, z, a, reach, y - .15, .008, 0x566b39)
      for (let k = 0; k < 44; k++) {
        const b = k * 2.4, r = .082 * Math.sqrt(k / 44)
        floret(x + reach * cos(a) + r * cos(b), y + .06 - .84 * r, z + reach * sin(a) + r * sin(b),
          b, 1.4 - 14 * r, .019, k % 2 ? 0xfff4dc : 0xeee2af)
      }
    }
  }
  const foliage = new THREE.BufferGeometry()
  foliage.setAttribute('position', new THREE.Float32BufferAttribute(leaves, 3))
  foliage.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  foliage.computeVertexNormals()
  batches.set(stems, [foliage])
  for (const [material, parts] of batches) {
    const geometry = parts.length === 1 ? parts[0] : mergeGeometries(parts)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.receiveShadow = true
    mesh.castShadow = !material.transparent && material !== light
    group.add(mesh)
  }
  return group
}
