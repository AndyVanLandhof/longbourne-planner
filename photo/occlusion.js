import * as THREE from 'three'

// A static, world-space approximation to ambient occlusion. Keep every axis
// within WebGL 2's guaranteed 256 texels, with finer sampling at the eaves.
const size = new THREE.Vector3(256, 84, 192)
const origin = new THREE.Vector3(-52, -3, -17)
const scale = new THREE.Vector3(1 / 0.245, 1 / 0.2, 1 / 0.21)
const { x: width, y: height, z: depth } = size
const count = width * height * depth
const structure = new Set(['Wall', 'Beam', 'Roof', 'Slab', 'Stair'])

function span(a, b) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.z - b.z))
}

// Sweep rows parallel to the shortest edge, so that long, thin triangles
// (fascias, rails, etc.) cost little more than a line of the same length.
function rasterize(field, a, b, c) {
  const ab = span(a, b), bc = span(b, c), ca = span(c, a)
  if (ab < bc && ab <= ca) { const t = c; c = a; a = t }
  else if (ca < bc) { const t = b; b = a; a = t }
  const rows = Math.ceil(1.5 * Math.max(ab, bc, ca)) || 1
  const extent = 1.5 * Math.min(ab, bc, ca)
  for (let i = 0; i <= rows; i++) {
    const v = i / rows, cols = Math.ceil(extent * v) || 1
    const x = a.x + v * (b.x - a.x), y = a.y + v * (b.y - a.y), z = a.z + v * (b.z - a.z)
    for (let j = 0; j <= cols; j++) {
      const u = v * j / cols
      const ix = Math.floor(x + u * (c.x - b.x))
      const iy = Math.floor(y + u * (c.y - b.y))
      const iz = Math.floor(z + u * (c.z - b.z))
      if (ix >= 0 && ix < width && iy >= 0 && iy < height && iz >= 0 && iz < depth) {
        field[ix + width * (iy + height * iz)] = 255
      }
    }
  }
}

function bake(model, garden) {
  const density = new Uint8Array(count), scratch = new Uint8Array(count)
  const grid = new THREE.Matrix4().makeTranslation(-origin.x, -origin.y, -origin.z)
    .premultiply(new THREE.Matrix4().makeScale(scale.x, scale.y, scale.z))
  const transform = new THREE.Matrix4()
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  model.updateWorldMatrix(true, true)
  const hasElements = model.children.some(node => node.userData.guid)
  model.traverseVisible(mesh => {
    if (!mesh.isMesh || mesh.isInstancedMesh || mesh.material.transparent || mesh === garden?.userData.contextSlab) return
    let owner = mesh
    while (owner && !owner.userData.guid) owner = owner.parent
    const data = owner?.userData
    // Exclude switchable facade details as well as plants. Grilles, panes
    // and fine mullions would turn windows into solid walls at this scale.
    const interior = mesh.parent?.parent?.name === 'Option A'
    if (data?.tree || (hasElements && !interior && !structure.has(data?.type))) return
    const { index, attributes: { position } } = mesh.geometry
    const n = index ? index.count : position.count
    transform.multiplyMatrices(grid, mesh.matrixWorld)
    for (let i = 0; i < n; i += 3) {
      a.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(transform)
      b.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1).applyMatrix4(transform)
      c.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2).applyMatrix4(transform)
      rasterize(density, a, b, c)
    }
  })

  // Two separable tent filters. The second pass widens the first. Flattened
  // rows can wrap only within the three-cell border faded out in the shader.
  // Diffuse daylight entering the building from the sky. Propagate a
  // broad cone down through openings, with a small transmission floor
  // for the indirect light that bounces back from the surrounding rooms.
  const data = new Uint8Array(count * 4)
  const plane = width * height
  for (let y=height-1; y>=0; y--) {
    for (let z=0; z<depth; z++) for (let x=0; x<width; x++) {
      const i=x+y*width+z*plane
      const up=i+width
      let sky=255
      if (y<height-1 && x>1 && x<width-2 && z>1 && z<depth-2) {
        sky=.2*(scratch[up]+scratch[up-2]+scratch[up+2]+scratch[up-plane*2]+scratch[up+plane*2])
      }
      scratch[i]=density[i] ? 0 : Math.round(sky)
      data[4*i+2]=scratch[i]
    }
  }
  scratch.fill(0)
  let src = density, dst = scratch
  for (let channel = 0; channel < 2; channel++) {
    for (const stride of [1, width, width * height]) {
      const d = stride * (channel + 1)
      for (let i = d; i < count - d; i++) {
        dst[i] = (src[i - d] + 2 * src[i] + src[i + d] + 2) >> 2
      }
      const swap = src; src = dst; dst = swap
    }
    for (let i = 0; i < count; i++) data[4 * i + channel] = src[i]
  }
  const texture = new THREE.Data3DTexture(data, width, height, depth)
  texture.format = THREE.RGBAFormat
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

const shade = `
  #include <aomap_fragment>
  {
    // Offset both probes along the geometric normal, before any bump mapping.
    vec3 pos = cameraPosition - vViewPosition * mat3(viewMatrix);
    vec3 cell = (pos - aoOrigin) * aoScale;
    vec3 dir = normalize((nonPerturbedNormal * mat3(viewMatrix)) * aoScale);
    vec3 border = min(cell, aoSize - cell);
    float weight = smoothstep(7.0, 11.0, min(border.x, min(border.y, border.z)));
    float contact = texture(aoField, (cell + 1.8 * dir) / aoSize).r;
    float broad = texture(aoField, (cell + 3.6 * dir) / aoSize).g;
    float blocked = 0.82 * max(0.0, contact - 0.08) + 1.12 * max(0.0, broad - 0.045);
    float sky = texture(aoField, (cell + 1.6 * dir) / aoSize).b;
    float visibility = (1.0 - weight * min(0.76, blocked)) * mix(1., .73 + .27 * sky, weight);
    reflectedLight.indirectDiffuse *= visibility;
    reflectedLight.indirectSpecular *= visibility;
  }
`

export function addOcclusion(model, garden, alternatives = []) {
  const device = globalThis.navigator
  if (device?.deviceMemory <= 2 || device?.hardwareConcurrency <= 2) return null
  let texture
  try {
    texture = bake(model, garden)
  } catch (error) {
    // Typed-array allocation may fail on devices that omit deviceMemory.
    if (error instanceof RangeError) return null
    throw error
  }
  const materials = new Set(alternatives)
  for (const group of [model, garden]) {
    group?.traverseVisible(node => {
      const m = node.material
      if (m?.isMeshStandardMaterial && !m.transparent && !m.userData.glazing && !node.isInstancedMesh) materials.add(m)
    })
  }
  for (const material of materials) {
    material.customProgramCacheKey = () => 'longbourne-ao'
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, {
        aoField: { value: texture }, aoOrigin: { value: origin },
        aoScale: { value: scale }, aoSize: { value: size }
      })
      shader.fragmentShader = `
        uniform highp sampler3D aoField;
        uniform vec3 aoOrigin, aoScale, aoSize;
      ` + shader.fragmentShader.replace('#include <aomap_fragment>', shade)
    }
    material.needsUpdate = true
  }
  return texture
}
