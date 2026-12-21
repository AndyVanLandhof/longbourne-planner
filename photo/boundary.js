import * as THREE from 'three'
import { level } from './terrain.js'
import { addDeerFence } from './deer-fence.js'
import { addGates } from './gates.js'

// The drive is centred at z = 14. The two short returns meet the outer
// posts, leaving both the wicket and the double gate clear.
const left = [[-78.5, 10.81], [-78.5, 6.28]]
const right = [[-78.5, 16.04], [-78.46, 17.5], [-77.71, 18.72]]
const roadside = [right.at(-1), [-72, 22.7], [-64, 29], [-56, 35.6], [-51.4, 39]]
const curve = new THREE.SplineCurve([
  roadside.at(-1), [-48.5, 37.4], [-44.8, 34.7], [-39, 32.9], [-31.5, 31.6],
  [-25, 31.4], [-19.7, 32.9], [-15.1, 36.1], [-11.6, 41.8]
].map(([x, z]) => new THREE.Vector2(x, z)))
const divider = curve.getPoints(40).map(p => p.toArray())
export const dividerHeight = 12 * .3048

// An approximate garden perimeter traced from the overhead image. Keep
// the farm track outside the wire, follow the foot of the copse, clear
// the architect's northern garden and return within the roadside hedge.
export const boundary = [
  ...left, [-73, 2.5], [-69, -12], [-65.4, -30], [-62, -42],
  [-56, -46], [-49, -48.3], [-25, -44.55], [-6, -41.5], [3, -37.5],
  [9, -31.4], [14, -29.3], [27, -31], [39.5, -31], [40.3, -15],
  [40.3, 32.9], [18.4, 32.9], [4.3, 33.2],
  ...divider.slice(1).reverse(), ...roadside.slice(1).reverse(), ...right.slice().reverse()
]

// Sweep clipped hedge faces along the boundary, using the garden's foliage
// swatch, then break up the edges with small leaf sprays.
export function addBoundary(group, hedgeMap, { cloud, contact, tree, evergreen }) {
  addDeerFence(group, boundary)
  addGates(group)
  const vertices = [], colours = [], uv = [], indices = []
  const section = [[-1, 0], [-.93, .91], [-.79, 1], [.79, 1], [.93, .91], [1, 0]]
  const n = section.length
  function hedge(path, height, radius) {
    const line = new THREE.SplineCurve(path.map(([x, z]) => new THREE.Vector2(x, z)))
    const length = line.getLength(), steps = Math.ceil(length / .33)
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, d = length * t
      const { x, y: z } = line.getPointAt(t)
      const tangent = line.getTangentAt(t)
      const dx = -tangent.y, dz = tangent.x, base = level(x, z) - .05
      const h = height + .06 * Math.sin(d * .89) + .025 * Math.cos(d * 2.31)
      const r = radius + .04 * Math.sin(2 * d)
      const start = vertices.length / 3
      for (const [offset, k] of section) {
        const index = vertices.length / 3
        vertices.push(x + dx * offset * r, base + h * k, z + dz * offset * r)
        uv.push(d / 1.32, (k * h + offset * r) / 1.32)
        const light = (.36 + k * .73) * (.98 + .12 * Math.sin(3.72 * d))
        colours.push(light, light, light)
        if (i && index > start) indices.push(index - n - 1, index - n, index, index - n - 1, index, index - 1)
      }
      if (!i || i === steps) {
        for (let k = 1; k < n - 1; k++) {
          if (i) indices.push(start, start + k, start + k + 1)
          else indices.push(start, start + k + 1, start + k)
        }
        continue
      }
      const tint = new THREE.Color(0x637d37).multiplyScalar(.87 + .18 * Math.sin(1.74 * d))
      cloud(x, base + h, z, r * 1.9, .41, tint, undefined, 3)
      for (const side of [-1, 1]) {
        const k = .55 + .32 * Math.sin(d * 7.42 + side)
        const a = side * (r - .065)
        cloud(x + dx * a, base + h * k, z + dz * a, .52, .71, tint.clone().multiplyScalar(.56 + k * .27), undefined, 2)
      }
      if (i % 3 === 1) contact(x, base + .05, z, 3.9 * radius)
    }
  }
  hedge(left, 2.12, .61)
  hedge(right, 2.04, .62)
  hedge(roadside, 2.03, .74)
  hedge(divider, dividerHeight, .99)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const hedgeMesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map: hedgeMap, vertexColors: true }))
  hedgeMesh.name = 'Front lawn and cottage hedges'
  hedgeMesh.userData.location = 'Front lawn'
  hedgeMesh.castShadow = hedgeMesh.receiveShadow = true
  group.add(hedgeMesh)
  // Spring foliage on the small lawn trees and the willow by the drive.
  for (const [x, z, h] of [[-72.7, 20.8, 3.65], [-66.8, 20.48, 4.85], [-58, 21.87, 4.24],
    [-54.6, 28.6, 5.8], [-76.7, 3.18, 9.64]]) tree(x, z, h)
  for (const x of [-74, -67, -60, -53]) {
    contact(x, level(x, 17.93), 17.93, 2.4)
    evergreen(x, .34, 17.93, 1.58, 1.36, 0x475923)
  }
}
