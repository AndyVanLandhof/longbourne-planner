import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// The 2025 source separates the stone figure, plinth, channel and basin.
// The water plane is already hidden by clearPoolScheme.
const formerCourt = new Set([
  '06084258',
  '944D4D2B',
  '196CBCEA',
  '4D2704FA',
  '1472F8AB',
  '2EAA4DDD',
  '3399D481',
  'A5402D63',
  'BBB8502E',
  'C8E0EB1C',
  '195E7853',
  'BE7F617A' // tree marker and optional tree in the window axis
])
export const replacedInCourt = (node) => formerCourt.has(node.userData.guid?.slice(0, 8))
export const statueSite = { x: 8.2, y: -0.15, z: (-6.38 - 4.28) / 2 }

// Model in metres, facing local +Z. The apple and gathered chiton follow
// classical depictions of Aphrodite after the judgement of Paris.
export function aphrodite() {
  const group = new T.Group()
  group.name = 'Aphrodite with the apple'
  group.userData.location = 'Library lawn'
  group.position.set(statueSite.x, statueSite.y, statueSite.z)
  group.rotation.y = -Math.PI / 2
  const { sin, cos, PI } = Math
  const parts = []
  const point = (...p) => new T.Vector3(...p)
  function oval(x, y, z, w, h, d, tilt = 0) {
    parts.push(new T.SphereGeometry(1, 24, 16).scale(w, h, d).rotateZ(tilt).translate(x, y, z))
  }
  function strand(coords, r) {
    const path = new T.CatmullRomCurve3(coords.map((c) => point(...c)))
    parts.push(new T.TubeGeometry(path, 18, r, 8, false))
  }
  // Horizontal sections give the cloth a changing silhouette. Move the
  // centres through the hips and shoulders to put the weight on one foot.
  function sculpt(sections, folds) {
    const g = new T.PlaneGeometry(1, 1, 96, sections.length - 1)
    const p = g.attributes.position
    sections.forEach(([y, x, z, w, d], j) => {
      for (let i = 0; i <= 96; i++) {
        const t = (i * 2 * PI) / 96
        const [dr, dy] = folds(t, y)
        p.setXYZ(97 * j + i, x + (w + dr) * sin(t), y + dy, z + (d + dr) * cos(t))
      }
    })
    g.computeVertexNormals()
    parts.push(g)
  }
  // Stepped limestone pedestal and circular marble foot.
  for (const [y, w, h] of [
    [0.045, 0.79, 0.09],
    [0.11, 0.69, 0.04],
    [0.15, 0.62, 0.04],
    [0.325, 0.56, 0.31],
    [0.5, 0.62, 0.04],
    [0.55, 0.7, 0.06]
  ])
    parts.push(new T.BoxGeometry(w, h, w).translate(0, y, 0))
  parts.push(new T.CylinderGeometry(0.317, 0.332, 0.065, 64).translate(0, 0.612, 0))
  const pedestal = parts.length
  for (const sign of [-1, 1]) {
    const x = sign * 0.102,
      z = sign * 0.047
    oval(x, 0.697, z + 0.047, 0.052, 0.05, 0.125)
    oval(x, 0.769, z, 0.045, 0.11, 0.056)
    for (let i = 0; i < 5; i++) oval(x + sign * (i - 2) * 0.018, 0.678, z + 0.157 - 0.004 * i, 0.011, 0.016, 0.025)
  }
  sculpt(
    [
      [1.91, 0, 0, 0.131, 0.103],
      [1.8, 0.012, 0, 0.135, 0.109],
      [1.68, 0.03, 0, 0.154, 0.123],
      [1.54, 0.04, 0.008, 0.195, 0.157],
      [1.4, 0.034, 0.009, 0.2, 0.156],
      [1.23, 0.016, 0.013, 0.191, 0.149],
      [1.06, 0.006, 0.019, 0.189, 0.157],
      [0.9, -0.01, 0.007, 0.217, 0.164],
      [0.77, -0.018, -0.008, 0.242, 0.179],
      [0.695, -0.02, -0.024, 0.269, 0.187],
      [0.686, -0.02, -0.024, 0.246, 0.169]
    ],
    (t, y) => {
      const k = (1.91 - y) / 1.23
      return [
        (0.009 + 0.009 * k) * (sin(19 * t + k * sin(t * 3) * 2) + 0.38 * sin(38 * t + 1.2)),
        0.018 * sin(5 * t) * k + 0.026 * cos(t) * k
      ]
    }
  )
  // Overfold gathered beneath the chest, with a diagonal mantle at the hip.
  sculpt(
    [
      [2.048, -0.025, 0, 0.064, 0.058],
      [2.031, -0.022, 0, 0.174, 0.083],
      [1.979, -0.021, 0.003, 0.191, 0.103],
      [1.92, -0.01, 0.02, 0.175, 0.122],
      [1.86, 0, 0.014, 0.155, 0.115],
      [1.802, 0.008, 0, 0.139, 0.111],
      [1.77, 0.012, 0, 0.167, 0.138],
      [1.69, 0.022, 0, 0.188, 0.152],
      [1.61, 0.03, 0, 0.204, 0.166],
      [1.55, 0.032, 0, 0.212, 0.171]
    ],
    (t, y) => [
      0.008 * sin(21 * t + 5 * y),
      y > 1.96 ? -0.045 * cos(t) ** 4 : y < 1.78 ? 0.089 * sin(t) - 0.04 * cos(t) : 0
    ]
  )
  for (let i = 0; i < 7; i++) {
    const path = []
    for (let j = 0; j <= 16; j++) {
      const t = PI * (j / 16 - 0.5)
      path.push([
        0.03 + 0.21 * sin(t),
        1.63 + 0.115 * sin(t) - (0.072 + i * 0.043) * cos(t),
        0.009 + 0.166 * cos(t)
      ])
    }
    strand(path, 0.014)
  }
  parts.push(
    new T.TorusGeometry(0.15, 0.012, 10, 64)
      .rotateX(PI / 2)
      .scale(1, 1, 0.81)
      .translate(0.01, 1.805, 0)
  )
  oval(0.012, 1.803, 0.124, 0.029, 0.029, 0.013)
  // Bare arms. A tapered forearm rises to the apple, the other hand
  // gathers the folds on the standing leg.
  function limb(a, b, ra, rb) {
    const start = point(...a),
      end = point(...b),
      v = end.clone().sub(start)
    const g = new T.CylinderGeometry(rb, ra, v.length(), 20)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(point(0, 1, 0), v.normalize()))
    parts.push(g.translate(...start.lerp(end, 0.5).toArray()))
    oval(...b, rb, rb, rb)
  }
  for (const s of [-1, 1]) {
    const shoulder = [s * 0.17 - 0.016, 1.97, 0],
      elbow = [s * 0.258, 1.7, 0.017]
    oval(...shoulder, 0.077, 0.085, 0.078)
    limb(shoulder, elbow, 0.067, 0.046)
  }
  limb([-0.258, 1.7, 0.017], [-0.331, 1.846, 0.201], 0.048, 0.029)
  oval(-0.332, 1.862, 0.239, 0.048, 0.024, 0.067)
  for (let i = 0; i < 4; i++)
    strand(
      [
        [-0.363 + i * 0.019, 1.86, 0.251],
        [-0.36 + i * 0.019, 1.88, 0.304],
        [-0.36 + i * 0.019, 1.904, 0.309]
      ],
      0.009
    )
  strand(
    [
      [-0.3, 1.866, 0.21],
      [-0.281, 1.896, 0.245],
      [-0.282, 1.913, 0.26]
    ],
    0.012
  )
  oval(-0.334, 1.929, 0.257, 0.059, 0.057, 0.059)
  strand(
    [
      [-0.334, 1.974, 0.257],
      [-0.341, 2.008, 0.247]
    ],
    0.005
  )
  oval(-0.317, 1.996, 0.249, 0.031, 0.009, 0.014, 0.33)
  limb([0.258, 1.7, 0.017], [0.236, 1.448, 0.104], 0.048, 0.029)
  oval(0.221, 1.406, 0.116, 0.041, 0.063, 0.026, -0.31)
  for (let i = 0; i < 4; i++)
    strand(
      [
        [0.197 + i * 0.016, 1.4, 0.12],
        [0.184 + i * 0.016, 1.348, 0.132],
        [0.162 + i * 0.016, 1.326, 0.129]
      ],
      0.009
    )
  // Turn the head towards the fruit. Model the brow, lips, eyelids and
  // waved hair separately so the profile survives the walk around the lawn.
  oval(-0.025, 2.047, 0, 0.06, 0.117, 0.063)
  const head = parts.length
  sculpt(
    [
      [0.133, 0, -0.012, 0.008, 0.01],
      [0.11, 0, -0.012, 0.077, 0.084],
      [0.053, 0, 0, 0.09, 0.101],
      [0.012, 0, 0, 0.087, 0.093],
      [-0.016, 0, 0.008, 0.084, 0.091],
      [-0.066, 0, 0.017, 0.069, 0.078],
      [-0.104, 0, 0.036, 0.045, 0.056],
      [-0.12, 0, 0.053, 0.022, 0.032],
      [-0.122, 0, 0.055, 0.001, 0.001]
    ],
    () => [0, 0]
  )
  oval(0, -0.011, 0.099, 0.014, 0.045, 0.018)
  oval(0, -0.041, 0.112, 0.017, 0.012, 0.015)
  oval(0, -0.072, 0.095, 0.025, 0.006, 0.008)
  oval(0, -0.081, 0.094, 0.022, 0.006, 0.007)
  oval(0, 0.051, -0.035, 0.107, 0.108, 0.107)
  oval(0, 0.049, -0.144, 0.074, 0.071, 0.063)
  for (const s of [-1, 1]) {
    oval(s * 0.084, -0.015, 0, 0.016, 0.032, 0.014)
    oval(s * 0.038, 0.023, 0.088, 0.037, 0.01, 0.011, -s * 0.12)
    oval(s * 0.036, 0.002, 0.089, 0.023, 0.009, 0.007)
    strand(
      [
        [s * 0.016, 0.002, 0.096],
        [s * 0.037, 0.009, 0.097],
        [s * 0.058, 0.003, 0.082]
      ],
      0.003
    )
    for (let i = 0; i < 9; i++) {
      const h = i * 0.009
      strand(
        [
          [0, 0.093 + h * 0.75, 0.086 - h * 1.45],
          [s * 0.066, 0.071 + h, 0.076 - h],
          [s * (0.1 + 0.007 * sin(i)), 0.026 + h, 0.012 - h],
          [s * 0.088, 0.002 + h, -0.079],
          [s * 0.033, 0.046, -0.155]
        ],
        0.012
      )
    }
  }
  for (const g of parts.slice(head)) g.rotateX(0.14).rotateY(-0.32).rotateZ(0.11).translate(-0.036, 2.201, 0.011)
  function finish(list, color) {
    const mesh = new T.Mesh(
      mergeGeometries(list),
      new T.MeshStandardMaterial({ color, roughness: 0.76, side: T.DoubleSide })
    )
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    list.forEach((g) => g.dispose())
  }
  finish(parts.slice(0, pedestal), 0xd0c2ad)
  finish(parts.slice(pedestal), 0xede6d7)
  return group
}
