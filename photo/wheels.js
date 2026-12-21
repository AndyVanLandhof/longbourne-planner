import * as THREE from 'three'

const turn = Math.PI * 2
const styles = {
  velar:     { rim: 0.745, count: 5, face: 0xe6e4dc, side: 0x42464b, lip: 0xbec3c6 },
  macan:     { rim: 0.757, count: 5, face: 0x454649, side: 0x191b1e, lip: 0x56585c },
  discovery: { rim: 0.667, count: 6, face: 0xd8d9db, side: 0x949699, lip: 0xdadada },
  mini:      { rim: 0.704, count: 8, face: 0xd5d8da, side: 0x202327, lip: 0xbfc2c4 }
}

// Three batches per wheel. Vertex colours keep the cut edges, recesses and
// calliper details in their respective metallic, rubber or painted finish.
function batch(parent, name, metalness, roughness) {
  const positions = [], colours = [], indices = []
  const colour = new THREE.Color()
  function vertex(point, tint) {
    const index = positions.length / 3
    positions.push(...point)
    colour.setHex(tint)
    colours.push(colour.r, colour.g, colour.b)
    return index
  }
  function quad(a, b, c, d) {
    indices.push(a, b, d, b, c, d)
  }
  function panel(points, tint) {
    quad(...points.map(p => vertex(p, tint)))
  }

  // Revolve an axial section around X. Adjacent strips share their normals.
  function turnSection(section, steps = 40, cy = 0, cz = 0) {
    let last
    for (const [x, radius, tint] of section) {
      if (radius === 0) {
        const centre = vertex([x, cy, cz], tint)
        for (let i = 0; i < steps; i++) indices.push(last[i], last[(i + 1) % steps], centre)
        break
      }
      const ring = []
      for (let i = 0; i < steps; i++) {
        const a = turn * i / steps
        ring.push(vertex([x, cy + radius * Math.cos(a), cz + radius * Math.sin(a)], tint))
      }
      if (last) for (let i = 0; i < steps; i++) {
        const j = (i + 1) % steps
        quad(last[i], last[j], ring[j], ring[i])
      }
      last = ring
    }
  }

  function finish() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, metalness, roughness }))
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
  }
  return { turnSection, panel, finish }
}

// A single wheel in metres. Axle X, outboard face +X, up +Y.
export function wheelSet(kind, radius, tyreWidth) {
  const style = styles[kind]
  const wheel = new THREE.Group()
  const tyre = batch(wheel, 'Tyre', 0, 0.84)
  const alloy = batch(wheel, 'Alloy', 0.78, kind === 'macan' ? 0.29 : 0.24)
  const brakes = batch(wheel, 'Brake', 0.34, 0.41)
  const w = tyreWidth / 2, r = radius * style.rim
  const { face, side, lip } = style
  const rubber = 0x242528, tread = 0x1f2021, groove = 0x0c0d0e

  // Shoulder rolls into the tread. Leave three channels and a raised
  // protective rib just in front of the rim.
  const section = [[-0.90 * w, r, rubber], [-w, 0.87 * radius, rubber],
    [-0.93 * w, 0.96 * radius, rubber], [-0.78 * w, radius, tread]]
  for (const channel of [-0.39, 0, 0.39]) {
    section.push([(channel - 0.05) * w, radius, tread],
      [channel * w, radius - 0.008, groove], [(channel + 0.05) * w, radius, tread])
  }
  section.push([0.78 * w, radius, tread], [0.91 * w, 0.975 * radius, rubber],
    [0.99 * w, 0.925 * radius, rubber], [w, 0.875 * radius, 0x2b2c2e],
    [0.98 * w, r + 0.014, tread], [w, r + 0.008, 0x343537], [0.94 * w, r - 0.003, rubber])
  tyre.turnSection(section)

  // Return of the alloy lip and the inner barrel.
  alloy.turnSection([[-0.90 * w, r, side], [0.93 * w, r, side], [0.985 * w, r - 0.003, lip],
    [0.985 * w, r - 0.009, lip], [0.90 * w, r - 0.014, side],
    [0.57 * w, r - 0.016, 0x26282b], [-0.90 * w, r - 0.016, 0x161719]])

  // Each station gives the radius, lateral offset, half width and face
  // depth as fractions of the rim radius or axial half-width.
  function spoke(angle, stations) {
    const cos = Math.cos(angle), sin = Math.sin(angle)
    let previous
    for (const [radial, offset, width, depth] of stations) {
      const point = (d, t) => [d * w, (radial * cos - t * sin) * r, (radial * sin + t * cos) * r]
      const left = offset - width, right = offset + width
      const cut = kind === 'mini' ? width * 0.7 : 0.014
      const current = [point(depth, left + cut), point(depth, right - 0.014),
        point(depth - 0.06, right), point(0.54, right), point(0.54, left), point(depth - 0.06, left)]
      if (previous) for (let i = 0; i < current.length; i++) {
        const j = (i + 1) % current.length
        alloy.panel([previous[i], current[i], current[j], previous[j]], i === 0 ? face : i === 3 ? 0x27292b : side)
      }
      previous = current
    }
  }
  for (let i = 0; i < style.count; i++) {
    const angle = turn * i / style.count
    if (kind === 'mini') {
      spoke(angle, [[0.18, 0, 0.066, 0.78], [0.62, 0.07, 0.105, 0.94], [0.95, 0.16, 0.14, 0.91]])
    } else if (kind === 'discovery') {
      spoke(angle, [[0.18, 0, 0.093, 0.77], [0.61, 0, 0.082, 0.93], [0.97, 0, 0.136, 0.90]])
    } else {
      const sport = kind === 'macan'
      for (const sign of [-1, 1]) {
        spoke(angle, [[0.18, sign * 0.048, 0.048, 0.76],
          [0.49, sign * (sport ? 0.089 : 0.065), sport ? 0.042 : 0.063, 0.88],
          [0.74, sign * (sport ? 0.17 : 0.104), sport ? 0.039 : 0.066, 0.95],
          [0.94, sign * (sport ? 0.27 : 0.176), sport ? 0.05 : 0.091, 0.92]])
      }
    }
  }
  alloy.turnSection([[w * 0.53, r * 0.24, side], [w * 0.76, r * 0.24, side],
    [w * 0.80, r * 0.215, face], [w * 0.80, r * 0.099, side],
    [w * 0.83, r * 0.089, lip], [w * 0.83, r * 0.083, 0x1b1c20], [w * 0.83, 0, 0x242528]], 24)
  for (let i = 0; i < 5; i++) {
    const angle = turn * (i + 0.5) / 5
    alloy.turnSection([[0.79 * w, 0.014, groove], [0.81 * w, 0.013, groove],
      [0.84 * w, 0.009, 0x9a9a9a], [0.84 * w, 0, 0x56575a]], 6,
      0.164 * r * Math.cos(angle), 0.164 * r * Math.sin(angle))
  }

  const disc = kind === 'macan' ? 0.73 : 0.66
  brakes.turnSection([[0.03 * w, r * disc, 0x3b3c3c], [0.24 * w, r * disc, 0x8a8986],
    [0.24 * w, r * (disc - 0.04), 0x797976], [0.24 * w, r * 0.38, 0x606060],
    [0.28 * w, r * 0.35, 0x303033], [0.54 * w, r * 0.22, 0x232425]], 32)
  if (kind === 'macan') {
    // Paired recesses in the swept track of the sport discs.
    for (let i = 0; i < 32; i++) {
      for (let j = 0; j < 2; j++) {
        const a = turn * (i + j * 0.4) / 32, distance = (0.62 - j * 0.09) * r
        brakes.turnSection([[0.25 * w, 0.0032, groove], [0.25 * w, 0, groove]], 6,
          distance * Math.cos(a), distance * Math.sin(a))
      }
    }
  }
  const paint = kind === 'macan' ? 0xb51a15 : 0x484a4d
  let previous
  for (let i = 0; i <= 6; i++) {
    const a = 0.95 + i * 0.18
    const point = (x, radius) => [x * w, radius * r * Math.cos(a), radius * r * Math.sin(a)]
    const current = [point(0, disc + 0.09), point(0.37, disc + 0.09),
      point(0.46, disc + 0.045), point(0.46, disc - (i === 0 || i === 6 ? 0.055 : 0.126)), point(0.25, disc - 0.1)]
    if (previous) for (let j = 0; j < 4; ++j) {
      brakes.panel([previous[j], current[j], current[j + 1], previous[j + 1]], paint)
    }
    previous = current
  }
  tyre.finish()
  alloy.finish()
  brakes.finish()
  return wheel
}
