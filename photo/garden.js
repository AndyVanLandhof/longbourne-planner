import * as THREE from 'three'

// An illustrative landscape around the existing site mesh. All distances are
// in metres. No bitmaps, survey data or additional requests are required.
const { sin, cos, PI } = Math
const { smoothstep } = THREE.MathUtils
const turfLevel = -0.121

function paint(size, draw) {
  const canvas = document.createElement('canvas')
  canvas.height = canvas.width = size
  draw(canvas.getContext('2d'))
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

// A spray of leaves, lit from above. Each cloud is made from small, irregular
// sprays so daylight gets through the crown.
function spray(random) {
  return paint(512, c => {
    const dot = (x, y, radius, tone) => {
      c.fillStyle = `hsl(50, 5%, ${tone}%)`
      c.beginPath()
      c.ellipse(x, y, radius, radius * 0.55, random() * PI, 0, PI * 2)
      c.fill()
    }
    for (let i = 0; i < 70; i++) {
      const a = random() * PI * 2, r = Math.sqrt(random()) * 191
      const x = 256 + cos(a) * r, y = 256 + sin(a) * r
      const light = 63 - y * 0.075 + random() * 36
      c.strokeStyle = '#444034'
      c.lineWidth = 0.65
      c.beginPath()
      c.moveTo(256, 285)
      c.quadraticCurveTo(x, (y + 335) / 2, x, y)
      c.stroke()
      for (let j = 0; j < 68; j++) {
        const angle = random() * 2 * PI, size = random() * 53
        const dy = sin(angle) * size
        dot(x + cos(angle) * size, y + dy, 2.1 + random() * 6, light - dy * 0.38 + random() * 25)
      }
    }
    // Give clear texels neutral colour. Otherwise black fringes appear around
    // the outer leaves as the texture reduces to its smaller mip levels.
    c.globalCompositeOperation = 'destination-over'
    c.fillStyle = 'rgba(174,174,174,0.012)'
    c.fillRect(0, 0, 512, 512)
  })
}

// Fine grass, upright spires and clusters of pale flowers. These are local
// canvas textures only, and stay legible in the distance through mipmaps.
function flowers(random, purple) {
  return paint(256, c => {
    c.lineCap = 'round'
    for (let i = 0; i < 190; i++) {
      const x = 128 + (random() - 0.5) * 237
      const y = 85 + Math.abs(x - 128) * 0.53 + random() * 88
      c.strokeStyle = `hsl(${72 + random() * 30}, 35%, ${21 + random() * 27}%)`
      c.lineWidth = 1 + random() * 5
      c.beginPath()
      c.moveTo(50 + random() * 156, 256)
      c.quadraticCurveTo(128, y + random() * 48, x, y)
      c.stroke()
    }
    for (let i = 0; i < 26; i++) {
      const x = 22 + random() * 212, y = 64 + Math.abs(x - 128) * 0.31 + random() * 90
      c.lineWidth = 1.8
      c.strokeStyle = '#809446'
      c.beginPath()
      c.moveTo((x + 128) / 2, 256)
      c.lineTo(x, y)
      c.stroke()
      for (let j = 0; j < 20; j++) {
        const dy = random(), dx = (random() - 0.5) * (purple ? 11 - 7 * dy : 21)
        c.fillStyle = `hsl(${purple ? 263 : 50}, 48%, ${(purple ? 57 : 76) + random() * 23}%)`
        c.beginPath()
        c.arc(x + dx, y - dy * (purple ? 56 : 14), 1.2 + random() * 3, 0, PI * 2)
        c.fill()
      }
    }
  })
}

// A mostly flat garden, rising gently into layered ridges beyond the site.
// The raised lawns have exposed edges in the authoring model.
function level(x, z) {
  const distance = Math.hypot(x + 14, z)
  const bank = smoothstep(x, 16, 18) * (1 - smoothstep(x, 38, 47)) * (1 - smoothstep(Math.abs(z), 32, 39))
  const ridge = 0.46 + 0.18 * sin(x / 23) + 0.14 * cos(z / 38) + 0.23 * sin((x + z) / 53)
  return -0.218 + 0.64 * bank + smoothstep(distance, 65, 245) * 45 * ridge
}

function ground(model) {
  // Keep the landscape entirely out of the sunken rooms, pool and stairs.
  const lower = new THREE.Box3()
  let lawn
  model.traverse(mesh => {
    if (!mesh.isMesh) return
    if (mesh.material.name === 'grass') lawn = mesh.material
    const layer = mesh.userData.layer || mesh.parent?.userData.layer
    if (layer !== 'A_FLOOR') return
    const bounds = new THREE.Box3().setFromObject(mesh)
    if (bounds.min.y < -2) lower.union(bounds)
  })
  const coords = (lo, hi) => {
    const values = new Set()
    for (let i = -75; i <= 75; i++) {
      values.add(i * (Math.abs(i) < 31 ? 2 : 2 + (Math.abs(i) - 30) * 0.115))
    }
    if (lo < hi) { values.add(lo); values.add(hi) }
    return [...values].sort((a, b) => a - b)
  }
  const xs = coords(lower.min.x, lower.max.x), zs = coords(lower.min.z, lower.max.z)
  const positions = [], uv = [], indices = []
  // The flat and sloping sections share turf UVs with the existing grass.
  const vertex = (x, y, z) => {
    positions.push(x, y, z)
    uv.push(x / 4.8, z / 4.8)
  }
  zs.forEach((z, j) => xs.forEach((x, i) => {
    const k = j * xs.length + i, l = k + xs.length
    vertex(x, level(x, z), z)
    if (j >= zs.length - 1 || i >= xs.length - 1) return
    if (x >= lower.min.x && x < lower.max.x && z >= lower.min.z && z < lower.max.z) return
    indices.push(k, l, k + 1, k + 1, l, l + 1)
  }))
  // Continue the west lawn over the bare context slab. Keep the terrace and
  // gravel court clear. A tiny step avoids coincident faces at orbit distance.
  function turf(x0, z0, x1, z1) {
    const i = positions.length / 3
    vertex(x0, turfLevel, z0); vertex(x1, turfLevel, z0)
    vertex(x0, turfLevel, z1); vertex(x1, turfLevel, z1)
    indices.push(i, i + 2, i + 1, i + 1, i + 2, i + 3)
  }
  turf(-60, -27, -15.78, -15)
  turf(-60, -15, -49, 32)
  turf(-49, 23, -31, 32)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const material = lawn?.clone() || new THREE.MeshLambertMaterial({ color: 0x819753 })
  material.vertexColors = true
  // Broken, darker greens on the skyline and beyond the nearby grass.
  const colors = []
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], z = positions[i + 2]
    const far = smoothstep(Math.hypot(x + 14, z), 33, 80)
    const patch = 0.47 + 0.16 * sin(x / 12) + 0.13 * sin((x + z * 0.3) / 4.7) + 0.12 * cos(z / 8)
    colors.push(1 - far * patch, 1 - far * patch * 0.78, 1 - far * patch * 0.27)
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  return mesh
}

export function createGarden(model) {
  const group = new THREE.Group()
  group.name = 'Spring garden'
  group.add(ground(model))
  let seed = 577
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const between = (lo, hi) => lo + random() * (hi - lo)
  const pos = new THREE.Object3D()
  const batches = []
  function batch(geometry, material, shadow = true) {
    const entries = []
    batches.push(() => {
      const instances = new THREE.InstancedMesh(geometry, material, entries.length)
      entries.forEach(([matrix, color], i) => {
        instances.setMatrixAt(i, matrix)
        instances.setColorAt(i, color)
      })
      instances.castShadow = shadow
      group.add(instances)
    })
    return color => {
      pos.updateMatrix()
      entries.push([pos.matrix.clone(), color])
    }
  }
  const plane = new THREE.PlaneGeometry()
  const foliage = new THREE.MeshBasicMaterial({
    map: spray(random), side: THREE.DoubleSide, alphaTest: 0.24
  })
  // Curve nearby foliage to avoid a straight edge when viewed end-on.
  const twig = new THREE.PlaneGeometry(1, 1, 3, 3)
  const points = twig.attributes.position
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), y = points.getY(i)
    points.setZ(i, 0.44 * x * x + 0.29 * y * y)
  }
  const leaves = batch(twig, foliage)
  const woods = batch(plane, foliage, false)
  const blossom = [false, true].map(purple => batch(plane, new THREE.MeshLambertMaterial({
    map: flowers(random, purple), side: THREE.DoubleSide, alphaTest: 0.33, emissive: 0x383530
  })))
  const bark = batch(new THREE.CylinderGeometry(0.6, 1, 1, 7, 1, true), new THREE.MeshLambertMaterial())
  const shadow = batch(plane, new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false,
    map: paint(64, c => {
      const gradient = c.createRadialGradient(32, 32, 0, 32, 32, 32)
      gradient.addColorStop(0, '#1820059f')
      gradient.addColorStop(1, '#18200500')
      c.fillStyle = gradient
      c.fillRect(0, 0, 64, 64)
    })
  }), false)
  const white = new THREE.Color(0xffffff)
  const up = new THREE.Vector3(0, 1, 0)
  function contact(x, y, z, size) {
    pos.position.set(x, y + 0.012, z)
    pos.rotation.set(-PI / 2, 0, 0)
    pos.scale.set(size, size, 1)
    shadow(white)
  }
  function cloud(x, y, z, width, height, tint, draw = leaves, count = 4) {
    pos.position.set(x, y, z)
    pos.scale.set(width, height, width)
    const rotation = random() * PI
    for (let i = 0; i < count; i++) {
      const limit = draw === leaves ? 0.65 : 0.12
      const tilt = i === 3 ? between(0.78, 1.38) : between(-limit, limit)
      pos.rotation.set(tilt, rotation + i * PI / 3, between(-0.2, 0.2), 'YXZ')
      draw(tint)
    }
  }
  function branch(start, end, thickness) {
    const dir = end.clone().sub(start)
    pos.position.lerpVectors(start, end, 0.5)
    pos.scale.set(thickness, dir.length() + thickness * 0.5, thickness)
    pos.quaternion.setFromUnitVectors(up, dir.normalize())
    bark(new THREE.Color(0x59432c).multiplyScalar(between(0.68, 1.2)))
  }
  function tree(x, z, h, flowering = false) {
    const y = x > 16 && x < 37 && Math.abs(z) < 28 ? 0.49 :
      (x < -49 || x < -31 && z > 23) && z > -27 && z < 32 ? turfLevel : level(x, z)
    const tone = new THREE.Color(flowering ? 0xffeddc : [0xa4b747, 0xc1c459, 0x8db059, 0x80a349][Math.floor(random() * 4)])
    const base = new THREE.Vector3(x, y - 0.2, z)
    const trunk = new THREE.Vector3(x + between(-0.04, 0.04) * h, y + h * between(0.18, 0.29), z)
    const crown = between(0.7, 1.25)
    branch(base, trunk, h * 0.026)
    contact(x, y, z, h * 0.8)
    for (let i = 0; i < 12; i++) {
      const a = 2.4 * i, spread = h * (0.33 - i * 0.023) * crown * between(0.8, 1.18)
      const tip = new THREE.Vector3(x + cos(a) * spread, y + (0.41 + i * 0.04) * h, z + sin(a) * spread)
      const fork = trunk.clone().lerp(tip, 0.53)
      fork.y += between(-0.06, 0.11) * h
      fork.x += between(-0.05, 0.05) * h
      fork.z += between(-0.05, 0.05) * h
      branch(trunk, fork, h * 0.011)
      for (let j = -1; j <= 1; j++) {
        const end = tip.clone()
        end.x += sin(a) * j * h * 0.105
        end.z -= cos(a) * j * h * 0.105
        end.y += between(-0.085, 0.085) * h
        branch(fork, end, h * 0.008)
        const sun = 0.67 + 0.31 * cos(a + 0.9) + i * 0.055
        const tint = tone.clone().multiplyScalar(sun * between(0.68, 1.2))
        cloud(end.x, end.y, end.z, h * between(0.31, 0.43), h * between(0.26, 0.4), tint)
      }
    }
  }
  // The lawn is kept clear along the west approach and through the axis of
  // the garden doors. Lower accents give way to larger specimen trees.
  for (const [x, z, h] of [
    [-56, -21, 13], [-54, 7, 11], [-52, 24, 17], [-40, 29, 9],
    [-31, 38, 14], [-13, 38, 11], [-4, 33, 13], [8, 26, 10],
    [35, 18, 14], [36, 2, 10], [31, -21, 14], [18, -38, 16],
    [-49, 39, 14], [-39, 41, 16], [-60, 31, 11], [-36, 46, 22],
    [-10, 45, 17], [12, 38, 21], [23, 36, 11], [38, -9, 15]
  ]) tree(x, z, h)
  tree(29, -6, 6, true)
  tree(6, 17, 5, true)
  tree(-52, -8, 6, true)

  function border(x, z, dx, dz, hedge = false, y = -0.15) {
    const n = Math.ceil(Math.hypot(dx, dz) / (hedge ? 0.5 : 0.26))
    const color = new THREE.Color(hedge ? 0x526e29 : 0x748639)
    for (let i = 0; i < n; i++) {
      const jitter = hedge ? 0.12 : 0.36
      const px = x + i * dx / n + between(-jitter, jitter), pz = z + i * dz / n + between(-jitter, jitter)
      const h = hedge ? between(1.5, 1.75) : between(0.38, 0.81)
      contact(px, y, pz, h * 1.9)
      cloud(px, y + h * 0.37, pz, h * (hedge ? 0.97 : 1.5), h, color.clone().multiplyScalar(between(0.8, 1.5)))
      if (!hedge && random() < 0.72) {
        const size = between(0.61, 1.26)
        cloud(px, y + size * 0.43, pz, size, size, white, blossom[Math.floor(i / 7) % 2], 3)
      }
    }
  }
  border(-48, -14.6, 10.4, 0, false, turfLevel)
  border(-48, -15.1, 10.4, 0, false, turfLevel)
  border(-32.5, -14.6, 13.6, 0, false, turfLevel)
  border(-32.5, -15.1, 13.6, 0, false, turfLevel)
  border(-48, -13, 0, 17)
  border(5.6, -13.6, 9, 0)
  border(4, -12.95, 10, 0)
  border(5.8, -9.5, 3.5, 0)
  border(1, 18.8, 15, 0, false, 0.49)
  border(15.2, -20, 0, 6)
  border(-15, 20.8, 31, 0, true, -0.15)
  border(-49.6, -12, 0, 35, true)
  border(39, -28, 0, 52, true, 0.4)
  border(-22.6, -28.3, 20.5, 0, false, -0.21)
  border(-22.8, -27.8, 21, 0, false, -0.21)
  border(-43, 28, 9.5, 0, true, turfLevel)
  border(-45, 27, 11, 0, false, turfLevel)
  border(-14.7, 30, 11, 0, true)
  border(-48.7, -24, 0, 10)
  border(17, -26, 0, 12, false, 0.49)
  border(3, -28.3, 10, 0, false, -0.21)
  // Clipped box beside the main path. Smaller sprays on a near-spherical
  // shell preserve the round silhouette as the camera passes each plant.
  for (const x of [-0.8, 2.6]) {
    for (const z of [-13.8, -15.2, -24, -25.5]) {
      contact(x, -0.15, z, 1.5)
      cloud(x, 0.16, z, 0.82, 0.78, new THREE.Color(0x506722))
      for (let i = 0; i < 28; ++i) {
        const y = i / 14 - 0.97, radius = Math.sqrt(1 - y * y)
        const dx = radius * cos(2.4 * i), dz = radius * sin(2.4 * i)
        const tint = new THREE.Color(0x8d9f39).multiplyScalar(0.9 + 0.4 * y + 0.16 * (dx - dz))
        cloud(x + dx * 0.29, 0.16 + y * 0.27, z + dz * 0.29, 0.45, 0.43, tint, leaves, 2)
      }
    }
  }
  // Distant woodland is much cheaper than the trees near the house.
  for (let i = 0; i < 680; i++) {
    const a = random() * PI * 2, distance = between(103, 225)
    const x = cos(a) * distance - 14, z = sin(a) * distance
    const h = between(7, 22)
    const color = new THREE.Color(0x637f44).multiplyScalar(between(0.7, 1.4))
    cloud(x, level(x, z) + 0.25 * h, z, h * 1.4, h * 1.33, color, woods, 3)
  }
  batches.forEach(draw => draw())
  return group
}
