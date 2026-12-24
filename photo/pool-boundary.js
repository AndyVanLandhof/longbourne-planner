// Approximate registration of the yellow curtilage on the 731 x 916 aerial.
// The house centre is near (518,625), at ~2.9 pixels/metre. In the house
// frame the traced points (352,497) and (438,434) give these [X,Z] pairs.
// This is a visual set-out only. The actual curtilage needs a survey.
const west = [32.81, -27.65]
const east = [34.88, 9.05]
export function northFace(z) {
  return west[0] + ((east[0] - west[0]) * (z - west[1])) / (east[1] - west[1])
}

export const thickness = 0.3
export const southFace = 15.89
export const westHedge = -14.62
export const stairGaps = [
  [-12.21, -10.06],
  [5.83, 6.83]
]
export const wallHeight = 8 * 0.3048
