import * as T from 'three'

// Crown dimensions relative to mature height. The oak breaks into low
// spreading limbs, elm fans out high and the beech has a fuller skirt.
const species = [
  { name: 'Oak', spread: 0.44, fork: 0.22, lift: 0.44, bark: 0x564333, green: 0x748832 },
  { name: 'Elm', spread: 0.285, fork: 0.37, lift: 0.63, bark: 0x564c38, green: 0x516933 },
  { name: 'Beech', spread: 0.365, fork: 0.18, lift: 0.38, bark: 0x897f70, green: 0x829b36 }
]

function foliage(index, random) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')
  // Open branches and leaf lobes cut the silhouette and the shadow map.
  for (let i = 0; i < 48; i++) {
    const theta = 2.4 * i,
      r = Math.sqrt(random()) * 193
    const x = 256 + Math.cos(theta) * r,
      y = 256 + Math.sin(theta) * r
    c.strokeStyle = '#706048'
    c.lineWidth = 1.8
    c.beginPath()
    c.moveTo(256, 300)
    c.quadraticCurveTo(x, 290, x, y)
    c.stroke()
    const tone = 187 + random() * 64 - y * 0.21
    for (let j = 0; j < 84; j++) {
      const a = random() * Math.PI * 2,
        d = Math.sqrt(random()) * 54
      const b = tone - Math.sin(a) * d * 0.84 + random() * 54
      c.fillStyle = 'rgb(' + b + ',' + b + ',' + (b * 0.71 + 53) + ')'
      c.save()
      c.translate(x + Math.cos(a) * d, y + Math.sin(a) * d)
      c.rotate(a + random())
      const length = 4 + random() * 8
      c.scale(length, length * (index === 1 ? 0.38 : 0.57))
      c.beginPath()
      if (index === 0) {
        c.moveTo(-1, 0)
        for (const s of [1, -1])
          for (let n = 0; n < 4; n++) {
            const u = s * (n * 0.5 - 1)
            c.quadraticCurveTo(u + s * 0.25, s * 1.27, u + s * 0.5, n === 3 ? 0 : s * 0.53)
          }
      } else {
        c.moveTo(-1, 0)
        c.bezierCurveTo(-0.63, -1.1, 0.48, -0.94, 1, 0)
        c.bezierCurveTo(0.24, 0.83, -0.72, 1, -1, 0)
      }
      c.fill()
      c.restore()
    }
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  // Uniform normals face the sky. Cards on opposite sides of a crown
  // receive the same skylight. Per-spray colours carry internal shade.
  const m = new T.MeshLambertMaterial({ map, side: T.DoubleSide, alphaTest: 0.36 })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <defaultnormal_vertex>',
      'vec3 transformedNormal = mat3(viewMatrix) * vec3(0.,1.,0.);'
    )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal *= faceDirection;'
    )
  }
  return m
}

export function woodland(group) {
  let seed = 9831
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const pose = new T.Object3D(),
    up = new T.Vector3(0, 1, 0)
  const bark = [],
    crowns = species.map(() => [])
  let count = 0
  function limb(a, b, r, tint) {
    const axis = b.clone().sub(a)
    pose.position.lerpVectors(a, b, 0.5)
    pose.scale.set(r, axis.length() + r * 0.6, r)
    pose.quaternion.setFromUnitVectors(up, axis.normalize())
    pose.updateMatrix()
    bark.push([pose.matrix.clone(), tint])
  }
  function grow(x, y, z, h) {
    const id = count++ % 3,
      spec = species[id]
    const tint = new T.Color(spec.bark)
    const base = new T.Vector3(x, y - 0.14, z)
    const stem = base.clone().add(new T.Vector3((rand() - 0.5) * h * 0.075, h * spec.fork, 0))
    limb(base, stem, h * 0.032, tint)
    const crown = h * spec.spread * (0.92 + rand() * 0.2)
    const start = rand() * 6.28
    for (let j = 0; j < 16; j++) {
      const t = j / 16,
        a = start + j * 2.4
      const r = crown * (0.74 + 0.26 * rand()) * Math.sqrt(1 - t * t)
      const tip = new T.Vector3(
        x + r * Math.cos(a),
        y + h * (spec.lift + t * (0.94 - spec.lift) + rand() * 0.065),
        z + r * Math.sin(a)
      )
      const joint = stem.clone().lerp(tip, 0.52)
      joint.y += h * (id === 1 ? 0.087 : rand() * 0.115 - 0.069)
      joint.x += h * (rand() - 0.5) * 0.086
      limb(stem, joint, h * 0.014, tint)
      for (let k = -1; k <= 1; k++) {
        const fork = tip.clone()
        fork.x += Math.sin(a) * k * h * 0.088
        fork.z -= Math.cos(a) * k * h * 0.088
        fork.y += h * (rand() - 0.5) * 0.135
        limb(joint, fork, h * 0.006, tint)
        for (let m = 0; m < 4; m++) {
          const end = fork.clone().lerp(joint, m === 0 ? 0.57 : 0)
          end.x += h * (rand() - 0.5) * 0.132
          end.y += h * (rand() - 0.4) * 0.146
          end.z += h * (rand() - 0.5) * 0.132
          limb(fork, end, h * 0.0028, tint)
          const side = (x - end.x + z - end.z) / crown
          const colour = new T.Color(spec.green).multiplyScalar(
            Math.max(0.2, 0.4 + 0.57 * t + 0.26 * side + rand() * 0.4)
          )
          const scale = h * (0.156 + 0.115 * rand())
          pose.position.copy(end)
          pose.scale.set(scale, scale * 0.91, scale)
          for (let face = 0; face < 2; face++) {
            pose.rotation.set(face ? rand() - 0.5 : 1.08, face * 1.57 + a + m, rand() - 0.5, 'YXZ')
            pose.updateMatrix()
            crowns[id].push([pose.matrix.clone(), colour])
          }
        }
      }
    }
  }
  function build() {
    function batch(name, geo, material, list) {
      const mesh = new T.InstancedMesh(geo, material, list.length)
      mesh.name = name
      list.forEach(([matrix, color], i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, color)
      })
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
    }
    batch('Trunks and limbs', new T.CylinderGeometry(0.52, 1, 1, 7, 1, true), new T.MeshLambertMaterial(), bark)
    crowns.forEach((list, i) => batch(species[i].name, new T.PlaneGeometry(), foliage(i, rand), list))
  }
  return { grow, build }
}
