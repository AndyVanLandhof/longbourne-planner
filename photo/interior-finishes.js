import * as T from 'three'

export const neutralCream = 0xf6f0e2
export const creamSwatch = '#' + neutralCream.toString(16)

// Pale, unfinished oak. Keep the grain mostly in the lightness channel
// so it doesn't take on the reddish stain of the furniture sample.
export function naturalOak() {
  const w = 512, h = 256
  const pixels = new Uint8ClampedArray(w * h * 4)
  let seed = 305
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const { sin, cos, PI } = Math
  for (let j = 0; j < h; j++) {
    const y = 2 * PI * j / h
    const fibre = 9 * (random() - .5)
    for (let i = 0; i < w; i++) {
      const x = 2 * PI * i / w
      const v = y + .055 * sin(x + 2 * y) + .018 * cos(3 * x - y)
      const ring = 15 * v + 1.8 * sin(4 * v + x)
      const tone = 237 + 6 * sin(ring) - 17 * (.5 + .5 * cos(ring)) ** 10
        + fibre + 5 * sin(71 * v) + 14 * (random() - .5)
      const k = 4 * (j * w + i)
      pixels[k] = pixels[k + 1] = pixels[k + 2] = tone
      pixels[k + 3] = 255
    }
  }
  const map = new T.DataTexture(new Uint8Array(pixels.buffer), w, h)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return new T.MeshStandardMaterial({
    name: 'Natural oak beams', color: 0xe3c89d, map, bumpMap: map,
    bumpScale: .0015, roughness: .88, side: T.DoubleSide
  })
}
