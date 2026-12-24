// Export just the static Option A furnishings and an approximation of the
// window reveals. No site file, photos or WebGL context needed for the bake.
import { BoxGeometry, MeshStandardMaterial } from 'three'
import { optionA } from '../photo/option-a.js'

const noop = () => {}
const context = new Proxy(
  { createRadialGradient: () => ({ addColorStop: noop }) },
  { get: (c, k) => c[k] ?? noop }
)
globalThis.document = { createElement: () => ({ getContext: () => context }) }
const model = optionA()
function write(geometry, material) {
  const p = geometry.attributes.position
  process.stdout.write(Buffer.from(new Float32Array([p.count, ...material.color.toArray()]).buffer))
  process.stdout.write(Buffer.from(p.array.buffer))
}
for (const name of ['Study', 'Sitting room', 'Library details', 'Studio joinery', 'Glazed link']) {
  for (const { geometry, material } of model.getObjectByName(name).children) {
    if (material?.name === 'Library seat pads') continue
    if (material?.isMeshStandardMaterial && !material.transparent) write(geometry, material)
  }
}
const plaster = new MeshStandardMaterial({ color: 0xeae4d8 })
function wall(x, y, z, w, h, d) {
  write(new BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed(), plaster)
}
wall(0.9, -0.08, -6.7, 8.4, 0.16, 7.6)
wall(-3.29, 2, -6.7, 0.22, 4, 7.6)
wall(0.9, 2, -3, 8.4, 4, 0.24)
wall(5.1, 3.1, -6.7, 0.22, 2, 7.6)
for (const [a, b] of [
  [-10.4, -6.35],
  [-4.31, -3]
])
  wall(5.1, 1.05, (a + b) / 2, 0.22, 2.1, b - a)
wall(0.9, 3.2, -10.38, 8.4, 1.8, 0.22)
for (const [a, b] of [
  [-3.3, -2.2],
  [-1.4, -0.78],
  [2.58, 3.19],
  [3.99, 5.1]
]) {
  wall((a + b) / 2, 1.15, -10.38, b - a, 2.3, 0.22)
}
