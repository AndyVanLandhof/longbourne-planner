import { variation } from './samples.js'
import { neutralCream } from './interior-finishes.js'
import * as THREE from 'three'
import { isLoggiaWall } from './masonry.js'

// A 4.8 m by 2.4 m piece of sawn oak. The grain continues around the tile
// edges. Deflect the growth rings around knots, then add saw marks and pores.
// The same grain drives colour, roughness and relief under the moving camera.
function oakMaps(sample) {
  const detail = variation(sample)
  const width = 1536, height = 768
  let seed = 47
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const samples = Float32Array.from({ length: 256 * 256 }, () => random() - .5)
  function noise(x, y, nx, ny) {
    const u = x * nx / width, v = y * ny / height
    const i = Math.floor(u), j = Math.floor(v)
    const x0 = i & (nx - 1), x1 = (i + 1) & (nx - 1)
    const y0 = (j & (ny - 1)) * 256, y1 = ((j + 1) & (ny - 1)) * 256
    const a = u - i, b = v - j
    return (1 - b) * ((1 - a) * samples[y0 + x0] + a * samples[y0 + x1])
      + b * ((1 - a) * samples[y1 + x0] + a * samples[y1 + x1])
  }

  const colour = new Uint8ClampedArray(width * height * 4)
  const relief = new Uint8ClampedArray(colour.length)
  const knots = Array.from({ length: 40 }, () => ({
    x: 75 + random() * (width - 150), y: 35 + random() * (height - 70), r: 2 + random() * 5
  }))
  for (let y = 0; y < height; y++) {
    const near = knots.filter(k => Math.abs(y - k.y) < 34)
    for (let x = 0; x < width; x++) {
      let v = y + 19 * noise(x, y, 4, 8) + 2.8 * noise(x, y, 16, 16)
      let knot = 0
      for (const k of near) {
        const dx = (x - k.x) / (k.r * 1.75), dy = (y - k.y) / k.r
        const d = dx * dx + dy * dy
        if (d > 22) continue
        v -= dy * k.r * 3.5 / (3 + d)
        if (d < 1.3) knot = 53 + 19 * Math.cos(d * 16)
      }
      const band = 35 * noise(x, v, 8, 64) + 27 * noise(x, v, 16, 256)
      const ring = Math.sin(v * Math.PI * 2 * 143 / height + 14 * noise(x, v, 8, 32))
      const fleck = 23 * (random() - .5) + 11 * noise(x, y, 256, 128)
      const tone = .62 * detail(x*.5,y*.38) + band + 10 * ring - 14 * Math.max(0, ring) ** 6 + fleck - knot
      const silver = 31 * noise(x, y, 4, 16) + 23 * noise(x, v, 32, 64)
      const i = (x + y * width) * 4
      colour[i] = 155 + tone + silver * .44
      colour[i + 1] = 124 + tone * .9 + silver * .74
      colour[i + 2] = 92 + tone * .8 + silver
      relief[i] = 126 + tone * .78
      relief[i + 1] = 210 + fleck + silver
      colour[i + 3] = relief[i + 3] = 255
    }
  }
  // Reserve a constant sample for the lime plaster on interior faces.
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const i = (y * width + x) * 4
    colour.set([255, 255, 255, 255], i)
    relief.set([128, 235, 0, 255], i)
  }
  function texture(data) {
    const map = new THREE.DataTexture(new Uint8Array(data.buffer), width, height)
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.magFilter = THREE.LinearFilter
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.anisotropy = 4
    map.needsUpdate = true
    return map
  }
  const map = texture(colour), bumpMap = texture(relief)
  map.colorSpace = THREE.SRGBColorSpace
  return { map, bumpMap, roughnessMap: bumpMap }
}

// The August export uses the same mapped material for the outer leaf and
// several internal walls. Match the proposed envelope only. The signed axis
// points out of the room, including the two returns of the projecting bay.
const exterior = {
  '25D6EF99': 'x+', '3126F4E8': 'x-', '4222399D': 'z+', '5691DE69': 'z+',
  '580320E3': 'x+', '5ADF3B4C': 'z+', '626516F9': 'z+', '7A701980': 'z-',
  '7AD613A0': 'x-', '7FB4FB8C': 'z-', '804D5C41': 'loggia', '89A52D34': 'x-',
  '9B71E1DD': 'z+', '9EE34E70': 'z+', 'A2A4366F': 'z-', 'B1338224': 'z+',
  'B4D479F7': 'z+', 'CFCBF93A': 'z-', 'DD8F319A': 'x+', 'E4BB39AE': 'x-'
}

function timberPart(mesh, owner) {
  if (owner.layer === 'A_WALL_PROP' && owner.type === 'Wall' &&
    ['gable', 'flint'].includes(mesh.material.name)) return exterior[owner.guid?.slice(0, 8)]
  if (owner.layer === 'A_BEAMS' && owner.type === 'Beam' && owner.id === 'Beam-014') {
    if (mesh.material.name === 'arch') return 'arch'
    if (mesh.material.name === 'Archicad A00B62FB') return 'side arch'
  }
}

// Intersect each exposed triangle with horizontal planes. The resulting
// planks follow the actual window cutouts, arch and raking edges of the BIM.
function clip(polygon, height, above) {
  const result = []
  let a = polygon[polygon.length - 1]
  for (const b of polygon) {
    if ((a.y < height && b.y > height) || (a.y > height && b.y < height)) {
      result.push(a.clone().lerp(b, (height - a.y) / (b.y - a.y)))
    }
    if (above ? b.y >= height : b.y <= height) result.push(b)
    a = b
  }
  return result
}

const pitch = .15
const warm = new THREE.Color(0xf7ede2)
const stain = new THREE.Color(0xb3b3b6)
const plaster = new THREE.Color(neutralCream)

function timberGeometry(source, part) {
  const positions = [], colours = [], uvs = []
  const { position } = source.attributes
  const axis = part[0] === 'x' ? 'x' : 'z'
  const sign = part[1] === '+' ? 1 : -1
  const along = axis === 'x' ? 'z' : 'x'
  const arch = part === 'arch' || part === 'side arch'
  const loggia = part === 'loggia'
  if (!source.boundingBox) source.computeBoundingBox()
  const face = sign === 1 ? source.boundingBox.max[axis] : source.boundingBox.min[axis]
  function vertex(p, u, v, tint, shade = 1) {
    positions.push(p.x, p.y, p.z)
    colours.push(tint.r * shade, tint.g * shade, tint.b * shade)
    uvs.push(u / 4.8, v / 2.4)
  }
  // 150 mm exposure. The bottom lip projects 17 mm and returns to the
  // backing over 5 mm. The top of the course sits in the shadow of the next.
  function board(points, row, normal) {
    const base = row * pitch
    const run = Math.sin(row * 13.14 + face)
    const shade = .87 + run * .13
    const profile = [[0, 0, .22], [.005, .017, 1.14], [.126, .003, 1], [pitch, 0, .42]]
    for (let j = 1; j < profile.length; j++) {
      const [lo, start, light] = profile[j - 1], [hi, end, dark] = profile[j]
      const slice = clip(clip(points, base + lo, true), base + hi, false)
      function edge(p) {
        const t = (p.y - base - lo) / (hi - lo)
        const q = p.clone().addScaledVector(normal, THREE.MathUtils.lerp(start, end, t))
        vertex(q, p[along] + 2 * run, p.y, stain, shade * THREE.MathUtils.lerp(light, dark, t))
      }
      for (let k = 2; k < slice.length; k++) {
        edge(slice[0])
        edge(slice[k - 1])
        edge(slice[k])
      }
    }
  }

  const normal = new THREE.Vector3()
  const read = i => new THREE.Vector3().fromBufferAttribute(position, source.index ? source.index.getX(i) : i)
  for (let i = 0; i < (source.index || position).count; i += 3) {
    const points = [read(i), read(i + 1), read(i + 2)]
    THREE.Triangle.getNormal(...points, normal)
    const flush = Math.abs(points[0][axis] - face) < .002
    const outside = flush && normal[axis] * sign > .999
    const min = Math.min(...points.map(p => p.y)), max = Math.max(...points.map(p => p.y))
    if (!arch && outside) {
      // A triangle can span both an oak post and the boarded fascia above it.
      const firstRow = Math.max(Math.floor(min / pitch), loggia ? 15 : -Infinity)
      for (let row = firstRow; row < Math.ceil(max / pitch); row++) board(points, row, normal)
      if (!loggia || min >= 15 * pitch) continue
    }
    const remaining = loggia && outside ? clip(points, 15 * pitch, false) : points
    for (let j = 2; j < remaining.length; j++) {
      for (const p of [remaining[0], remaining[j - 1], remaining[j]]) {
        if (arch) {
          // Follow the fitted arch band, keeping the oak proud of the laps.
          const side = part === 'side arch'
          const dx = side ? p.z - .197 : p.x - .9
          const dy = side ? p.y - .56 : p.y + .748
          const depth = side ? p.x : -p.z
          if (depth > (side ? 10.06 : 10.83)) p[side ? 'x' : 'z'] += side ? .019 : -.024
          vertex(p, Math.atan2(dx, dy) * (side ? 1.6 : 3.62), .6 * Math.hypot(dx, dy) + .4 * p.y + depth, warm)
        } else if (!loggia && normal[axis] * sign < -.99) {
          vertex(p, .00625, .00625, plaster)
        } else {
          // Run the grain vertically on the oak piers and window returns.
          const vertical = Math.abs(normal.y) < .6
          vertex(p, vertical ? p.y : p[along], vertical ? p.z + p.x : p[axis] + p.y, warm)
        }
      }
    }
  }
  // Cover the cut ends of the laps with oak jambs and corner boards. The
  // limits follow the model's two Beam-014 arches and WD-01…06 openings.
  function post(start, end, bottom, top, depth = .05) {
    const width = end - start
    const box = new THREE.BoxGeometry(axis === 'x' ? depth : width, top - bottom, axis === 'z' ? depth : width)
    const offset = new THREE.Vector3()
    offset[axis] = face + sign * (.034 - depth / 2)
    offset[along] = (start + end) / 2
    offset.y = (bottom + top) / 2
    const p = new THREE.Vector3()
    for (let i = 0; i < box.index.count; i++) {
      p.fromBufferAttribute(box.attributes.position, box.index.getX(i)).add(offset)
      vertex(p, p.y + start, p.x + p.z, warm)
    }
    box.dispose()
  }
  function jambs(left, right, bottom, top, width) {
    post(left - width, left, bottom, top)
    post(right, right + width, bottom, top)
  }
  if (part === 'z-' && face < -10) {
    jambs(-.8, 2.6, 0, 2.1, .25)
    jambs(-2.141, -1.356, .15, 2.1, .125)
    jambs(3.156, 3.941, .15, 2.1, .125)
    post(-3.794, -3.63, -.15, 2.699, .182)
    post(5.43, 5.594, -.15, 2.655, .182)
  } else if (part === 'x+' && face > 10) {
    jambs(-1.129, 1.521, .2, 1.341, .215)
    jambs(5.073, 5.923, 1, 1.99, .1)
    post(-1.823, -1.66, -.15, 3.15, .182)
    post(7.656, 7.82, -.15, 3.15, .182)
  } else if (part === 'x+' && Math.abs(face - 5.56) < .002) {
    jambs(-6.376, -4.276, .2, 2.084, .115)
  } else if (part === 'x-' && Math.abs(face + 3.76) < .002) {
    jambs(-8.694, -7.494, .15, 1.98, .115)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.computeVertexNormals()
  return geometry
}

// Keep the original mesh and BIM identity for picking. Both finishes share
// the camera, environment and occlusion bake. No model reload on a switch.
export function timberOption(model, sample) {
  const replacements = []
  // The AO shader is attached at scene setup. Allocate the textures and
  // detailed geometry only on the first request for the timber finish.
  const material = new THREE.MeshStandardMaterial({
    name: 'Weatherboard and oak', vertexColors: true, side: THREE.DoubleSide, bumpScale: .0022
  })
  model.traverse(mesh => {
    if (!mesh.isMesh) return
    let owner = mesh
    while (owner && !owner.userData.guid) owner = owner.parent
    if (!owner) return
    const part = timberPart(mesh, owner.userData)
    if (!part) return
    const masonry = { geometry: mesh.geometry, material: mesh.material }
    const loggia = isLoggiaWall(owner.userData.guid)
    replacements.push({ mesh, masonry, part, loggia })
  })
  return {
    material,
    set(enabled, keepLoggia = false) {
      if (enabled && !material.map) Object.assign(material, oakMaps(sample))
      for (const item of replacements) {
        const { mesh, masonry, part } = item
        const apply = enabled && !(keepLoggia && item.loggia)
        if (apply) item.timber ??= { geometry: timberGeometry(masonry.geometry, part), material }
        Object.assign(mesh, apply ? item.timber : masonry)
      }
    },
    dispose() {
      for (const { timber } of replacements) timber?.geometry.dispose()
      material.map?.dispose()
      material.bumpMap?.dispose()
      material.dispose()
    }
  }
}
