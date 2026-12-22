import * as THREE from 'three'
import { roomVertex, roomFrame, roomFragment } from './curtains.js'

// Capture the same spring sky, drive, trees and skyline as the live model.
// The camera is stationary and the landscape is static. Capture once before
// adding the buildings, so windows never sample themselves or require a
// second render while orbiting.
function surroundings(renderer, scene, origin) {
  const size = matchMedia('(pointer: coarse)').matches ? 256 : 512
  const target = new THREE.WebGLCubeRenderTarget(size, {
    minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true
  })
  const probe = new THREE.CubeCamera(.1, 2600, target)
  probe.position.copy(origin)
  try {
    probe.update(renderer, scene)
    return target
  } catch (error) {
    target.dispose()
    throw error
  }
}

const reflection = `
  uniform samplerCube grounds;
  uniform vec3 probePosition;
  uniform bool landscapeVisible;
  uniform bool roomsVisible;
  uniform bool enhancedGlass, ultraGlass;

  vec3 outside(vec3 ray, vec3 surface) {
    if (!landscapeVisible) {
      return mix(vec3(.25, .26, .23), vec3(.76, .86, .96), smoothstep(-.14, .24, ray.y));
    }
    // Correct for the window's position relative to the garden probe.
    // Project low rays onto the ground or the surrounding tree line.
    // The clouds, effectively at infinity, only depend on direction.
    vec3 offset = surface - probePosition;
    float ground = (surface.y + .17) / max(.001, -ray.y);
    float distanceToTrees = max(12., 43. - dot(offset.xz, ray.xz));
    float depth = min(distanceToTrees, max(2., ground));
    vec3 local = normalize(offset + depth * ray);
    vec3 sampleRay = mix(local, ray, smoothstep(.10, .42, ray.y));
    if (enhancedGlass) {
      // The upper-storey glass reflects the distant horizon. Use the
      // projected ray lower down for the relative movement of flowers,
      // cars and the edge of the lawn.
      float farView = smoothstep(-.035, .15, ray.y);
      vec3 r = normalize(mix(local, ray, farView));
      vec3 colour = textureCube(grounds, r, -.65).rgb;
      // A faint, offset second reflection from the inner sheet.
      vec3 echo = textureCube(grounds, r + .0032 * vec3(-r.z, .55, r.x)).rgb;
      colour = mix(colour, echo, .13);
      float sky = smoothstep(.24, .82, colour.b) * smoothstep(-.07, .04, r.y);
      vec3 land = colour * vec3(1.82, 1.55, 1.18);
      vec3 clouds = colour * vec3(.59, .64, .72);
      if (ultraGlass) {
        land *= vec3(.42,.58,.68);
        clouds *= vec3(1.23,1.35,1.42);
      }
      return mix(land, clouds, sky);
    }
    vec3 reflection = textureCube(grounds, sampleRay).rgb;
    // Reflected sky is considerably brighter than shaded leaves. Restore
    // some contrast after the eight-bit capture, with a slight cool cast.
    return mix(reflection, vec3(dot(reflection, vec3(.24,.63,.13))), .14)
      * vec3(.95, 1.03, 1.14) * (1. + .72 * smoothstep(.23,.88,reflection.b));
  }
`

const glass = `
  vec3 surface = cameraPosition - vViewPosition * mat3(viewMatrix);
  vec3 eye = (isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition)) * mat3(viewMatrix);
  vec3 N = normalize(normal * mat3(viewMatrix));
  // Mild bow in the panes breaks up straight reflections at close range.
  vec2 ripple = vec2(dot(surface.xz, vec2(.85, .93)), surface.y);
  vec2 bend = .0021 * sin(13. * ripple + 1.5 * cos(5. * ripple.yx));
  if (enhancedGlass) {
    // Broader variations from one sheet to the next, almost flat at
    // normal incidence. World coordinates keep ripples fixed in the sash.
    bend += .0032 * sin(4.3 * ripple + .85 * cos(3. * ripple.yx));
  }
  vec3 mirror = reflect(-eye, normalize(N + vec3(N.z * bend.x, bend.y, -N.x * bend.x)));
  vec3 daylight = outside(mirror, surface) * vec3(.93, 1., 1.04);
  float grazing = pow(1. - clamp(dot(N, eye), 0., 1.), 5.);
  float fresnel = mix(.148, .88, grazing);
  if (enhancedGlass && landscapeVisible) {
    #if NUM_DIR_LIGHTS > 0
      float shine = clamp(dot(mirror, directionalLights[0].direction * mat3(viewMatrix)), 0., 1.);
      daylight += vec3(1., .86, .61) * (.42 * pow(shine, 32.) + 6. * pow(shine, 720.));
    #endif
    fresnel = mix(ultraGlass ? .39 : .23, .95, grazing);
  }
  #ifdef THROUGH_GLASS
    // Leave the real barn interior and sight lines through its steel doors
    // intact. Raise reflectivity at oblique angles on either approach.
    diffuseColor.a = .38 + .49 * grazing;
    outgoingLight = daylight * (fresnel + .135) / diffuseColor.a + vec3(.009,.015,.02);
    if (enhancedGlass && landscapeVisible) {
      // Keep sightlines through the steel doors when walking inside.
      // Outside, the reflection is strongest towards the glazed arch.
      float outsideView = smoothstep(-.1, .4, dot(N, surface - vec3(.9, 1.6, 0.)));
      float sheen = mix(.29, (ultraGlass ? .72 : .55) + .1 * smoothstep(.05, .28, mirror.y), outsideView);
      diffuseColor.a = mix(sheen, .94, grazing);
      outgoingLight = daylight * mix(.54, .97, grazing) + vec3(.015, .01, .004);
      // Seen from the glazed link, these panes reflect the opposite
      // stair wall and ceiling. The outdoor probe puts a false horizon here.
      if(surface.x > -15.2 && surface.x < -4.2 && surface.z > -1.45 && surface.z < -.85 && eye.z > 0.){
        float wallY = surface.y + mirror.y*(1.68-surface.z)/max(.01,mirror.z);
        vec3 reflected = mix(vec3(.23,.16,.10),vec3(.56,.45,.32),smoothstep(.1,1.4,wallY));
        outgoingLight = reflected * (1.-.42*smoothstep(2.1,2.65,wallY));
        diffuseColor.a = .055 + .41*grazing;
      }
    }
  #else
    vec3 room = vec3(.019,.017,.014);
    #ifdef FURNISHED
      if (roomsVisible) room = roomLight(eye, N, surface);
    #endif
    #ifdef PLAIN_GLASS
      if (enhancedGlass && roomsVisible) {
        // Pale terrace paving bounces warm light into the conservatory.
        float bounced = exp(-.78 * max(0., surface.y + .9 * mirror.y));
        room += vec3(.084, .059, .029) * (.25 + bounced);
      }
    #endif
    outgoingLight = mix(room, daylight, fresnel);
  #endif
  #include <opaque_fragment>
`

export function addReflections(model, scene, renderer) {
  const origin = new THREE.Vector3(-28, 3.2, -3)
  const probe = surroundings(renderer, scene, origin)
  const uniforms = {
    grounds: { value: probe.texture }, probePosition: { value: origin },
    roomsVisible: { value: true }, landscapeVisible: { value: true },
    enhancedGlass: { value: false }, ultraGlass: { value: false }
  }
  const panes = new Set()
  model.traverse(node => {
    if (node.material?.userData.glazing) panes.add(node.material)
  })
  for (const material of panes) {
    const furnished = material.userData.furnished
    const kind = furnished ? 'FURNISHED' : material.transparent ? 'THROUGH_GLASS' : 'PLAIN_GLASS'
    material.customProgramCacheKey = () => 'glazing-' + kind
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms)
      if (furnished) {
        shader.vertexShader = roomVertex + shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n' + roomFrame)
      }
      shader.fragmentShader = '#define ' + kind + '\n' + reflection + (furnished ? roomFragment : '') +
        shader.fragmentShader.replace('#include <opaque_fragment>', glass)
    }
  }
  return {
    setEnhanced(enabled, ultra) {
      uniforms.enhancedGlass.value = enabled
      uniforms.ultraGlass.value = ultra
    },
    show(landscape, rooms) {
      uniforms.landscapeVisible.value = landscape
      uniforms.roomsVisible.value = rooms
    },
    dispose() { probe.dispose() }
  }
}
