// The architect model stops at the existing house walls. Trace through the
// glass to a lining, then fabric, then a dim room. Each layer moves by its
// own depth as the viewer passes. Coordinates are metres from the centre of
// the whole sash, so folds continue across the glazing bars.
export const roomVertex = `
  attribute vec4 opening;
  attribute vec2 across;
  attribute vec3 cover;
  varying vec4 aperture;
  varying vec3 dressing;
  varying vec3 widthAxis;
`
export const roomFrame = `
  aperture = opening;
  dressing = cover;
  widthAxis = normalize(mat3(modelMatrix) * vec3(across.x, 0., across.y));
`

export const roomFragment = `
  varying vec4 aperture;
  varying vec3 dressing;
  varying vec3 widthAxis;

  float band(float x, float width, float aa) {
    return 1. - smoothstep(width - aa, width + aa, abs(x));
  }

  // Hints of warm plaster, cornice, panelling and a shaded lamp in the
  // recesses. Outside daylight remains the strongest light source.
  vec3 roomBeyond(vec2 p, vec2 slope, float seed, vec3 centre) {
    vec2 wall = p - slope * 3.6;
    float windowLight = exp(-.42 * dot(wall, wall));
    vec3 room = mix(vec3(.008, .009, .011), vec3(.038, .032, .026), windowLight);
    room *= .53 + .47 * smoothstep(-.72, -.67, wall.y);
    room *= 1. - .42 * smoothstep(1.15, 1.23, wall.y);
    room += .024 * band(wall.y - 1.14, .024, .018);
    // A dark picture with a fine gilt surround, further back than the lamp.
    if (seed < .34 && centre.y < 3.) {
      vec2 art = abs(wall - vec2(seed - .5, .06)) - vec2(.46, .33);
      float frame = max(art.x, art.y);
      room = mix(vec3(.014,.02,.019), room, smoothstep(-.02, .02, frame));
      room += vec3(.055,.04,.019) * band(frame, .019, .018);
    }
    // The small, warm light seen just right of the front door.
    if (distance(centre, vec3(-32.3, 1.7, 4.42)) < .5) {
      vec2 lamp = p - slope * 1.25 - vec2(.36, -.22);
      float light = band(lamp.y, .11, .012) * band(lamp.x, .146 - lamp.y * .31, .012);
      room += vec3(.66,.35,.123) * (light + .21 * exp(-11. * dot(lamp, lamp)));
      room *= 1. - .65 * band(lamp.x, .015, .009) * step(lamp.y, -.11);
    }
    return room;
  }

  vec3 roomLight(vec3 eye, vec3 N, vec3 surface) {
    float facing = max(.135, dot(eye, N));
    vec2 slope = vec2(dot(eye, widthAxis), eye.y) / facing;
    vec2 p = aperture.xy;
    vec2 size = aperture.zw;
    vec2 halfSize = size * .5;
    // Align the asymmetrical dressings as viewed from the garden.
    float orientation = dot(widthAxis, vec3(N.z,0.,-N.x)) < 0. ? -1. : 1.;
    slope.x *= orientation;
    p.x *= orientation;
    vec3 centre = surface - widthAxis * aperture.x - vec3(0., p.y, 0.);
    float seed = .5 + .5 * sin(dot(centre, vec3(.66, 2.55, .39)));
    vec3 light = roomBeyond(p, slope, seed, centre);

    // The Roman blind sits just inside the frame, ahead of the curtains.
    vec2 blind = p - .083 * slope;
    vec2 panel = p - .18 * slope;
    float t = clamp(.5 + panel.y / size.y, 0., 1.);
    float side = panel.x < 0. ? -1. : 1.;
    float amount = side < 0. ? dressing.x : dressing.y;
    float fromEdge = halfSize.x - abs(panel.x);
    float phase = 7. * seed + 2.3 * side;
    float aa = max(.001, fwidth(panel.x) * .65);
    // The headings are gathered more tightly than the hem. Perturb the
    // fold spacing, the crease and the reflected highlights independently.
    float spread = (1. - t) * (.04 + .045 * seed);
    float u = fromEdge * (1. - spread) + .012 * sin(t * 4.3 + 9. * panel.x + phase);
    float fold = u * 55. + .61 * sin(24. * u + phase) + phase
      + .28 * sin(4. * t - 18. * u) + .29 * sin(36. * u + t * 2.2);
    float roll = sin(fold) + .22 * sin(2. * fold + .58);
    float clarity = 1. - smoothstep(.9, 3.9, fwidth(fold));
    float brightness = .66 + clarity * (.235 * roll - .12 * cos(2. * fold) + .056 * sin(3. * fold));
    float edge = amount * size.x - fromEdge;
    if (dressing.x + dressing.y > .98) {
      edge = abs(panel.x);
    } else {
      edge += .016 * sin(phase + 4. * t) - .032 * sin(3.14159 * t);
    }
    float coverage = smoothstep(-aa, aa, edge) * step(.001, amount);
    vec3 linen = mix(vec3(.52,.456,.365), vec3(.61,.585,.518), seed);
    // Thin slubs in the weave fade out as the viewer steps back.
    float thread = (1. - smoothstep(.001, .008, aa)) * .033;
    linen *= 1. + thread * (sin(604. * u) + .52 * sin(815. * panel.y));
    float seam = band(edge - .017, .006, aa);
    light = mix(light, linen * brightness * (1. - .22 * seam), coverage);

    float hem = blind.y + size.y * (dressing.z - .5);
    float softness = max(.001, fwidth(hem) * .6);
    float shade = smoothstep(-softness, softness, hem) * step(.001, dressing.z);
    float pleat = .89 - .20 * band(hem - .032, .007, softness)
      - .13 * band(hem - .072, .012, softness) + .04 * sin(hem * 29.);
    light = mix(light, linen * pleat, shade);
    light *= 1. - .35 * step(.001, dressing.z) * exp(-abs(hem) * 20.);

    // Side lining and head shadow. Oblique views reveal the return behind
    // the sash, rather than stretching the fabric all the way to the edge.
    vec2 reveal = halfSize - abs(p - .115 * slope);
    float rim = min(reveal.x, reveal.y);
    float revealLight = .53 + .47 * smoothstep(0., .155, rim);
    light *= revealLight * (.72 + .28 * smoothstep(.0, .26, halfSize.y - p.y));
    return mix(vec3(.046,.037,.027), light, smoothstep(-.018,.004,rim));
  }
`
