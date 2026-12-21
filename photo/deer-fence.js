import * as THREE from 'three'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { lawnLevel } from './terrain.js'

export const fenceHeight = 6 * .3048
const repeat = .15 // one 150 mm bay
const pitch = 3.55
const { sin, cos, PI } = Math

// Generate both swatches locally. Mipmaps preserve the fractional coverage of
// the wire as it gets narrower than a pixel, without a hard alpha-test cutoff.
function swatch(width, height, paint) {
  const pixels = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      paint(pixels, (y * width + x) * 4, (x + .5) / width, (y + .5) / height)
    }
  }
  const map = new THREE.DataTexture(new Uint8Array(pixels.buffer), width, height)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = THREE.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.anisotropy = 8
  map.needsUpdate = true
  return map
}

function timber() {
  let seed = 37
  return swatch(128, 512, (p, i, u, v) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    const angle = 2 * PI * u + .013 * sin(v * 9 + u * 2 * PI)
    const fibre = sin(angle * 37 + 2 * cos(13 * angle)) + .7 * sin(angle * 17 + v * 6)
    const grain = fibre * 11 + 14 * cos(5 * angle) + 36 * (seed / 4294967296 - .5)
    const shade = .54 + .46 * THREE.MathUtils.smoothstep(v, .04, .28)
    p[i] = (141 + grain) * shade
    p[i + 1] = (123 + grain) * shade
    p[i + 2] = (98 + grain) * shade
    p[i + 3] = 255
  })
}

function stockNet() {
  // Tighter line wires at the foot, larger apertures towards the top.
  const rows = [.025, .1, .175, .25, .35, .45, .575, .7, .85, 1, 1.18, 1.38, 1.59, fenceHeight - .005]
  let row = 0
  return swatch(128, 1536, (p, i, u, v) => {
    const y = v * fenceHeight
    while (row + 1 < rows.length && y > (rows[row] + rows[row + 1]) / 2) row++
    const top = row === rows.length - 1
    const horizontal = y - rows[row]
    const vertical = (u - .5) * repeat
    const knot = Math.abs(horizontal) < .005
    const stay = Math.abs(vertical + .001 * sin(y * 16)) - (knot ? .0033 : .00135)
    const wire = Math.abs(horizontal) - (top ? .0045 : .00155)
    const edge = Math.min(stay, wire)
    const shade = edge < 0 && (wire < stay ? horizontal : vertical) > 0 ? 111 : 60
    p[i] = shade - 4
    p[i + 1] = shade
    p[i + 2] = shade + 1
    p[i + 3] = 255 * (.5 - edge / .0012)
  })
}

// Keep distance along the open path, so extra survey points do not cause
// closely spaced posts. A change of direction over 15° needs a strainer.
function stations(path) {
  const points = []
  for (const [x, z] of path) {
    const prev = points[points.length - 1]
    const step = prev ? Math.hypot(x - prev.x, z - prev.z) : 0
    if (prev && step < .001) continue
    points.push({ x, z, d: prev ? prev.d + step : 0 })
  }
  return points
}

export function addDeerFence(group, paths) {
  const wood = new THREE.MeshStandardMaterial({ map: timber(), roughness: .92 })
  const material = new THREE.MeshLambertMaterial({
    map: stockNet(), side: THREE.DoubleSide, transparent: true, depthWrite: false
  })
  material.forceSinglePass = true
  // Only the north-up route view shows this guide. Each strip follows the
  // same points as its physical fence, with no line joining the two runs.
  const guide = new THREE.Group()
  const yellow = new LineMaterial({
    color: 0xffec1e, linewidth: 4, transparent: true, depthTest: false, depthWrite: false,
    toneMapped: false, fog: false
  })
  for (const path of paths) {
    addRun(group, path, wood, material)
    const points = path.flatMap(([x, z]) => [x, lawnLevel(x, z) + fenceHeight, z])
    const line = new Line2(new LineGeometry().setPositions(points), yellow)
    line.renderOrder = 10
    guide.add(line)
  }
  guide.visible = false
  group.add(guide)
  return guide
}

function addRun(group, path, wood, material) {
  const points = stations(path)
  if (points.length < 2) return
  const corners = points.filter((p, i) => {
    const a = points[i - 1], b = points[i + 1]
    if (!a || !b) return true
    const dot = (p.x - a.x) * (b.x - p.x) + (p.z - a.z) * (b.z - p.z)
    return dot < cos(PI / 12) * (p.d - a.d) * (b.d - p.d)
  })

  const at = (d, height) => {
    let i = 1
    while (i + 1 < points.length && d > points[i].d) i++
    const a = points[i - 1], b = points[i], t = (d - a.d) / (b.d - a.d)
    const x = a.x + t * (b.x - a.x), z = a.z + t * (b.z - a.z)
    return new THREE.Vector3(x, lawnLevel(x, z) + height, z)
  }

  const logs = []
  function post(d, strainer) {
    const radius = strainer ? .084 : .048 + .004 * sin(d * 3)
    const extra = strainer ? .085 : .039 + .012 * cos(d * 7)
    logs.push([at(d, -.22), at(d, fenceHeight + extra), radius])
  }
  post(0, true)
  for (let i = 1; i < corners.length; i++) {
    const start = corners[i - 1].d, end = corners[i].d
    const length = end - start, bays = Math.max(1, Math.round(length / pitch))
    for (let j = 1; j < bays; j++) post(start + length * j / bays, false)
    post(end, true)
    if (length < 2.4) continue
    const reach = Math.min(1.9, length * .44)
    logs.push([at(start + reach, -.08), at(start, 1.38), .05],
      [at(end - reach, -.08), at(end, 1.38), .05])
  }

  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1.08, 1, 12), wood, logs.length)
  const axis = new THREE.Vector3(0, 1, 0), transform = new THREE.Object3D()
  logs.forEach(([a, b, radius], index) => {
    const direction = b.clone().sub(a)
    transform.position.lerpVectors(a, b, .5)
    transform.scale.set(radius, direction.length(), radius)
    transform.quaternion.setFromUnitVectors(axis, direction.normalize())
    transform.rotateY(index * 2.4)
    transform.updateMatrix()
    posts.setMatrixAt(index, transform.matrix)
    posts.setColorAt(index, new THREE.Color().setScalar(.86 + .14 * sin(index * 39)))
  })
  posts.name = 'Deer fence · 6 ft'
  posts.userData.location = 'Estimated field boundary'
  posts.castShadow = posts.receiveShadow = true
  group.add(posts)

  // The net is one continuous, double-sided strip. Subdivide each segment
  // for the changing slope, keeping wire spacing continuous at the bends.
  const positions = [], uv = [], indices = []
  function sample(d) {
    const { x, y, z } = at(d, 0)
    const i = positions.length / 3
    positions.push(x, y, z, x, y + fenceHeight, z)
    uv.push(d / repeat, 0, d / repeat, 1)
    if (i) indices.push(i - 2, i, i + 1, i - 2, i + 1, i - 1)
  }
  sample(0)
  for (let i = 1; i < points.length; i++) {
    const start = points[i - 1].d, span = points[i].d - start
    const n = Math.ceil(span / .55)
    for (let j = 1; j <= n; j++) sample(start + span * j / n)
  }
  // Give the heavier tension wire a top face as well. It remains visible
  // when looking down from directly above the fence.
  const length = positions.length, topUV = 1 - .005 / fenceHeight
  for (let i = 3; i < length; i += 6) {
    const a = Math.max(i - 6, 3), b = Math.min(i + 6, length - 3)
    const dx = positions[b] - positions[a], dz = positions[b + 2] - positions[a + 2]
    const scale = .0045 / (Math.hypot(dx, dz) || 1)
    const x = positions[i], y = positions[i + 1], z = positions[i + 2]
    const first = positions.length / 3
    positions.push(x + dz * scale, y, z - dx * scale, x - dz * scale, y, z + dx * scale)
    const u = uv[2 * i / 3]
    uv.push(u, topUV, u, topUV)
    if (i > 3) indices.push(first - 2, first, first + 1, first - 2, first + 1, first - 1)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const net = new THREE.Mesh(geometry, material)
  net.name = 'Graded deer netting'
  net.userData.location = posts.userData.location
  net.receiveShadow = true
  group.add(net)
}
