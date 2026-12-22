import { variation } from './samples.js'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// The barn already has overlapping individual tiles in the export. Only the
// plain pitched planes on the existing buildings need courses drawn on them.
// Both get the same fired clay, dark weathering and small islands of lichen.
function clayMaps(courses, sample) {
  const detail = variation(sample)
  const size = courses ? 1024 : 512
  const colour = new Uint8ClampedArray(size * size * 4)
  const relief = new Uint8ClampedArray(colour.length)
  let seed = 1471
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const field = Float32Array.from({ length: 256 * 256 }, () => random() - .5)
  function noise(x, y, period) {
    const u = x / period, v = y / period
    const i = Math.floor(u), j = Math.floor(v), mask = size / period - 1
    const a = i & mask, b = (i + 1) & mask, c = (j & mask) * 256, d = ((j + 1) & mask) * 256
    return (1 - v + j) * ((1 - u + i) * field[a + c] + (u - i) * field[b + c])
      + (v - j) * ((1 - u + i) * field[a + d] + (u - i) * field[b + d])
  }

  for (let y = 0; y < size; ++y) {
    for (let x = 0; x < size; ++x) {
      const patch = noise(x, y, size / 8), stain = noise(x, y, size / 32)
      const grit = noise(x, y, size / 128) + .67 * noise(x, y, size / 256) + .38 * (random() - .5)
      const lichen = Math.min(1, Math.max(0, 6 * (stain + .52 * grit + .33 * patch - .49)))
      let shade = 1, height = 138, firing = 36 * stain
      if (courses) {
        // 32 by 32 staggered plain tiles, 169 mm wide with 70 mm vertical
        // gauge. The bottom arrises bow a little and cast a recessed line.
        const v = (y + 2.5 * stain + .9 * grit) / 32
        const row = Math.floor(v)
        const u = (x + 2 * patch + .85 * grit) / 32 + .5 * (row & 1)
        const col = Math.floor(u)
        const across = u - col, up = v - row
        const joint = Math.min(across, 1 - across)
        firing = 57 * field[(row & 31) * 256 + (col & 31)]
        const lap = Math.min(1, up * 18, (1 - up) * 4.5)
        const face = Math.min(1, joint * 18)
        shade = (.43 + .57 * lap) * (.64 + .36 * face)
        if (up > .035 && up < .125) shade *= 1.29
        height = 42 + face * (38 * lap + 106 * (1 - up) + 65 * joint)
      }
      const wear = .53 * detail(x*.21,y*.16) + 31 * patch + 29 * stain + 28 * grit
      const i = (y * size + x) * 4
      colour[i] = (102 + wear + firing + 48 * lichen) * shade
      colour[i + 1] = (62 + .75 * wear + .42 * firing + 68 * lichen) * shade
      colour[i + 2] = (50 + .48 * wear + .12 * firing + 26 * lichen) * shade
      relief[i] = height + 32 * grit + 29 * lichen
      relief[i + 1] = 201 + 25 * patch + 34 * grit + 31 * lichen
      colour[i + 3] = relief[i + 3] = 255
    }
  }
  function texture(data) {
    const t = new THREE.DataTexture(new Uint8Array(data.buffer), size, size)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    // Reuse the metre projection from finishes.js, which spans 16 courses.
    if (courses) t.repeat.setScalar(.5)
    t.magFilter = THREE.LinearFilter
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.generateMipmaps = true
    t.anisotropy = 8
    t.needsUpdate = true
    return t
  }
  const map = texture(colour), bumpMap = texture(relief)
  map.colorSpace = THREE.SRGBColorSpace
  return { map, bumpMap, roughnessMap: bumpMap, bumpScale: courses ? .017 : .004 }
}

function roofTrim() {
  const group = new THREE.Group()
  group.name = 'Clay ridge tiles, flashing and gutters'
  const clay = [], metal = []
  const up = new THREE.Vector3(0, 1, 0)
  const tones = [0x825039, 0x9b643e, 0x8c5237, 0x70463b, 0x724436, 0xa7774c, 0x905437]
  let seed = 844
  function ridge(from, to, radius = .108) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to)
    const axis = b.clone().sub(a)
    const count = Math.ceil(axis.length() / .32), length = axis.length() / count
    const rotation = new THREE.Quaternion().setFromUnitVectors(up, axis.normalize())
    for (let i = 0; i < count; ++i) {
      const p = a.clone().lerp(b, (i + .5) / count)
      const cap = new THREE.CylinderGeometry(radius * .84, radius, length + .015, 10)
      cap.applyQuaternion(rotation).translate(p.x, p.y, p.z)
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const color = new THREE.Color(tones[seed % tones.length])
      const tint = new Float32Array(cap.attributes.position.count * 3)
      for (let j = 0; j < tint.length; j += 3) color.toArray(tint, j)
      cap.setAttribute('color', new THREE.BufferAttribute(tint, 3))
      clay.push(cap)
    }
  }
  function strip(x, y, z, w, h, d, pitch = 0) {
    metal.push(new THREE.BoxGeometry(w, h, d).rotateX(pitch).translate(x, y, z))
  }

  // The outer hips are in house.js. Complete the two inner hips, the
  // ridge returns and the front of the cottage over the conservatory.
  for (const [hip, end, wing] of [[-43.838, -40.505, -47.171], [-26.934, -30.267, -23.601]]) {
    ridge([end, 6.54, -11.489], [hip, 10.04, -8.156])
    ridge([hip, 10.04, -8.156], [hip, 10.04, .794])
    strip((end + wing) / 2, 6.445, -11.517, 6.68, .111, .117)
    strip(end, 6.445, -10.31, .116, .111, 2.43)
  }
  for (const z of [-5.806, .794]) ridge([-43.838, 10.04, z], [-26.934, 10.04, z])
  for (const x of [-20.875, -15.487]) ridge([x, 4.364, -1.184], [-18.181, 7.227, 1.51])
  for (const x of [-37.269, -33.499]) {
    ridge([x, 9.474, -7.631], [x, 9.474, -6.349], .073)
    strip(x, 8.643, -8.256, 1.56, .097, .121)
  }
  for (const z of [-6.406, -3.681, -.956]) {
    ridge([-45.659, 9.474, z], [-44.377, 9.474, z], .073)
    strip(-46.28, 8.643, z, .121, .097, 1.56)
  }
  for (const x of [-38.731, -32.042]) strip(x, 6.445, -9.17, 3.58, .111, .117)

  // Lead aprons sweep onto the west slope at the feet of the stacks.
  for (const [x, z] of [[-40.55, -6.698], [-30.212, -6.598]]) {
    const y = 10.04 + (z + 5.806) * 1.05
    strip(x, y + .081, z, .799, .225, .043)
    strip(x, y - .053, z - .089, .847, .033, .288, -.81)
    for (const s of [-1, 1]) {
      strip(x + .374 * s, 10.111, -5.432, .041, .174, .783)
      strip(x + .374 * s, y + (10.04 - y) / 2 + .082, (z - 5.806) / 2, .041, .159, (10.04 - y) * 1.39, -.81)
    }
  }
  for (const [pieces, props] of [[clay, { vertexColors: true, roughness: .84 }],
    [metal, { color: 0x433e39, roughness: .54, metalness: .38 }]]) {
    const mesh = new THREE.Mesh(mergeGeometries(pieces), new THREE.MeshStandardMaterial(props))
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  }
  return group
}

export function roofDetails(model, sample) {
  const group = roofTrim()
  const materials = new Set()
  model.traverse(node => {
    if (node.material?.name === 'tiles' || node.material?.name === 'barn tiles') materials.add(node.material)
  })
  const textures = [...materials].map(material => {
    const { map, bumpMap, roughnessMap, bumpScale } = material
    const original = { map, bumpMap, roughnessMap, bumpScale }
    return { material, original, upgraded: clayMaps(material.name === 'tiles', sample) }
  })
  group.visible = false
  return {
    group,
    set(enabled) {
      group.visible = enabled
      for (const { material, original, upgraded } of textures) {
        Object.assign(material, enabled ? upgraded : original)
      }
    }
  }
}
