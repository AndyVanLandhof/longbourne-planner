// Hand-read from the supplied 1600 px contour view, north up. The roof,
// lane bend and tip of Home Copse tie the map to the closer aerial.
// These are visual estimates in metres, not spot heights or survey data.
export const houseDatum = 112
const scale = 1.2, centreU = 905, centreV = 845
export function mapBearing(u, v) {
  return [(centreV - v) * scale, (u - centreU) * scale]
}

// Stations across Great, Lythe and Strawberry Hangers. Columns are map
// east, crest and foot (map rows), then estimated crest and foot levels.
// The western return curls south at Cold Hill.
const stations = [
  [-200, 930, 1080, 166, 137],
  [40, 844, 990, 178, 136],
  [105, 797, 916, 188, 133],
  [180, 738, 851, 195, 128],
  [290, 622, 758, 201, 127],
  [430, 533, 664, 209, 123],
  [535, 450, 637, 215, 125],
  [670, 354, 567, 220, 127],
  [785, 253, 508, 223, 129],
  [905, 198, 426, 222, 130],
  [990, 119, 310, 220, 133],
  [1130, 52, 209, 216, 136],
  [1300, -50, 111, 211, 138],
  [1520, -218, -60, 195, 138],
  [2050, -360, -190, 165, 124]
]

function section(e) {
  const u = centreU + e / scale
  let i = 1
  while (i < stations.length - 1 && stations[i][0] < u) i++
  const a = stations[i - 1], b = stations[i]
  const t = Math.max(0, Math.min(1, (u - a[0]) / (b[0] - a[0])))
  const at = j => a[j] + t * (b[j] - a[j])
  return { top: (centreV - at(1)) * scale, foot: (centreV - at(2)) * scale, high: at(3), low: at(4) }
}

export function crest(e) {
  return section(e).top
}

function ramp(x, a, b) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Height samples across the foothills. Spacing tightens around the hollow
// west of Home Copse, the Lythe Lane spur and the fall towards Soal Farm.
const east = [0, 210, 390, 575, 690, 750, 810, 905, 975, 1100, 1260, 1450, 1700]
const rows = [
  [190, 178,173,165,152,148,145,142,139,137,135,132,131,128],
  [410, 165,158,148,139,136,134,132,130,124,119,111,108,110],
  [550, 156,148,136,131,128,126,124,120,114,106,101,100,103],
  [650, 150,139,128,121,118,120,121,114,110,104, 99, 97,100],
  [735, 145,132,120,114,111,110,112,114,107,102, 96, 94, 99],
  [790, 142,129,117,111,105,101,108,113,105,100, 94, 93, 97],
  [845, 139,129,114,111,103, 99,102,112,104, 99, 93, 92, 96],
  [930, 135,134,117,108,101, 98, 96,105,103, 96, 92, 91, 95],
  [1080,146,138,112,103, 98, 95, 92, 95, 97, 94, 90, 89, 91],
  [1250,150,125,106, 99, 94, 91, 87, 88, 89, 86, 85, 86, 87],
  [1500,139,114, 98, 93, 89, 86, 83, 82, 81, 79, 80, 81, 85]
]

// Catmull-Rom keeps the valley floor rounded between the contour samples.
function cubic(a, b, c, d, t) {
  return b + .5 * t * (c-a + t * (2*a-5*b+4*c-d + t * (3*(b-c)+d-a)))
}
function valley(u, v) {
  let i = 1, j = 1
  while (i < east.length - 1 && east[i] < u) i++
  while (j < rows.length - 1 && rows[j][0] < v) j++
  const t = Math.min(1, Math.max(0, (u - east[i-1]) / (east[i] - east[i-1])))
  const s = Math.min(1, Math.max(0, (v - rows[j-1][0]) / (rows[j][0] - rows[j-1][0])))
  function sample(k) {
    const r = rows[Math.max(0, Math.min(rows.length-1, k))]
    return cubic(r[Math.max(1,i-1)], r[i], r[i+1], r[Math.min(east.length,i+2)], t)
  }
  return cubic(sample(j-2), sample(j-1), sample(j), sample(j+1), s)
}

export function hanger(n, e) {
  const { top, foot } = section(e)
  return ramp(n, foot - 18, foot + 12) * (1 - ramp(n, top - 12, top + 17))
    * ramp(e, -1130, -940) * (1 - ramp(e, 620, 835))
}

export function relief(n, e) {
  const { top, foot, high, low } = section(e)
  const floor = valley(centreU + e / scale, centreV - n / scale)
  // A steep lower face eases onto the rolling chalk plateau. Small folds
  // die away at the crest and toe so both stay on their control lines.
  const f = ramp(n, foot, top)
  const fold = 4 * f * (1-f) * (2.8 * Math.sin(e/36 + n/68) + 1.3 * Math.sin(e/13 - n/26))
  const back = ramp(n, top, top + 380) * (14 + 6 * Math.cos(e/116))
  const scarp = low + (high-low) * (1 - (1-f)**1.55) + fold - back
  return floor + ramp(n, foot - 105, foot) * (scarp - floor) - houseDatum
}
