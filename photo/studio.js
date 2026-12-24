import * as T from 'three'
import { poolReflections } from './pool-reflections.js'
import { libraryRug } from './textiles.js'

// The six slabs contain square-root encoded diffuse light, one for each
// face of an ambient cube. Keep a half-texel guard inside each slab.
export function libraryTexture(bytes) {
  const width = 48,
    height = 24,
    depth = 42 * 6
  const count = width * height * depth
  if (bytes.length !== count * 3) throw new Error('Unexpected library lighting dimensions')
  const rgba = new Uint8Array(4 * count)
  for (let i = 0; i < count; ++i) {
    rgba[4 * i] = bytes[3 * i]
    rgba[4 * i + 1] = bytes[3 * i + 1]
    rgba[4 * i + 2] = bytes[3 * i + 2]
    rgba[4 * i + 3] = 255
  }
  const map = new T.Data3DTexture(rgba, width, height, depth)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

export async function readLibrary(url, signal) {
  const response = await fetch(new URL(url, import.meta.url), { signal })
  if (!response.ok) throw new Error('Library lighting unavailable')
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  return libraryTexture(new Uint8Array(await new Response(stream).arrayBuffer()))
}

const probes = `
uniform highp sampler3D roomLight;
vec3 bounce(vec3 p, float axis, float direction) {
  p.z = (p.z + axis + (direction < 0. ? 3. : 0.)) / 6.;
  vec3 irradiance = texture(roomLight, p).rgb;
  return 4. * irradiance * irradiance;
}
`

const relight = `
{
  vec3 extent = vec3(8.2, 4., 7.2);
  vec3 p = cameraPosition - vViewPosition * mat3(viewMatrix);
  vec3 local = p - vec3(-3.2, 0., -10.3);
  vec3 edge = min(local, extent - local);
  float w = smoothstep(-.05, .005, min(edge.x,min(edge.y,edge.z)));
  w *= smoothstep(3.15, 3.44, -p.z);
  if (w > 0.) {
    vec3 n = normalize(nonPerturbedNormal * mat3(viewMatrix));
    vec3 uvw = (local + .145 * n) / extent;
    // Keep the receiver below the sloping lining, even next to a rafter.
    float lining = 3.61 - .92 * max(0., abs(p.x-.9) - 2.37);
    uvw.y = min(uvw.y, lining / 4.);
    uvw.z = clamp(uvw.z, .5/42., 1.-.5/42.);
    vec3 irradiance = n.x*n.x * bounce(uvw,0.,n.x)
                    + n.y*n.y * bounce(uvw,1.,n.y)
                    + n.z*n.z * bounce(uvw,2.,n.z);
    // Retain short contact shadows, sun through the glazing and live
    // view-dependent highlights on leather, brass and the polished table.
    vec3 fill = vec3(.039,.032,.026) + 1.53 * irradiance;
    // Local form shadows at the joints between the loose seats and backs.
    vec2 seat = abs(vec2(abs(p.x-2.155)-1.665, p.z+5.56));
    if (seat.x < .515 && seat.y < 1.15 && p.y < 1.14) {
      float seam = abs(mod(p.z + 5.56 + .3225, .645) - .3225);
      float hollow = smoothstep(.24,.329,seam) * (1.-smoothstep(.88,.97,seat.y));
      float dip = 1.-smoothstep(.005,.05,abs(p.y-.362));
      fill *= (1.-.33*hollow) * (1.-.42*dip) * (.56+.44*smoothstep(.19,.81,p.y));
    }
    vec3 lit = diffuseColor.rgb * fill * (1. - metalnessFactor)
             + .44 * reflectedLight.directDiffuse + reflectedLight.directSpecular
             + .7 * reflectedLight.indirectSpecular + totalEmissiveRadiance;
    outgoingLight = mix(outgoingLight, lit, .74*w);
  }
}
#include <opaque_fragment>`

const meadow = `
#include <map_fragment>
{
  vec2 p = (cameraPosition - vViewPosition * mat3(viewMatrix)).xz / 256.;
  float swale = texture2D(turfNoise, p*.26).r - .5;
  float tufts = texture2D(turfNoise, p*3.4).r - .5;
  float blades = texture2D(turfNoise, p*53.).r - .5;
  vec3 lawn = mix(diffuseColor.rgb, vec3(.099,.185,.041), .44);
  lawn *= 1. + .37*swale + .23*tufts + .61*blades;
  diffuseColor.rgb = lawn * vec3(1.+.33*tufts, .95, 1.32-.65*swale);
}`

// Install only on the materials that need it. Revert the original shader
// hooks (including AO and masonry) exactly when leaving the comparison.
export function studio(model, garden, noise, texture) {
  const restore = []
  canopies(garden, restore)
  restore.push(poolReflections(garden, noise))
  const joinery = model.getObjectByName('Studio joinery')
  joinery.visible = true
  restore.push(() => {
    joinery.visible = false
  })
  function patch(m, declarations, uniform, value, chunk, body) {
    const compile = m.onBeforeCompile,
      key = m.customProgramCacheKey
    const prefix = key.call(m)
    m.customProgramCacheKey = () => prefix + '-' + uniform
    m.onBeforeCompile = (shader, renderer) => {
      compile.call(m, shader, renderer)
      shader.uniforms[uniform] = { value }
      shader.fragmentShader = declarations + '\n' + shader.fragmentShader.replace(chunk, body)
    }
    m.needsUpdate = true
    restore.push(() => {
      // Three keeps one uniform table per material even across programs.
      // Drop the cached programs before changing the sampler layout.
      m.dispose()
      m.onBeforeCompile = compile
      m.customProgramCacheKey = key
      m.needsUpdate = true
    })
  }
  const room = new T.Box3(new T.Vector3(-3.25, -0.03, -10.36), new T.Vector3(5.05, 4, -3.16))
  const box = new T.Box3()
  const surfaces = new Set(),
    lawns = new Set(),
    tiles = new Set()
  for (const group of [model, garden])
    group.traverse((node) => {
      const m = node.material
      if (!m?.isMeshStandardMaterial || m.transparent || m.userData.glazing || node.isInstancedMesh) return
      if (m.name === 'tiles') tiles.add(m)
      else if (m.name === 'grass') lawns.add(m)
      else if (group === model && box.setFromObject(node).intersectsBox(room)) surfaces.add(m)
    })
  for (const m of surfaces) patch(m, probes, 'roomLight', texture, '#include <opaque_fragment>', relight)
  for (const m of lawns)
    patch(m, 'uniform sampler2D turfNoise;', 'turfNoise', noise, '#include <map_fragment>', meadow)
  for (const m of tiles) {
    // Move some of the colour variation from individual tiles to larger
    // patches of weathered clay. Retain all the relief along their edges.
    patch(
      m,
      'uniform sampler2D clayNoise;',
      'clayNoise',
      noise,
      '#include <map_fragment>',
      `
      #include <map_fragment>
      vec3 roof = cameraPosition - vViewPosition * mat3(viewMatrix);
      vec2 uv = vec2(roof.x + .37*roof.z,roof.y + .62*roof.z) / 256.;
      float weather = texture2D(clayNoise,uv*.6).r - .5;
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.096,.037,.026),.36)*(1.+.37*weather);
    `
    )
  }
  const sitting = model.getObjectByName('Sitting room')
  for (const mesh of sitting.children) {
    const { material } = mesh
    if (material.name === 'Library seat pads') {
      mesh.visible = false
      restore.push(() => {
        mesh.visible = true
      })
    }
    if (material.name === 'Library rug') {
      const original = material.map
      const rug = libraryRug(original.image)
      material.map = rug
      restore.push(() => {
        material.map = original
        rug.dispose()
      })
    }
    const finish = material.userData.studioFinish
    if (finish) {
      const previous = material.color.clone()
      material.color.setHex(finish)
      restore.push(() => material.color.copy(previous))
    }
    if (material.blending === T.AdditiveBlending) {
      const old = material.opacity
      material.opacity = 0.16
      restore.push(() => {
        material.opacity = old
      })
    }
  }
  return () => restore.reverse().forEach((undo) => undo())
}

// A bowed cluster catches light across several depths. A higher alpha
// threshold at the outer tips lets small holes survive texture filtering.
function canopies(garden, restore) {
  const cluster = new T.PlaneGeometry(1, 1, 3, 3)
  const p = cluster.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i)
    p.setZ(i, 0.12 - 0.62 * x * x - 0.48 * y * y + 0.04 * Math.sin(14 * x + 19 * y))
  }
  garden.traverse((node) => {
    if (!node.isInstancedMesh || !['Oak', 'Elm', 'Beech'].includes(node.name)) return
    const { geometry, material } = node
    const compile = material.onBeforeCompile,
      key = material.customProgramCacheKey
    const prefix = key.call(material)
    node.geometry = cluster
    material.customProgramCacheKey = () => prefix + '-studio-canopy'
    material.onBeforeCompile = (shader, renderer) => {
      compile.call(material, shader, renderer)
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <alphatest_fragment>',
          `
        float edge = smoothstep(.19, .5, length(vMapUv-.5));
        if (diffuseColor.a < .42 + edge*.35) discard;
        diffuseColor.rgb *= vec3(.95,1.03,1.45);
      `
        )
        .replace(
          '#include <opaque_fragment>',
          `
        // Diffuse transmission through the leaves lifts the shadow side.
        outgoingLight += diffuseColor.rgb * vec3(.17,.23,.31);
        outgoingLight = mix(outgoingLight, vec3(dot(outgoingLight,vec3(.23,.66,.11))), .13);
        #include <opaque_fragment>
      `
        )
    }
    material.needsUpdate = true
    restore.push(() => {
      node.geometry = geometry
      material.onBeforeCompile = compile
      material.customProgramCacheKey = key
      material.needsUpdate = true
    })
  })
  restore.push(() => cluster.dispose())
}
