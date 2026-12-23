import { neutralCream } from './interior-finishes.js'
import * as T from 'three'

// The three 3.5 m doors face a deep covered terrace. Approximate the light
// from this opening in world space, so it stays put as the camera moves.
// The soft reflection on the limestone uses the actual viewing direction.
const daylight = `
  vec3 p = cameraPosition - vViewPosition * mat3(viewMatrix);
  vec3 n = normal * mat3(viewMatrix);
  float depth = max(0.,p.z+1.27);
  float bay = mod(p.x+15.257,3.7);
  float opening = smoothstep(.03,.65,min(bay,3.7-bay));
  float ceiling = max(0.,-n.y);
  float wash = (.25+.75*opening)*exp(-.44*depth);
  float edges = smoothstep(0.,.28, min(p.y-.02,2.38-p.y));
  float pool = length(vec2(mod(p.x+15.125,2.25)-1.125,p.z-.3));
  float downlight = exp(-pool*pool*.94);
  vec3 light = vec3(1.,.81,.60)*(.142+.21*wash+.11*downlight);
  light += vec3(.51,.58,.68)*wash*.31;
  light *= mix(.68,1.,max(abs(n.y),edges));
  light *= 1.-.32*ceiling*(1.-smoothstep(.0,.34,min(p.z+.85,1.68-p.z)));
  // Low afternoon spill under the loggia. Project its piers and steel
  // glazing bars onto both the flags and the opposite wall.
  float x = p.x-.46*depth;
  float h = p.y+.325*depth;
  float edge = mod(x+15.257,3.7);
  float pier = mod(x-2.01+15.257,3.7);
  float sun = smoothstep(.05,.22,min(edge,3.7-edge))*smoothstep(.12,.36,min(pier,3.7-pier));
  sun *= smoothstep(-15.2,-14.8,x)*(1.-smoothstep(-4.23,-3.96,x));
  sun *= 1.-smoothstep(2.35,2.66,h+1.42);
  sun *= .33+.67*smoothstep(.01,.083,abs(mod(edge-.10+.4375,.875)-.4375));
  sun *= .47+.53*smoothstep(.0,.069,abs(h-.76));
  light += sun*vec3(.99,.73,.43)*max(0.,dot(n,vec3(-.5,.55,-.9)));
  #ifdef LINK_STONE
    vec3 r = reflect(normalize(p-cameraPosition),n);
    vec3 pane = p + r*depth/max(.001,-r.z);
    float band = mod(pane.x+15.257,3.7);
    float shine = smoothstep(.1,.58,min(band,3.7-band));
    shine *= smoothstep(-.04,.32,-r.z)*(1.-smoothstep(1.2,2.6,pane.y));
    shine *= smoothstep(-15.6,-14.9,pane.x)*(1.-smoothstep(-4.4,-3.8,pane.x));
    light += vec3(.29,.26,.22)*shine;
    float contact = length((p.xz-vec2(-8.18,-.54))*vec2(.83,1.));
    light *= (.34+.66*smoothstep(.145,.47,contact))*(.57+.43*smoothstep(.0,.16,1.68-p.z));
  #endif
  #ifdef LINK_CEILING
    // The lamps sit immediately under the ceiling. Use diffuse bounce
    // here instead of evaluating point-source specular at grazing angles.
    outgoingLight = diffuseColor.rgb*(light+vec3(.12,.087,.068));
  #else
    outgoingLight += diffuseColor.rgb*light;
  #endif
  #include <opaque_fragment>
`

export function linkLighting(model) {
  const room = model.getObjectByName('Glazed link')
  if (!room) return
  for (const { material } of room.children) {
    const kind = material.userData.linkFinish
    if (!kind) continue
    const compile = material.onBeforeCompile
    const key = material.customProgramCacheKey()
    material.customProgramCacheKey = () => key + '-link-' + kind
    material.onBeforeCompile = (shader, renderer) => {
      compile.call(material, shader, renderer)
      const define = '#define LINK_' + kind.toUpperCase() + '\n'
      shader.fragmentShader = define + shader.fragmentShader.replace('#include <opaque_fragment>', daylight)
    }
  }
}

export function glazedLink({ box, cyl, add, mat, oak, stone, brass, iron, lamp, cream, painting, rand }) {
  const plaster = mat(neutralCream, { roughness: 0.94, userData: { linkFinish: 'lime' } })
  const trim = mat(0xf8ecdb, { userData: { linkFinish: 'trim' } })
  const flags = stone.clone()
  flags.userData.linkFinish = 'stone'
  flags.color.setHex(0xd6c5ae)
  flags.roughness = 0.43
  flags.bumpScale = 0.003
  box(flags, -9.48, -0.04, 0.405, 12.64, 0.12, 2.55)
  // Align cabochons with the same world grid as the limestone joints.
  for (let i = 0; i < 10; i++)
    for (const z of [0, 1.2]) box(iron, -15 + i * 1.2, 0.0206, z, 0.076, 0.001, 0.076, 0, Math.PI / 4)

  box(plaster, -11.02, 0.54, 1.79, 5.58, 1.08, 0.19)
  box(oak, -11.02, 1.12, 1.79, 5.62, 0.08, 0.24, 0.009)
  box(oak, -11.02, 1.069, 1.79, 5.62, 0.022, 0.215, 0.005)
  const ceiling = mat(0xf2e7d6, { userData: { linkFinish: 'ceiling' } })
  box(ceiling, -9.48, 2.414, 0.405, 12.64, 0.08, 2.55)
  // Line the stair beam and the inside of its reveals. Leave the rooflight open.
  box(plaster, -11.02, 2.245, 1.94, 5.63, 0.407, 0.55)
  box(plaster, -11.02, 0.95, 3.314, 5.59, 3.06, 0.038)
  box(plaster, -11.02, 2.45, 1.93, 5.59, 0.062, 0.57)
  for (const [x, w] of [
    [-14.8, 1.95],
    [-5.96, 4.56]
  ]) {
    box(plaster, x, 1.2, 1.677, w, 2.38, 0.033)
    box(trim, x, 0.09, 1.632, w, 0.14, 0.047)
    box(trim, x, 0.167, 1.63, w, 0.018, 0.052, 0.005)
  }
  box(trim, -11.02, 0.09, 1.68, 5.6, 0.14, 0.048)
  box(trim, -11.02, 0.167, 1.68, 5.6, 0.018, 0.052, 0.005)
  for (const z of [-0.827, 1.634]) {
    box(trim, -9.48, 2.346, z, 12.63, 0.055, 0.059)
    box(trim, -9.48, 2.315, z, 12.63, 0.013, 0.039, 0.003)
  }
  // Keep the outer brick, but return warm lime plaster to the steel frames.
  for (const [x, w] of [
    [-15.391, 0.768],
    [-11.557, 0.5],
    [-7.857, 0.5],
    [-4.074, 0.666]
  ]) {
    box(plaster, x, 1.04, -0.857, w, 2.08, 0.028)
    for (const side of [-1, 1]) box(plaster, x + (side * w) / 2, 1.04, -1.04, 0.021, 2.08, 0.38)
  }
  box(plaster, -9.757, 2.23, -1.04, 12.025, 0.3, 0.394)
  box(oak, -9.71, 0.023, -1.012, 10.91, 0.023, 0.31)
  for (let i = 0; i < 5; i++) {
    const x = -14 + i * 2.25
    cyl(brass, x, 2.367, 0.3, 0.058, 0.014)
    cyl(iron, x, 2.358, 0.3, 0.047, 0.006)
    cyl(lamp, x, 2.354, 0.3, 0.032, 0.004)
  }

  box(plaster, -8.24, 1.2, 2.519, 0.036, 2.4, 1.6)
  // Picture light above the flight of stairs.
  const x = -10.9
  box(oak, x, 1.41, 3.264, 1.55, 1.09, 0.055, 0.009)
  box(brass, x, 1.41, 3.229, 1.503, 1.045, 0.018)
  box(cream, x, 1.41, 3.215, 1.477, 1.019, 0.012)
  box(painting, x, 1.41, 3.202, 1.36, 0.901, 0.016)
  box(brass, x, 2.07, 3.255, 0.164, 0.092, 0.071, 0.009)
  box(brass, x, 2.07, 3.1, 0.018, 0.019, 0.31)
  box(brass, x, 2.063, 2.946, 0.563, 0.041, 0.044, 0.013)
  box(lamp, x, 2.041, 2.947, 0.509, 0.007, 0.02)
  // Follow the flight down from x=-12.77 to its landing at -9.4.
  const run = 3.37,
    fall = 2.77
  const rail = new T.CylinderGeometry(0.021, 0.021, Math.hypot(run, fall), 16)
  rail.rotateZ(Math.atan2(run, fall))
  add(rail.toNonIndexed(), brass, -12.77 + run / 2, 0.928 - fall / 2, 3.213)
  for (const t of [0.05, 0.36, 0.66, 0.95])
    box(brass, -12.77 + t * run, 0.916 - t * fall, 3.262, 0.021, 0.021, 0.106)

  // A small olive in a turned stoneware pot, with varied leaf faces.
  const pot = mat(0xba9f7e, { map: oak.map, roughness: 0.91 })
  const bark = mat(0x5f4831)
  const greens = [0x687649, 0x526533, 0x97a16d, 0x414f25].map((color) => mat(color, { side: T.DoubleSide }))
  const cx = -8.18,
    cz = -0.54
  cyl(pot, cx, 0.271, cz, 0.278, 0.502, 0.184)
  cyl(pot, cx, 0.505, cz, 0.289, 0.057)
  cyl(bark, cx, 0.536, cz, 0.251, 0.008)
  function stem(a, b, r) {
    const v = b.clone().sub(a)
    const g = new T.CylinderGeometry(r * 0.54, r, v.length(), 7)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize()))
    const mid = a.clone().lerp(b, 0.5)
    add(g.toNonIndexed(), bark, mid.x, mid.y, mid.z)
  }
  const foot = new T.Vector3(cx, 0.53, cz)
  const fork = new T.Vector3(cx + 0.045, 1.12, cz - 0.027)
  stem(foot, fork, 0.027)
  for (let i = 0; i < 23; i++) {
    const a = i * 2.4,
      r = 0.12 + 0.33 * rand()
    const tip = new T.Vector3(cx + r * Math.cos(a), 1.45 + rand() * 0.56, cz + r * Math.sin(a))
    const start = foot.clone().lerp(fork, 0.6 + 0.4 * rand())
    stem(start, tip, 0.009)
    for (let j = 0; j < 6; j++) {
      const base = start.clone().lerp(tip, 0.5 + j * 0.1)
      const end = base.clone().add(new T.Vector3(rand() * 0.26 - 0.13, 0.08 + rand() * 0.129, rand() * 0.26 - 0.13))
      stem(base, end, 0.003)
      for (let k = 0; k < 12; k++) {
        const pt = base.clone().lerp(end, k / 11)
        const leaf = new T.PlaneGeometry(0.024, 0.084, 1, 4)
        const p = leaf.attributes.position
        for (let l = 0; l < p.count; l++) {
          const t = p.getY(l) / 0.042
          p.setXYZ(l, p.getX(l) * (1 - 0.94 * t * t), 0.042 + t * 0.042, 0.012 * t * t)
        }
        leaf.computeVertexNormals()
        leaf.rotateZ(0.52 + rand() * 1.42).rotateY(a + k * 2.4)
        add(leaf.toNonIndexed(), greens[Math.floor(rand() * 4)], pt.x, pt.y, pt.z)
      }
    }
  }
}
