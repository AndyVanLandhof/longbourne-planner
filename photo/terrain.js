// Model coordinates in metres, relative to the ground floor. The house axes
// are rotated about 33° from the north-up overhead reference.
const { sin, cos, min, max, abs } = Math
const houseX = -35.386, houseZ = -3.683
const angle = 33 * Math.PI / 180
export const north = [cos(angle), sin(angle)]
export const ridgeHeight = 300 * .3048
const slope = Math.tan(10 * Math.PI / 180)

function smooth(x, a, b) {
  const t = min(1, max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Distance from the house along the map's north and east axes.
export function bearing(x, z) {
  const dx = x - houseX, dz = z - houseZ
  return [dx * north[0] + dz * north[1], dz * north[0] - dx * north[1]]
}

export function fromBearing(n, e) {
  return [n * north[0] - e * north[1] + houseX, n * north[1] + e * north[0] + houseZ]
}

// Ashford Hanger's relative height is known. The viewing distance, lateral
// extent and profile are visual estimates, shared by the land and treeline.
export function crest(e) {
  return 820 + 38 * sin(e / 135) + 16 * sin(e / 54)
}

export function hanger(n, e) {
  const d = n - crest(e)
  return smooth(d, -244, -15) * (1 - smooth(d, 72, 336)) * (1 - smooth(abs(e), 493, 970))
}

export function westEdge(x) {
  return -45 + .2 * min(60, max(-72, x))
}

export function level(x, z) {
  // Preserve the terrace, lower lawn and bank beside the imported slabs.
  // The steep return against the brick wall fans out into a soft bank
  // past the end of the wall, before the track crosses the lawn.
  const width = .4 + 16 * (1 - smooth(z, -46, -27))
  const lower = (1 - smooth(x, -23.7 - width, -23.7)) * smooth(x, -78, -65)
    * (1 - smooth(z, 5, 10))
  const bank = smooth(x, 16, 18) * (1 - smooth(x, 38, 47)) * (1 - smooth(abs(z), 32, 39))
  const run = max(0, westEdge(x) - z)
  // Keep the west field at ten degrees. Round off into the valley beyond it.
  const drop = slope * (min(run, 130) + 38 * smooth(run, 130, 212))
  const base = -.218 - 1.36 * lower * (1 - smooth(run, 80, 145)) + .64 * bank
  const rise = min(22, .038 * max(0, x - 38) + .018 * max(0, z - 68))
  const [n, e] = bearing(x, z)
  const far = smooth(Math.hypot(x, z), 138, 500)
  const rolls = 7 * sin(x / 69) * cos(z / 96) + 5 * sin((x + z) / 153) + 3 * cos(z / 41)
  const pasture = base + rise - drop + far * (rolls + drop * .63)
  const ridge = ridgeHeight + 5 * sin(e / 89) + 2 * sin(e / 29) - .09 * Math.max(0, n - crest(e))
  return pasture + hanger(n, e) * (ridge - pasture)
}

// Keep indoor movement at the BIMx datum. Beyond the garden follow the
// sloping fields, so the viewer can walk up the lane and down the west field.
export function walkingLevel(x, z) {
  const outside = Math.max(-z - 29, z - 33, x - 37, -x - 50)
  return smooth(outside, 0, 5) * level(x, z)
}
