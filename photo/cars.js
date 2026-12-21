import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { wheelSet } from './wheels.js'
import { paintFront } from './headlamps.js'
import { paintRear } from './taillamps.js'

// Dimensions in metres. Longitudinal stations run from the nose to the
// tailgate. Each roof is lofted between its lower and upper glass corners.
export const cars = {
  velar: {
    name: 'Range Rover Velar', colour: 0x50555b, length: 4.80, width: 1.93, height: 1.68,
    axle: .89, wheelbase: 2.874, radius: .38, tyre: .255, sill: .20,
    nose: .994, waist: 1.12, tail: 1.20, pillar: [1.45, 2.17, 4.09, 4.59], taper: .141
  },
  macan: {
    name: 'Porsche Macan GTS', colour: 0x121317, length: 4.726, width: 1.927, height: 1.596,
    axle: .93, wheelbase: 2.807, radius: .368, tyre: .275, sill: .163,
    nose: .844, waist: 1.01, tail: 1.105, pillar: [1.47, 2.17, 3.72, 4.44], taper: .164
  },
  discovery: {
    name: 'Land Rover Discovery', colour: 0xbfc2c6, length: 4.956, width: 2, height: 1.888,
    axle: .87, wheelbase: 2.923, radius: .39, tyre: .255, sill: .22,
    nose: 1.08, waist: 1.19, tail: 1.22, pillar: [1.42, 2.04, 4.41, 4.745], taper: .123
  },
  mini: {
    name: 'MINI Cooper', colour: 0xffedc7, length: 3.86, width: 1.727, height: 1.414,
    axle: .753, wheelbase: 2.495, radius: .318, tyre: .205, sill: .146,
    nose: .818, waist: .927, tail: .97, pillar: [1.245, 1.609, 3.41, 3.64], taper: .107
  }
}

const { sin, cos, abs, PI } = Math
const { smoothstep, lerp } = THREE.MathUtils

// Wrap the model-specific lights, brightwork and grilles over the sculpted
// bumpers, keeping a single material and a single draw call per end.
function fascia(kind, rear, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = 1000
  canvas.height = 500
  const ctx = canvas.getContext('2d')
  if (rear) paintRear(ctx, kind)
  else paintFront(ctx, kind)
  ctx.globalCompositeOperation = 'destination-over'
  ctx.fillStyle = '#' + paint.color.getHexString()
  ctx.fillRect(0, 0, 1000, 500)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const material = paint.clone()
  material.color.setHex(0xffffff)
  material.map = map
  return material
}

export function createCar(kind) {
  const spec = cars[kind]
  const { length: L, width, height: H, radius: r, tyre, sill, axle, wheelbase,
    nose, tail, waist, taper, pillar: [a, b, c, d] } = spec
  const W = width / 2, axles = [axle, axle + wheelbase]
  const mini = kind === 'mini', sport = kind === 'macan', tall = kind === 'discovery'
  const car = new THREE.Group()
  car.name = spec.name
  const body = new THREE.MeshPhysicalMaterial({
    color: spec.colour, roughness: sport ? .41 : .3, metalness: mini || sport ? .12 : .46,
    clearcoat: sport ? .45 : .63, clearcoatRoughness: sport ? .3 : .22, side: THREE.DoubleSide
  })
  const finish = (color, metalness, roughness) => new THREE.MeshStandardMaterial({
    color, metalness, roughness, side: THREE.DoubleSide
  })
  const rubber = finish(0x16171a, .05, .65), black = finish(0x111316, .3, .19)
  const chrome = finish(0xc5c9ce, .82, .21), glass = finish(0x32404b, .25, .125)
  Object.assign(glass, { transparent: true, opacity: .61, depthWrite: false, envMapIntensity: 1.25 })
  const cap = mini || kind === 'velar' ? black : body
  const trim = sport ? black : chrome
  const pieces = new Map()
  function add(material, geometry) {
    if (!pieces.has(material)) pieces.set(material, [])
    pieces.get(material).push(geometry.index ? geometry.toNonIndexed() : geometry)
  }
  function box(material, x, y, z, w, h, length, radius = .012) {
    const geometry = new RoundedBoxGeometry(w, h, length, 1, radius)
    add(material, geometry.translate(x, y, z))
  }
  // A shared parameterisation keeps seams flush against the curved panels.
  function skin(material, cols, rows, sample) {
    const g = new THREE.PlaneGeometry(1, 1, cols, rows)
    const { position, uv } = g.attributes
    for (let i = 0; i < position.count; i++) position.setXYZ(i, ...sample(uv.getX(i), uv.getY(i)))
    g.computeVertexNormals()
    add(material, g)
  }
  function bead(material, radius, path, steps = 12) {
    const points = Array.from({ length: steps + 1 }, (_, i) => new THREE.Vector3(...path(i / steps)))
    const curve = new THREE.CatmullRomCurve3(points)
    add(material, new THREE.TubeGeometry(curve, steps, radius, 6, false))
  }
  const corner = mini ? .305 : sport ? .41 : .3, rearCorner = Math.min(corner, L - d)
  function belt(z) {
    return nose + (waist - nose) * sin(Math.min(1, z / a) * PI / 2)
      + (tail - waist) * smoothstep(z, a, d)
  }
  function side(z, y) {
    const t = (y - sill) / (belt(z) - sill)
    const fender = Math.min(...axles.map(s => abs(s - z)))
    return W - .048 + .031 * sin(PI * t) - .027 * (1 - smoothstep(t, 0, .15))
      + .012 * smoothstep(t, .7, .83) - .018 * smoothstep(t, .92, 1)
      + .030 * (1 - smoothstep(fender, .3, .76)) * (1 - smoothstep(t, .81, 1))
  }
  function endZ(u, rear, t = 1) {
    const bend = Math.sqrt(Math.max(0, 1 - u ** (rear || tall || kind === 'velar' ? 4 : 2)))
    const reach = (rear ? rearCorner : corner) * (1 - bend) + bend * (.006 + .09 * (1 - smoothstep(t, 0, .33))
      + (sport || mini ? .125 : .042) * smoothstep(t, .52, 1))
    return rear ? L - reach : reach
  }
  // Front and rear rounded corners flow into the bonnet and rear deck.
  function end(u, t, rear) {
    const z = endZ(u, rear, t)
    const haunch = !rear && (mini || sport) ? (sport ? .67 : .26) * u ** 4 * (1 - u * u) : 0
    const y = lerp(sill, belt(z) - .028 * u ** 6 + haunch, t)
    return [u * side(z, Math.min(y, belt(z) - .028)), y, z]
  }
  for (const rear of [false, true]) {
    skin(fascia(kind, rear, body), 46, 16, (u, t) => end((rear ? 1 : -1) * (2 * u - 1), t, rear))
  }
  box(rubber, 0, sill + .025, L / 2, width - .42, .08, L - .32)
  const arch = r + (tall ? .056 : .037)
  const wheel = wheelSet(kind, r, tyre)
  for (const sign of [-1, 1]) {
    const flank = (z, y, offset = 0) => [sign * (side(z, y) + offset), y, z]
    const archPoint = (s, t) => {
      if (t < 0 || t > 1) return [s + (t < 0 ? -arch : arch), lerp(r, sill, abs(t - Math.round(t)) * 4)]
      return [s - arch * cos(PI * t), r + arch * sin(PI * t)]
    }
    const panel = (cols, edge) => skin(body, cols, 9, (u, t) => {
      const [z, low] = edge(u)
      return flank(z, lerp(low, belt(z) - .028, t))
    })
    let last = corner
    for (const s of axles) {
      panel(16, u => [lerp(last, s - arch, u), sill])
      panel(26, u => archPoint(s, u))
      last = s + arch
      // Rolled edge, dark wheel well and arch lining.
      skin(rubber, 26, 1, (u, v) => {
        const [z, y] = archPoint(s, u)
        return flank(z, y, -.38 * v)
      })
      bead(mini || tall ? rubber : body, mini ? .034 : .019, u => {
        const [z, y] = archPoint(s, u * 1.5 - .25)
        return flank(z, y)
      }, 36)
      const rim = wheel.clone()
      rim.position.set(sign * (W - tyre / 2 - .012), r, s - L / 2)
      if (sign < 0) rim.rotation.y = PI
      car.add(rim)
    }
    panel(12, u => [lerp(last, L - rearCorner, u), sill])
    box(rubber, sign * (W - .083), sill + .024, (axles[0] + axles[1]) / 2,
      .106, .085, wheelbase - arch * 2)
    bead(trim, .009, u => flank(lerp(axle + arch, axles[1] - arch, u), sill + .091), 4)
  }

  function pillar(t, rear) {
    const base = rear ? d : a, roof = rear ? c : b
    return lerp(base, roof, t) + (rear ? 1 : -1) * (sport ? .101 : .036) * sin(t * PI)
  }
  function roofHeight(z) {
    const f = (z - b) / (c - b)
    return H - .06 - .048 * (2 * f - .9) ** 2
      - (sport ? .125 : .02) * smoothstep(f, .45, 1)
      - (tall ? .058 * (1 - smoothstep(f, .29, .48)) : 0)
  }
  function windowSide(z, v, sign) {
    return [sign * (side(z, belt(z) - .028) - taper * v + .024 * sin(v * PI)),
      lerp(belt(z) - .028, roofHeight(lerp(b, c, (z - pillar(v, false)) /
        (pillar(v, true) - pillar(v, false)))), v), z]
  }
  function screen(u, v, rear) {
    const [x, y, z] = windowSide(pillar(v, rear), v, 1)
    const bow = 1 - u * u
    return [u * x, y + bow * lerp(.028, .047, v), z + (rear ? 1 : -1) * bow * lerp(.085, .034, v)]
  }
  function hood(u, t, rear) {
    const base = end(u, 1, rear), top = screen(u, 0, rear)
    const z = lerp(base[2], top[2], t)
    const edge = lerp(base[1] - belt(base[2]), top[1] - belt(top[2]), t)
    const hump = sin(t * PI) * (1 - u * u)
    const lift = sport && !rear ? .12 * u * u - .024 : .035
    return [u * side(z, belt(z) - .028), belt(z) + edge + lift * hump, z]
  }
  for (const rear of [false, true]) {
    skin(body, 30, rear ? 3 : 14, (u, t) => hood(2 * u - 1, t, rear))
    skin(glass, 22, 9, (u, v) => screen(2 * u - 1, v, rear))
    for (const sign of [-1, 1]) {
      bead(rubber, .0055, t => hood(.80 * sign, t, rear))
      bead(rear ? cap : body, .043, v => screen(sign, v, rear))
    }
    for (const v of [0, 1]) bead(black, .023, u => screen(2 * u - 1, v, rear))
  }
  function roof(u, v) {
    const [x, y, z] = windowSide(lerp(b, c, v), 1, 1)
    return [u * (x + (mini ? .025 : 0)), y + .047 * (1 - u * u),
      z + .034 * (1 - u * u) * (2 * v - 1)]
  }
  skin(cap, 18, 22, (u, v) => roof(2 * u - 1, v))
  const lip = roof(0, 1)
  box(cap, 0, lip[1] - .022, lip[2] + .075, W * 1.61, .065, .194, .032)
  box(finish(0x730707, .22, .3), 0, lip[1] - .044, lip[2] + .173, .53, .019, .015)
  for (const sign of [-1, 1]) {
    const pane = (u, v) => windowSide(lerp(pillar(v, false), pillar(v, true), u), v, sign)
    skin(glass, 24, 8, pane)
    const post = (material, from, to, width) => skin(material, 2, 10, (u, v) => {
      const p = pane(lerp(from, to, v) + width * (u - .5), v)
      p[0] += .008 * sign
      return p
    })
    post(black, mini ? .56 : .40, mini ? .63 : .385, .037)
    if (!mini) post(black, .727, .762, .026)
    post(mini ? black : body, .966, .951, .093)
    bead(cap, .042, u => pane(u, 1), 22)
    bead(trim, .014, u => pane(u, 0), 22)
    if (sport || tall) bead(trim, .021, u => {
      const [x, y, z] = roof(.87 * sign, u * .91 + .045)
      return [x, y + .023, z]
    }, 22)
    // Door joints and handles, including the flush blades on the Velar.
    for (const fraction of (mini ? [0, .56] : [0, .40, .727])) {
      const z = pane(fraction, 0)[2]
      const bottom = fraction > .6 ? axles[1] - arch - .045 : z - .06
      bead(rubber, .0045, t => {
        const s = lerp(z, bottom, smoothstep(t, .12, .91))
        const y = lerp(belt(s) - .028, sill + .103, t)
        return [sign * side(s, y), y, s]
      })
      if (fraction) {
        const pos = z - .151, h = belt(pos) - .127
        box(mini ? chrome : body, sign * (side(pos, h) + .009), h, pos,
          kind === 'velar' ? .023 : .061, .041, .174, .019)
      }
    }
    const z = a + .23, y = belt(z) + .061
    box(black, sign * (W - .009), y, z, .22, .048, .077)
    box(mini || sport ? black : body, sign * (W + .064), y + .063, z, .208, .138, .134, .064)
    box(chrome, sign * (W + .071), y + .065, z + .062, .166, .097, .018)
  }
  // Cabin behind the tinted glass, with the steering wheel on the right.
  // The cut-off at the waist hides the open underside of each body shell.
  const seat = finish(tall ? 0x625247 : kind === 'velar' ? 0x756e64 : 0x353339, .01, .9)
  const driver = W * .465, frontRow = b + .27
  box(rubber, 0, waist - .112, (a + d) / 2, width - .19, .175, d - a + .11)
  box(rubber, 0, waist - .03, a + .16, width - .27, .115, .39)
  box(black, 0, roofHeight(b) - .093, b + .05, .25, .068, .04)
  box(black, 0, roofHeight(b) - .028, b + .038, .04, .10, .045)
  for (const x of [driver, -driver]) {
    const top = roofHeight(frontRow) - .084
    const base = top - .178
    box(seat, x, base - .208, frontRow, .49, .38, .145, .067)
    box(seat, x, base + .083, frontRow + .037, .24, .175, .122, .058)
    box(seat, x, belt(c) + .035, c - .14, .26, .185, .126, .053)
  }
  box(rubber, 0, belt(c) - .114, c - .135, width - .35, .27, .17)
  add(rubber, new THREE.TorusGeometry(.166, .017, 6, 24).rotateX(-.48)
    .translate(driver, waist + .018, a + .494))
  for (const side of [-1, 1]) {
    bead(rubber, .011, t => {
      const [x, y, z] = screen(side * .45 + (t - .5) * .72, .057 + .03 * t, false)
      return [x, y, z - .01]
    })
  }
  for (const [material, items] of pieces) {
    const g = mergeGeometries(items)
    g.translate(0, 0, -L / 2)
    const mesh = new THREE.Mesh(g, material)
    mesh.castShadow = mesh.receiveShadow = true
    car.add(mesh)
  }
  return car
}
