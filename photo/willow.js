import * as THREE from 'three'
import { level } from './terrain.js'

// Estimated from the crown in the overhead view and the tree seen to the
// left of the entrance. The trunk stands on the lower side of the yew hedge.
export const willow = { x: -70.3, z: -.9 }
const { cos, sin, PI } = Math

// One cluster of supple shoots. Each shoot ends at a different height and
// carries pairs of narrow leaves with a lighter underside.
function shoots(random) {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 1024
  const c = canvas.getContext('2d')
  for (let i = 0; i < 16; i++) {
    const offset = random() * 328 - 164
    const length = 560 + random() * 440 - Math.abs(offset) * .63
    const phase = random() * 6
    const tone = 48 + random() * 37
    c.beginPath()
    for (let y = 0; y <= length; y += 6) {
      const x = 192 + offset * (1 - .7 * Math.exp(-y / 90)) + 6 * sin(y / 60 + phase)
      c.lineTo(x, y)
    }
    c.lineWidth = 1.55
    c.strokeStyle = '#a59a52'
    c.stroke()
    for (let y = 4; y < length; y += 5 + 8 * random()) {
      const x = 192 + offset * (1 - .7 * Math.exp(-y / 90)) + 6 * sin(y / 60 + phase)
      const lean = (random() < .5 ? -1 : 1) * (.27 + .81 * random())
      const r = 5 + 9 * random()
      c.fillStyle = `hsl(${70 + random() * 23}, 17%, ${tone + random() * 17}%)`
      c.beginPath()
      c.ellipse(x + r * sin(lean), y + r * cos(lean), 1.8 + random() * 2.3, r, -lean, 0, PI * 2)
      c.fill()
    }
  }
  c.globalCompositeOperation = 'destination-over'
  c.fillStyle = 'rgba(191,198,172,.012)'
  c.fillRect(0, 0, canvas.width, canvas.height)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

export function addWillow(garden, contact, cloud) {
  const tree = new THREE.Group()
  tree.name = 'Weeping willow'
  tree.userData.location = 'South garden'
  tree.position.set(willow.x, level(willow.x, willow.z), willow.z)
  garden.add(tree)
  contact(willow.x, tree.position.y, willow.z, 4.2)
  let seed = 641
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const point = (a, distance, y) => new THREE.Vector3(distance * cos(a), y, distance * sin(a))
  const wood = { positions: [], colors: [], index: [] }
  const leaves = { positions: [], colors: [], index: [], uv: [] }

  // Sweep a ridged, tapering section along each limb, from the flared roots
  // to the smaller forks. Batch the entire skeleton in one draw.
  function limb(points, from, to) {
    const sides = from > .2 ? 19 : 7
    const curve = new THREE.CatmullRomCurve3(points)
    const count = 3 * (points.length - 1)
    const frames = curve.computeFrenetFrames(count, false)
    const bark = new THREE.Color(0x59452f)
    for (let i = 0; i <= count; i++) {
      const t = i / count, centre = curve.getPointAt(t)
      const radius = THREE.MathUtils.lerp(from, to, t)
      const start = wood.positions.length / 3
      for (let j = 0; j < sides; j++) {
        const a = j * 2 * PI / sides
        const r = radius * (.96 + .13 * sin(j * 2.95 + t * 2) + .08 * random())
        const p = centre.clone().addScaledVector(frames.normals[i], r * cos(a))
          .addScaledVector(frames.binormals[i], r * sin(a))
        wood.positions.push(p.x, p.y, p.z)
        const k = .78 + .24 * sin(j * 2.95 + t * 2) + .24 * random()
        wood.colors.push(bark.r * k, bark.g * k, bark.b * k)
        if (!i) continue
        const a0 = start + j, b = start + (j + 1) % sides
        wood.index.push(a0 - sides, b - sides, a0, a0, b - sides, b)
      }
    }
  }

  // The sprays rise over the bough, turn down under their own weight, then
  // hang almost vertically. They stay fixed in space as the camera orbits.
  const shadowGreen = new THREE.Color(0x586f43), freshGreen = new THREE.Color(0xadb75e)
  function spray(start, a, reach, drop) {
    const width = .7 + random() * .94
    const yaw = a + (random() - .5) * 2.8
    const tilt = random() * .76 - .32
    const tone = shadowGreen.clone().lerp(freshGreen, random())
    const sun = .95 - .43 * cos(a - .89) + .28 * random()
    const lift = .4 + .92 * random()
    const path = new THREE.CubicBezierCurve3(start,
      start.clone().add(point(a, reach, lift * 1.6)),
      start.clone().add(point(a, reach * 1.15, -.38 * drop)),
      start.clone().add(point(a + tilt * .4, reach, -drop)))
    // Leaf clusters catch the light at the shoulders of the crown. Reuse
    // the garden's batched foliage so the tree is full from above as well.
    const shoulder = path.getPoint(.26)
    const size = .6 + .57 * reach
    cloud(willow.x + shoulder.x, tree.position.y + shoulder.y, willow.z + shoulder.z,
      size, size * .86, tone.clone().multiplyScalar(sun * (.51 + .062 * shoulder.y)), undefined, 2)
    for (let i = 0; i <= 10; i++) {
      const t = i / 10, p = path.getPoint(t)
      const w = width * (.52 - .21 * t + .14 * sin(t * PI))
      const b = yaw + t * tilt
      const light = sun * (.28 + .062 * p.y) * (.9 + .13 * sin(6 * t))
      const end = leaves.positions.length / 3
      for (const sign of [-1, 1]) {
        leaves.positions.push(p.x + sign * sin(b) * w, p.y, p.z - sign * cos(b) * w)
        leaves.colors.push(tone.r * light, tone.g * light, tone.b * light)
        leaves.uv.push((1 + sign) / 2, 1 - t)
      }
      if (i) leaves.index.push(end - 2, end - 1, end, end, end - 1, end + 1)
    }
  }

  const crotch = new THREE.Vector3(.15, 1.65, 0)
  limb([point(0, 0, -.35), point(0, 0, .22), point(3, .08, .9), crotch], .73, .45)
  for (let i = 0; i < 9; i++) {
    const a = i * .7
    limb([point(a, .14, .65), point(a, .65, .14), point(a + .2, 1.7, -.18)], .25, .06)
  }
  for (let i = 0; i < 4; i++) {
    const angle = i * PI / 2 + .36
    const fork = point(angle, 1.15 + random() * .65, 3.8 + random() * 1.35)
    limb([crotch, point(angle - .21, .77, 2.51), fork], .34, .2)
    for (let j = 0; j < 5; j++) {
      const a = angle + (j * 2 % 5 - 2) * .34
      const height = 7.6 + j * 1.14 + random() * 1.65
      const radius = 4.35 - j * j * .24 + random() * 1.24 - .65 * Math.max(0, sin(a))
      const joint = point(a, radius * .69, height - 1.15)
      limb([fork, point(a + .21, 1.4 + radius * .26, (height + fork.y) * .45), joint], .16, .076)
      for (let k = -2; k <= 2; k++) {
        const b = a + k * .193
        const tip = point(b, radius + random(), height + random() * 1.26 - .6)
        const mid = joint.clone().lerp(tip, .51)
        mid.y += .61
        limb([joint, mid, tip], .06, .012)
        for (let n = 0; n < 5; n++) {
          const start = n === 0 ? mid : tip
          // Longer curtains over the lawn and shorter tufts on the drive side.
          const drop = Math.min(start.y - .85, 2.3 + random() * (6.55 - 3.3 * Math.max(0, sin(b))))
          spray(start, b + (n - 2) * .61, .74 + random() * 1.63, drop)
        }
      }
    }
  }
  function batch(data, material) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, 3))
    if (data.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2))
    g.setIndex(data.index)
    g.computeVertexNormals()
    const mesh = new THREE.Mesh(g, material)
    mesh.castShadow = mesh.receiveShadow = true
    tree.add(mesh)
  }
  batch(wood, new THREE.MeshLambertMaterial({ vertexColors: true }))
  batch(leaves, new THREE.MeshBasicMaterial({
    map: shoots(random), alphaTest: .31, vertexColors: true, side: THREE.DoubleSide
  }))
  return tree
}
