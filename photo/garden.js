import { northFace, thickness, westHedge, southFace } from './pool-boundary.js'
import * as THREE from 'three'
import { aphrodite, replacedInCourt, statueSite } from './aphrodite.js'
import { poolWallZ } from './fence-route.js'
import { pool, addPoolGarden, supersededGarden } from './pool-garden.js'
import { courtEdge, driveOffset, level } from './terrain.js'
import { woodland } from './woodland.js'
import { addForecourt } from './forecourt.js'
import { addBoundary } from './boundary.js'
import { addWillow } from './willow.js'
import { addLane } from './lane.js'
import { countryside, fieldMaterial, fieldColour } from './countryside.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// An illustrative landscape around the existing site mesh. All distances are
// in metres. No bitmaps, survey data or additional requests are required.
const { sin, cos, PI } = Math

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
      const light = 61 - y * 0.108 + random() * 47
      c.strokeStyle = '#444034'
      c.lineWidth = 0.65
      c.beginPath()
      c.moveTo(256, 285)
      c.quadraticCurveTo(x, (y + 335) / 2, x, y)
      c.stroke()
      for (let j = 0; j < 68; j++) {
        const angle = random() * 2 * PI, size = random() * 53
        const dy = sin(angle) * size
        dot(x + cos(angle) * size, y + dy, 1.2 + random() * 5, light - dy * 0.38 + random() * 25)
      }
    }
    // Give clear texels neutral colour. Otherwise black fringes appear around
    // the outer leaves as the texture reduces to its smaller mip levels.
    c.globalCompositeOperation = 'destination-over'
    c.fillStyle = 'rgba(174,174,174,0.012)'
    c.fillRect(0, 0, 512, 512)
  })
}

// Shape each spray into distinct clumps, with highlights on the tops and
// cooler shadows at the base. These share the existing instanced geometry
// from the garden shrubs right up to the treeline along the Hanger.
function springLeaves() {
  let seed = 659
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  return paint(768, c => {
    c.strokeStyle = '#706150'
    c.lineWidth = 1.2
    for (let i = 0; i < 96; i++) {
      const angle = 2.4 * i, r = 289 * Math.sqrt(1 - i / 96)
      const x = 384 + cos(angle) * r, y = 385 + sin(angle) * r
      const size = 49 + 47 * random()
      const top = 167 + random() * 48 - (y - 384) * .18
      c.beginPath()
      c.moveTo(384, 500)
      c.quadraticCurveTo((x + 384) / 2, 464, x, y)
      c.stroke()
      for (let j = 0; j < 165; j++) {
        const a = random() * 2 * PI, spread = Math.sqrt(random())
        const u = cos(a) * spread, v = sin(a) * spread
        const light = top - v * 56 - u * 17 - 25 * spread + 88 * (random() - .5)
        const px = x + u * size, py = y + v * size * .8
        const d = 2 + random() * 6
        c.fillStyle = 'rgb(' + light + ',' + light + ',' + (.65 * light + 73) + ')'
        c.beginPath()
        c.ellipse(px, py, d, d * .48, a + random(), 0, PI * 2)
        c.fill()
      }
    }
    c.globalCompositeOperation = 'destination-over'
    c.fillStyle = 'rgba(167,170,186,.012)'
    c.fillRect(0, 0, 768, 768)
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

function ground(model, fieldMap) {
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
  const coords = (lo, hi, edges) => {
    const values = new Set([...edges, courtEdge, -24.1, -23.7, 5, 10])
    // Keep the terrain fine near buildings and road edges. Further out,
    // the mesh only has to carry the valley contours and distant crest.
    for (let i = 0; i <= 2600; i += i < 126 ? 2 : i < 290 ? 5 : i < 1100 ? 12 : 55) {
      values.add(i)
      values.add(-i)
    }
    if (lo < hi) { values.add(lo); values.add(hi) }
    return [...values].sort((a, b) => a - b)
  }
  // Halve the long grid spans under the last bends so the footpath
  // stays above the triangulated pasture on the steeper climb.
  const climb = []
  for (let x = 297; x <= 393; x += 12) climb.push(x)
  const xs = coords(lower.min.x, lower.max.x, [7.575, 9.725, 34 - thickness, 34, pool.south, pool.north, ...climb])
  const zs = coords(lower.min.z, lower.max.z, [.65, 5.67, -14.47, poolWallZ, pool.west, pool.east])
  const positions = [], uv = [], indices = []
  // The flat and sloping sections share turf UVs with the existing grass.
  const vertex = (x, y, z) => {
    positions.push(x, y, z)
    uv.push(x / 4.8, z / 4.8)
  }
  zs.forEach((z, j) => xs.forEach((x, i) => {
    const k = j * xs.length + i, l = k + xs.length
    // Move just the bank grid between two fixed rows. At the wall
    // both faces are sampled exactly so no soil breaks through the flags.
    const edge = northFace(Math.max(-21, Math.min(17,z)))
    const ramp = x <= 34 - thickness ? (x-30)/(4-thickness) : x >= 34 ? (38-x)/4 : 1
    const bankX = x + Math.max(0, ramp) * (edge - 34)
    vertex(bankX, level(bankX, z), z)
    if (j >= zs.length - 1 || i >= xs.length - 1) return
    if (x >= lower.min.x && x < lower.max.x && z >= lower.min.z && z < lower.max.z) return
    if (x >= 7.575 && x < 9.725 && z >= .65 && z < 5.67) return // spa basin
    if (x >= pool.south && x < pool.north && z >= pool.west && z < pool.east) return
    indices.push(k, l, k + 1, k + 1, l, l + 1)
  }))
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const material = fieldMaterial(lawn, fieldMap)
  const colors = []
  for (let i = 0; i < positions.length; i += 3) {
    colors.push(...fieldColour(positions[i], positions[i + 2]))
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  return mesh
}

// Photo-based garden levels. The architect's context surface is a single
// horizontal slab. Substitute the court and lower lawns only in garden mode.
function terraces(group, model, random) {
  const materials = {}
  model.traverse(node => {
    if (!node.isMesh) return
    const { name } = node.material
    if (name) materials[name] = node.material
    if (name === 'gravel' && new THREE.Box3().setFromObject(node).min.x < -50) {
      group.userData.contextSlab = node
    }
  })
  group.userData.oldPlots = model.children.filter(node => supersededGarden(node) || replacedInCourt(node))
  for (const plot of group.userData.oldPlots) plot.visible = false
  addPoolGarden(group, materials)
  const brick = materials.brick.clone()
  brick.color.setHex(0xb59e8b)
  const stone = materials.paving
  const gravel = materials.gravel.clone()
  // Break up the rings that specular gravel can form at grazing angles.
  gravel.bumpScale *= 0.16
  gravel.roughnessMap = null
  const metal = new THREE.MeshStandardMaterial({ color: 0x292925, roughness: 0.52, metalness: 0.48 })
  const soil = new THREE.MeshLambertMaterial({ color: 0x4e402b })
  const hedgeMap = paint(256, c => {
    c.fillStyle = '#21321a'
    c.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 9400; i++) {
      c.fillStyle = `hsl(${75 + 41 * random()}, 36%, ${13 + random() * 22}%)`
      c.fillRect(random() * 256, random() * 256, random() * 4, random() * 6)
    }
  })
  hedgeMap.wrapS = hedgeMap.wrapT = THREE.RepeatWrapping
  const hedge = new THREE.MeshLambertMaterial({ map: hedgeMap })
  const byMaterial = new Map()
  // Batch the masonry, stone treads and ironwork in world space with
  // continuous coursing and a single draw per finish.
  function block(material, x, z, width, depth, bottom, top, offset) {
    const geometry = new THREE.BoxGeometry(width, top - bottom, depth)
    geometry.translate(x, (bottom + top) / 2, z)
    const { position, normal, uv } = geometry.attributes
    const [u, v] = material === materials.grass ? [4.8, 4.8]
      : material === brick || material === materials.brick ? [2.7, 1.8]
      : material === stone ? [3.6, 2.4] : material === gravel ? [2.4, 1.6] : [1, 1]
    for (let i = 0; i < position.count; i++) {
      const px = position.getX(i), pz = position.getZ(i)
      if (offset) position.setY(i, position.getY(i) + offset(px, pz - z))
      uv.setXY(i, (normal.getX(i) ? pz : px) / u, (normal.getY(i) ? pz : position.getY(i)) / v)
    }
    if (offset) geometry.computeVertexNormals()
    if (!byMaterial.has(material)) byMaterial.set(material, [])
    byMaterial.get(material).push(geometry)
  }
  // Turf over the reflecting channel, its stone border and the old pedestal.
  block(materials.grass, 12.51, -2.725, 1.5, 10.81, -.32, -.149)
  block(materials.grass, 13.825, .19, 1.13, .56, -.32, -.149)
  block(materials.grass, 14.785, .2, .79, 1, -.32, -.149)
  group.add(aphrodite())
  // Retain the garage court return and the lawn beyond the west pool wall.
  block(materials.brick, -8.54, 19.81, 14.48, .2, -.15, .65)
  // Stop the raised lawn at the same line as the new retaining wall.
  // The open west end retains its low clipped hedge.
  const limit = northFace(westHedge)
  block(materials.grass, (16.19+limit)/2, -21.46, limit-16.19, 13.38, .19, .49)
  block(hedge, (southFace+limit)/2, westHedge, limit-southFace, .6, -.23, 1.06)
  // Terrace, forecourt, gravel drive with pale edging, and the return to
  // the garage. Retain the original slab beneath the conservatory opening.
  // Split at the west wall (z = -11.4). Leave the south return paved.
  block(gravel, -36.68, -13.2, 25.24, 3.6, -1.62, -0.15)
  block(stone, -36.68, -3.63, 25.24, 15.54, -1.62, -0.15)
  block(gravel, -19.94, -10.665, 8.25, 8.67, -0.55, -0.145)
  block(stone, -19.94, -2.20, 8.25, 8.24, -0.48, -0.15)
  block(stone, -23.30, 3.02, 1.52, 2.18, -0.48, -0.15)
  block(gravel, -35.9, 12.03, 26.8, 15.82, -0.38, -0.15)
  block(stone, -35.9, 5.06, 26.8, 2.02, -0.17, -0.136)
  block(gravel, -25.31, 23.03, 48, 6.20, -0.39, -0.15)
  block(gravel, -63.9, 14, 29.2, 3.68, -0.38, -0.15, driveOffset)
  block(gravel, -77.9, 11.49, 1.2, 1.35, -0.38, -0.15, driveOffset)
  for (const z of [12.03, 15.97]) block(stone, -63.9, z, 29.2, 0.26, -0.38, -0.13, driveOffset)
  for (const z of [10, 18]) block(hedge, -49.65, z, 1.2, 3.7, -0.49, 1.42, driveOffset)
  block(hedge, -49.65, 24, 1.2, 9, -0.47, 1.42, driveOffset)
  block(hedge, -64.4, 6.1, 29.3, 1.16, -1.72, 1.15, driveOffset)
  for (const x of [-44, -27]) block(soil, x, 4.66, 5.6, 1.18, -0.15, -0.111)
  // South wall, east return and west terrace overlooking the lawn.
  for (const [a, b] of [[-15.15, -1.25], [0.97, 6.71]]) {
    block(brick, -49.31, (a + b) / 2, 0.34, b - a, -1.71, -0.09)
    block(brick, -49.31, (a + b) / 2, 0.39, b - a, -0.09, -0.032)
  }
  block(brick, -49.31, 6.87, 0.4, 2.92, -1.71, 1.02)
  block(brick, -49.31, 8.38, 0.61, 0.61, -0.73, 1.42)
  block(stone, -49.31, 8.38, 0.71, 0.71, 1.42, 1.52)
  for (const [a, b] of [[-49.29, -37.16], [-33.59, -23.81]]) {
    block(brick, (a + b) / 2, -15.03, b - a, 0.34, -1.69, -0.091)
    block(brick, (a + b) / 2, -15.03, b - a, 0.39, -0.091, -0.033)
  }
  block(stone, -35.38, -15.1, 3.61, 0.2, -1.62, -0.15)
  block(brick, -23.91, -20.9, 0.28, 12.18, -1.69, 0.155)
  // Stair by the south French doors with iron balustrade along its outer edge.
  const rise = 0.175, run = 0.29, landing = -1.25
  block(brick, -50, -0.14, 1.4, 2.22, -1.7, -0.214)
  block(stone, -50.02, -0.14, 1.44, 2.22, -0.214, -0.15)
  for (let i = 1; i < 8; i++) {
    const z = landing - run * (i - 0.5), y = -0.15 - rise * i
    block(brick, -50.08, z, 1.25, run, -1.68, y - 0.06)
    block(stone, -50.09, z - 0.016, 1.29, run + 0.032, y - 0.06, y)
    const depth = -15.20 - run * (i - 0.5)
    block(brick, -35.38, depth, 3.85, run, -1.68, y - 0.06)
    block(stone, -35.38, depth - 0.016, 3.85, run + 0.032, y - 0.06, y)
    for (const x of [-37.20, -33.56]) block(brick, x, depth, 0.28, run, y - 0.06, y + 0.38)
  }
  for (let i = -14; i <= 14; i++) {
    const z = landing + run * i / 2
    const base = -0.15 + Math.floor(Math.min(0, i / 2)) * rise
    block(metal, -50.68, z, 0.017, 0.017, base, 0.9 + Math.min(0, i * rise / 2))
  }
  block(metal, -50.68, landing + run * 3.6, 0.048, 7.2 * run, 0.877, 0.923)
  block(metal, -50.68, landing - run * 3.55, 0.048, 7.1 * run, 0.877 - rise * 3.55, 0.923 - rise * 3.55, (_, dz) => dz * rise / run)
  block(metal, -50.1, 0.83, 1.19, 0.048, 0.877, 0.923)
  for (let i = 1; i <= 8; i++) block(metal, -50.68 + i * 0.145, 0.83, 0.017, 0.017, -0.15, 0.90)
  for (const [material, parts] of byMaterial) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material)
    mesh.receiveShadow = true
    mesh.castShadow = true
    group.add(mesh)
    for (const part of parts) part.dispose()
  }
  return hedgeMap
}

export function createGarden(model) {
  const group = new THREE.Group()
  group.name = 'Spring landscape'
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
  const original = foliage.map
  let spring
  group.userData.setFoliage = enabled => {
    if (enabled) spring ??= springLeaves()
    foliage.map = enabled ? spring : original
    foliage.color.setHex(enabled ? 0xe2f0ff : 0xffffff)
  }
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
  function contact(x, y, z, size, depth = size) {
    pos.position.set(x, y + 0.012, z)
    const grade = driveOffset(x + .5) - driveOffset(x - .5)
    pos.rotation.set(-PI / 2, 0, z >= 10 ? Math.atan(grade) : 0, 'ZXY')
    pos.scale.set(size, depth, 1)
    shadow(white)
  }
  function cloud(x, y, z, width, height, tint, draw = leaves, count = 4) {
    pos.position.set(x, y, z)
    pos.scale.set(width, height, width)
    const rotation = random() * PI
    for (let i = 0; i < count; i++) {
      const limit = draw === leaves ? 0.65 : 0.12
      // Include a top surface on the two-plane crowns for aerial views.
      const canopy = i === 3 || (draw === woods && count === 2 && i === 1)
      const tilt = canopy ? between(0.78, 1.38) : between(-limit, limit)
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
  const mature = woodland(group)
  function tree(x, z, h, flowering = false) {
    const y = x > 16 && x < 37 && Math.abs(z) < 28 ? 0.49 : level(x, z)
    if (!flowering && h >= 5) {
      mature.grow(x,y,z,h)
      contact(x,y,z,h*.93)
      return
    }
    const tone = new THREE.Color(flowering ? 0xffeddc : [0x829341, 0x9ca448, 0x759554, 0x658a38][Math.floor(random() * 4)])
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
        const sun = 0.48 - 0.29 * cos(a - 0.9) + i * 0.083
        const tint = tone.clone().multiplyScalar(sun * between(0.68, 1.2))
        cloud(end.x, end.y, end.z, h * between(0.31, 0.43), h * between(0.26, 0.4), tint)
      }
    }
  }
  // Specimens within the grounds. Leave the west pasture open and
  // concentrate the woodland beyond the north edge of the garden.
  for (const [x, z, h] of [[-55, -35, 12], [-59, -31, 9],
    [-19, 28, 14], [-9, 41, 10], [-12, 52, 7]]) tree(x, z, h)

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
  border(-48, -14.36, 10.4, 0)
  border(-32.5, -14.36, 8.44, 0)
  border(-48.5, -13.6, 0, 8.8)
  border(-48.5, 1.85, 0, 1.9)
  border(5.6, -13.6, 9, 0)
  border(4, -12.95, 10, 0)
  border(5.8, -9.5, 3.5, 0)
  border(15.2, -20, 0, 6)
  border(-15, 20.8, 13.7, 0, true, -0.15)
  border(39, -28, 0, 9, true, 0.4)
  border(-22.6, -28.3, 20.5, 0, false, -0.21)
  border(-22.8, -27.8, 21, 0, false, -0.21)
  border(-14.7, 30, 11, 0, true)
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
        const tint = new THREE.Color(0x8d9f39).multiplyScalar(0.98 + 0.65 * y - 0.26 * (dx + dz))
        cloud(x + dx * 0.29, 0.16 + y * 0.27, z + dz * 0.29, 0.45, 0.43, tint, leaves, 2)
      }
    }
  }
  const hedgeMap = terraces(group, model, random)
  // Potted bays and evergreen foundation shrubs flanking the entrance.
  const zinc = batch(new THREE.CylinderGeometry(1, 0.93, 1, 24),
    new THREE.MeshStandardMaterial({ color: 0x7e8485, metalness: 0.34, roughness: 0.67 }))
  function pot(x, z, height, radius, centre, color) {
    pos.position.set(x, centre, z)
    pos.rotation.set(0, 0, 0)
    pos.scale.set(radius, height, radius)
    zinc(new THREE.Color(color))
  }
  function evergreen(x, y, z, width, h, color) {
    // A darker heart and many small tufts along a spiral near the surface.
    const tone = new THREE.Color(color)
    cloud(x, y, z, width * 0.88, h * 0.86, tone.clone().multiplyScalar(0.61))
    for (let i = 0; i < 27; i++) {
      const t = (i + 0.5) / 13.5 - 1, r = Math.sqrt(1 - t * t)
      const dx = r * cos(2.4 * i), dz = r * sin(2.4 * i)
      const colour = tone.clone().multiplyScalar(1.16 + 0.83 * t - 0.38 * (dx + dz))
      cloud(x + dx * width * 0.32, y + t * h * 0.32, z + dz * width * 0.32,
        width * 0.44, h * 0.47, colour, leaves, 2)
    }
  }
  for (const x of [-38.04, -32.74]) {
    const z = 5.79
    contact(x, -0.135, z, 1.55)
    pot(x, z, 0.62, 0.39, 0.173, 0xccccca)
    for (const y of [-0.092, 0.18, 0.458]) pot(x, z, 0.043, 0.411, y, 0xeeeeea)
    pot(x, z, 0.03, 0.364, 0.479, 0x503525)
    branch(new THREE.Vector3(x, 0.47, z), new THREE.Vector3(x, 1.47, z), 0.039)
    evergreen(x, 1.43, z, 1.24, 1.07, 0x506128)
  }
  for (const x of [-46.1, -44.1, -42, -28.9, -26.8, -24.7]) {
    contact(x, -0.11, 4.79, 2.17)
    evergreen(x, 0.32, 4.79, 1.64, 1.08, 0x455922)
  }
  for (const z of [11.77, 16.23]) evergreen(-49.65, 0.79 + driveOffset(-49.65), z, 1.54, 2.38, 0x355121)
  for (const x of [-52, -56, -60, -64, -68, -72]) {
    contact(x, level(x, 10.12), 10.12, 2.7)
    evergreen(x, 0.34 + driveOffset(x), 10.12, 1.61, 1.38, x % 8 ? 0x656125 : 0x465923)
  }
  for (const z of [-12.1, -9.5, -6.6, -4.46, 2.61]) {
    contact(-50.05, -1.57, z, 2.9)
    evergreen(-50.05, -0.93, z, 1.24, between(1.4, 2.16), 0x536632)
  }
  for (const z of [-12, -9, -5.2, -2, 2.35, 3.45]) {
    evergreen(-48.35, 0.19, z, 1.22, 1.09, 0x495529)
  }
  for (const x of [-48, -44.2, -40, -38, -32, -29, -26]) {
    evergreen(x, -1.18, -15.88, 1.34, between(0.9, 1.6), 0x566732)
  }
  // Small tufts around the clipped yew edges soften the hedge silhouette.
  for (let z = 8.54; z < 28; z += 0.26) {
    if (z > 11.77 && z < 16.16) continue
    for (const x of [-50.22, -49.08]) {
      cloud(x, 1.36 + driveOffset(x), z, 0.37, 0.28, new THREE.Color(0x415722).multiplyScalar(between(0.71, 1.16)))
    }
  }
  for (let x = -78; x < -49.55; x += 0.27) {
    cloud(x, 1.05 + driveOffset(x), 6.62, 0.48, 0.35, new THREE.Color(0x435823).multiplyScalar(between(0.8, 1.15)))
  }
  // The west hedge alone remains. Both south flights now pass through arches.
  for (let x = southFace; x < northFace(westHedge); x += .14) {
    for (const z of [-14.88, -14.62, -14.36])
      cloud(x, 1.03, z, .29, .18, new THREE.Color(0x537020).multiplyScalar(between(.84, 1.25)))
    for (const z of [-14.92, -14.32])
      for (let y = .54; y < 1; y += .18)
        cloud(x, y + between(-.05, .05), z, .25, .27, new THREE.Color(0x42571b).multiplyScalar(between(.8, 1.23)))
  }
  // Flowering borders follow the fence and flank the pavilion.
  for (const [x, z, dx, dz] of [
    [16.75, poolWallZ - .92, northFace(poolWallZ)-17.6, 0],
    [northFace(-1.2)-.92, -1.2, 0, 5], [northFace(-13)-.92, -13, 0, 5]
  ]) {
    border(x, z, dx, dz, false, pool.deck)
    for (let t = 0; t < 1; t += 3 / Math.hypot(dx, dz))
      evergreen(x + t * dx, .98, z + t * dz, .92, 1.16, 0x516426)
  }
  const fieldMap = countryside({ group, tree, cloud, woods, branch })
  const land = ground(model, fieldMap)
  group.userData.land = land
  group.add(land)
  addLane(group, level, tree, cloud)
  addBoundary(group, hedgeMap, { cloud, contact, tree, evergreen })
  addWillow(group, contact, cloud)
  contact(statueSite.x, statueSite.y, statueSite.z, 1.6)
  addForecourt(group, contact)
  mature.build()
  batches.forEach(draw => draw())
  return group
}
