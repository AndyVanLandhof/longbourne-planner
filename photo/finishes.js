import * as THREE from 'three'

// Tileable swatches in metres. Colour and relief use exactly the same joints.
// The second map packs height in red and roughness in green.
const repeats = {
  brick: [2.7, 1.8], flint: [2.7, 1.8], tiles: [2.7, 1.12],
  paving: [3.6, 2.4], gravel: [2.4, 1.6], grass: [4.8, 4.8], gable: [9.45, 5.4]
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

function grain(random) {
  const ctx = surface(256, 256)
  const pixels = ctx.createImageData(256, 256)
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
  const pattern = ctx.createPattern(noise, 'repeat')
  ctx.fillStyle = pattern
  for (const [size, strength] of [[12, 0.05], [48, 0.08], [160, 0.09], [width, 0.17]]) {
    pattern.setTransform(new DOMMatrix().scale(width / size, height / size))
    ctx.globalAlpha = strength * amount
    ctx.fillRect(0, 0, width, height)
  }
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
  const width = turf ? 768 : 864, height = turf ? 768 : 576
  const c = surface(width, height), h = surface(width, height)
  const pick = colours => colours[Math.floor(random() * colours.length)]
  const fill = (colour, relief, x, y, w, d) => {
    c.fillStyle = colour
    c.fillRect(x, y, w, d)
    h.fillStyle = relief
    h.fillRect(x, y, w, d)
  }

  if (turf) {
    fill('#617d39', '#7bf600', 0, 0, width, height)
    for (let x = 0; x < width; x += width / 2) {
      fill('#6b8641', '#7bf600', x, 0, width / 4, height)
    }
    // Lay fine strokes in batches. The lower mip levels blend into a lawn.
    for (const tone of ['#355629', '#8d9f4e', '#b3b658', '#344e22']) {
      c.strokeStyle = tone
      c.globalAlpha = 0.55
      c.beginPath()
      for (let n = 0; n < 17000; ++n) {
        const x = random() * width, y = random() * height
        c.moveTo(x, y)
        c.lineTo(x + random() * 4 - 2, y + 1 + random() * 4)
      }
      c.stroke()
    }
    c.globalAlpha = 1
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
    const clay = ['#784433', '#804433', '#693f34', '#83493a', '#90523d', '#724436']
    fill('#392520', '#20eb00', 0, 0, width, height)
    for (let r = 0; r < 16; r++) {
      for (let x = -(r % 2) * 27; x < width; x += 54) {
        const y = r * 36, d = 32 + random() * 2
        fill(pick(clay), '#adc500', x, y, 53, d)
        fill('#190e0c50', '#69eb00', x, y, 53, 5)
        fill('#ffe3b52a', '#c8ca00', x, y + d - 2, 53, 2)
      }
    }
  } else if (kind === 'gravel') {
    fill('#a49882', '#45e000', 0, 0, width, height)
    for (const colour of ['#807669', '#c8b596', '#e8dcc7', '#a4947d', '#b5a995', '#d6c7b0']) {
      c.fillStyle = colour
      h.fillStyle = pick(['#afda00', '#9bc600', '#72db00'])
      for (let i = 0; i < 4300; i++) {
        const x = random() * width, y = random() * height
        const w = 2 + random() * 5, d = 2 + random() * 4
        c.beginPath()
        c.ellipse(x, y, w * 0.6, d * 0.6, random() * 3.14, 0, Math.PI * 2)
        c.fill()
        h.fillRect(x, y, w, d)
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
    const red = ['#b45837', '#a9553e', '#994c39', '#bb6542', '#974639', '#a24f38']
    fill('#bba991', '#3bf600', 0, 0, width, height)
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
          c.fillStyle = span === 36 && random() < 0.12 ? '#60585b' : pick(red)
          c.fill(path)
          h.fillStyle = pick(['#afdc00', '#b9d100', '#aed800'])
          h.fill(path)
          h.strokeStyle = '#82d900'
          h.lineWidth = 1.7
          h.stroke(path)
        }
      }
    }
  }
  weather(c, noise, turf ? 1.8 : kind === 'paving' ? 0.62 : 1)
  weather(h, noise, turf ? 1.6 : 0.72)
  return [c, h]
}

// Supply missing UVs in local metres. Use the dominant face direction so
// roof tiles follow each pitched plane and wall courses line up at corners.
function project(mesh, kind, inside) {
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

export function finishes(model) {
  const surfaces = new Map()
  const tint = (name, color, extra = {}) => {
    if (!surfaces.has(name)) surfaces.set(name, new THREE.MeshStandardMaterial({
      name, color, side: THREE.DoubleSide, roughness: 0.78, ...extra
    }))
    return surfaces.get(name)
  }
  const random = generator(73)
  const noise = grain(random)
  // The shallow fanlight and sidelights share one gable in the model.
  // Lay the patterned dressings onto that wall in metres. The openings and
  // reveals remain in their original Archicad positions.
  function gableMap(channel) {
    const c = surface(2016, 1152)
    c.scale(c.canvas.width / 9.45, -c.canvas.height / 5.4)
    c.translate(0, -5.175)
    const repeat = kind => {
      const image = surfaces.get(kind)[channel].image
      const pattern = c.createPattern(image, 'repeat')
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
      colour.fillStyle = '#e9dfcd'
      colour.resetTransform()
      colour.fillRect(0, 0, 4, 4)
      height.fillStyle = '#80eb00'
      height.resetTransform()
      height.fillRect(0, 0, 4, 4)
    }
    const bumpMap = texture(height, false)
    tint(kind, 0xffffff, {
      map: texture(colour, true), bumpMap,
      bumpScale: kind === 'grass' ? 0.004 : kind === 'flint' || kind === 'gable' ? 0.014 : 0.008,
      roughness: 1, roughnessMap: bumpMap
    })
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
    if (opening && mat.transparent) {
      node.material = tint('glass', 0x537180, {
        transparent: true, opacity: 0.43, depthWrite: false,
        roughness: 0.075, metalness: 0.56, envMapIntensity: 1.3, side: THREE.FrontSide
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
      node.material = partition ? tint('plaster', 0xe4dac7) : finish(node, gable ? 'gable' : 'flint')
    } else if (type === 'Roof' && layer === 'A_ROOFS' && !mat.transparent && bounds?.max.y > 3.5) {
      node.material = finish(node, 'tiles')
    } else if (layer === 'A_POND' && mat.transparent) {
      node.material = tint('water', 0x469497, {
        transparent: true, opacity: 0.48, depthWrite: false, side: THREE.FrontSide,
        roughness: 0.12, metalness: 0.25, envMapIntensity: 1.35
      })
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
}
