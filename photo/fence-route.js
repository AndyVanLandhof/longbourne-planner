// Two open runs traced from the yellow markup. Metres in the house frame,
// registered to the main roof, north lawn and cottage (about 5.7 px/m).
// The endpoints in the woods and at the image edges are deliberately open.
export const westRun = [
  [160, -84.9], [162.8, -93.6], [165.3, -101.4], [165.7, -104.9],
  [163.7, -114.1], [160.6, -120.9], [158.5, -123.4], [150.7, -128.5],
  [142.2, -134.8], [135.7, -141.1], [130.8, -144.3], [121.9, -148.6],
  [111.2, -154.9], [97.9, -160.9], [85, -165.5], [79.6, -166.6],
  [72.7, -166.5], [68.1, -165.6], [62.4, -163.4], [55.3, -165.3],
  [48.7, -166], [39.5, -164.4], [33.8, -162.1], [22.8, -163.8],
  [12.1, -162.8], [-.7, -160.8], [-4.2, -159.6], [-13.5, -158.1],
  [-23, -155.1], [-31.6, -150.3], [-37.1, -148.9], [-50.3, -143.5],
  [-59.7, -138.5], [-75.4, -128.8], [-77.6, -126.5], [-83.8, -116.9],
  [-89.8, -104.7], [-101.8, -86.3], [-106.7, -79.5], [-113.4, -67.8]
]

export const northRun = [
  [103.2, 51.2], [97.4, 40.5], [87.4, 25.6], [84.2, 19], [83.5, 11],
  [77.7, .9], [72.7, -5.9], [68.3, -7.7], [58.8, -8.6], [53.7, -8.2],
  [44.6, -6.3], [39.2, -6.1], [38.2, -1.3], [38.7, 6.2], [38, 8.6],
  // The aerial predates the barn. Keep the return on the grass side of
  // the proposed retaining walls, clear of the barn and its rear doors.
  [34.7, 9.2], [21.9, 8.2], [17.9, 8.6], [15, 9.6], [12.5, 11.95],
  [5.4, 12], [2, 12.1], [.6, 12.6], [2.4, 15.8], [2.4, 19.71],
  [2.4, 20], [.1, 30.6], [-2.7, 38.1], [-4.2, 39.4], [-11.6, 41.8]
]

// Follow the return traced from the aerial image so the wall, planting
// and walking surface all meet the same boundary.
export const eastBoundary = northRun.filter(([x, z]) => x >= 15 && x <= 34.7 && z > 8).reverse()
export function fenceAt(x) {
  for (let i = 1; i < eastBoundary.length; i++) {
    const [a, z] = eastBoundary[i - 1], [b, end] = eastBoundary[i]
    if (x >= a && x <= b) return z + (end - z) * (x - a) / (b - a)
  }
  return Infinity
}

export const fenceRuns = [westRun, northRun]
