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
    uniforms: { panorama: { value: null }, ultra: { value: false }, grain: { value: noise }, enhanced: { value: false } },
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
      uniform bool enhanced, ultra; uniform sampler2D panorama;
      // Project onto a high cloud deck. Two broad samples shear the smaller
      // cloudlets into banks. The displaced taps face the afternoon sun, so
      // exposed edges light up and dense clusters have cooler undersides.
      vec3 spring(vec3 ray, float h) {
        vec3 blue = mix(vec3(.046, .257, .772), vec3(.81, .932, 1.094), exp(-5.7 * h));
        blue.b -= .18 * smoothstep(.3, .95, h);
        vec2 p = 5. * ray.xz / (h + .28) + vec2(-.14, .69);
        vec2 warp = vec2(texture2D(grain, p / 256.).r, texture2D(grain, p.yx / 256.).r);
        vec2 light = vec2(-.42, -.55);
        p = mat2(1.87, -1.58, 1.58, 1.87) * p + .95 * warp;
        float density = .33 * warp.x;
        float shade = 0.;
        float weight = .30;
        for (int i = 0; i < 5; ++i) {
          float centre = texture2D(grain, p / 256.).r;
          density += weight * centre;
          if (i < 3) shade += weight * (centre - texture2D(grain, (p + light) / 256.).r);
          p = mat2(1.63, -1.24, 1.24, 1.63) * p;
          light = mat2(.8, -.6, .6, .8) * light;
          weight *= .56;
        }
        float coverage = smoothstep(.52, .67, density) * smoothstep(.03, .135, h);
        vec3 cloud = mix(vec3(.54, .64, .87), vec3(1.45, 1.46, 1.55), clamp(.40 + 3.5 * shade, 0., 1.));
        return mix(blue, cloud, coverage);
      }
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
        float sun = max(0., dot(ray, normalize(enhanced ? vec3(-29., 36., -41.) : vec3(-29., 41., -36.))));
        vec3 sky;
        if (ultra) {
          // Only use the clear upper cap of the lighting panorama. Its
          // alpine horizon must never replace the site's own terrain.
          vec2 uv = vec2(fract(.5 + atan(ray.z, ray.x) / 6.283185 + .18),
            .78 + .22 * asin(min(1., h)) / 1.570796);
          vec3 daylight = texture2D(panorama, uv).rgb;
          sun = max(0., dot(ray, normalize(vec3(-44., 33., -36.))));
          vec2 p = ray.xz * 3.8 / (h + .25);
          float veil = clouds(p + 1.4 * clouds(.65 * p));
          vec3 blue = mix(vec3(.048,.225,.57), daylight * vec3(.47,.80,1.18), .32);
          sky = mix(blue, vec3(1.3,1.38,1.54), smoothstep(.47,.78,veil));
          sky = mix(vec3(.89,1.,1.21), sky, 1. - exp(-10. * h));
        } else if (enhanced) {
          sky = spring(ray, h);
        } else {
          vec3 horizon = vec3(.72, .83, .91);
          vec3 clearSky = mix(horizon, vec3(.048, .267, .635), smoothstep(0., .9, pow(h, .52)));
          vec2 p = 2.2 * ray.xz / (h + .055);
          float density = clouds(p + .9 * clouds(p * .7));
          float opacity = smoothstep(.44, .79, density) * smoothstep(0., .24, h);
          vec3 cloud = mix(vec3(.76, .82, .88), vec3(1.6, 1.53, 1.38), density);
          sky = mix(clearSky, cloud, opacity * .92);
        }
        sky += vec3(1., .88, .64) * (.4 * pow(sun, 7.) + 2.5 * pow(sun, 230.));
        gl_FragColor = vec4(sky, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), material)
  dome.frustumCulled = false
  dome.renderOrder = 1000
  dome.userData.setEnhanced = enabled => { material.uniforms.enhanced.value = enabled }
  dome.userData.setUltra = sky => {
    material.uniforms.panorama.value = sky
    material.uniforms.ultra.value = !!sky
  }
  return dome
}
