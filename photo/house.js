import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { project } from './finishes.js'
import { dress } from './aperture.js'

// The existing house is only a context shell in the architect's export.
// Photo-matched details sit against the two blank faces. Coordinates are
// metres from each wall centre, x to the viewer's right, z towards the viewer.
const sides = [-1, 1]
const paint = (color, roughness = .78, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness })

export function addHouse(model, { brick, sash }) {
  const house = new THREE.Group()
  house.name = 'Existing house · elevations'
  const stone = paint(0xe4d5b9), coping = paint(0x96836b), recess = paint(0x332b24)
  const lead = paint(0x686365, .6, .23), iron = paint(0x2a2929, .46, .34)
  const door = paint(0x1d2632, .28), brass = paint(0xc59146, .31, .77)
  const terracotta = [0x98472e, 0x9c4a32, 0x873929, 0xab5134].map(c => paint(c))
  const panes = new THREE.MeshStandardMaterial({
    name: 'Sash glass', userData: { glazing: true, furnished: true }
  })
  const fanlight = new THREE.MeshStandardMaterial({ name: 'Fanlight', userData: { glazing: true } })
  const batches = new Map()
  const frame = new THREE.Matrix4()

  // Bake each elevation's small pieces into material batches. No per-pane
  // draw calls, inspection IDs or edits to the original walls are needed.
  function add(material, geometry, x, y, z, cover) {
    if (!batches.has(material)) batches.set(material, [])
    geometry.translate(x, y, z).applyMatrix4(frame)
    if (material === panes) dress(geometry, cover)
    batches.get(material).push(geometry.index ? geometry.toNonIndexed() : geometry)
  }
  function box(mat, x, y, z, w, h, d) {
    add(mat, new THREE.BoxGeometry(w, h, d), x, y, z)
  }
  function cylinder(mat, x, y, z, top, base, height) {
    add(mat, new THREE.CylinderGeometry(top, base, height, 24), x, y, z)
  }
  function profile(mat, x, y, z, points, depth) {
    const shape = new THREE.Shape(points.map(([u, v]) => new THREE.Vector2(u, v)))
    add(mat, new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), x, y, z)
  }
  function moulding(mat, x, y, z, width, height, bar, depth) {
    for (const sign of sides) {
      box(mat, x + sign * (width - bar) / 2, y, z, bar, height, depth)
      box(mat, x, y + sign * (height - bar) / 2, z, width - 2 * bar, bar, depth)
    }
  }

  // Build the outer leaf around the openings so that the reveals read in
  // raking light. The blank BIMx wall remains behind the window linings.
  function wall(left, right, bottom, top, depth, openings) {
    const rows = [...new Set([bottom, top, ...openings.flatMap(o => [o.bottom, o.top])])].sort((a, b) => a - b)
    for (let i = 1; i < rows.length; i++) {
      const low = rows[i - 1], high = rows[i]
      let start = left
      function piece(end) {
        if (end > start) box(brick, (start + end) / 2, (low + high) / 2, depth / 2,
          end - start, high - low, depth)
      }
      for (const o of openings) {
        if (o.bottom >= high || o.top <= low) continue
        piece(o.x - o.w / 2)
        start = o.x + o.w / 2
      }
      piece(right)
    }
  }

  function brickHead(x, y, z, width) {
    const w = width + .045, count = Math.round(w / .071)
    const edge = (i, spread) => (i / count - .5) * (w + spread)
    box(coping, x, y + .117, z, w, .234, .012)
    for (let i = 0; i < count; i++) {
      const a = i + .04, b = i + .96
      profile(terracotta[i % 4], x, y, z + .004,
        [[edge(a, 0), 0], [edge(b, 0), 0], [edge(b, .21), .23], [edge(a, .21), .23]], .013)
    }
  }

  // A sloped putty fillet catches the light on either side of each
  // painted timber glazing bar. The sash meeting rail stands further out.
  function glazingBar(x, y, z, length, horizontal, rail) {
    const width = rail ? .029 : .014, depth = rail ? .048 : .028
    const section = [[-width, 0], [width, 0], [width - .006, -.009],
      [width - .006, -depth], [-width + .006, -depth], [-width + .006, -.009]]
    const shape = new THREE.Shape(section.map(([u, v]) => new THREE.Vector2(u, v)))
    const bar = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false })
    bar.translate(0, 0, -length / 2).rotateX(-Math.PI / 2)
    if (horizontal) bar.rotateZ(Math.PI / 2)
    add(sash, bar, x, y, z + .011)
  }

  function casement(x, bottom, z, w, h, columns, rows, cover, french = false) {
    const y = bottom + h / 2
    box(recess, x, y, z - .038, w, h, .042)
    add(panes, new THREE.PlaneGeometry(w - .07, h - .07), x, y, z + .0115, cover)
    moulding(sash, x, y, z + .023, w, h, .056, .07)
    for (let i = 1; i < columns; i++) {
      const centre = french && i * 2 === columns
      glazingBar(x + (w - .08) * (i / columns - .5), y, z, h - .09, false, centre)
    }
    for (let i = 1; i < rows; i++) {
      const meeting = i * 2 === rows && !french
      glazingBar(x, y + (h - .08) * (i / rows - .5), z + .0005, w - .09, true, meeting)
    }
  }

  function windows(openings, depth) {
    for (const { x, w, bottom, top, french, blind, cover } of openings) {
      const h = top - bottom
      if (blind) {
        box(brick, x, bottom + h / 2, depth - .097, w, h, .062)
        brickHead(x, top, depth, w)
        continue
      }
      const z = depth - .093
      casement(x, bottom, z, w, h, Math.abs(x) > 5 ? 4 : 3, french ? 6 : 4, cover, french)
      box(stone, x, bottom - .035, depth - .017, w + .108, .07, .245)
      if (french) {
        // The three central openings on the south terrace have projecting
        // stone architraves and individually capped heads.
        for (const side of sides) {
          box(stone, x + side * (w / 2 + .145), h / 2, depth + .077, .29, h, .172)
          box(stone, x + side * (w / 2 + .063), h / 2, depth + .186, .058, h, .059)
          box(stone, x + side * (w / 2 + .24), h / 2, depth + .164, .039, h, .069)
        }
        box(stone, x, top + .154, depth + .08, w + .58, .308, .181)
        box(stone, x, top + .081, depth + .182, w + .61, .055, .064)
        box(stone, x, top + .34, depth + .125, w + .67, .092, .29)
        box(coping, x, top + .401, depth + .143, w + .75, .044, .337)
      } else brickHead(x, top, depth, w)
    }
  }

  function pipe(x, z, height) {
    box(iron, x, height / 2, z, .092, height, .085)
    for (let y = .53; y < height; y += 1.62) box(iron, x, y, z, .136, .055, .128)
    box(iron, x, height - .18, z + .028, .155, .24, .17)
    box(iron, x, height - .08, z + .028, .194, .038, .22)
  }

  function lantern(x, z) {
    box(iron, x, 1.84, z, .194, .37, .11)
    box(brass, x, 1.84, z + .111, .149, .272, .126)
    moulding(iron, x, 1.84, z + .185, .195, .31, .017, .019)
    box(iron, x, 2.019, z + .106, .244, .05, .228)
    box(iron, x, 1.665, z + .106, .215, .052, .212)
  }

  function entrance() {
    // Bow-fronted threshold, paired Tuscan columns, entablature and the
    // ebony panel door with glazed sidelights and an elliptical fanlight.
    box(stone, 0, -.072, 1.08, 3.88, .15, 1.4)
    add(stone, new THREE.CylinderGeometry(1, 1, .14, 48).scale(2.045, 1, .53), 0, -.079, 1.755)
    for (const s of sides) {
      const x = s * 1.475
      box(stone, x, 1.65, .612, .54, 3.3, .366)
      box(stone, x, .245, 1.495, .584, .49, .584)
      box(stone, x, .503, 1.495, .605, .076, .605)
      cylinder(stone, x, 1.927, 1.495, .186, .221, 2.597)
      for (const [y, r, h] of [[.569,.269,.072],[.641,.242,.081],[3.128,.207,.051],[3.215,.247,.096]]) {
        cylinder(stone, x, y, 1.495, r, r + .014, h)
      }
      box(stone, x, 3.298, 1.495, .54, .089, .54)
      casement(s * .875, .691, .546, .485, 1.788, 1, 4)
      box(stone, s * .875, .337, .553, .488, .675, .143)
      moulding(sash, s * .875, .337, .625, .36, .491, .036, .044)
    }
    box(stone, 0, 3.458, 1.107, 3.595, .24, 1.455)
    box(stone, 0, 3.599, 1.107, 3.718, .066, 1.602)
    box(stone, 0, 3.744, 1.107, 3.845, .232, 1.67)
    box(stone, 0, 3.839, 1.107, 3.98, .072, 1.739)
    box(coping, 0, 3.906, 1.107, 4.111, .084, 1.855)
    box(stone, 0, 1.659, .455, 2.518, 3.318, .16)
    box(door, 0, 1.244, .532, 1.236, 2.488, .145)
    for (const s of sides) {
      for (const [y, h] of [[.332,.46],[.991,.614],[1.74,.649],[2.25,.227]]) {
        moulding(door, s * .294, y, .621, .475, h, .042, .05)
        box(door, s * .294, y, .612, .35, h - .127, .062)
      }
    }
    box(brass, 0, .621, .649, .396, .087, .033)
    box(door, 0, .63, .67, .333, .026, .016)
    box(brass, 0, 1.933, .631, .062, .274, .054)
    add(brass, new THREE.TorusGeometry(.066, .012, 8, 26), 0, 1.852, .69)
    add(brass, new THREE.SphereGeometry(.063, 16, 10), 0, .45, .682)
    const arch = [[-1.088, 0]]
    for (let i = 0; i <= 48; i++) {
      const a = i * Math.PI / 48
      arch.push([1.088 * Math.cos(a), .492 * Math.sin(a)])
    }
    profile(fanlight, 0, 2.55, .543, arch, .025)
    for (const s of [-2,-1,0,1,2]) {
      const r = .22 - .018 * s * s
      add(sash, new THREE.TorusGeometry(r, .012, 6, 26), s * .374, 2.565 + r, .584)
    }
    box(sash, 0, 2.523, .555, 2.24, .061, .137)
  }

  // East front. The centre three bays project beyond the flanking pair.
  frame.makeTranslation(-35.386, 0, 4.042)
  const central = [], wings = []
  for (const x of [-8.42, -3.08, 0, 3.08, 8.42]) {
    const set = Math.abs(x) < 5 ? central : wings
    if (x) set.push({ x, w: 1.24, bottom: .59, top: 2.81, cover: [.095, .15, x < -5 ? 0 : .155] })
    set.push({ x, w: 1.22, bottom: 3.974, top: 5.923, cover: x < -5 ? [.505, .5] : x ? [.14, .11] : [] })
  }
  wall(-5.66, 5.66, -.152, 7.428, .459, central)
  windows(central, .459)
  for (const s of sides) {
    const openings = wings.filter(o => Math.sign(o.x) === s)
    wall(Math.min(5.66*s, 11.7*s), Math.max(5.66*s, 11.7*s), -.15, 6.012, .164, openings)
    windows(openings, .164)
    box(brick, s * 5.389, 3.674, .509, .547, 7.589, .16)
    box(brick, s * 8.687, .214, .182, 6.035, .696, .065)
    box(brick, s * 8.687, 6.112, .164, 6.035, .03, .272)
    box(iron, s * 8.844, 6.399, .364, 6.332, .118, .126)
    pipe(s * 5.769, .228, 6.226)
    box(coping, s * 5.389, 7.482, .325, .667, .094, .708)
    cylinder(coping, s * 5.389, 7.607, .312, .109, .181, .164)
    add(coping, new THREE.SphereGeometry(.151, 12, 10).scale(1, 1.486, 1), s * 5.389, 7.888, .312)
  }
  box(brick, 0, 6.745, .477, 11.378, .111, .21)
  box(coping, 0, 7.458, .012, 11.444, .081, 1.013)
  box(brick, 0, 7.03, -.316, 11.31, .77, .638)
  entrance()

  // The central lead dormer has an arched cap, unlike the hipped dormers
  // already present on the side of the roof.
  box(lead, 0, 8.141, -1.8, 1.68, 1.426, 1.578)
  casement(0, 7.604, -.977, 1.235, 1.025, 4, 3, [0, 0, .41], true)
  const cap = []
  for (let i = 0; i <= 32; i++) {
    const angle = i * Math.PI / 32
    cap.push([.943 * Math.cos(angle), .682 * Math.sin(angle)])
  }
  profile(lead, 0, 8.763, -3.05, cap, 2.15)
  add(coping, new THREE.TorusGeometry(.85, .037, 8, 36, Math.PI).scale(1, .71, 1), 0, 8.76, -.882)
  box(coping, 0, 8.771, -1.001, 1.872, .082, .268)

  frame.makeRotationY(-Math.PI / 2).setPosition(-47.086, 0, -3.683)
  const south = []
  for (const x of [-5.329, -2.635, 0, 2.635, 5.329]) {
    const end = Math.abs(x) > 5
    south.push({ x, w: end ? 1.227 : 1.145, bottom: end ? .469 : .025, top: end ? 2.745 : 2.804,
      french: !end, cover: x < -5 || (x > 0 && !end) ? [.50, .51] : [.12, .17] })
    south.push({ x, w: 1.218, bottom: 3.514, top: 5.544, blind: end, cover: x < 0 ? [.51, .51] : [0, 0, 1] })
  }
  wall(-7.725, 7.884, -.15, 6.014, .169, south)
  windows(south, .169)
  box(iron, 0, 6.399, .365, 16.256, .118, .126)
  for (const s of sides) {
    pipe(s * 7.166, .229, 6.246)
    lantern(s * 1.32, .235)
  }
  for (const x of [-2.725, 0, 2.725]) {
    moulding(lead, x, 7.962, -.793, 1.465, 1.26, .143, .081)
    box(lead, x, 7.429, -.789, 1.514, .211, .106)
  }

  // Clay hip caps follow the measured ridge and eaves of the existing
  // house, including the three little hipped roofs over the south dormers.
  frame.identity()
  function ridge(from, to, width = .091) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to)
    const dir = b.clone().sub(a)
    const count = Math.ceil(dir.length() / .308)
    const length = dir.length() / count
    const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
    for (let i = 0; i < count; i++) {
      const p = a.clone().lerp(b, (i + .5) / count)
      const cap = new THREE.CylinderGeometry(width * .83, width, length + .025, 10)
      add(hip, cap.applyQuaternion(rotation), p.x, p.y, p.z)
    }
  }
  const hip = paint(0x735342)
  for (const [x, end] of [[-47.171, -43.838], [-23.601, -26.934]]) {
    ridge([x, 6.52, 4.127], [end, 10.03, .794])
    ridge([x, 6.52, -11.489], [end, 10.03, -8.156])
  }
  for (const z of [-6.406, -3.681, -.956]) {
    for (const side of sides) ridge([-46.26, 8.665, z + side * .74], [-45.66, 9.35, z], .06)
  }
  for (const x of [-37.269, -33.499]) {
    for (const side of sides) ridge([x + side * .74, 8.665, -8.23], [x, 9.35, -7.631], .06)
  }

  // Slim glazing bars over the existing conservatory lantern.
  function bead(from, to) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to)
    const dir = b.clone().sub(a), p = a.clone().lerp(b, .5)
    const bar = new THREE.CylinderGeometry(.025, .025, dir.length(), 8)
    add(iron, bar.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0), dir.normalize())), p.x, p.y, p.z)
  }
  for (const s of sides) {
    const z = -3.295 + s * 1.495
    for (const x of [-20.28, -19.734, -19.19]) bead([x, 3.59, z], [x, 4.3, -3.295])
    for (const t of sides) {
      bead([-19.734 + t * 2.035, 3.59, z], [-19.734 + t * .545, 4.3, -3.295])
    }
  }
  bead([-20.28, 4.3, -3.295], [-19.19, 4.3, -3.295])

  for (const [mat, pieces] of batches) {
    const mesh = new THREE.Mesh(mergeGeometries(pieces), mat)
    if (mat === brick) project(mesh, 'brick')
    mesh.castShadow = mesh.receiveShadow = true
    house.add(mesh)
  }
  model.add(house)
  return house
}
