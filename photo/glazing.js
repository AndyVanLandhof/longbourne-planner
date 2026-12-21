// Keep the reflections of the sky and distant tree line sharp on the glass.
// The same HDR panorama lights the model. The filtered environment used by
// the other surfaces loses small details in the narrow Georgian panes.
export function addReflections(model, sky) {
  if (!sky) return
  const panes = new Set()
  model.traverse(node => {
    if (node.material?.userData.glazing) panes.add(node.material)
  })
  for (const material of panes) {
    material.customProgramCacheKey = () => 'glazing'
    material.onBeforeCompile = shader => {
      shader.uniforms.panorama = { value: sky }
      shader.fragmentShader = 'uniform sampler2D panorama;\n' + shader.fragmentShader.replace(
        '#include <opaque_fragment>', `
        vec3 viewRay = normalize(vViewPosition);
        vec3 mirror = reflect(-viewRay, normal) * mat3(viewMatrix);
        vec2 uvSky = equirectUv(mirror);
        uvSky.x = fract(uvSky.x + 0.232);
        vec3 light = texture2D(panorama, uvSky).rgb;
        float grazing = pow(1.0 - clamp(dot(normal, viewRay), 0., 1.), 4.);
        // Compress the sun's highlight, keeping the shaded interior visible.
        outgoingLight += (0.28 + 0.48 * grazing) * light / (1.0 + 0.46 * light);
        #include <opaque_fragment>
      `)
    }
  }
}
