import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// Eight sub-pixel positions, centred in both directions. The first four
// already cover all quadrants so we can show a useful intermediate result.
const samples = [[1, -3], [-1, 3], [-5, -1], [5, 1], [3, 7], [-3, -7], [-7, 5], [7, -5]]

// Depth-based contact shading for small details below the resolution of
// the building's volume bake. Compute the normal on the continuous side
// of each edge. Test short distances in metres, ignoring the distant sky.
const gather = `
  uniform sampler2D colour, depths;
  uniform mat4 inverseProjection;
  uniform vec2 pixel;
  uniform float weight, rotation;
  varying vec2 vUv;

  vec3 pointAt(vec2 at) {
    vec4 p = inverseProjection * vec4(at * 2. - 1., texture2D(depths, at).r * 2. - 1., 1.);
    return p.xyz / p.w;
  }

  vec3 tangentAt(vec3 centre, vec2 stepUV) {
    vec3 a = centre - pointAt(vUv - stepUV);
    vec3 b = pointAt(vUv + stepUV) - centre;
    return abs(a.z) < abs(b.z) ? a : b;
  }

  float visibility(vec3 centre) {
    if (centre.z < -110.) return 1.;
    vec3 along = tangentAt(centre, vec2(pixel.x, 0.));
    vec3 up = tangentAt(centre, vec2(0., pixel.y));
    vec3 normal = normalize(cross(along, up));
    float radius = clamp(.65 / max(.0001, abs(up.y)), 3., 54.);
    float phase = rotation + 6.28318 * fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584))));
    vec2 dir = vec2(cos(phase), sin(phase));
    float blocked = 0.;
    for (int i = 0; i < 8; i++) {
      float r = (float(i) + .5) / 8.;
      vec2 offset = round(dir * (1.5 + r * r * radius));
      vec3 delta = pointAt(vUv + pixel * offset) - centre;
      float d = max(.001, length(delta));
      float facing = max(0., (dot(normal, delta) - .005) / d - .1);
      blocked += facing * (1. - smoothstep(.06, .85, d));
      dir = mat2(-.73737,.67549,-.67549,-.73737) * dir;
    }
    return 1. - min(.47, blocked * .19) * (1. - smoothstep(70., 110., -centre.z));
  }

  void main() {
    vec3 rgb = texture2D(colour, vUv).rgb;
    // One invalid half-float sample can contaminate all eight passes and
    // adjacent pixels during filtering. Recover it before accumulation.
    if (!all(lessThan(abs(rgb), vec3(65000.)))) {
      rgb = texture2D(colour, vUv + pixel * vec2(2., 1.)).rgb;
      if (!all(lessThan(abs(rgb), vec3(65000.)))) rgb = vec3(.3);
    }
    float ao = visibility(pointAt(vUv));
    gl_FragColor = vec4(clamp(rgb, 0., 32.) * (ao >= 0. && ao <= 1. ? ao : 1.), weight);
  }`

// Blend in linear light. The HDR buffers are allocated only when a
// perspective view settles in Ultra. Three applies the same tone mapping
// as the moving view once, on presentation to the canvas.
export function refinement(renderer, scene, sun) {
  const frame = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1)
  })
  const average = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, depthBuffer: false
  })
  const uniforms = {
    colour: { value: frame.texture }, depths: { value: frame.depthTexture },
    inverseProjection: { value: new THREE.Matrix4() }, pixel: { value: new THREE.Vector2() },
    weight: { value: 1 }, rotation: { value: 0 }
  }
  const blend = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position, 1.); }`,
    fragmentShader: gather
  })
  const show = new THREE.MeshBasicMaterial({ map: average.texture, depthTest: false, depthWrite: false })
  const quad = new FullScreenQuad(blend)
  const lens = new THREE.PerspectiveCamera()
  const base = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3()
  const size = new THREE.Vector2()

  function sample(camera, i) {
    renderer.getDrawingBufferSize(size)
    const { x: w, y: h } = size
    frame.setSize(w, h)
    average.setSize(w, h)
    // Work on a private lens. Orbit, picking, and walk controls always
    // see the original camera and its exact projection matrix.
    const [x, y] = samples[i]
    lens.copy(camera)
    lens.projectionMatrix.elements[8] += x / (8 * w)
    lens.projectionMatrix.elements[9] += y / (8 * h)
    lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert()
    uniforms.inverseProjection.value.copy(lens.projectionMatrixInverse)
    uniforms.pixel.value.set(1 / w, 1 / h)
    uniforms.weight.value = 1 / (i + 1)
    uniforms.rotation.value = i * 2.4

    // Sample the disc of the sun in opposing pairs. The penumbra widens
    // with distance from the caster, leaving contact shadows sharp.
    base.copy(sun.position)
    const axis = sun.position.clone().sub(sun.target.position)
    const ring = Math.floor(i / 2)
    const radius = axis.length() * .008 * Math.sqrt((ring + .5) / 4)
    const angle = ring * 2.4 + (i % 2) * Math.PI
    right.crossVectors(axis, sun.up).normalize()
    up.crossVectors(right, axis).normalize()
    sun.position.addScaledVector(right, radius * Math.cos(angle)).addScaledVector(up, radius * Math.sin(angle))
    // Three blends fog in the output colour space. Compensate for the
    // brighter haze when accumulating into a linear HDR buffer.
    const far = scene.fog?.far
    if (far) scene.fog.far = far * 1.4
    const auto = renderer.autoClear
    try {
      renderer.shadowMap.needsUpdate = true
      renderer.setRenderTarget(frame)
      renderer.render(scene, lens)
      renderer.setRenderTarget(average)
      // The first opaque sample replaces the previous camera's result.
      renderer.autoClear = i === 0
      quad.material = blend
      quad.render(renderer)
      renderer.autoClear = auto
      renderer.setRenderTarget(null)
      // Keep the moving view visible until we have four samples.
      if ((i + 1) % 4 === 0) {
        quad.material = show
        quad.render(renderer)
      }
    } finally {
      renderer.autoClear = auto
      renderer.setRenderTarget(null)
      if (far) scene.fog.far = far
      sun.position.copy(base)
      renderer.shadowMap.needsUpdate = true
    }
  }

  return {
    sample, count: samples.length,
    dispose() {
      frame.dispose()
      average.dispose()
      blend.dispose()
      show.dispose()
      quad.dispose()
    }
  }
}
