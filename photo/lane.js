import * as THREE from 'three'

// The lane follows the bends in the overhead reference. Local +X is north
// along the house and +Z points out of its east-facing front door.
const bends = [
  [-490, -63], [-320, -24], [-233, -26], [-171, -9], [-130, -12],
  [-106, -1], [-102, 2], [-94, 8], [-84, 18.9], [-76, 24], [-60, 37],
  [-48, 47], [-35, 57], [-30, 66], [-24, 71], [-8, 74],
  [17, 83], [59, 92], [96, 115], [167, 124], [219, 144], [318, 137], [485, 158], [552, 189], [607, 246]
]

function mesh(positions, colors, uvs, indices, material) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return new THREE.Mesh(geometry, material)
}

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
  const color = new THREE.Color(), tar = new THREE.Color(0x737175)
  function vertex(x, y, z, tint, brightness, u, v, resurface = 0) {
    positions.push(x, y, z)
    color.setHex(tint).lerp(tar, resurface).multiplyScalar(brightness).toArray(colors, colors.length)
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
  const lastHedge = [], apron = []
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
    const drive = x > -92 && x < -79.5
    const resurfaced = 1 - THREE.MathUtils.smoothstep(Math.abs(x + 86), 5, 14)
    const opening = (x > -109 && x < -97) || drive || (x > -16 && x < -10)
    const start = positions.length / 3
    for (const [offset, height, tint] of section) {
      const w = width * offset
      const X = x + w * dx, Z = z + w * dz
      const gap = opening && offset < -1.85
      const y = drive && gap ? -.035 : gap ? (offset < -5 ? -.02 : .025) : height
      const lift = (1 - fade) * .23 * Math.max(0, 1 - Math.abs(w) / 5)
      const colour = gap ? (offset < -4 ? 0x878348 : 0x9f916e) : tint
      vertex(X, level(X, Z) + y + lift, Z, colour, .91 + .16 * random(), d / 3, w / 3,
        Math.abs(offset) <= 1.85 ? resurfaced : 0)
      if (offset === -1.85 && x > -90.7 && x < -81.35) apron.push(new THREE.Vector2(X, Z))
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

  // Follow the exact edge of the curved carriageway. The right return
  // sweeps into the drive, then straightens just before the entry phone.
  const lip = apron.length - 1
  const flare = new THREE.QuadraticBezierCurve(apron[lip],
    new THREE.Vector2(-84.6, 15.95), new THREE.Vector2(-82.1, 15.95))
  apron.push(...flare.getPoints(14).slice(1), new THREE.Vector2(-78.5, 15.95), new THREE.Vector2(-78.5, 10.86))
  const base = positions.length / 3
  apron.forEach(({ x, y: z }, i) => {
    vertex(x, level(x, z) + (i <= lip ? .058 : .068), z, 0x737175, .91 + .16 * random(), x / 1.5, z / 1.5)
  })
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(apron, [])) indices.push(base + a, base + c, base + b)

  // Exposed edge of the tarmac along the grass.
  for (let i = lip; i < apron.length; i++) {
    const j = positions.length / 3
    for (const k of [i, (i + 1) % apron.length]) {
      const { x, y: z } = apron[k]
      vertex(x, positions[(base + k) * 3 + 1], z, 0x5a595b, 1, x, z)
      vertex(x, level(x, z) - .01, z, 0x353332, 1, x, z)
    }
    indices.push(j, j + 1, j + 2, j + 1, j + 3, j + 2)
  }
  const lane = mesh(positions, colors, uvs, indices, material)
  lane.name = 'Hedged lane and drive entrance'
  lane.receiveShadow = true
  group.add(lane)
  verge(group, level, random, map)

  for (const [x, z, h] of [[-117,-4,10],[-92,16,8],[-70,33,10],[-49,40,9],
    [-37,62,12],[-12,78,9],[22,88,9],[62,88,12],[102,123,8]]) tree(x, z, h)
}

// Rough oak markers with weathered caps, and the dark pole on the outside
// of the bend. Batch the small fittings with the woven screen.
function verge(group, level, random, map) {
  const positions = [], colors = [], uvs = [], indices = []
  function post(x, z, from, to, bottom, top, sides, tint) {
    const part = new THREE.CylinderGeometry(top, bottom, to - from, sides, 1, false, Math.PI / sides)
    const p = part.attributes.position, uv = part.attributes.uv, start = positions.length / 3
    const c = new THREE.Color(tint), y = level(x, z) + (from + to) / 2
    for (let i = 0; i < p.count; i++) {
      positions.push(x + p.getX(i), y + p.getY(i), z + p.getZ(i))
      c.toArray(colors, colors.length)
      uvs.push(uv.getX(i) * 2, uv.getY(i) * .1)
    }
    for (const i of part.index.array) indices.push(start + i)
    part.dispose()
  }
  for (const [x, z] of [[-79.4, 10.23], [-80.9, 10.18], [-82.4, 10.12], [-83.9, 10.06], [-85.4, 10],
    [-79.8, 17.28], [-81.2, 17.87]]) {
    const h = .77 + random() * .07
    post(x, z, -.05, h, .145, .14, 4, 0x695344)
    post(x, z, h - .04, h, .142, .142, 4, 0x3b3129)
    post(x, z, h, h + .04, .14, .065, 4, 0x867261)
  }
  post(-80.84, 18.49, -.05, 4.9, .074, .058, 10, 0x262625)
  post(-80.84, 18.49, 4.43, 4.51, .061, .061, 10, 0x929491)
  post(-80.84, 18.49, .98, 1.21, .096, .096, 6, 0x18181a)

  // Hazel rods pass alternately in front of and behind the uprights.
  const bays = 36
  let previous
  for (let i = 0; i <= bays; i++) {
    const x = -89.32 + 10.82 * i / bays, z = 7.46 - 1.06 * i / bays
    post(x, z, -.05, 2.08 + .06 * random(), .027, .023, 6, 0x563d2f)
    const start = positions.length / 3, ground = level(x, z)
    for (let j = 0; j <= 100; j++) {
      const y = ground + j * .0206 + .011 * Math.sin(.6 * i + j * .11)
      const w = j % 2 ? .043 * ((i + (j - 1) / 2) % 2 ? 1 : -1) : 0
      positions.push(x, y, z + w)
      const c = new THREE.Color(j % 2 ? 0x926f56 : 0x412c1f)
      c.multiplyScalar(.76 + .38 * random()).toArray(colors, colors.length)
      uvs.push(x, j / 10)
      if (i && j) {
        const a = previous + j - 1, b = start + j - 1
        indices.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
    previous = start
  }
  const material = new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide })
  const screen = mesh(positions, colors, uvs, indices, material)
  screen.name = 'Hazel screen and timber markers'
  screen.castShadow = screen.receiveShadow = true
  group.add(screen)
}
