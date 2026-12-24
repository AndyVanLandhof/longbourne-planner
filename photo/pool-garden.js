import { northFace, thickness, southFace, westHedge, stairGaps, wallHeight } from './pool-boundary.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { poolWallZ } from './fence-route.js'
import { project } from './finishes.js'

// Build in the original pool frame, then turn the whole set-out about Y.
// Local +X points west and local +Z points north in the house frame.
const local = { start: 18.6, end: 33.6, front: -6, back: -1 }
const originX = 26,
  originZ = 21.8
const insideEast = originZ - poolWallZ + 0.3
export const pool = {
  south: originX + local.front,
  north: originX + local.back,
  west: originZ - local.end,
  east: originZ - local.start,
  deck: 0.49
}
// Replace only the raised garden plots and their low retaining walls in
// landscape mode. The original BIMx elements remain available for inspection.
export function supersededGarden(node) {
  const { layer, type } = node.userData
  const slab = layer === 'A_FLOOR' && type === 'Slab'
  const wall = layer === 'A_WALL_PROP' && type === 'Wall'
  if (!slab && !wall) return false
  const { min, max } = new T.Box3().setFromObject(node)
  if (slab) return Math.abs(max.y - 0.49) < 0.01 && (min.z > 7.6 || (min.x > 15.8 && max.x > 36 && max.z < 6.9))
  if (Math.abs(max.y - 0.65) > 0.01) return false
  return (min.z > 7.4 && max.x > 0) || (min.x > 15.8 && min.z > -12.5 && max.z < 6)
}

// Periodic ripples and concentrated bands of refracted sunlight on the lining.
function ripples() {
  const size = 256,
    data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = ((i % size) * 2 * Math.PI) / size,
      z = (Math.floor(i / size) * 2 * Math.PI) / size
    const a = Math.sin(5 * x + 3 * Math.cos(z * 4 + x)) + Math.sin(7 * z + Math.cos(7 * x))
    const b = Math.sin(9 * z + 2 * Math.sin(x * 3 - z)) + Math.cos(8 * x + 2 * Math.sin(z * 5))
    const light =
      155 +
      9 * a +
      8 * b +
      86 * Math.exp(-14 * (a + b) ** 2) -
      (i % 16 === 0 || Math.floor(i / size) % 16 === 0 ? 24 : 0)
    data.fill(Math.min(255, light), i * 4, i * 4 + 3)
    data[i * 4 + 3] = 255
  }
  const map = new T.DataTexture(data, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

export function addPoolGarden(group, materials) {
  const garden = new T.Group()
  garden.position.set(originX, 0, originZ)
  garden.rotation.y = Math.PI / 2
  garden.name = '15 × 5 m pool and changing pavilion'
  garden.userData.location = 'North walled garden'
  group.add(garden)
  const finish = (color, options) => new T.MeshStandardMaterial({ color, ...options })
  const { brick, paving, tiles } = materials
  const coping = finish(0xe4d6b8),
    trim = finish(0xf7efdd),
    sage = finish(0x657564)
  const dark = finish(0x26312c),
    oak = finish(0x955d35),
    brass = finish(0xd2a868, { metalness: 0.5, roughness: 0.28 })
  const steel = finish(0xdce6ea, { metalness: 0.74, roughness: 0.18 })
  const map = ripples()
  const lining = finish(0x68baba, { map, emissive: 0x062932, emissiveMap: map })
  const water = finish(0x428b96, {
    transparent: true,
    opacity: 0.5,
    metalness: 0.24,
    roughness: 0.09,
    bumpMap: map,
    bumpScale: 0.028,
    envMapIntensity: 1.65,
    depthWrite: false
  })
  const pavilionShift = northFace((pool.west + pool.east) / 2 - 3.35) - thickness - originX - 5.65
  // The walls and pavilion interrupt the sky reflection at grazing angles.
  water.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 p = cameraPosition - vViewPosition * mat3(viewMatrix);
      vec3 ray = reflect(normalize(p-cameraPosition),normal * mat3(viewMatrix));
      p.xz = vec2(${originZ}-p.z,p.x-${originX}.0);
      ray.xz = vec2(-ray.z,ray.x);
      vec2 edge = mix(vec2(${insideEast.toFixed(3)},-9.86),vec2(36.27,${(northFace(-4.3) - originX - thickness).toFixed(3)}),step(vec2(0.),ray.xz));
      vec2 dist = abs(edge-p.xz)/max(abs(ray.xz),vec2(.0001));
      float h = p.y + min(dist.x,dist.y)*ray.y;
      bool west = ray.x > 0. && dist.x <= dist.y;
      bool southWall = ray.z < 0. && dist.y < dist.x;
      vec3 reflected = mix(vec3(.21,.095,.055),vec3(.68,.88,1.12),smoothstep(2.3,2.5,h-(southWall ? .48 : 0.)));
      if(west) reflected = mix(vec3(.05,.12,.025),vec3(.68,.88,1.12),smoothstep(1.02,1.12,h));
      vec3 hut = p + ray * (${(2.35 + pavilionShift).toFixed(4)}-p.z)/max(.001,ray.z);
      float dx = abs(hut.x-25.6);
      if(ray.z>0. && dx<3.2 && hut.y<3.65) {
        reflected = hut.y>3.1 ? vec3(.16,.061,.032) :
          (abs(dx-1.)<.12 || abs(dx-2.86)<.12 ? vec3(.83,.78,.63) : vec3(.09,.12,.085));
      }
      float grazing = 1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      outgoingLight = mix(outgoingLight,reflected,.1+.8*pow(grazing,3.));
      diffuseColor.a += .42*pow(grazing,3.);
      #include <opaque_fragment>`
    )
  }
  const batches = new Map()
  function add(m, g) {
    if (m === brick || m === paving || m === tiles) project({ geometry: g }, m.name)
    if (m === lining) {
      const { position, normal, uv } = g.attributes
      for (let i = 0; i < uv.count; i++) {
        const u = Math.abs(normal.getX(i)) > 0.9 ? position.getZ(i) : position.getX(i)
        const v = Math.abs(normal.getY(i)) > 0.9 ? position.getZ(i) : position.getY(i)
        uv.setXY(i, u / 2.4, v / 2.4)
      }
    }
    if (!batches.has(m)) batches.set(m, [])
    batches.get(m).push(g)
  }
  function box(m, x, y, z, w, h, d, angle = 0) {
    add(m, new T.BoxGeometry(w, h, d).rotateX(angle).translate(x, y, z))
  }
  function rail(m, points, r) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    add(m, new T.TubeGeometry(path, 32, r, 10, false))
  }
  const { start, end, front, back } = local
  const { deck } = pool
  const outsideEast = insideEast - thickness
  const south = southFace - originX
  const west = originZ - westHedge - 0.15
  const insideNorth = (u) => northFace(originZ - u) - thickness - originX

  // Fit the back edge of each slab to the traced line. The pool, the
  // straight east wall and all tread positions stay square to the barn.
  function fitted(material, u0, u1, v0, v1, low, high) {
    const g = new T.BoxGeometry(u1 - u0, high - low, 1).translate((u0 + u1) / 2, (high + low) / 2, 0)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const at = p.getZ(i) < 0 ? v0 : v1
      p.setZ(i, typeof at === 'function' ? at(p.getX(i)) : at)
    }
    g.computeVertexNormals()
    add(material, g)
  }
  const outsideNorth = (u) => insideNorth(u) + thickness
  fitted(brick, outsideEast, west, insideNorth, outsideNorth, -0.25, 2.35)
  fitted(coping, outsideEast, west, (u) => insideNorth(u) - 0.034, outsideNorth, 2.35, 2.45)
  fitted(brick, outsideEast, insideEast, south + thickness, insideNorth, -0.25, 2.35)
  fitted(coping, outsideEast, insideEast + 0.034, south + thickness, (u) => insideNorth(u) - 0.034, 2.35, 2.45)
  fitted(paving, insideEast, start, south + thickness, insideNorth, -0.25, deck)
  fitted(paving, end, west, south + thickness, insideNorth, -0.25, deck)
  fitted(paving, start, end, south + thickness, front, -0.25, deck)
  fitted(paving, start, end, back, insideNorth, -0.25, deck)

  // Eight feet above the terrace including the stone cap. Build an actual
  // segmental opening over each existing flight, with radial rubbed bricks,
  // projecting limestone keys and springing blocks on both faces.
  const top = deck + wallHeight
  const cap = 0.076
  const clay = [0x944c35, 0xa35037, 0x87402e, 0xab5939].map((c) => finish(c))
  const lime = finish(0xd3bfa2)
  function prism(m, points, v, depth) {
    const shape = new T.Shape(points.map(([u, h]) => new T.Vector2(u, h)))
    const geo = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, v)
    // Match the indexed boxes in each material batch.
    geo.setIndex(Array.from({ length: geo.attributes.position.count }, (_, i) => i))
    add(m, geo)
  }
  let cursor = outsideEast
  for (const [a, b] of [...stairGaps].reverse()) {
    const left = originZ - b,
      right = originZ - a
    const mid = (left + right) / 2,
      half = (right - left) / 2
    const rise = half > 0.75 ? 0.31 : 0.22
    const crown = top - cap - 0.175
    const radius = (half * half + rise * rise) / (2 * rise)
    const angle = Math.asin(half / radius)
    const count = half > 0.75 ? 29 : 15
    const arc = (i, offset = 0) => {
      const t = angle * ((2 * i) / count - 1)
      return [mid + (radius + offset) * Math.sin(t), crown - radius + (radius + offset) * Math.cos(t)]
    }
    fitted(brick, cursor, left, south, south + thickness, -0.25, top - cap)
    cursor = right
    prism(
      brick,
      [...Array.from({ length: count + 1 }, (_, i) => arc(i)), [right, top - cap], [left, top - cap]],
      south,
      thickness
    )
    fitted(paving, left, right, south, south + thickness, -0.15, deck)
    for (const side of [-1, 1]) {
      const face = side < 0 ? south : south + thickness
      const ring = (m, i, j, h, depth) =>
        prism(m, [arc(i), arc(j), arc(j, h), arc(i, h)], face + (side < 0 ? -0.001 - depth : 0.001), depth)
      for (let i = 0; i < count; i++) {
        ring(lime, i, i + 1, 0.154, 0.009)
        const key = i === (count - 1) / 2
        ring(
          key ? coping : clay[(i * 7 + Math.floor(i / 3)) % 4],
          i + 0.049,
          i + 0.951,
          key ? 0.175 : 0.154,
          key ? 0.066 : 0.033
        )
      }
      for (const sign of [-1, 1]) {
        const jamb = mid + sign * (half + 0.125)
        box(brick, jamb, (deck + crown - rise) / 2, face + side * 0.026, 0.25, crown - rise - deck, 0.052)
        box(coping, jamb, crown - rise - 0.042, face + side * 0.043, 0.25, 0.084, 0.086)
        box(coping, jamb, deck + 0.105, face + side * 0.043, 0.25, 0.21, 0.086)
      }
    }
  }
  // Continue above the retained 650 mm BIMx wall west of the broad steps.
  fitted(brick, cursor, west, south, south + thickness, 0.65, top - cap)
  const pieces = Math.ceil((west - outsideEast) / 0.85)
  const length = (west - outsideEast) / pieces
  for (let i = 0; i < pieces; i++)
    box(
      coping,
      outsideEast + (i + 0.5) * length,
      top - cap / 2,
      south + thickness / 2,
      length - 0.004,
      cap,
      thickness + 0.074
    )

  const x = (start + end) / 2,
    z = (front + back) / 2,
    w = end - start,
    d = back - front
  for (const side of [-1, 1]) {
    for (let i = 0; i < 20; i++) box(coping, start + 0.375 + i * 0.75, deck, z + side * 2.65, 0.744, 0.045, 0.34)
    for (let i = 0; i < 8; i++) box(coping, x + side * 7.65, deck, z - 2.45 + i * 0.7, 0.34, 0.045, 0.695)
    box(lining, x + side * (w / 2 + 0.04), -1.47, z, 0.08, 3.9, d)
    box(lining, x, -1.47, z + side * (d / 2 + 0.04), w, 3.9, 0.08)
  }
  // Illustrative sloping basin, entry steps and a low board at the west end.
  const slope = Math.atan(2.1 / w)
  add(lining, new T.BoxGeometry(w / Math.cos(slope), 0.12, d).rotateZ(-slope).translate(x, -2.01, z))
  for (let i = 0; i < 6; i++) box(lining, start + 0.16 + 0.32 * i, -0.41 - 0.1 * i, z, 0.32, 1.32 - 0.2 * i, d)
  for (const offset of [-1.7, 1.7])
    rail(
      steel,
      [
        [18.2, 0.49, z + offset],
        [18.2, 1.23, z + offset],
        [18.43, 1.3, z + offset],
        [19.75, 0.52, z + offset],
        [19.85, -0.65, z + offset]
      ],
      0.028
    )
  {
    const g = new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, 0.385, z)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 2)
    add(water, g)
  }
  for (const offset of [-0.18, 0.18]) {
    box(steel, 34.45, 0.67, z + offset, 0.65, 0.36, 0.09)
    box(steel, 34.45, 0.52, z + offset, 0.8, 0.06, 0.17)
  }
  box(trim, 33.6, 0.9, z, 2.8, 0.1, 0.54)
  box(sage, 33.6, 0.952, z, 2.74, 0.009, 0.48)

  // Keep the back eaves just inside the wall at its closest end.
  function pavilion(m, u, h, v, ...size) {
    box(m, u, h, v + pavilionShift, ...size)
  }
  // Two private changing bays with a shaded oak bench between them.
  pavilion(brick, x, 1.77, 5.19, 6, 2.56, 0.2)
  pavilion(paving, x, 0.55, 3.3, 6, 0.12, 3.8)
  for (const sign of [-1, 1]) {
    const cx = x + sign * 2
    for (const dx of [-0.94, 0.94]) pavilion(brick, cx + dx, 1.81, 3.78, 0.12, 2.4, 2.68)
    pavilion(sage, cx, 1.81, 2.42, 1.9, 2.4, 0.09)
    for (let i = -9; i <= 9; i++) pavilion(dark, cx + i * 0.1, 1.81, 2.369, 0.008, 2.4, 0.008)
    for (const offset of [-0.5, 0.5]) pavilion(trim, cx + offset, 1.7, 2.34, 0.075, 2.18, 0.08)
    pavilion(trim, cx, 2.79, 2.34, 1.075, 0.08, 0.08)
    for (let i = 0; i < 9; i++) pavilion(sage, cx, 2.22 + i * 0.055, 2.32, 0.86, 0.047, 0.06, -0.38)
    pavilion(brass, cx + 0.32, 1.6, 2.29, 0.14, 0.036, 0.09)
    for (const dx of [1.03, 2.86]) {
      pavilion(trim, x + sign * dx, 1.84, 1.66, 0.15, 2.48, 0.15)
      pavilion(coping, x + sign * dx, 0.75, 1.66, 0.24, 0.3, 0.24)
    }
    pavilion(oak, x + sign * 0.7, 0.82, 3.9, 0.1, 0.46, 0.48)
  }
  for (let i = 0; i < 5; i++) pavilion(oak, x, 1.07, 3.68 + i * 0.11, 1.8, 0.07, 0.102)
  pavilion(trim, x, 3.04, 3.23, 6.45, 0.21, 4.62)
  for (const sign of [-1, 1]) {
    pavilion(tiles, x, 3.71, 3.23 + sign * 1.18, 6.6, 0.13, Math.hypot(2.36, 1.18), sign * Math.atan(0.5))
    for (let i = 0; i < 22; i++) pavilion(sage, x + sign * 2.94, 3.145 + i * 0.052, 3.23, 0.1, 0.052, 4.53 - i * 0.208)
  }
  pavilion(tiles, x, 4.33, 3.23, 6.7, 0.16, 0.24)
  // Pairs of teak loungers on the sunny side of the terrace.
  for (const cx of [20.4, 21.65, 30.55, 31.8]) {
    for (const dx of [-0.36, 0.36]) {
      box(oak, cx + dx, 0.74, 2.65, 0.07, 0.12, 2.08)
      for (const dz of [-0.8, 0.8]) box(oak, cx + dx, 0.61, 2.65 + dz, 0.07, 0.25, 0.07)
    }
    box(trim, cx, 0.86, 2.25, 0.8, 0.14, 1.35)
    box(trim, cx, 1.09, 3.23, 0.8, 0.14, 0.78, -0.62)
    box(sage, cx, 0.943, 2.04, 0.81, 0.035, 0.38)
  }
  for (const [material, parts] of batches) {
    const mesh = new T.Mesh(mergeGeometries(parts), material)
    mesh.receiveShadow = true
    mesh.castShadow = material !== water
    if (material === water) mesh.name = 'Outdoor pool surface'
    garden.add(mesh)
    for (const part of parts) part.dispose()
  }
  garden.updateMatrixWorld(true)
  return garden
}
