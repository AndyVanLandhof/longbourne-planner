import * as THREE from 'three'

// A distant, camera-centred sky. Keep the lighting panorama's trees and
// mountains out of the garden sightlines, while retaining its reflections.
export function springSky() {
  const pixels = new Uint8Array(256 * 256)
  let seed = 31
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    pixels[i] = seed >>> 24
  }
  const noise = new THREE.DataTexture(pixels, 256, 256, THREE.RedFormat)
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping
  noise.magFilter = THREE.LinearFilter
  noise.minFilter = THREE.LinearMipMapLinearFilter
  noise.generateMipmaps = true
  noise.needsUpdate = true

  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { grain: { value: noise } },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        vec4 v = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position = v.xyww;
      }`,
    fragmentShader: `
      varying vec3 direction;
      uniform sampler2D grain;
      float clouds(vec2 p) {
        float density = 0.;
        float weight = .53;
        for (int i = 0; i < 6; i++) {
          density += weight * texture2D(grain, p / 256.).r;
          p = mat2(1.6, -1.3, 1.3, 1.6) * p;
          weight *= .5;
        }
        return density;
      }
      void main() {
        vec3 ray = normalize(direction);
        float h = max(0., ray.y);
        float sun = max(0., dot(ray, normalize(vec3(-29., 41., -36.))));
        vec3 horizon = vec3(.72, .83, .91);
        vec3 clearSky = mix(horizon, vec3(.048, .267, .635), smoothstep(0., .9, pow(h, .52)));
        vec2 p = 2.2 * ray.xz / (h + .055);
        float density = clouds(p + .9 * clouds(p * .7));
        float opacity = smoothstep(.44, .79, density) * smoothstep(0., .24, h);
        vec3 cloud = mix(vec3(.76, .82, .88), vec3(1.6, 1.53, 1.38), density);
        vec3 sky = mix(clearSky, cloud, opacity * .92);
        sky += vec3(1., .88, .64) * (.4 * pow(sun, 7.) + 2.5 * pow(sun, 230.));
        gl_FragColor = vec4(sky, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), material)
  dome.frustumCulled = false
  dome.renderOrder = 1000
  return dome
}
