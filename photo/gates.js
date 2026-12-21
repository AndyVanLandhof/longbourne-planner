import * as THREE from 'three'
import { driveHeight } from './terrain.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// The entrance as seen from the lane. Local X measures along the gate line
// (world Z), local Z points towards an arriving car. Dimensions in metres.
export function addGates(group) {
  const entrance = new THREE.Group()
  entrance.name = 'Drive gates and wicket'
  entrance.userData.location = 'Entrance'
  const gateX = -78.5
  entrance.position.set(gateX, driveHeight(gateX), 0)
  entrance.rotation.y = -Math.PI / 2
  const batches = new Map()
  const finish = (name, roughness, metalness) => new THREE.MeshStandardMaterial({
    name, roughness, metalness, vertexColors: true
  })
  const paint = finish('Painted joinery', 0.64, 0)
  const iron = finish('Blacksmith ironwork', 0.43, 0.38)
  const steel = finish('Brushed fittings', 0.28, 0.71)
  const enamel = finish('Entry controls', 0.23, 0.15)
  const cream = 0xf3efe1, edge = 0xece7d9, black = 0x262429, silver = 0xd6d2c6
  const sides = [-1, 1]
  const placement = new THREE.Matrix4()

  function piece(g, x, y, z, surface, colour) {
    g.translate(x, y, z)
    g.applyMatrix4(placement)
    const geometry = g.index ? g.toNonIndexed() : g
    geometry.deleteAttribute('uv')
    const p = geometry.attributes.position
    const rgb = new Float32Array(3 * p.count)
    const tint = new THREE.Color(colour)
    for (let i = 0; i < p.count; i++) {
      // Slightly warmer, darker paint close to the ground and in rebates.
      const base = surface === paint ? Math.max(0, 1 - p.getY(i) / 0.34) : 0
      rgb[3*i] = tint.r * (1 - 0.15 * base)
      rgb[3*i + 1] = tint.g * (1 - 0.18 * base)
      rgb[3*i + 2] = tint.b * (1 - 0.21 * base)
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
    if (!batches.has(surface)) batches.set(surface, [])
    batches.get(surface).push(geometry)
  }
  function box(x, y, z, w, h, d, surface = paint, colour = cream, radius = 0.003) {
    piece(radius ? new RoundedBoxGeometry(w, h, d, 1, radius) : new THREE.BoxGeometry(w, h, d),
      x, y, z, surface, colour)
  }
  function pin(x, y, z, radius, h, surface = iron, colour = black) {
    piece(new THREE.CylinderGeometry(radius, radius, h, 12), x, y, z, surface, colour)
  }
  function stud(x, y, z, radius = 0.009, surface = steel, colour = silver) {
    piece(new THREE.SphereGeometry(radius, 8, 5).scale(1,1,0.66), x, y, z, surface, colour)
  }
  function cutout(path, x, y, z, thickness, surface = paint, colour = cream) {
    const bevel = surface === paint ? 0.0016 : 0.0008
    const g = new THREE.ExtrudeGeometry(path, {
      depth: thickness - bevel * 2, bevelThickness: bevel, bevelSize: bevel,
      bevelSegments: 1, curveSegments: 10
    })
    piece(g, x, y, z - thickness / 2 + bevel, surface, colour)
  }

  function post(x, height = 2.095) {
    box(x, (height - 0.14) / 2, 0, 0.19, height - 0.14, 0.19)
    for (const y of [height - 0.125, height - 0.093]) {
      box(x, y, 0, 0.193, 0.03, 0.193)
      box(x, y + 0.015, 0, 0.194, 0.005, 0.194, iron, 0x463d32, 0.001)
    }
    box(x, height - 0.061, 0, 0.198, 0.035, 0.198)
    const pyramid = new THREE.ConeGeometry(0.141, 0.045, 4).rotateY(Math.PI / 4)
    piece(pyramid, x, height - 0.0225, 0, paint, 0xfffbef)
  }
  for (const x of [10.905, 12.055, 15.945]) post(x)

  // The pointed ends of the stiles have a pair of small concave shoulders.
  function finial(x, y, z, width = 0.115, thickness = 0.092) {
    const r = width / 2
    const p = new THREE.Shape()
    p.moveTo(-r, 0)
    p.lineTo(r, 0)
    p.lineTo(r, 0.057)
    p.bezierCurveTo(r, 0.079, r - 0.039, 0.076, r, 0.101)
    p.lineTo(r, 0.112)
    p.lineTo(0, 0.177)
    p.lineTo(-r, 0.112)
    p.lineTo(-r, 0.101)
    p.bezierCurveTo(-r + 0.039, 0.076, -r, 0.079, -r, 0.057)
    p.closePath()
    cutout(p, x, y, z, thickness)
  }

  function bay(start, end) {
    const centre = (start + end) / 2, span = end - start
    const w = span / 2
    // Paired curved braces, cut flush under the top rail. Retain the open
    // triangular light at each corner and the small step at each springing.
    for (const s of sides) {
      const p = new THREE.Shape()
      const x = s === -1 ? start : end
      p.moveTo(0, 1.309)
      p.lineTo(-s * 0.017, 1.309)
      p.bezierCurveTo(-s * 0.04, 1.458, -s * w * 0.5, 1.576, -s * (w-0.049), 1.59)
      p.lineTo(-s * (w-0.049), 1.603)
      p.lineTo(-s * 0.125, 1.603)
      p.quadraticCurveTo(-s * 0.047, 1.548, 0, 1.469)
      p.closePath()
      cutout(p, x, 0, 0, 0.067)
    }
    box(centre, 0.67, 0, 0.114, 0.784, 0.067)
    finial(centre, 1.145, 0, 0.114, 0.075)
    // Four narrow iron uprights set behind the joinery in each light.
    box(centre, 1.232, -0.045, span + 0.045, 0.014, 0.013, iron, black, 0)
    for (const s of sides) {
      for (const fraction of [0.43, 0.735]) {
        const x = centre + s * w * fraction
        pin(x, 0.777, -0.042, 0.0087, 1.052)
        pin(x, 1.274, -0.042, 0.0135, 0.016)
        piece(new THREE.OctahedronGeometry(1).scale(0.0137,0.053,0.0137), x, 1.316, -0.042, iron, black)
      }
    }
  }

  // Forge the two straps as a single L with pointed terminals. The pivot
  // barrel and lower opening arm continue around the back of each leaf.
  function hardware(x, direction, upper) {
    const y = upper ? 1.659 : 0.149, h = upper ? -1 : 1
    const outline = [
      [-0.062,-0.029],[-0.029,-0.029],[-0.029,-0.082],[0,-0.11],[0.029,-0.082],
      [0.029,-0.029],[0.382,-0.029],[0.412,0],[0.382,0.029],[0.029,0.029],
      [0.029,0.396],[0,0.425],[-0.029,0.396],[-0.029,0.029],[-0.062,0.029]
    ]
    const strap = new THREE.Shape(outline.map(([u,v]) => new THREE.Vector2(u * direction, v * h)))
    cutout(strap, x, y, 0.055, 0.014, iron, black)
    for (const [dx,dy] of [[0.103,0],[0.34,0],[0,0.112],[0,0.35],[0,-0.07]]) {
      stud(x + direction * dx, y + h * dy, 0.063)
      stud(x + direction * dx, y + h * dy, -0.048, 0.011, iron)
    }
    const pivot = x - direction * 0.081
    pin(pivot, y, 0.05, 0.021, 0.091)
    pin(pivot, y, 0.05, 0.015, 0.124, steel, 0x86847c)
    box(pivot - direction * 0.017, y, 0.032, 0.037, 0.071, 0.067, iron, black)
    if (!upper) {
      box(pivot + 0.175 * direction, 0.043, 0, 0.371, 0.029, 0.067, iron, black)
      pin(pivot + 0.349 * direction, 0.057, 0, 0.024, 0.05)
      box(pivot, 0.011, 0, 0.159, 0.022, 0.203, steel, 0x76726d)
    }
  }

  function leaf(left, right, bays, hingeDirection) {
    const pitch = (right - left - 0.116) / bays
    const first = left + 0.058, last = right - 0.058
    for (let i = 0; i <= bays; i++) {
      const x = first + i * pitch
      const outside = i === 0 || i === bays
      box(x, 0.895, 0, 0.116, 1.636, outside ? 0.094 : 0.09)
      if (outside) finial(x, 1.712, 0)
      if (i === bays) break
      const mid = x + pitch / 2
      for (const [bottom, top] of [[0.078,0.293],[0.614,0.729],[1.044,1.159],[1.601,1.713]]) {
        box(mid, (bottom + top) / 2, 0, pitch - 0.116, top - bottom, 0.089)
      }
      bay(x + 0.058, x + pitch - 0.058)
    }
    for (const upper of [false,true]) hardware(hingeDirection > 0 ? first : last, hingeDirection, upper)
  }
  leaf(11.026, 11.95, 1, 1)
  leaf(12.176, 13.996, 2, 1)
  leaf(14.004, 15.824, 2, -1)

  // Rebated meeting strip, centre latch, and wrought ring on the wicket.
  box(14, 0.812, 0.057, 0.092, 1.469, 0.028, paint, edge)
  finial(14, 1.543, 0.057, 0.092, 0.028)
  stud(14, 1.799, 0.043, 0.019, iron, black)
  box(14, 1.118, -0.057, 0.319, 0.044, 0.019, iron, black)
  pin(13.931, 0.265, -0.069, 0.012, 0.519)
  for (const y of [0.155,0.415]) box(13.931, y, -0.06, 0.098, 0.035, 0.043, iron, black)
  for (const s of sides) {
    stud(11.864, 1.084, s * 0.053, 0.047, iron, black)
    piece(new THREE.TorusGeometry(0.042, 0.007, 7, 22), 11.864, 1.045, s * 0.09, iron, black)
    stud(11.864, 1.087, s * 0.09, 0.013, iron, black)
  }
  box(11.949, 1.073, -0.07, 0.205, 0.028, 0.04, iron, black)

  function keypad(x, y, z, tall) {
    const h = tall ? 0.254 : 0.154
    box(x, y, z, 0.095, h, 0.017, tall ? enamel : steel, tall ? 0x16171c : 0x978d81)
    const top = y + h / 2
    box(x, top - 0.037, z + 0.01, 0.071, 0.024, 0.005, enamel, 0x1e2425, 0.001)
    if (tall) {
      stud(x, top - 0.069, z + 0.012, 0.008, enamel, 0x354754)
      for (let i = 0; i < 4; i++) box(x, top - 0.096 - i * 0.007, z + 0.01, 0.052, 0.003, 0.004, steel, silver, 0)
    }
    for (const col of [-1,0,1]) {
      for (let row = 0; row < 4; row++) stud(x + col * 0.022, y - h / 2 + 0.025 + row * 0.021, z + 0.011, 0.006)
    }
  }
  keypad(12.055, 1.404, 0.103, false)
  function sensor(x, y, z) {
    box(x, y, z, 0.042, 0.131, 0.031, iron, black, 0.009)
    box(x, y + 0.01, z + 0.013, 0.034, 0.094, 0.013, enamel, 0x121013, 0.006)
    stud(x, y - 0.045, z + 0.015, 0.0045, enamel, 0x913626)
  }
  for (const x of [12.055,15.945]) sensor(x,0.61,0.11)

  // Keep the freestanding controls upright at their own points on the slope.
  const rise = z => driveHeight(gateX - z) - entrance.position.y
  placement.makeRotationY(-1.13).setPosition(16.07, rise(3.3), 3.3)
  post(0, 1.545)
  keypad(0, 1.233, 0.103, true)
  placement.makeRotationY(-Math.PI / 2).setPosition(16.07, rise(-3.3), -3.3)
  box(0, 0.337, 0, 0.082, 0.718, 0.086, paint, 0xf7f5ee, 0.034)
  sensor(0, 0.58, 0.056)

  for (const [surface, parts] of batches) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), surface)
    mesh.name = surface.name
    mesh.castShadow = mesh.receiveShadow = true
    entrance.add(mesh)
  }
  group.add(entrance)
  return entrance
}
