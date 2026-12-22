import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { eastBoundary, fenceAt } from './fence-route.js'
import { project } from './finishes.js'

// Build in the original pool frame, then turn the whole set-out about Y.
// Local +X points west and local +Z points north in the house frame.
const local = { start: 18.6, end: 33.6, front: -6, back: -1 }
const originX = 26,
  originZ = 21.8
export const pool = {
  south: originX + local.front,
  north: originX + local.back,
  west: originZ - local.end,
  east: originZ - local.start,
  deck: 0.49
}
export const hedgeRuns = [
  [-14.47, -12.21],
  [-10.06, 5.83],
  [6.83, fenceAt(15.89) - 0.3]
]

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
  // The walls and pavilion interrupt the sky reflection at grazing angles.
  water.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 p = cameraPosition - vViewPosition * mat3(viewMatrix);
      vec3 ray = reflect(normalize(p-cameraPosition),normal * mat3(viewMatrix));
      p.xz = vec2(${originZ}-p.z,p.x-${originX}.0);
      ray.xz = vec2(-ray.z,ray.x);
      vec2 edge = mix(vec2(13.65,-9.86),vec2(36.27,5.53),step(vec2(0.),ray.xz));
      vec2 dist = abs(edge-p.xz)/max(abs(ray.xz),vec2(.0001));
      float h = p.y + min(dist.x,dist.y)*ray.y;
      bool west = ray.x > 0. && dist.x <= dist.y;
      bool hedge = west || (ray.z < 0. && dist.y < dist.x);
      vec3 reflected = mix(vec3(.21,.095,.055),vec3(.68,.88,1.12),smoothstep(2.3,2.5,h));
      if(hedge) reflected = mix(vec3(.05,.12,.025),vec3(.68,.88,1.12),smoothstep(.59,.66,h-(west ? .47 : 0.)));
      vec3 hut = p + ray * (2.35-p.z)/max(.001,ray.z);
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
  // North retaining wall and east return. The outer brick face follows
  // the fence, leaving only the radius of the timber posts.
  function wall(x, z, w, d) {
    box(brick, x, 1.05, z, w, 2.6, d)
    box(coping, x, 2.4, z, w + 0.065, 0.1, d + 0.065)
  }
  const join = originZ - fenceAt(31.83) + 0.38
  wall((join + 36.57) / 2, 5.68, 36.57 - join, 0.3)
  const stations = [15.89, ...eastBoundary.map(([x]) => x).filter((x) => x > 15.89 && x < 31.53), 31.53, 31.83]
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1],
      b = stations[i]
    // Shape each course to the fence bends before projecting the UVs.
    function strip(material, y, height, inset, thickness) {
      const g = new T.BoxGeometry(1, height, b - a)
      const p = g.attributes.position
      for (let j = 0; j < p.count; j++) {
        const x = p.getZ(j) < 0 ? a : b
        const outside = originZ - fenceAt(x) + inset
        const inside = thickness ? outside + thickness : 16.19
        p.setXYZ(j, p.getX(j) < 0 ? outside : inside, p.getY(j) + y, x - originX)
      }
      g.computeVertexNormals()
      add(material, g)
    }
    strip(brick, 1.05, 2.6, 0.08, 0.3)
    strip(coping, 2.4, 0.1, 0.05, 0.36)
    if (b <= 31.53) strip(paving, 0.12, 0.74, 0.38, 0)
  }
  const { start, end, front, back } = local
  const { deck } = pool
  const x = (start + end) / 2,
    z = (front + back) / 2,
    w = end - start,
    d = back - front
  function flags(x0, x1, z0, z1) {
    box(paving, (x0 + x1) / 2, deck - 0.15, (z0 + z1) / 2, x1 - x0, 0.3, z1 - z0)
  }
  flags(16.19, start, -9.86, 5.53)
  flags(end, 36.27, -9.86, 5.53)
  flags(start, end, -9.86, front)
  flags(start, end, back, 5.53)
  box(paving, 26.23, 0.12, -9.985, 20.08, 0.74, 0.25)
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

  // Two private changing bays with a shaded oak bench between them.
  box(brick, x, 1.77, 5.19, 6, 2.56, 0.2)
  box(paving, x, 0.55, 3.3, 6, 0.12, 3.8)
  for (const sign of [-1, 1]) {
    const cx = x + sign * 2
    for (const dx of [-0.94, 0.94]) box(brick, cx + dx, 1.81, 3.78, 0.12, 2.4, 2.68)
    box(sage, cx, 1.81, 2.42, 1.9, 2.4, 0.09)
    for (let i = -9; i <= 9; i++) box(dark, cx + i * 0.1, 1.81, 2.369, 0.008, 2.4, 0.008)
    for (const offset of [-0.5, 0.5]) box(trim, cx + offset, 1.7, 2.34, 0.075, 2.18, 0.08)
    box(trim, cx, 2.79, 2.34, 1.075, 0.08, 0.08)
    for (let i = 0; i < 9; i++) box(sage, cx, 2.22 + i * 0.055, 2.32, 0.86, 0.047, 0.06, -0.38)
    box(brass, cx + 0.32, 1.6, 2.29, 0.14, 0.036, 0.09)
    for (const dx of [1.03, 2.86]) {
      box(trim, x + sign * dx, 1.84, 1.66, 0.15, 2.48, 0.15)
      box(coping, x + sign * dx, 0.75, 1.66, 0.24, 0.3, 0.24)
    }
    box(oak, x + sign * 0.7, 0.82, 3.9, 0.1, 0.46, 0.48)
  }
  for (let i = 0; i < 5; i++) box(oak, x, 1.07, 3.68 + i * 0.11, 1.8, 0.07, 0.102)
  box(trim, x, 3.04, 3.23, 6.45, 0.21, 4.62)
  for (const sign of [-1, 1]) {
    box(tiles, x, 3.71, 3.23 + sign * 1.18, 6.6, 0.13, Math.hypot(2.36, 1.18), sign * Math.atan(0.5))
    for (let i = 0; i < 22; i++) box(sage, x + sign * 2.94, 3.145 + i * 0.052, 3.23, 0.1, 0.052, 4.53 - i * 0.208)
  }
  box(tiles, x, 4.33, 3.23, 6.7, 0.16, 0.24)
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
    garden.add(mesh)
    for (const part of parts) part.dispose()
  }
  garden.updateMatrixWorld(true)
  return garden
}
