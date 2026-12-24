import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { pool } from './pool-garden.js'

// Reflect the live scene over the existing transparent basin. The plane is
// horizontal in world space. Its own UVs stay anchored to the coping.
export function poolReflections(garden, noise) {
  const original = garden.getObjectByName('Outdoor pool surface')
  if (!original) return () => {}
  const center = new T.Box3().setFromObject(original).getCenter(new T.Vector3())
  const plane = new T.PlaneGeometry(pool.north - pool.south, pool.east - pool.west)
  const mirror = new Reflector(plane, {
    textureWidth: 768,
    textureHeight: 512,
    multisample: 0,
    shader: {
      uniforms: { ...Reflector.ReflectorShader.uniforms, noiseMap: { value: null }, amount: { value: 0 } },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec4 reflected;
        varying vec3 world;
        void main() {
          world = (modelMatrix * vec4(position,1.)).xyz;
          reflected = textureMatrix * vec4(position,1.);
          gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
        }`,
      fragmentShader: `
        uniform sampler2D tDiffuse, noiseMap;
        uniform float amount;
        varying vec4 reflected;
        varying vec3 world;
        void main() {
          if (amount == 0.) discard;
          vec2 pos = world.xz / 256.;
          vec2 slope = vec2(texture2D(noiseMap,pos*vec2(3.,13.)).r,
                            texture2D(noiseMap,pos*vec2(6.,19.)).r)-.5;
          slope += .45*(texture2D(noiseMap,pos*vec2(13.,37.)).rr-.5);
          vec2 uv = reflected.xy/reflected.w + slope*vec2(.012,.043);
          vec3 sky = texture2D(tDiffuse,clamp(uv,.001,.999)).rgb;
          vec3 eye = normalize(cameraPosition-world);
          vec3 n = normalize(vec3(.08*slope.x,1.,.145*slope.y));
          float fresnel = .026 + .974*pow(1.-clamp(dot(n,eye),0.,1.),5.);
          vec3 water = vec3(.023,.196,.215) * (1.+.33*slope.y);
          gl_FragColor = vec4(mix(water,sky,fresnel),amount*(.48+.5*fresnel));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }
  })
  mirror.rotation.x = -Math.PI / 2
  mirror.position.copy(center)
  mirror.position.y += 0.001
  mirror.material.transparent = true
  mirror.material.depthWrite = false
  mirror.material.uniforms.noiseMap.value = noise
  mirror.renderOrder = 1
  const render = mirror.onBeforeRender
  // Skip the second scene draw from the house and distant viewpoints.
  // Reuse the same reflection for the eight subpixel samples at rest.
  const previous = new T.Matrix4()
  let fov, aspect
  mirror.onBeforeRender = (renderer, scene, camera) => {
    const d = camera.position.distanceTo(mirror.position)
    const enabled =
      camera.isPerspectiveCamera && camera.position.y > mirror.position.y && camera.position.x > 5
    const strength = enabled ? 1 - T.MathUtils.smoothstep(d, 22, 32) : 0
    mirror.material.uniforms.amount.value = strength
    if (!strength || (previous.equals(camera.matrixWorld) && camera.fov === fov && camera.aspect === aspect))
      return
    previous.copy(camera.matrixWorld)
    fov = camera.fov
    aspect = camera.aspect
    render.call(mirror, renderer, scene, camera)
  }
  garden.add(mirror)
  return () => {
    mirror.removeFromParent()
    mirror.dispose()
    plane.dispose()
  }
}
