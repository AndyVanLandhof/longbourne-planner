import * as THREE from 'three'

const { cos, sin, PI } = Math

function stamp(size, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  paint(canvas.getContext('2d'))
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

// A tuft has a cool, shaded root and narrow, sunlit tips. The plane leans
// away from the root and takes its light from the sky on both sides.
function blades(random) {
  // Keep coverage separate from colour. Mipmapping painted grass against
  // transparent black would give each tuft a dark outline in the distance.
  const mask = stamp(128, c => {
    c.fillStyle = '#000'
    c.fillRect(0, 0, 128, 128)
    c.fillStyle = '#fff'
    for (let i = 0; i < 48; i++) {
      const x = 23 + random() * 82, tip = x + (random() - .5) * 42
      const y = 4 + 1.2 * Math.abs(x - 64) + random() * 66
      c.beginPath()
      c.moveTo(x - 1, 128)
      c.quadraticCurveTo(x, y + 24, tip, y)
      c.quadraticCurveTo(x + 3, y + 32, x + 2, 128)
      c.fill()
    }
  })
  mask.colorSpace = THREE.NoColorSpace
  return mask
}

// Low frequency variation in the colour of the sward, interspersed with
// narrow swathes of longer grass. The same light falls across the tufts
// and turf, including between the two levels of the west garden.
const lawn = `
  uniform sampler2D lawnNoise;
  float mottling(vec2 p) { return texture2D(lawnNoise, p / 128.).r - .5; }
  vec3 lawnColour(vec2 p) {
    vec2 axis = mat2(.826,-.564,.564,.826) * p;
    float shade = .79 * mottling(axis * .27) + .68 * mottling(p * .81) + .54 * mottling(axis * 2.3);
    float blade = mottling(p * vec2(4.4, 9.2)) + .57 * mottling(p * vec2(21., 27.));
    float patches = smoothstep(-.24, .23, shade + .3 * blade);
    float nearEdge = 1. - smoothstep(-51., -31., p.y);
    float sun = mix(1.07, 1.51, patches) - nearEdge * (.72 - .22 * patches);
    float lime = .22 * blade + .18 * shade;
    return vec3(1.24 + lime, 1.04 + lime, .96 + lime * .42) * sun;
  }
`

function lawnDetail(group, land, random) {
  const data = Uint8Array.from({ length: 128 * 128 }, () => random() * 256)
  const noise = new THREE.DataTexture(data, 128, 128, THREE.RedFormat)
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping
  noise.magFilter = THREE.LinearFilter
  noise.minFilter = THREE.LinearMipmapLinearFilter
  noise.generateMipmaps = true
  noise.needsUpdate = true
  const enabled = { value: false }, ultra = { value: false }
  // Keep the original field map and colouring beyond the garden. Reuse
  // the renderer's resource tracking for the extra noise sampler.
  const material = land.material
  const field = material.onBeforeCompile
  material.customProgramCacheKey = () => 'spring-pasture'
  material.onBeforeCompile = shader => {
    field(shader)
    shader.uniforms.springGarden = enabled
    shader.uniforms.ultraGarden = ultra
    shader.uniforms.lawnNoise = { value: noise }
    shader.fragmentShader = lawn + 'uniform bool springGarden, ultraGarden;\n' + shader.fragmentShader.replace(
      '#include <alphamap_fragment>', `
        #include <alphamap_fragment>
        if (springGarden) {
          vec2 margin = abs(site - vec2(-20., -35.));
          float mask = 1. - smoothstep(.69, 1., max(margin.x / 42., margin.y / 33.));
          if (ultraGarden) {
            // Alternating roller passes on the formal lawn, fading to
            // rough pasture at its edge. Preserve the underlying turf grain.
            float pass = sin(2.35 * site.x + .09 * sin(.36 * site.y) + .12 * mottling(site));
            float rolled = .15 * smoothstep(-.28,.28,pass) + .04 * pass;
            float fleck = mottling(site * vec2(18., 35.));
            float light = .99 + rolled + .22 * fleck + .14 * mottling(.28 * site);
            vec3 turf = mix(diffuseColor.rgb * vec3(.84,1.24,1.09), vec3(.138,.217,.061), .54);
            diffuseColor.rgb = mix(diffuseColor.rgb, turf * light, mask);
          } else diffuseColor.rgb *= mix(vec3(1.), 1.78 * lawnColour(site), mask);
        }
      `)
  }
  material.needsUpdate = true
  group.userData.setEnhanced = active => { enabled.value = active }

  const tuft = new THREE.MeshLambertMaterial({
    alphaMap: blades(random), side: THREE.DoubleSide, alphaTest: .44
  })
  tuft.lawnNoise = noise
  tuft.onBeforeCompile = shader => {
    shader.uniforms.lawnNoise = { value: noise }
    shader.vertexShader = 'varying vec2 site;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n site = instanceMatrix[3].xz;')
    shader.fragmentShader = lawn + 'varying vec2 site;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        vec3 tip = mix(vec3(.10,.145,.043), vec3(.28,.36,.112), vAlphaMapUv.y);
        diffuseColor.rgb *= tip * lawnColour(site);
      `)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal *= faceDirection;')
  }

  const plane = new THREE.PlaneGeometry()
  plane.translate(0, .45, 0)
  plane.rotateX(-.36)
  for (let i = 0; i < 4; i++) plane.attributes.normal.setXYZ(i, 0, 1, 0)
  // Sample the actual triangles, including the bank between lawns. Using
  // the analytic terrain height alone would leave roots floating on slopes.
  const grass = new THREE.InstancedMesh(plane, tuft, 18000)
  const { index, attributes: { position } } = land.geometry
  const a = new THREE.Vector3(), b = a.clone(), c = a.clone(), pose = new THREE.Object3D()
  let n = 0
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(position, index.getX(i))
    if (a.x < -52 || a.x > 10 || a.z < -58 || a.z > -17) continue
    b.fromBufferAttribute(position, index.getX(i + 1)).sub(a)
    c.fromBufferAttribute(position, index.getX(i + 2)).sub(a)
    const area = Math.abs(b.x * c.z - b.z * c.x) / 2
    const count = Math.floor(area * 8 + random())
    for (let j = 0; j < count && n < grass.instanceMatrix.count; j++) {
      const r = Math.sqrt(random()), t = random()
      pose.position.copy(a).addScaledVector(b, r * t).addScaledVector(c, r * (1 - t))
      const { x, z } = pose.position
      if (z > (x < -24.4 ? -18 : -29.6)) continue
      pose.rotation.y = random() * 2 * PI
      pose.scale.set(.11 + .15 * random(), .053 + random() * .055, .1)
      pose.updateMatrix()
      grass.setMatrixAt(n++, pose.matrix)
    }
  }
  grass.count = n
  // Keep the short, rolled turf free of the taller meadow clumps.
  group.userData.setUltra = active => {
    ultra.value = active
    grass.visible = !active
  }
  grass.receiveShadow = true
  group.add(grass)
}

// A folded, arching leaf. Light catches the raised midrib and narrow
// margins while the shaded base disappears into the evergreen understorey.
function leaf() {
  const positions = [], colours = [], index = []
  for (let i = 0; i <= 4; i++) {
    const t = i / 4, width = .47 * sin(PI * t) + .026
    for (let j = -1; j <= 1; j++) {
      positions.push(j * width, 1.43 * t - .85 * t * t + (j ? 0 : .14 * width), t * t)
      const value = (.18 + .82 * t) * (j ? .82 : 1)
      colours.push(value, value, value)
      if (i && j < 1) {
        const k = i * 3 + j + 1
        index.push(k - 3, k, k + 1, k - 3, k + 1, k - 2)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

// Each allium is a sphere of tiny florets. A single shared geometry keeps
// the individual scalloped heads visible from above and from the path.
function allium(random) {
  const positions = [], normals = [], uvs = [], index = []
  const up = new THREE.Vector3(0, 0, 1)
  const normal = new THREE.Vector3(), q = new THREE.Quaternion()
  for (let i = 0; i < 36; i++) {
    const y = (i + .5) / 18 - 1, r = Math.sqrt(1 - y * y)
    normal.set(cos(2.4 * i) * r, y, sin(2.4 * i) * r)
    q.setFromUnitVectors(up, normal)
    const d = .71 + .19 * random()
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const p = new THREE.Vector3((u - .5) * .89, (v - .5) * .89, d).applyQuaternion(q)
      positions.push(p.x, p.y, p.z)
      // The petals overlap. Smooth their light across the round head.
      p.normalize()
      normals.push(p.x, p.y, p.z)
      uvs.push(u, v)
    }
    const k = i * 4
    index.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  return geometry
}

function petals(random) {
  return stamp(96, c => {
    for (let i = 0; i < 24; i++) {
      const a = i * 2.4, r = 35 * Math.sqrt(1 - i / 24)
      const x = 48 + r * cos(a), y = 48 + r * sin(a)
      c.fillStyle = `hsl(45,12%,${72 + random() * 28}%)`
      for (let j = 0; j < 5; j++) {
        const t = a + j * 2 * PI / 5
        c.beginPath()
        c.ellipse(x + 4 * cos(t), y + 4 * sin(t), 7, 3, t, 0, PI * 2)
        c.fill()
      }
      c.fillStyle = '#caaa68'
      c.fillRect(x - 2, y - 2, 4, 4)
    }
    c.globalCompositeOperation = 'destination-over'
    c.fillStyle = 'rgba(205,205,205,.016)'
    c.fillRect(0, 0, 96, 96)
  })
}

export function springBorders(garden) {
  const group = new THREE.Group()
  group.name = 'Spring planting'
  let seed = 1195
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  lawnDetail(group, garden.userData.land, random)

  const pose = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0)
  const leafage = [], flowers = [], stems = []
  const foliage = [0x73853c, 0x81974a, 0x647b4b, 0x96a95b, 0x62754e]
  const pick = list => list[Math.floor(random() * list.length)]
  const place = (list, colour) => {
    pose.updateMatrix()
    list.push([pose.matrix.clone(), new THREE.Color(colour).multiplyScalar(.76 + random() * .54)])
  }

  // Leave the central steps, loggia terrace and the barn path clear.
  for (const [start, end, z, y, depth] of [
    [-48.72, -37.78, -14.42, -.15, .47], [-32.86, -24.46, -14.42, -.15, .47],
    [-22.93, -1.75, -28.30, -.218, .99], [3.39, 13.06, -28.30, -.218, .85],
    [4.52, 14.24, -13.32, -.15, .73]
  ]) {
    for (let x = start; x < end; x += .22 + .24 * random()) {
      const pz = z + depth * (random() - .5)
      const green = pick(foliage)
      for (let j = 0; j < 13; j++) {
        pose.position.set(x, y, pz)
        pose.rotation.set(0, j * 2.4 + .27 * random(), 0)
        pose.scale.set(.055 + .082 * random(), .42 + .51 * random(), .19 + .3 * random())
        place(leafage, green)
      }
      const pale = sin(2.25 * x) + .6 * random() < .53
      const colour = pale ? 0xfff7df : pick([0xa24e86, 0xad6099, 0x8a427f, 0xa077ac])
      const h = (pale ? .67 : .89) + .14 * random()
      const count = 1 + Math.floor(random() * 4)
      for (let i = 0; i < count; i++) {
        const dir = new THREE.Vector3(.45 * (random() - .5), h + random() * .25, .43 * (random() - .5))
        pose.position.set(x, y, pz).addScaledVector(dir, .5)
        pose.scale.set(.006, dir.length(), .006)
        pose.quaternion.setFromUnitVectors(up, dir.clone().normalize())
        place(stems, 0x758845)
        pose.position.addScaledVector(dir, .5)
        pose.scale.setScalar((pale ? .052 : .072) + .041 * random())
        pose.rotation.set(random(), 6 * random(), random())
        place(flowers, colour)
      }
    }
  }

  function batch(entries, geometry, options) {
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial(options), entries.length)
    entries.forEach(([matrix, colour], i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, colour)
    })
    mesh.receiveShadow = true
    mesh.castShadow = entries !== stems
    group.add(mesh)
  }
  batch(stems, new THREE.CylinderGeometry(.8, 1, 1, 4, 1, true), {})
  batch(leafage, leaf(), { vertexColors: true, side: THREE.DoubleSide, emissive: 0x121808 })
  batch(flowers, allium(random), { map: petals(random), alphaTest: .28, emissive: 0x321e26 })
  return group
}
