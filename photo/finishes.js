import { naturalOak, neutralCream, creamSwatch } from './interior-finishes.js'
import * as THREE from 'three'
import { dress, existingCover } from './aperture.js'
import { isLoggiaWall, masonrySwatch } from './masonry.js'

// Tileable swatches in metres. Colour and relief use exactly the same joints.
// The second map packs height in red and roughness in green.
const repeats = {
  brick: [2.7, 1.8], arch: [2.7, .25], flint: [2.7, 1.8], tiles: [2.7, 1.12],
  zinc: [2.4, 2.4], paving: [3.6, 2.4], gravel: [2.4, 1.6], grass: [4.8, 4.8], gable: [9.45, 5.4]
}

function surface(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d')
}

// Stable random sequence so switching in and out of the viewer never changes
// the brick colours, flint shapes or mowing stripes.
function generator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function grain(random, size) {
  const ctx = surface(size, size)
  const pixels = ctx.createImageData(size, size)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const level = random() * 255
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = level
    pixels.data[i + 3] = 255
  }
  ctx.putImageData(pixels, 0, 0)
  return ctx.canvas
}

// A handful of frequencies give the surface both mottling and fine grit.
// Blend into the actual material, including the relief and roughness channels.
function weather(ctx, noise, amount) {
  const { width, height } = ctx.canvas
  ctx.save()
  ctx.globalCompositeOperation = 'overlay'
  // Interpolate through the edge texels so the relief has no tile seams.
  const weights = [0.055, 0.07, 0.09, 0.17]
  noise.forEach((grain, i) => {
    const pattern = ctx.createPattern(grain, 'repeat')
    const repeats = i === 3 ? 2 : 1
    pattern.setTransform(new DOMMatrix().scale(width / (repeats * grain.width), height / (repeats * grain.height)))
    ctx.fillStyle = pattern
    ctx.globalAlpha = weights[i] * amount
    ctx.fillRect(0, 0, width, height)
  })
  ctx.restore()
}

function texture(ctx, colour) {
  const map = new THREE.CanvasTexture(ctx.canvas)
  if (colour) map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 4
  return map
}

function swatch(kind, random, noise) {
  const turf = kind === 'grass'
  const width = turf ? 1024 : 864, height = turf ? 1024 : 576
  const c = surface(width, height), h = surface(width, height)
  const pick = colours => colours[Math.floor(random() * colours.length)]
  const fill = (colour, relief, x, y, w, d) => {
    c.fillStyle = colour
    c.fillRect(x, y, w, d)
    h.fillStyle = relief
    h.fillRect(x, y, w, d)
  }

  if (turf) {
    // Soft swathes of cut grass. Colour covers an area much larger than
    // the individual blades and the relief, including the extended lawn.
    fill('#527137', '#7bf600', 0, 0, width, height)
    const swath = c.createLinearGradient(0, 0, width, 0)
    for (let n = 0; n <= 16; n++) {
      swath.addColorStop(n / 16, n % 2 ? '#617f3b' : '#547431')
    }
    c.fillStyle = swath
    c.fillRect(0, 0, width, height)
    // Lay fine strokes in batches. The lower mip levels blend into a lawn.
    for (const tone of ['#355629', '#8d9f4e', '#b3b658', '#344e22']) {
      c.strokeStyle = tone
      c.globalAlpha = 0.42
      c.beginPath()
      for (let n = 0; n < 17000; ++n) {
        const x = random() * width, y = random() * height
        c.moveTo(x, y)
        c.lineTo(x + random() * 4 - 2, y + 1 + random() * 4)
      }
      c.stroke()
    }
    c.globalAlpha = 1
  } else if (kind === 'arch') {
    // A single course of rubbed brick with close lime joints.
    fill('#c7b298', '#56f600', 0, 0, width, height)
    for (let i = 0; i < 36; i++) {
      const face = pick(['#9e533b', '#ad5e41', '#985139', '#ab593d', '#8e4934'])
      fill(face, '#b7da00', i * 24 + 1, 0, 21.8, height)
      fill('#ebbd943e', '#93d400', i * 24 + 1, 0, 1.2, height)
    }
  } else if (kind === 'flint') {
    const stones = ['#686a69', '#94887b', '#b7ad99', '#828686', '#bfb49e', '#95918a', '#494b4d', '#b0a998', '#c6bba4']
    fill('#cbbfa8', '#45f400', 0, 0, width, height)
    // Random widths within coursed flint, a chalky rind and a darker split face.
    for (let row = 0; row < 18; row++) {
      const count = 20 + Math.floor(random() * 5)
      const pitch = width / count
      let x = 0
      for (let i = 0; i < count; ++i) {
        const end = i === count - 1 ? width : pitch * (i + 0.73 + 0.54 * random())
        const cx = (x + end) / 2, cy = row * 32 + 14 + random() * 4
        const path = new Path2D()
        for (let n = 0; n < 11; ++n) {
          const angle = 2 * Math.PI * (n + 0.28 * random()) / 11
          const radius = 0.31 + random() * 0.21
          path.lineTo(cx + (end - x) * radius * Math.cos(angle), cy + 32 * radius * Math.sin(angle))
        }
        path.closePath()
        c.strokeStyle = '#ede3ce'
        c.lineWidth = 3
        c.stroke(path)
        const facet = c.createLinearGradient(cx - 9, cy - 10, cx + 10, cy + 10)
        const stone = pick(stones)
        facet.addColorStop(0, stone)
        facet.addColorStop(0.65, stone)
        facet.addColorStop(1, '#70695e')
        c.fillStyle = facet
        c.fill(path)
        h.lineWidth = 3
        h.strokeStyle = '#83e600'
        h.stroke(path)
        h.fillStyle = pick(['#b6b200', '#a8cc00', '#c2c900', '#91d600'])
        h.fill(path)
        x = end
      }
    }
  } else if (kind === 'tiles') {
    // Plain clay tiles lap over a darker, recessed course. The staggered
    // bond runs continuously over the UV seam on the half-tile rows.
    const clay = ['#69463c', '#694237', '#533c39', '#61423b', '#894f39', '#704940', '#58413d', '#785347']
    fill('#251c1a', '#27eb00', 0, 0, width, height)
    for (let r = 0; r < 16; r++) {
      for (let col = 0; col < 16; col++) {
        const x = col * 54 - (r % 2) * 27
        const y = r * 36, d = 31.5 + random() * 3.4
        const shade = pick(clay)
        const lap = c.createLinearGradient(0, y, 0, y + d)
        lap.addColorStop(0, '#2d201f')
        lap.addColorStop(0.32, shade)
        lap.addColorStop(0.89, shade)
        lap.addColorStop(1, '#a57857')
        for (const u of x < 0 ? [x, width + x] : [x]) {
          fill(lap, '#9ebd00', u, y, 53, d)
          fill('#190e0c50', '#61e800', u, y, 53, 4)
          fill('#ffe3b520', '#c8ca00', u, y + d - 1.5, 52, 1.5)
        }
        // Sparse lichen gathering by the worn edge.
        if (random() < 0.42) {
          const centre = x + random() * 52
          for (let i = 0; i < 18; i++) {
            c.fillStyle = pick(['#ae996266', '#4a492da0', '#97874f70'])
            const size = 0.7 + random() * 3
            c.fillRect(centre + random() * 14 - 7, y + d - random() * 10, size, size)
          }
        }
      }
    }
  } else if (kind === 'zinc') {
    // Low lead-grey roofs and raised seams on the link and loggia.
    fill('#767679', '#80b600', 0, 0, width, height)
    for (let x = 0; x < width; x += 216) {
      fill('#545458', '#60b400', x, 0, 7, height)
      fill('#afada9', '#dfa000', x + 7, 0, 4, height)
    }
  } else if (kind === 'gravel') {
    // Cream limestone with occasional buff and grey chips. Paint each
    // stone into both maps, wrapping chips that straddle a tile boundary.
    fill('#c8b897', '#45e000', 0, 0, width, height)
    const chips = ['#f6eedb', '#eadbbc', '#e2d2ae', '#f2e8d0', '#b7aa95', '#fff7e7']
    const mix = generator(912)
    for (let layer = 0; layer < 6; layer++) {
      h.fillStyle = pick(['#afda00', '#9bc600', '#72db00'])
      for (let i = 0; i < 4300; i++) {
        const x = random() * width, y = random() * height
        const w = 1.6 + random() * 3, d = 1.1 + random() * 2.4
        const angle = random() * Math.PI
        c.fillStyle = chips[Math.floor(mix() * chips.length)]
        const dx = x < 5 ? width : x > width - 5 ? -width : 0
        const dy = y < 5 ? height : y > height - 5 ? -height : 0
        for (let col = 0; col <= (dx ? 1 : 0); col++) {
          for (let row = 0; row <= (dy ? 1 : 0); row++) {
            for (const ctx of [c, h]) {
              ctx.beginPath()
              ctx.ellipse(x + col * dx, y + row * dy, w, d, angle, 0, Math.PI * 2)
              ctx.fill()
            }
          }
        }
      }
    }
  } else if (kind === 'paving') {
    const stone = ['#c9bda8', '#cec4b0', '#bfb6a4', '#cdc2af', '#c1b6a3', '#c3bbaa']
    fill('#958d7f', '#57ec00', 0, 0, width, height)
    for (let row = 0; row < 4; ++row) {
      // 600 mm courses of large, staggered stone flags.
      for (let x = -(row % 2) * 108; x < width; x += 216) {
        fill(pick(stone), '#a5d900', x + 1, row * 144 + 1, 214, 142)
        fill('#fff8e555', '#95e000', x + 1, row * 144 + 1, 214, 1)
      }
    }
  } else {
    const red = ['#ad5035', '#a34731', '#993b2b', '#b05538', '#973928', '#ad4a37', '#a13b27', '#85372c']
    const blue = ['#52444b', '#44404a', '#584b4e', '#59494b']
    fill('#b9a589', '#3bf600', 0, 0, width, height)
    // Flemish bond. The occasional blue-black header is characteristic of
    // the existing house. A broken arris catches light above recessed mortar.
    for (let row = 0; row < 24; ++row) {
      for (let x = -(row % 2) * 54; x < width; x += 108) {
        for (const [start, span] of [[x, 36], [x + 36, 72]]) {
          const path = new Path2D()
          const top = row * 24 + 1.4
          for (let i = 0; i <= 8; ++i) path.lineTo(start + 1.5 + (span - 3) * i / 8, top + random() * 1.1)
          for (let i = 8; i >= 0; --i) path.lineTo(start + 1.5 + (span - 3) * i / 8, top + 21 - random() * 1.2)
          path.closePath()
          const face = span === 36 && random() < 0.19 ? pick(blue) : pick(red)
          c.strokeStyle = '#69392472'
          c.lineWidth = 1.4
          c.stroke(path)
          c.fillStyle = face
          c.fill(path)
          // Creases and flecks in hand-moulded clay. Keep them inside
          // the arrises so the lime mortar reads separately in close-up.
          for (let i = 0; i < 7; i++) {
            const x = start + 4 + random() * (span - 16)
            const y = top + 3 + random() * 14
            c.strokeStyle = random() < 0.6 ? '#3d1f1a42' : '#fed6b13d'
            c.lineWidth = 0.5 + random()
            c.beginPath()
            c.moveTo(x, y)
            c.quadraticCurveTo(x + 6, y - 2, x + 2 + random() * 9, y - 1 + random() * 3)
            c.stroke()
          }
          h.fillStyle = pick(['#afdc00', '#b9d100', '#aed800'])
          h.fill(path)
          h.strokeStyle = '#82d900'
          h.lineWidth = 1.7
          h.stroke(path)
        }
      }
    }
  }
  weather(c, noise, turf ? 1.28 : kind === 'paving' || kind === 'zinc' ? 0.54 : 1.2)
  weather(h, noise, turf ? 1.6 : 0.72)
  return [c, h]
}

// Supply missing UVs in local metres. Use the dominant face direction so
// roof tiles follow each pitched plane and wall courses line up at corners.
export function project(mesh, kind, inside) {
  const geometry = mesh.geometry
  const { position, normal } = geometry.attributes
  const [width, height] = repeats[kind]
  const uv = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    const nx = normal.getX(i), nz = normal.getZ(i)
    const side = Math.abs(nx) > Math.abs(nz)
    if (inside && (side ? nx * inside.x : nz * inside.z) > 0.99) {
      // Inner leaf of the same wall. Its UVs sample a lime-plaster swatch.
      uv[i * 2] = 2 / inside.width
      uv[i * 2 + 1] = 1 - 2 / inside.height
    } else if (kind === 'arch') {
      // Follow the shallow crown and its two tighter shoulders. The
      // radii and springing points come from the existing Beam-014.
      const dx = Math.abs(x - .9)
      const angle = Math.atan2(dx, y + .748)
      const shoulder = Math.atan2(dx - 1.45, y - 2.16)
      const along = 3.625 * Math.min(angle, .463) + .375 * Math.max(0, shoulder - .463)
      uv[i * 2] = (Math.sign(x - .9) * along + .0375) / width
      // The crown has long triangles whose vertices all sit on the
      // outer arc. Use planar grain to avoid pinching it to a single row.
      uv[i * 2 + 1] = y + z
    } else if (kind === 'gable') {
      uv[i * 2] = (x + 3.76) / 9.45
      uv[i * 2 + 1] = (y + 0.225) / 5.4
    } else {
      const flat = Math.abs(normal.getY(i)) > 0.99
      uv[i * 2] = (side && !flat ? z : x) / width
      uv[i * 2 + 1] = (flat ? z : y) / height
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

export function finishes(model, swatches = {}) {
  model.updateMatrixWorld(true)
  const surfaces = new Map()
  const beams = naturalOak()
  const tint = (name, color, extra = {}) => {
    if (!surfaces.has(name)) surfaces.set(name, new THREE.MeshStandardMaterial({
      name, color, side: THREE.DoubleSide, roughness: 0.78, ...extra
    }))
    return surfaces.get(name)
  }
  const random = generator(73)
  const noise = [8, 32, 128, 512].map(size => grain(random, size))
  // The shallow fanlight and sidelights share one gable in the model.
  // Lay the patterned dressings onto that wall in metres. The openings and
  // reveals remain in their original Archicad positions.
  function gableMap(channel, palette = surfaces) {
    const detailed = palette !== surfaces
    const c = detailed ? surface(3024, 1728) : surface(2016, 1152)
    c.scale(c.canvas.width / 9.45, -c.canvas.height / 5.4)
    c.translate(0, -5.175)
    const repeat = kind => {
      const image = palette.get(kind)[channel].image
      // The barn uses a quieter clay blend. Keep the mortar and bond
      // registered with the house while softening the colour of the bricks.
      let source = image
      if (kind === 'brick' && channel === 'map') {
        const clay = surface(image.width, image.height)
        clay.drawImage(image, 0, 0)
        clay.fillStyle = detailed ? '#bea27f1a' : '#bea27f4a'
        clay.fillRect(0, 0, image.width, image.height)
        source = clay.canvas
      }
      const pattern = c.createPattern(source, 'repeat')
      pattern.setTransform(new DOMMatrix().scale(2.7 / image.width, 1.8 / image.height))
      return pattern
    }
    c.fillStyle = repeat('flint')
    c.fillRect(0, -0.225, 9.45, 5.4)
    c.fillStyle = repeat('brick')
    c.fillRect(0, -0.225, 9.45, 0.525)
    for (let row = 0; row < 66; row++) {
      const width = row % 2 ? 0.45 : 0.3375
      c.fillRect(0, row * 0.075, width, 0.076)
      c.fillRect(9.32 - width, row * 0.075, width, 0.076)
    }
    for (const x of [2.01, 7.31]) c.fillRect(x - 0.72, 0, 1.44, 2.1)
    c.beginPath()
    c.moveTo(2.735, 0)
    c.lineTo(2.735, 2.24)
    c.quadraticCurveTo(4.66, 3.75, 6.585, 2.24)
    c.lineTo(6.585, 0)
    c.fill()
    return c
  }

  function finish(node, kind) {
    if (!surfaces.has(kind)) {
      if (kind === 'gable') {
        for (const name of ['brick', 'flint']) if (!surfaces.has(name)) create(name)
      }
      create(kind)
    }
    const material = surfaces.get(kind)
    let inside
    if (kind === 'gable' || kind === 'flint') {
      const { min, max } = node.geometry.boundingBox
      // On the building perimeter the inner face looks towards the room.
      // Keep the open loggia piers masonry on all sides.
      if (!(min.z > -7 && max.z < -5)) {
        const alongX = max.x - min.x > max.z - min.z
        inside = {
          x: alongX ? 0 : Math.sign(0.9 - min.x),
          z: alongX ? Math.sign(-min.z) : 0,
          width: material.map.image.width, height: material.map.image.height
        }
      }
    }
    project(node, kind, inside)
    return material
  }

  function create(kind) {
    const [colour, height] = kind === 'gable'
      ? [gableMap('map'), gableMap('bumpMap')]
      : swatch(kind, random, noise)
    if (kind === 'flint' || kind === 'gable') {
      colour.fillStyle = creamSwatch
      colour.resetTransform()
      colour.fillRect(0, 0, 4, 4)
      height.fillStyle = '#80eb00'
      height.resetTransform()
      height.fillRect(0, 0, 4, 4)
    }
    const bumpMap = texture(height, false)
    const map = texture(colour, true)
    if (kind === 'grass') map.repeat.setScalar(0.25)
    tint(kind, 0xffffff, {
      map, bumpMap,
      bumpScale: kind === 'grass' ? 0.004 : kind === 'flint' || kind === 'gable' ? 0.014 : 0.008,
      roughness: 1, roughnessMap: bumpMap
    })
  }

  // Break up repeated texture tiles across long stretches of masonry.
  // Project weathering in world metres, so it wraps around corners and
  // runs across joints. Reuse the sky's seamless noise sampler.
  function weathering(noise) {
    const ultra = { value: false }
    const enabled = { value: false }
    for (const name of ['gable', 'flint', 'loggia', 'arch', 'brick', 'paving', 'tiles', 'barn tiles']) {
      const material = surfaces.get(name)
      if (!material) continue
      const compile = material.onBeforeCompile
      const key = material.customProgramCacheKey()
      material.customProgramCacheKey = () => key + '-weather'
      material.onBeforeCompile = (shader, renderer) => {
        compile.call(material, shader, renderer)
        shader.uniforms.weathered = enabled
        shader.uniforms.ultraFinish = ultra
        shader.uniforms.houseBrick = { value: name === 'brick' || name === 'loggia' }
        shader.uniforms.patina = { value: noise }
        shader.fragmentShader = 'uniform bool weathered, ultraFinish, houseBrick; uniform sampler2D patina;\n' +
          shader.fragmentShader.replace('#include <map_fragment>', `
          #include <map_fragment>
          // Interior faces use a fixed UV in the reserved plaster patch.
          // Only exterior surfaces should receive mineral stains and rain.
          bool plaster = false;
          #ifdef USE_MAP
            plaster = vMapUv.x > 0. && vMapUv.x < .003 && vMapUv.y > .996 && vMapUv.y < 1.;
          #endif
          if (weathered && !plaster) {
            vec3 p = cameraPosition - vViewPosition * mat3(viewMatrix);
            vec2 at = vec2(p.x + p.z * .63, p.y + .72 * p.z) / 256.;
            float patinaBase = texture2D(patina, at * 1.27).r;
            float stain = texture2D(patina, at * vec2(9., 3.)).r;
            float fleck = texture2D(patina, at * 45.).r;
            float mineral = .29 * (patinaBase - .5) + .23 * (stain - .5) + .17 * (fleck - .5);
            float base = (1. - smoothstep(-.13, .41, p.y)) * (1. - abs((normalize(vNormal) * mat3(viewMatrix)).y));
            if (ultraFinish) {
              vec3 albedo = diffuseColor.rgb;
              float grey = dot(albedo, vec3(.27,.61,.12));
              // Deepen the red clay in afternoon light. Leave the pale lime
              // joints, plaster returns and blue-black headers distinct.
              float clay = houseBrick ? smoothstep(.12, .53, (albedo.r - albedo.g) / max(albedo.r, .01)) : 0.;
              diffuseColor.rgb = mix(albedo, vec3(grey), .24 - .11 * clay) * (1. - .44 * clay);
              float rain = texture2D(patina, at * vec2(6.,.53)).r;
              mineral += .19 * (rain - .5) - .23 * base;
            }
            diffuseColor.rgb *= vec3(.92, .97, 1.) * (1. + mineral - .2 * base);
          }`)
      }
    }
    return (value, detailed) => {
      enabled.value = value
      ultra.value = detailed
    }
  }

  // Keep each material instance so the original occlusion shader, picking
  // IDs and the timber option's saved references survive a quality change.
  const standard = new Map(), detailed = new Map(), extraTextures = []
  function setMasonry(enabled) {
    if (enabled && !detailed.size) {
      const random = generator(1729)
      for (const kind of ['brick', 'flint', 'arch', 'gable', 'loggia']) {
        const material = surfaces.get(kind)
        if (!material) continue
        const { map, bumpMap, roughnessMap, bumpScale } = material
        standard.set(kind, { map, bumpMap, roughnessMap, bumpScale })
        if (kind === 'loggia') {
          detailed.set(kind, detailed.get('brick'))
          continue
        }
        const [colour, height] = kind === 'gable'
          ? [gableMap('map', detailed), gableMap('bumpMap', detailed)]
          : masonrySwatch(kind, random, surface, swatches[kind])
        if (kind !== 'arch') {
          // The inner leaves sample the same plaster patch at 1.5× resolution.
          for (const [ctx, tint] of [[colour, creamSwatch], [height, '#80eb00']]) {
            ctx.resetTransform()
            ctx.fillStyle = tint
            ctx.fillRect(0, 0, 6, 6)
          }
        }
        const albedo = texture(colour, true), relief = texture(height, false)
        extraTextures.push(albedo, relief)
        detailed.set(kind, {
          map: albedo, bumpMap: relief, roughnessMap: relief,
          bumpScale: kind === 'flint' || kind === 'gable' ? .022 : .012
        })
      }
    }
    for (const [kind, maps] of enabled ? detailed : standard) Object.assign(surfaces.get(kind), maps)
    return extraTextures
  }

  model.traverse(node => {
    if (['A_SETOUTPT', 'A_HIDDEN', 'A_STRU-GRID'].includes(node.userData.layer)) node.visible = false
    if (!node.isMesh) return
    let owner = node
    while (owner && !owner.userData.guid) owner = owner.parent
    const { layer, type, id } = owner?.userData || {}
    const mat = node.material
    const opening = type === 'Door' || type === 'Window'
    const existing = layer === 'A_WALL_EXG'
    const bounds = node.geometry.boundingBox
    // Match the original Archicad surface where the same slab includes
    // several distinct finishes (stone, planting, soil and deck).
    const stone = mat.name === 'Archicad A00B62FB'
    if (type === 'Beam' && id === 'Beam-014' && stone && bounds?.min.z < -10.8) {
      node.material = finish(node, 'arch')
    } else if (type === 'Roof' && layer === 'A_FLOOR' && mat.name === 'Archicad 3EAC13DF') {
      node.material = tint('lantern glass', 0x71818a, {
        roughness: .1, metalness: .4, userData: { glazing: true }
      })
    } else if (opening && mat.transparent && existing) {
      if (!bounds) node.geometry.computeBoundingBox()
      const centre = node.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(node.matrixWorld)
      const cover = existingCover(id, centre)
      if (cover) {
        // Repeated sashes share one BIM mesh but can have different blinds.
        node.geometry = dress(node.geometry.clone(), cover)
      }
      node.material = tint(cover ? 'house windows' : 'house glass', 0x434744, {
        roughness: .16, userData: { glazing: true, furnished: !!cover }
      })
    } else if (opening && mat.transparent) {
      node.material = tint('glass', 0x546568, {
        userData: { glazing: true }, transparent: true, opacity: 0.46, depthWrite: false,
        roughness: 0.075, metalness: 0.56, envMapIntensity: 1.65, side: THREE.FrontSide
      })
    } else if (opening && !mat.map) {
      const steel = !existing || ['WD-107', 'WD-108', 'DR-606'].includes(id)
      node.material = steel ? tint('steel', 0x23272a, { metalness: 0.52, roughness: 0.29 }) : tint('sash', 0xe9e3d6, { roughness: 0.47 })
    } else if (type === 'Wall' && mat.name === 'Archicad 45507521') {
      node.material = tint('bronze', 0x83603b, { metalness: 0.68, roughness: 0.36 })
    } else if (type === 'Wall' && existing && !mat.map && !mat.transparent && mat.color.r > 0.9) {
      node.material = finish(node, 'brick')
    } else if (type === 'Wall' && layer === 'A_WALL_PROP' && mat.map && bounds?.max.y > 2.2) {
      const { min, max } = bounds
      const gable = min.z < -10 && max.z < -10 && max.y > 4
      const partition = Math.min(max.x - min.x, max.z - min.z) < 0.25
      node.material = partition ? tint('plaster', neutralCream, { roughness: .94 }) : finish(node, gable ? 'gable' : 'flint')
      if (node.material.name === 'flint' && isLoggiaWall(owner.userData.guid)) {
        if (!surfaces.has('loggia')) surfaces.set('loggia', node.material.clone())
        node.material = surfaces.get('loggia')
      }
    } else if (layer === 'A_ROOFS 2' && mat.name === 'Archicad 4653F6A5') {
      // The new barn has individually modelled tiles, unlike the house.
      // Use the same weathered clay at a slightly warmer value.
      const tiles = finish(node, 'tiles')
      node.material = tint('barn tiles', new THREE.Color(1.35, 1.18, 1.06), {
        map: tiles.map, bumpMap: tiles.bumpMap, bumpScale: 0.003,
        roughnessMap: tiles.roughnessMap, roughness: 1
      })
    } else if (type === 'Roof' && layer === 'A_ROOFS' && !mat.transparent && bounds?.max.y > 3.5) {
      node.material = finish(node, 'tiles')
    } else if (layer === 'A_ROOFS 2' && mat.name === 'Archicad EC83116B') {
      node.material = tint('ridge', 0x65473a)
    } else if (layer === 'A_ROOF TREATMENT' ||
      (layer === 'A_ROOF FINISH' && ['Archicad EC83116B', 'Archicad F6895C72'].includes(mat.name))) {
      node.material = finish(node, 'zinc')
    } else if (layer === 'A_POND' && mat.transparent) {
      node.material = tint('water', 0x469497, {
        transparent: true, opacity: 0.48, depthWrite: false, side: THREE.FrontSide,
        roughness: 0.12, metalness: 0.25, envMapIntensity: 1.35
      })
    } else if (type === 'Beam' && layer === 'A_CEILINGS' && mat.name === 'Archicad F4437E72') {
      node.material = beams
    } else if (mat.name === 'Archicad F4437E72' || mat.name === 'Archicad 26D47D30') {
      // Retain the architect's grain and joinery, softening the yellow cast.
      const beam = mat.name === 'Archicad F4437E72'
      node.material = tint(beam ? 'oak' : 'boarding', beam ? 0xd8e1ef : 0xc7cfed, {
        map: mat.map, bumpMap: mat.map, bumpScale: 0.002, roughness: 0.62
      })
    } else if (layer === 'A_SERV_DRAIN-RAIN') {
      node.material = tint('iron', 0x2d2c2a, { metalness: 0.35, roughness: 0.46 })
    } else if (layer === 'A_PATHS') {
      node.material = finish(node, stone ? 'paving' : 'gravel')
    } else if (layer === 'A_FLOOR' && mat.name === 'Archicad AD199FA1') {
      node.material = finish(node, 'grass')
    } else if (layer === 'A_FLOOR' && (stone || (!mat.map && !mat.transparent && mat.color.r > 0.95))) {
      node.material = finish(node, 'paving')
    }
    node.receiveShadow = true
    node.castShadow = !node.material.transparent
  })
  return { beams, brick: surfaces.get('brick'), sash: surfaces.get('sash'), setMasonry, weathering }
}
