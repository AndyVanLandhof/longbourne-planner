import { fenceAt } from './fence-route.js'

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

// Estimated fall of 1 in 30, starting at the edge of the level forecourt.
// The drive, entrance apron and lane share a plane through the junction.
export const courtEdge = -49.3
export function driveOffset(x) {
  return min(0, max(-1.5, (x - courtEdge) / 30))
}

export function driveHeight(x) {
  return -.15 + driveOffset(x)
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
  // Grade the front lawn and verges with the drive, blending into the
  // lower garden and then back into the fields beyond the lane.
  const grade = driveOffset(x) * smooth(x, -180, -110) * smooth(z, -32, -4)
    * (1 - smooth(z, 38, 95)) * (1 - lower)
  const base = -.218 + grade - 1.36 * lower * (1 - smooth(run, 80, 145)) + .64 * bank
  const rise = min(22, .038 * max(0, x - 38) + .018 * max(0, z - 68))
  const [n, e] = bearing(x, z)
  const far = smooth(Math.hypot(x, z), 138, 500)
  const rolls = 7 * sin(x / 69) * cos(z / 96) + 5 * sin((x + z) / 153) + 3 * cos(z / 41)
  const pasture = base + rise - drop + far * (rolls + drop * .63)
  const ridge = ridgeHeight + 5 * sin(e / 89) + 2 * sin(e / 29) - .09 * Math.max(0, n - crest(e))
  // Estimated cut into the rising pasture. The grade meets the back face
  // of the retaining wall, then continues gently uphill to the copse.
  const behind = smooth(x, 31.53, 31.83) * (1 - smooth(x, 85, 125))
    * smooth(z, -21, -14.5) * (1 - smooth(z, 9, 17))
  const hillside = 1.42 + .038 * (x - 31.83)
  return pasture + behind * (hillside - pasture) + hanger(n, e) * (ridge - pasture)
}

// The raised garden slabs in the architect's model sit above the soil.
// The fence and camera must both stand on the finished turf.
export function lawnLevel(x, z) {
  if (x >= 31.83 && z >= -14.77 && z <= 9) return level(x, z)
  if (x >= 15.89 && x < 31.83 && z >= 5.83 && z < fenceAt(x) - .08) return .49
  if (x >= 16.19 && x <= 36.57 && z >= -28.15 && z <= 6.83) return .49
  if (x >= 14.99 && x < 16.19 && z >= -12.21 && z <= -10.06) return -.15 + .64 * smooth(x, 14.99, 16.19)
  return level(x, z)
}

// Walk on the finished surfaces instead of the land beneath the buildings.
// Approximate the two flights down to the lower lawn with smooth ramps.
export function walkingLevel(x, z) {
  const inHouse = x >= -47.09 && x <= -23.69 && z >= -11.41 && z <= 4.04
  const inBarn = x >= -3.6 && x <= 5.52 && z >= -10.8 && z <= 7.75
  const wing = x >= 5.52 && x <= 9.75 && z >= -1.48 && z <= 7.47
  const link = x >= -15.81 && x < -3.6 && z >= -.92 && z <= 1.74
  if (inHouse || inBarn || wing || link) return 0
  if (x >= -15.81 && x < -3.6 && z >= -5.78 && z < -.92) return -.02

  const ground = lawnLevel(x, z)
  if (abs(x + 35.38) < 1.8 && z < -15 && z > -17.4)
    return -.15 + (ground + .15) * smooth(-z, 15.1, 17.4)
  if (x >= -50.72 && x < -49.3 && z <= 1 && z > -3.5)
    return -.15 + (ground + .15) * smooth(-z, 1.25, 3.5)
  if (x >= courtEdge && x <= -1.31 && z > -15 && z <= 26.13) return -.15
  if (x >= -89 && x < courtEdge && abs(z - 14) <= 2.1) return driveHeight(x)
  if (x >= -78.5 && x <= -77.3 && z >= 10.815 && z < 11.9) return driveHeight(x)
  if (x >= -23.69 && x < 16.19 && z >= -27.05 && z < -10.8) return -.15
  return ground
}
