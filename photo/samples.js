// Small, private material samples from the existing Spring illustrations.
// Mirror each edge so the second repeat does not create seams. Metric
// joints and course relief still come from the procedural materials.
function patch(source, x, y, w, h) {
  if (!source) return
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(source, x, y, w, h, 0, 0, w, h)
  return canvas
}

export function samples({ doorway, study, garden, sitting, spa }) {
  const art = patch(sitting, 1218, 349, 195, 217)
  const rug = patch(sitting, 393, 777, 107, 165)
  const floral = patch(study, 1299, 651, 58, 63)
  const tweed = patch(study, 1328, 810, 53, 51)
  const flowers = patch(spa, 115, 351, 87, 207)
  const fern = patch(spa, 252, 379, 52, 159)
  const oak = patch(study, 144, 233, 396, 30)
  const flint = patch(doorway, 26, 29, 945, 180)
  const clay = patch(garden, 439, 314, 72, 59)
  const brick = patch(doorway, 287, 431, 96, 259)
  const water = patch(spa, 1194, 754, 252, 142)
  return { floral, tweed, flowers, fern, art, rug, oak, flint, clay, brick, water }
}

export function variation(canvas) {
  if (!canvas) return () => 0
  const { width: w, height: h } = canvas
  const { data } = canvas.getContext('2d').getImageData(0, 0, w, h)
  const tone = new Float32Array(w * h)
  let mean = 0
  for (let i = 0; i < tone.length; i++) {
    tone[i] = 0.3 * data[4 * i] + 0.6 * data[4 * i + 1] + 0.1 * data[4 * i + 2]
    mean += tone[i] / tone.length
  }
  function fold(n, size) {
    const p = Math.floor(n) % (size * 2)
    return p < size ? p : 2 * size - p - 1
  }
  return (x, y) => tone[fold(y, h) * w + fold(x, w)] - mean
}
