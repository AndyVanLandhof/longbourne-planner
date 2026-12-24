import * as THREE from 'three'
import { onRoute } from './lane.js'
import { westRun } from './fence-route.js'
import { bearing, fromBearing, level } from './terrain.js'
import { crest, hanger } from './relief.js'
import { woods as groves, farms, margins, parcels, roads, streams } from './district.js'

const { sin, cos, PI } = Math
const { smoothstep } = THREE.MathUtils
const mapWidth = 2560

function insideCopse(copse, x, z) {
  let inside = false
  for (let i = 0, j = copse.length - 1; i < copse.length; j = i++) {
    const [a, b] = copse[i], [c, d] = copse[j]
    if ((b > z) !== (d > z) && x < a + (c - a) * (z - b) / (d - b)) inside = !inside
  }
  return inside
}

// A single colour layer varies the grass over the whole estate. It carries
// field margins, tractor passes, paths and soft shadows beneath the copse.
function fieldLayer(random) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const c = canvas.getContext('2d')
  c.translate(1024, 1024)
  c.scale(2048 / mapWidth, 2048 / mapWidth)
  c.fillStyle = '#839977'
  c.fillRect(-mapWidth/2, -mapWidth/2, mapWidth, mapWidth)
  function path(points) {
    c.beginPath()
    for (const p of points) c.lineTo(...p)
  }
  function stroke(colour, width) {
    c.strokeStyle = colour
    c.lineWidth = width
    c.stroke()
  }
  function field(points, colour, rotation) {
    c.save()
    path(points)
    c.closePath()
    c.fillStyle = colour
    c.fill()
    stroke('#48562d8a', 1.2)
    stroke('#f2efb557', .34)
    c.clip()
    c.rotate(rotation)
    for (let i = -1250; i < 1250; i += 9.5) {
      c.fillStyle = '#1b352110'
      c.fillRect(i, -1250, 4.75, 2500)
      c.fillStyle = '#40462722'
      for (const j of [0, 1.65]) c.fillRect(i + j, -1250, .21, 2500)
    }
    c.restore()
  }
  // Colours are relative to the base grass, with different cutting directions.
  parcels.forEach(([colour, points], i) => field(points, colour, i * .72))
  // Keep the detailed boundaries of the owner's field from the close aerial.
  // Uninterrupted pasture from the west lawn down to the wooded boundary.
  field([...westRun, [-103, 2], [-67, 14], [-38, 2], [-10, -22], [42, -27],
    [88, -55], [133, -68]], '#a0ae70', -.27)
  field([[-73,3],[-55,-33],[8,-26],[36,-27],[36,8],[-6,16],[-31,22],[-77,11]], '#faf9df', 0)
  field([[35,-29],[61,-15],[84,17],[53,23],[33,8]], '#cfb778', -.28)
  // Broken greens with low frequency variation, avoiding repeating tiles.
  for (let i = 0; i < 9200; i++) {
    const x = random() * 1750 - 875, z = random() * 1750 - 875
    const r = 2 + random() * 19
    const patch = c.createRadialGradient(x, z, 0, x, z, r)
    patch.addColorStop(0, random() < .5 ? '#172c1125' : '#edf09b32')
    patch.addColorStop(1, '#99995000')
    c.fillStyle = patch
    c.fillRect(x-r, z-r, r*2, r*2)
  }
  c.lineJoin = c.lineCap = 'round'
  for (const run of margins) {
    path(run)
    stroke('#34442298', 6)
    stroke('#394827', 2)
  }
  for (const run of streams) {
    path(run)
    stroke('#466940', 6)
    stroke('#546c68', 1.6)
  }
  for (const points of groves) {
    path(points)
    c.fillStyle = '#293622'
    c.fill()
  }
  for (const run of roads) {
    path(run)
    stroke('#344822', 9)
    stroke('#d0ccc2', 4.5)
  }
  for (const {corners} of farms) {
    path(corners)
    c.closePath()
    stroke('#b7ac8b', 8)
    stroke('#484230', 2)
  }
  path([[9,-28],[26,-29],[47,-33],[62,-29]])
  stroke('#cfb983', 1.05)
  path([[36,1],[52,-5],[68,-11]])
  stroke('#b69e68', 1.5)
  const texture = new THREE.CanvasTexture(canvas)
  texture.flipY = false
  texture.anisotropy = 4
  return { texture, c }
}

// The near terrain retains the grass texture's metric UVs. The non-repeating
// field layer is projected in world space and fades before its outer edge.
export function fieldMaterial(grass, texture) {
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true, map: grass?.map || null, color: grass?.map ? 0xffffff : 0x819753
  })
  material.customProgramCacheKey = () => 'pasture'
  material.fieldMap = texture
  material.onBeforeCompile = shader => {
    shader.uniforms.fieldMap = { value: texture }
    shader.vertexShader = 'varying vec2 site;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n site = position.xz;')
    shader.fragmentShader = 'varying vec2 site; uniform sampler2D fieldMap;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec4 cover = texture2D(fieldMap, .5 + site / ${mapWidth}.0);
        float extent = max(abs(site.x), abs(site.y));
        vec3 tint = mix(cover.rgb, vec3(.54,.66,.59), smoothstep(1060.,1280.,extent));
        vec3 grass = diffuseColor.rgb * tint;
        // Thin, dry grass shows more straw where the field layer is warm.
        float straw = smoothstep(.0, .18, tint.r - tint.g);
        grass += grass.g * (vec3(.04,.0,.21) + straw * vec3(.36,.07,.06));
        diffuseColor.rgb = grass;
      `)
  }
  return material
}

export function fieldColour(x, z) {
  const [n, e] = bearing(x, z)
  const wood = smoothstep(hanger(n, e), .02, .4)
  // Vary the sward without running a regular wave through every field.
  const value = 1 + .055 * cos(x/12 + sin(z/15)*3) * sin(z/8) + .045 * sin(z/5 + 2*cos(x/13))
  return [value * (1.18 - wood * .94), value * (1.05 - wood * .65), value * (1.15 - wood * .75)]
}

// One draw call for distant farm silhouettes. Extend walls into the slope.
function farmsteads() {
  const positions = [], colours = []
  function face(tint, ...points) {
    const colour = new THREE.Color(tint)
    for (let i = 2; i < points.length; i++) {
      for (const p of [points[0], points[i-1], points[i]]) {
        positions.push(...p)
        colours.push(colour.r, colour.g, colour.b)
      }
    }
  }
  farms.forEach(({ corners, ridge, centre }, index) => {
    const y = level(...centre)
    const roof = [0x804c36, 0x634d40, 0x545453][index % 3]
    const wall = index % 2 ? 0xa48870 : 0xc4b29b
    const base = corners.map(([x,z]) => [x, level(x,z)-1, z])
    const eaves = corners.map(([x,z]) => [x, y+3.7, z])
    const [a,b] = ridge.map(([x,z]) => [x, y+6, z])
    for (let i = 0; i < 4; i++) {
      const j = (i+1)%4
      face(wall, base[i], base[j], eaves[j], eaves[i])
    }
    face(wall, eaves[3], eaves[0], a)
    face(wall, eaves[1], eaves[2], b)
    face(roof, eaves[0], eaves[1], b, a)
    face(roof, eaves[2], eaves[3], a, b)
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))
  mesh.name = 'Lythe, Soal and Rothercombe farms'
  return mesh
}

export function countryside({ group, tree, cloud, woods, branch }) {
  group.add(farmsteads())
  let seed = 1548
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const { texture, c } = fieldLayer(random)
  const leaf = [0x466338, 0x60813e, 0x738838, 0x476846, 0x547638, 0x395632]
  // Outside the house shadow map, bake soft shade into the field layer.
  function shade(x, z, radius, colour) {
    const shadow = c.createRadialGradient(x, z, radius * .2, x, z, radius)
    shadow.addColorStop(0, colour)
    shadow.addColorStop(1, '#20351100')
    c.fillStyle = shadow
    c.fillRect(x - radius, z - radius, radius * 2, radius * 2)
  }
  function crown(x, z, h, spread, distant) {
    const y = level(x, z)
    const tone = new THREE.Color(leaf[Math.floor(random() * leaf.length)])
    const count = distant ? 5 : 9
    if (!distant) {
      shade(x, z, spread * .66, '#131f0ae8')
      shade(x + .47 * h, z + .58 * h, spread * .79, '#2029109a')
      branch(new THREE.Vector3(x, y - .35, z), new THREE.Vector3(x, y + .7 * h, z), h * .026)
    }
    // Fill the base of distant tree groups down to the pasture.
    if (distant) cloud(x, y + .26*h, z, spread*.72, h*.72, tone.clone().multiplyScalar(.6), woods, 1)
    for (let i = 0; i < count; i++) {
      const a = random() * PI * 2, r = spread * (.37 - i * .28 / count)
      const light = .58 + .55 * i / count - .16 * (sin(a) + cos(a))
      cloud(x + r * cos(a), y + h * (.46 + .39 * i / count), z + r * sin(a),
        spread * .63, h * .54, tone.clone().multiplyScalar(light), woods, distant ? 2 : 4)
    }
  }
  // Keep detailed broadleaves on the near face of Home Copse. Distant
  // woods and hedge trees use the same instanced foliage as the skyline.
  for (const copse of groves) {
    const home = copse === groves[0]
    const step = home ? 6.2 : 14
    const xs = copse.map(p => p[0]), zs = copse.map(p => p[1])
    const right = Math.max(...xs), end = Math.max(...zs)
    for (let x = Math.min(...xs); x < right; x += step) {
      for (let z = Math.min(...zs); z < end; z += step) {
        const u = x + random()*step, v = z + random()*step
        if (!insideCopse(copse, u, v)) continue
        const h = 10 + 6 * random() + 2 * cos(u / 11) + 1.2 * sin(v / 5)
        if (home && u < 78 && random() < .36) tree(u, v, h)
        else crown(u, v, h, (home ? 8.8 : 19) + random() * 5, !home)
      }
    }
  }
  for (const run of margins) {
    for (let i = 1; i < run.length; i++) {
      const [x,z] = run[i-1], [u,v] = run[i]
      const length = Math.hypot(u-x, v-z)
      for (let d = 0; d < length; d += 8 + random()*7) {
        const h = random() < .24 ? 8 + random()*7 : 3 + random()*3
        const a = x + (u-x)*d/length, b = z + (v-z)*d/length
        if (onRoute(a, b)) continue
        const distant = Math.hypot(a,b) > 265
        crown(a, b, h, h*.55 + 6, distant)
      }
    }
  }
  // Wooded scarp beyond the open fields. Low-cost clusters follow the
  // contour, with varied heights along the crest so it reads in silhouette.
  for (let e = -1100; e < 825; e += 14) {
    for (let d = -350; d < 17; d += 19) {
      const side = e + 13 * random()
      const n = crest(side) + d + random() * 19
      if (hanger(n, side) < .025) continue
      const [x, z] = fromBearing(n, side)
      crown(x, z, 12 + random() * 8, 25 + random() * 10, true)
    }
  }
  // The far field meets a broken line of trees outside the western wire.
  // Keep the mesh clear of trunks, with occasional overhanging crowns.
  for (let i = 1; i < westRun.length; i++) {
    const [x, z] = westRun[i - 1], [u, v] = westRun[i]
    const dx = u - x, dz = v - z, length = Math.hypot(dx, dz)
    for (let d = 0; d < length; d += 5 + 4 * random()) {
      if (random() < .12) continue
      const offset = 4 + random() * 4
      const h = 6 + random() * 8
      crown(x + (dx * d - dz * offset) / length, z + (dz * d + dx * offset) / length, h, h * .9, false)
    }
  }
  return texture
}
