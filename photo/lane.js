import * as THREE from 'three'

// The lane follows the bends in the overhead reference. Local +X is north
// along the house and +Z points out of its east-facing front door.
const bends = [
  [-490, -63], [-320, -24], [-233, -26], [-171, -9], [-130, -12],
  [-106, -1], [-102, 2], [-94, 8], [-84, 18.9], [-76, 24], [-60, 37],
  [-48, 47], [-35, 57], [-30, 66], [-24, 71], [-8, 74],
  [17, 83], [59, 92], [96, 115], [167, 124], [219, 144], [318, 137], [485, 158], [552, 189], [607, 246]
]

export function addLane(group, level, tree, cloud) {
  const centre = new THREE.CatmullRomCurve3(bends.map(([x, z]) => new THREE.Vector3(x, 0, z)))
  centre.arcLengthDivisions = 1600
  const length = centre.getLength()
  let seed = 14
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296

  // One stippled surface for tarmac, shoulders, grass banks and the hedge
  // cores. The profile carries the worn wheel lines and a slight camber.
  const grain = new Uint8Array(128 * 128 * 4)
  for (let i = 0; i < grain.length; i += 4) {
    grain[i] = grain[i + 1] = grain[i + 2] = 135 + 120 * random()
    grain[i + 3] = 255
  }
  const map = new THREE.DataTexture(grain, 128, 128)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, map })
  const positions = [], colors = [], uvs = [], indices = []
  const color = new THREE.Color()
  function vertex(x, y, z, tint, brightness, u, v) {
    positions.push(x, y, z)
    color.setHex(tint).multiplyScalar(brightness).toArray(colors, colors.length)
    uvs.push(u, v)
  }
  function connect(first, count) {
    if (first == null) return
    const next = positions.length / 3 - count
    for (let i = 1; i < count; i++) {
      indices.push(first + i - 1, first + i, next + i - 1, next + i - 1, first + i, next + i)
    }
  }
  const profile = [
    [0, .094, 0x888279], [.73, .086, 0x87817c], [1.19, .082, 0x746f69],
    [1.69, .074, 0x8e8678], [1.85, .058, 0x9b917b], [2.12, .051, 0x888449],
    [2.57, .12, 0x75853b], [3.37, .24, 0x343c14], [4.25, .12, 0x525f23], [5.4, -.085, 0x728540]
  ]
  const section = [...profile.slice(1).reverse().map(([w, h, c]) => [-w, h, c]), ...profile]
  const lastHedge = []
  function closeHedge(row, start) {
    for (let i = row + 1; i < row + 5; i++) {
      if (start) indices.push(row, i + 1, i)
      else indices.push(row, i, i + 1)
    }
    // Lower, spreading shoots wrap around the cut ends at gateways.
    if (Math.abs(positions[3 * row]) > 150) return
    for (const i of [0, 5]) {
      const p = (row + i) * 3, q = (row + 5 - i) * 3
      const x = positions[p] * .79 + positions[q] * .21
      const z = positions[p + 2] * .79 + positions[q + 2] * .21
      cloud(x, positions[p + 1] + .7, z, 1.61, 1.56, new THREE.Color(0x526326))
      cloud(x, positions[p + 1] + 1.15, z, 1.28, 1.04, new THREE.Color(0x768338))
    }
  }
  // Distance along the road, in metres. Retain a narrow winding continuation
  // in the far fields but let the banks and foliage taper away first.
  let last
  for (let d = 0; d <= length; ) {
    const { x, z } = centre.getPointAt(d / length)
    const tangent = centre.getTangentAt(d / length)
    const dx = -tangent.z, dz = tangent.x
    const fade = 1 - THREE.MathUtils.smoothstep(Math.abs(x), 245, 335)
    const width = 1 + .041 * Math.sin(d * .23) + .01 * random()
    // Gaps on the house side serve the field track, entrance and outbuilding.
    const opening = (x > -109 && x < -97) || (x > -93 && x < -82) || (x > -16 && x < -10)
    const start = positions.length / 3
    for (const [offset, height, tint] of section) {
      const w = width * offset
      const X = x + w * dx, Z = z + w * dz
      const gap = opening && offset < -1.85
      const y = gap ? (offset < -5 ? -.02 : .025) : height
      const lift = (1 - fade) * .23 * Math.max(0, 1 - Math.abs(w) / 5)
      const colour = gap ? (offset < -4 ? 0x878348 : 0x9f916e) : tint
      vertex(X, level(X, Z) + y + lift, Z, colour, .91 + .16 * random(), d / 3, w / 3)
    }
    connect(last, section.length)
    last = start
    for (const s of [-1, 1]) {
      const side = s === 1 ? 1 : 0
      if ((s < 0 && opening) || !fade) {
        if (lastHedge[side] != null) closeHedge(lastHedge[side], false)
        lastHedge[side] = null
        continue
      }
      const w = s * (3.72 + .18 * Math.sin(.39 * d) + .12 * random())
      const X = x + dx * w, Z = z + dz * w
      const h = fade * (1.61 + .22 * Math.sin(.21 * d + s) + .34 * random())
      const b = .81 + .22 * Math.cos(.67 * d) + .18 * random()
      const top = positions.length / 3
      for (const [a, k, tint] of [[-1, 0, 0x212c14], [-.79, .67, 0x465a22],
        [-.41, .97, 0x607635], [.35, 1, 0x697f38], [.79, .55, 0x485924], [1, 0, 0x252f14]]) {
        const u = X + dx * a, v = Z + dz * a
        vertex(u, level(u, v) + h * k, v, tint, b, d / 4, (k + a * 2) / 4)
      }
      if (lastHedge[side] == null) closeHedge(top, true)
      else connect(lastHedge[side], 6)
      lastHedge[side] = top
      // Share the garden's leaf sprays. Stagger darker side growth below
      // the new tips and reserve the densest foliage for the approach.
      if (x > -146 && x < 112) {
        const near = x > -125 && x < 6
        const y = level(X, Z)
        const tips = new THREE.Color(random() < .19 ? 0x9ea44c : 0x81963b).multiplyScalar(b)
        cloud(X, y + h, Z, 1.58 + .45 * random(), .61 + .55 * random(), tips, undefined, near ? 4 : 2)
        for (const k of [-1, 1]) {
          const a = (.66 + .21 * random()) * k
          const sideTint = new THREE.Color(0x63792b).multiplyScalar(b * (.79 + .5 * random()))
          cloud(X + dx * a, y + h * (.54 + .19 * random()), Z + dz * a,
            1.46 + .39 * random(), 1.44 + .54 * random(), sideTint, undefined, near ? 2 : 1)
        }
      }
    }
    d += Math.abs(x) < 115 ? .76 : Math.abs(x) < 223 ? 1.45 : 3.2
  }

  // Splayed gravel apron joins the existing straight drive at x = -84.
  // The tarmac crown runs just above it to give a clean angled junction.
  for (const [x, z, y] of [[-92.8, 9.5, .049], [-84.2, 18.8, .049], [-84, 12.16, .068], [-84, 15.84, .068]]) {
    vertex(x, level(x, z) + y, z, 0xe5d5b9, 1, x / 2, z / 2)
  }
  connect(positions.length / 3 - 4, 2)

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const lane = new THREE.Mesh(geometry, material)
  lane.name = 'Hedged lane and drive entrance'
  lane.receiveShadow = true
  group.add(lane)

  for (const [x, z, h] of [[-117,-4,10],[-92,16,8],[-70,33,10],[-49,40,9],
    [-37,62,12],[-12,78,9],[22,88,9],[62,88,12],[102,123,8]]) tree(x, z, h)
}
