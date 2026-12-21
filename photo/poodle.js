import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Seamless swatch of overlapping locks, used for both tone and relief.
function fleece(random) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#959595'
  ctx.fillRect(0, 0, 512, 512)
  ctx.lineCap = 'round'
  for (let i = 0; i < 7800; i++) {
    const x = random() * 512, y = random() * 512
    const start = random() * 6.28, r = 3 + 8 * random()
    const end = start + 1 + random() * 3.7
    for (const u of [x, x > 256 ? x - 512 : x + 512]) {
      for (const v of [y, y > 256 ? y - 512 : y + 512]) {
        if (u < -25 || u > 537 || v < -25 || v > 537) continue
        ctx.beginPath()
        ctx.ellipse(u, v, r * 1.4, r * 0.7, start, start, end)
        for (const [width, paint] of [[8, '#11111192'], [5, '#bdbdbdb0'], [1.8, '#ffffff85']]) {
          ctx.strokeStyle = paint
          ctx.lineWidth = width
          ctx.stroke()
        }
      }
    }
  }
  const map = new THREE.CanvasTexture(canvas)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 4
  return map
}

export function createPoodle() {
  const dog = new THREE.Group()
  dog.name = 'Standard poodle'
  // Profiles and details below are in centimetres.
  dog.scale.setScalar(0.01)
  let seed = 1975
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  const map = fleece(random)
  const coat = new THREE.MeshStandardMaterial({
    map, bumpMap: map, bumpScale: 0.00078, roughness: 0.93, vertexColors: true
  })
  const napMap = document.createElement('canvas')
  napMap.width = napMap.height = 256
  const brush = napMap.getContext('2d')
  const grain = brush.createImageData(256, 256)
  for (let i = 0; i < grain.data.length; i += 4) {
    const n = 80 + 175 * random()
    grain.data[i] = grain.data[i + 1] = grain.data[i + 2] = n
    grain.data[i + 3] = 255
  }
  brush.putImageData(grain, 0, 0)
  const velvet = new THREE.CanvasTexture(napMap)
  velvet.wrapS = velvet.wrapT = THREE.RepeatWrapping
  const clipped = new THREE.MeshStandardMaterial({
    map: velvet, bumpMap: velvet, bumpScale: 0.00016, roughness: 0.79, vertexColors: true
  })
  const gloss = new THREE.MeshStandardMaterial({ roughness: 0.33, vertexColors: true })
  const brass = new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.65, vertexColors: true })
  const batches = new Map()
  const V = THREE.Vector3
  const sides = [-1, 1]
  const wool = 0x36363a, muzzle = 0x1e1d20, lip = 0x100d0f
  let head = false
  function add(g, surface, colour) {
    const p = g.attributes.position
    if (head) {
      g.translate(0, -66, 14).rotateX(-0.061).rotateZ(-0.065).rotateY(0.11).translate(0, 66, -14)
    }
    const tint = new THREE.Color(colour)
    const rgb = new Float32Array(3 * p.count)
    for (let i = 0; i < p.count; i++) tint.toArray(rgb, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
    if (!batches.has(surface)) batches.set(surface, [])
    batches.get(surface).push(g)
  }
  function oval(x, y, z, w, h, d, surface, c, angle = 0) {
    add(new THREE.SphereGeometry(1, 14, 10).scale(w, h, d).rotateZ(angle).translate(x, y, z), surface, c)
  }
  function line(points, radius, colour, surface = clipped) {
    const path = new THREE.CatmullRomCurve3(points.map(p => new V(...p)))
    add(new THREE.TubeGeometry(path, points.length * 3, radius, 6, false), surface, colour)
  }

  // Short curled ribbons sampled in proportion to the skin area break up the
  // outline. Their normals follow the coat below, even at the ends of a lock.
  const curls = { pos: [], normals: [], uv: [], rgb: [], indices: [] }
  function locks(g, nap, colour) {
    const { position, normal } = g.attributes
    const A = new V(), B = new V(), C = new V(), N = new V(), sample = new V()
    const tangent = new V(), bitangent = new V(), radial = new V()
    const point = new V(), direction = new V(), tint = new THREE.Color()
    for (let i = 0; i < g.index.count; i += 3) {
      const a = g.index.getX(i), b = g.index.getX(i + 1), c = g.index.getX(i + 2)
      A.fromBufferAttribute(position, a)
      B.fromBufferAttribute(position, b).sub(A)
      C.fromBufferAttribute(position, c).sub(A)
      const area = N.crossVectors(B, C).length() / 2
      const count = Math.floor(area * nap * 0.45 + random())
      for (let k = 0; k < count; k++) {
        let u = random(), v = random()
        if (u + v > 1) { u = 1 - u; v = 1 - v }
        sample.copy(A).addScaledVector(B, u).addScaledVector(C, v)
        N.fromBufferAttribute(normal, a).multiplyScalar(1-u-v)
          .addScaledVector(direction.fromBufferAttribute(normal, b), u)
          .addScaledVector(direction.fromBufferAttribute(normal, c), v).normalize()
        if (Math.abs(N.y) > 0.96) tangent.set(1, 0, 0)
        else tangent.set(0, 1, 0)
        bitangent.crossVectors(N, tangent).normalize()
        tangent.crossVectors(bitangent, N)
        const size = nap * (0.75 + 1.14 * random())
        const start = random() * Math.PI * 2, sweep = 1.6 + 2.34 * random()
        const shade = 0.31 + random() * 0.65
        const root = curls.pos.length / 3
        for (let j = 0; j <= 5; j++) {
          const t = j / 5, arch = Math.sin(t * Math.PI), angle = start + t * sweep
          radial.copy(tangent).multiplyScalar(Math.cos(angle)).addScaledVector(bitangent, Math.sin(angle))
          for (const side of sides) {
            point.copy(sample).addScaledVector(radial, size * (1 - t * 0.62 + side * 0.34 * arch))
              .addScaledVector(N, size * (arch * 0.73 - 0.18))
            direction.copy(N).addScaledVector(radial, side * 0.68)
            curls.pos.push(point.x, Math.max(0, point.y), point.z)
            curls.uv.push(u + t * 0.2, v + side * 0.02)
            tint.setHex(colour).multiplyScalar(shade * (0.68 + 0.48 * arch))
            curls.rgb.push(tint.r, tint.g, tint.b)
            curls.normals.push(direction.x, direction.y, direction.z)
          }
          const l = root + 2 * j
          if (j < 5) curls.indices.push(l, l + 1, l + 2, l + 2, l + 1, l + 3)
        }
      }
    }
  }

  // A smooth loft through sections [height, centre X, centre Z, half width,
  // half depth]. For the muzzle and feet the section axis runs towards −Z.
  function shape(sections, nap, colour = wool, forward = false, count = 22, surface = clipped) {
    const rings = (sections.length - 1) * 3
    const pos = [], uv = [], indices = []
    const repeats = Math.max(1, Math.round(Math.max(...sections.map(s => s[3] + s[4])) * Math.PI / 28))
    let v = 0, last
    for (let j = 0; j <= rings; j++) {
      const k = Math.floor(j / 3), t = (j % 3) / 3
      const [level, cx, cy, rx, ry] = sections[k].map((b, index) => {
        const value = offset => sections[THREE.MathUtils.clamp(k + offset, 0, sections.length - 1)][index]
        const left = (value(1) - value(-1)) / 2, right = (value(2) - b) / 2
        const delta = value(1) - b
        return b + t * (left + t * (3 * delta - 2 * left - right + t * (left + right - 2 * delta)))
      })
      const current = new V(level, cx, cy)
      if (last) v += current.distanceTo(last) / 28
      last = current
      for (let i = 0; i <= count; i++) {
        const a = 2 * Math.PI * i / count
        const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry
        // Two scales of broken silhouette on the longer curls.
        const wave = Math.sin(x * 1.72 + y) * Math.cos(level * 1.67 - y * 0.72)
          + 0.48 * Math.sin(3.15 * level + 4.6 * y - x) + 0.58 * Math.sin(x + 0.56 * level + 0.7 * y)
        const r = nap * wave * Math.min(1, rx, ry)
        const u = x + r * Math.cos(a), w = y + r * Math.sin(a)
        if (forward) pos.push(u, Math.max(0, w), -level)
        else pos.push(u, Math.max(0, level), w)
        uv.push(i * repeats / count, v)
        if (i < count && j < rings) {
          const l = j * (count + 1) + i, n = l + count + 1
          indices.push(l, n, l + 1, l + 1, n, n + 1)
        }
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(indices)
    g.computeVertexNormals()
    const normal = g.attributes.normal
    for (let i = 0; i < normal.count; i += count + 1) {
      const n = new V().fromBufferAttribute(normal, i).add(new V().fromBufferAttribute(normal, i + count)).normalize()
      normal.setXYZ(i, n.x, n.y, n.z)
      normal.setXYZ(i + count, n.x, n.y, n.z)
    }
    add(g, nap ? coat : surface, colour)
    if (nap) locks(g, nap, colour)
  }

  // Rump, deep ribcage and neck flow into one another in the sitting pose.
  shape([
    [0,0,17,4,4], [2,0,15,9,11], [11,0,14,11,14], [23,0,10,10,15],
    [32,0,5,11,16], [43,0,-2,13,17], [50,0,-5,12,15], [56,0,-7,10,12],
    [62,0,-10,7.8,9], [69,0,-13,7,8], [73,0,-14,3,4], [74,0,-14,0,0]
  ], 0.48, wool, false, 44)
  for (const s of sides) {
    // Bent stifles and long folded hocks, with the back feet either side.
    shape([
      [0,9*s,15,2,4], [3,10*s,13,6.4,12], [12,10*s,11,7.6,14],
      [20,10*s,7,7.8,12], [25,10*s,6,6,9], [28,9*s,8,3.6,6], [29,9*s,9,0,0]
    ], 0.4, wool, false, 28)
    shape([[-17,12*s,4,0,0], [-12,13*s,4,4,4], [1,14*s,3.7,4,3.6],
      [5,14*s,3.2,3.8,3.2], [9,14*s,2.4,3,2.3], [11,14*s,2,0,0]], 0.23, wool, true)
    const x = 6.9 * s, z = s === 1 ? -14 : -12
    shape([
      [3,x,z,1,1], [5,x,z,3,3.3], [10,x,z+0.4,3.8,4.1],
      [16,x,z+1,3.4,3.7], [27,x,z+2,3.2,3.8], [34,x,z+3,4,4.3],
      [42,x,z+4,6,6.9], [49,x,z+6,5,6], [52,x,z+7,0,0]
    ], 0.32)
    shape([[-z-4,x,3.3,0,0], [-z-1,x,3.41,3.1,3.5], [-z+2,x,3,3.6,3],
      [-z+5,x,2.2,3.4,2.2], [-z+7,x,2,0,0]], 0, muzzle, true)
    for (let t = -1; t <= 1; t++) {
      oval(x + t * 2, 1.61, z - 5 + Math.abs(t) * 0.6, 1.45, 1.6, 2.55, clipped, muzzle)
      oval(x + t * 2, 0.59, z - 7.15 + Math.abs(t) * 0.6, 0.31, 0.29, 0.56, gloss, lip)
    }
  }
  line([[0,10,23],[1,5,29],[8,2.3,32],[16,2.4,30],[21,4,24]], 2.04, muzzle)
  shape([[0,21,24,2,2],[2,22,23,5,5],[6,22,22,5.7,6.8],[10,22,22,4,5],[12,22,22,0,0]], 0.64)
  // Worn oxblood leather and a small brass disc.
  add(new THREE.TorusGeometry(8.68, 0.94, 8, 36).scale(1, 1.095, 1.26)
    .rotateX(1.15).translate(0, 62.2, -10.5), clipped, 0x622e1c)
  add(new THREE.TorusGeometry(0.71, 0.15, 6, 16).translate(0, 58.1, -19.54), brass, 0xc9a567)
  oval(0,56.4,-20.1,1.36,1.4,0.18,brass,0xcc9e54)

  head = true
  shape([[65,0,-15,0,0],[67,0,-16,5,6],[71,0,-16,7.6,8.4],[72.4,0,-16,7.9,8.3],
    [74,0,-15.8,8.2,8.1],[75.8,0,-15.8,8.3,8.4],[79,0,-15,7.5,7.8],[82,0,-15,0,0]], 0, muzzle, false, 32)
  // Jaw and long, tapered bridge including the stop between the eyes.
  shape([[17,0,70,4,3],[21,0,71.1,5.4,5.1],[24,0,70.4,4.56,4.2],[28,0,70.2,3.92,3.65],
    [31,0,70.5,3.57,3.46],[32.7,0,70.4,2.57,2.66],[33.7,0,70.6,0,0]], 0, 0x29272a, true, 36)
  shape([[31.2,0,71.9,1,1],[32.55,0,71.9,2.95,2.23],[34.25,0,71.82,2.58,1.83],
    [35.03,0,71.54,1.8,1.2],[35.25,0,71.62,0,0]], 0, 0x171719, true, 24, gloss)
  for (const s of sides) {
    oval(s * 1.38, 72.12, -34.93, 0.79, 0.49, 0.19, clipped, 0x030204, s * 0.33)
    line([[s*0.69,72.12,-35.18],[s*1.41,72.64,-34.93],[s*2.13,72.66,-34.5],[s*2.53,72.14,-34.19]],0.15,0x19181a,gloss)
    line([[5.12*s,70.67,-22.12],[4.49*s,69.54,-24],[3.65*s,68.86,-28],[3.09*s,68.81,-31],
      [1.98*s,68.73,-32.7],[0,68.88,-33.33]],0.143,0x060405)
    shape([[56,s*9,-13,0,0],[58,s*9.3,-13.5,3.3,5],[63,s*10,-14,4.4,7.4],
      [69,s*10.4,-14,3.3,7],[75,s*9,-14,3.15,6.13],[79,s*7,-14,2.9,4.7],[81,s*6,-14,0,0]],
    0.59, 0x2b292e, false, 28)
    const x = s * 4.16
    oval(x,74.01,-21.97,1.68,1.21,1.29,clipped,lip,s*0.16)
    oval(x,74,-22.44,1.32,1.13,1.05,gloss,0x55301d)
    oval(x-s*0.13,74.03,-23.01,0.91,0.87,0.59,gloss,0x0a0908)
    oval(x-0.34,74.44,-23.51,0.19,0.19,0.18,gloss,0xfff9ed)
    line([[s*2.43,74.32,-22.94],[x,75,-23.19],[s*5.96,74.44,-21.9]],0.2,lip)
    line([[s*2.43,73.68,-22.95],[x,73,-23.08],[s*5.97,74.32,-21.8]],0.145,lip)
  }
  shape([[75.4,0,-14.7,5,6],[76.7,0,-16,8.2,8.52],[80,0,-15.6,9.2,9],
    [84,0,-14.6,8.4,7.5],[86.3,0,-14.7,5.5,5],[87.8,0,-14.8,0,0]],0.65,wool,false,36)

  const strands = new THREE.BufferGeometry()
  strands.setAttribute('position', new THREE.Float32BufferAttribute(curls.pos, 3))
  strands.setAttribute('normal', new THREE.Float32BufferAttribute(curls.normals, 3))
  strands.setAttribute('uv', new THREE.Float32BufferAttribute(curls.uv, 2))
  strands.setAttribute('color', new THREE.Float32BufferAttribute(curls.rgb, 3))
  strands.setIndex(curls.indices)
  batches.get(coat).push(strands)
  for (const [surface, parts] of batches) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), surface)
    mesh.castShadow = mesh.receiveShadow = true
    dog.add(mesh)
  }
  // Local contact at the paws and haunches, even when the garden shadow
  // map is too coarse to resolve a single toe.
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')
  ctx.scale(256 / 66, 256 / 78)
  ctx.translate(33, 39)
  function contact(x, z, width, depth) {
    ctx.save()
    ctx.translate(x, z)
    ctx.scale(width, depth)
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    shade.addColorStop(0, '#211912cc')
    shade.addColorStop(0.5, '#21191280')
    shade.addColorStop(1, '#21191200')
    ctx.fillStyle = shade
    ctx.fillRect(-1,-1,2,2)
    ctx.restore()
  }
  contact(0, 10, 26, 27)
  contact(21, 22, 11, 12)
  for (const s of sides) {
    contact(13 * s, 3, 7, 18)
    contact(7 * s, s === 1 ? -16 : -14, 6.5, 9)
  }
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(66, 78), new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, opacity: 0.88
  }))
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.14
  dog.add(shadow)
  return dog
}
