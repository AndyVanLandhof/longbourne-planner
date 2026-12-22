import * as THREE from 'three'
import { westRun } from './fence-route.js'
import { bearing, crest, fromBearing, hanger, level } from './terrain.js'

// Corners and landmarks are estimated in house coordinates from the roofs
// in the overhead reference. No map imagery is shipped with the viewer.
const copse = [
  [39,-33], [47,-43], [58,-44], [66,-38], [88,-55], [112,-63],
  [132,-72], [149,-84], [185,-73], [177,-18], [133,27], [96,44],
  [85,27], [71,15], [61,-14], [62,-22], [48,-18], [42,-25]
]
const { sin, cos, PI } = Math
const { smoothstep } = THREE.MathUtils
const mapWidth = 640

function insideCopse(x, z) {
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
  c.fillRect(-320, -320, 640, 640)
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
    for (let i = -440; i < 440; i += 9.5) {
      c.fillStyle = '#1b352110'
      c.fillRect(i, -460, 4.75, 920)
      c.fillStyle = '#40462722'
      for (const j of [0, 1.65]) c.fillRect(i + j, -460, .21, 920)
    }
    c.restore()
  }
  // Colours are relative to the base grass, with different cutting directions.
  field([[-320,-320], [320,-320], [320,-163], [79,-191], [-14,-142], [-99,-164], [-320,-116]], '#b0ad69', -.29)
  field([[-320,-116], [-99,-164], [-97,-84], [-161,-36], [-320,-42]], '#768d68', -.42)
  field([[-320,-42], [-161,-36], [-97,-84], [-102,2], [-320,-9]], '#b4b26c', .04)
  field([[-320,-9],[-97,-1],[-122,114],[-265,151],[-320,146]], '#9eb78c', -.26)
  field([[-122,114], [-97,-1], [-37,55], [22,84], [-26,168]], '#c1b475', .56)
  field([[22,84], [104,119], [88,223], [-26,168]], '#859c85', -.5)
  field([[-99,-164], [-14,-142], [79,-191], [142,-87], [69,-31], [5,-40],
    [-47,-52], [-72,-33], [-103,2], [-97,-84]], '#cfb784', .28)
  field([[79,-191], [193,-267], [299,-192], [199,-74], [142,-87]], '#94a779', -.59)
  field([[199,-74], [299,-192], [320,-173], [320,96], [167,124], [144,46]], '#b6b673', .22)
  field([[167,124], [320,96], [320,247], [210,267]], '#90ac94', -.2)
  field([[144,46],[167,124],[90,114],[12,81],[-9,73],[-8,25],[29,3],[63,-12],[87,16]], '#87aa91', .35)
  // Uninterrupted pasture from the west lawn down to the wooded boundary.
  field([...westRun, [-103, 2], [-67, 14], [-38, 2], [-10, -22], [42, -27],
    [88, -55], [133, -68]], '#a0ae70', -.27)
  field([[-73,3],[-55,-33],[8,-26],[36,-27],[36,8],[-6,16],[-31,22],[-77,11]], '#faf9df', 0)
  field([[35,-29],[61,-15],[84,17],[53,23],[33,8]], '#cfb778', -.28)
  // Broken greens with low frequency variation, avoiding repeating tiles.
  for (let i = 0; i < 4800; i++) {
    const x = random() * 640 - 320, z = random() * 640 - 320
    const r = 1 + random() * 13
    const patch = c.createRadialGradient(x, z, 0, x, z, r)
    patch.addColorStop(0, random() < .5 ? '#172c1125' : '#edf09b32')
    patch.addColorStop(1, '#99995000')
    c.fillStyle = patch
    c.fillRect(x-r, z-r, r*2, r*2)
  }
  path(copse)
  c.fillStyle = '#293622'
  c.fill()
  c.lineJoin = c.lineCap = 'round'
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
        vec3 tint = mix(cover.rgb, vec3(.54,.66,.59), smoothstep(235.,319.,extent));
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
  const far = smoothstep(Math.hypot(x, z), 152, 435)
  const mottling = .095 * cos(x / 12) + .115 * sin((x + z * .3) / 6) + .064 * sin(z / 4)
  const patch = .14 * sin(Math.floor((n + 7 * sin(e / 17)) / 85) * 9 + Math.floor(e / 123) * 5)
  const value = 1 + mottling + far * patch
  return [value * (1.18 - wood * .94), value * (1.05 - wood * .65), value * (1.15 - wood * .75)]
}

export function countryside({ tree, cloud, woods, branch }) {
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
    for (let i = 0; i < count; i++) {
      const a = random() * PI * 2, r = spread * (.37 - i * .28 / count)
      const light = .58 + .55 * i / count - .16 * (sin(a) + cos(a))
      cloud(x + r * cos(a), y + h * (.46 + .39 * i / count), z + r * sin(a),
        spread * .63, h * .54, tone.clone().multiplyScalar(light), woods, distant ? 2 : 4)
    }
  }
  // The small lobe on the near edge joins the denser main block to the north.
  for (let x = 39; x < 185; x += 6.2) {
    for (let z = -84; z < 46; z += 6.2) {
      const u = x + random() * 5, v = z + random() * 5
      if (!insideCopse(u, v)) continue
      const h = 10 + 6 * random() + 2 * cos(u / 11) + 1.2 * sin(v / 5)
      if (u < 78 && random() < .36) tree(u, v, h)
      else crown(u, v, h, 8.8 + random() * 5, false)
    }
  }
  // Wooded scarp beyond the open fields. Low-cost clusters follow the
  // contour, with varied heights along the crest so it reads in silhouette.
  for (let e = -830; e < 830; e += 13) {
    for (let d = -224; d < 116; d += 22) {
      const side = e + 13 * random()
      const n = crest(side) + d + random() * 21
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
