import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Stable Archicad element references for the 2025 export. Keep the shell,
// structural strip, stair, loggia furnishings and underground construction.
const replaced = new Set([
  // Changing rooms, doors and their lintels
  '05C5074B',
  '0FED98B9',
  '109E238E',
  '1D1CFECA',
  '1DD10FB0',
  '1EFEA981',
  '3DBBAA2A',
  '3F416A0F',
  '4DE3012D',
  '5AA9E517',
  '5AF11163',
  '5AF22564',
  '5C7FFF9B',
  '6E8A0C50',
  '7674D805',
  '79221E41',
  '7F13934F',
  '7FD3A880',
  '888B45A8',
  '9945B132',
  'D3639815',
  'D9688CA8',
  'E15BE412',
  'E3B91135',
  'F2EE35E3',
  // Stair guard, east slab, old external wall, window units and heads
  '505099B1',
  '0C33775C',
  '580320E3',
  'B90F2495',
  'E8D4996B',
  '0F4600F0',
  '72D984C4'
])

export function clearPoolScheme(model) {
  for (const node of model.children) {
    const { layer, guid } = node.userData
    if (replaced.has(guid?.slice(0, 8)) || layer === 'A_SANITARYWARE' || layer === 'A_POND') node.visible = false
    if (layer === 'A_INTERNAL FURNITURE') {
      const { min, max } = new T.Box3().setFromObject(node)
      if (max.x > -3.65 && min.z > -10.8 && max.y > 0) node.visible = false
    }
  }
}

// Each room is batched by finish. All dimensions are metres in the survey
// axes, with the arched west doors at z=-10.6 and the finished floor at 0.
export function optionA(course, samples = {}) {
  const group = new T.Group()
  group.name = 'Option A'
  let seed = 847
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const PI = Math.PI
  const mat = (color, params) => new T.MeshStandardMaterial({ color, roughness: 0.78, ...params })
  function texture(draw) {
    const c = document.createElement('canvas')
    c.width = c.height = 512
    draw(c.getContext('2d'))
    const t = new T.CanvasTexture(c)
    t.colorSpace = T.SRGBColorSpace
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.anisotropy = 4
    return t
  }
  function surface(kind) {
    return texture((c) => {
      c.fillStyle = '#ede5d9'
      c.fillRect(0, 0, 512, 512)
      for (let i = 0; i < 18000; i++) {
        c.fillStyle = rand() < 0.5 ? '#48280e16' : '#ffffff54'
        const x = rand() * 512,
          y = rand() * 512
        if (kind === 'wood') c.fillRect(x, y, rand() * 114, rand() * 1.6)
        else c.fillRect(x, y, rand() * 3, rand() * 3)
      }
      if (kind === 'wood' && samples.oak) {
        c.globalAlpha = 0.38
        for (let i = 0; i < 8; i++) c.drawImage(samples.oak, 0, 64 * i, 512, 64)
        c.globalAlpha = 1
      }
      if (kind === 'stone') {
        c.strokeStyle = '#988b78'
        c.lineWidth = 3
        for (let i = 0; i < 4; i++)
          for (let j = -1; j < 3; j++) c.strokeRect(256 * j + 128 * (i % 2), 128 * i, 256, 128)
      }
      if (kind === 'cloth') {
        c.fillStyle = '#68482a26'
        for (let i = 0; i < 512; i += 3) {
          c.fillRect(0, i, 512, 1)
          c.fillRect(i, 0, 1, 512)
        }
      }
    })
  }
  const grain = surface('wood'),
    weave = surface('cloth'),
    flags = surface('stone')
  const wood = (color) => mat(color, { map: grain, bumpMap: grain, bumpScale: 0.002, roughness: 0.54 })
  const fabric = (color) => mat(color, { map: weave, bumpMap: weave, bumpScale: 0.002 })
  const oak = wood(0xc39062),
    walnut = wood(0x805132),
    dark = wood(0x493329)
  const linen = fabric(0xfff4dd),
    oat = fabric(0xd7bd9e),
    wine = fabric(0x853e41),
    moss = fabric(0x788258)
  const hide = mat(0x88452b, { roughness: 0.45 }),
    green = mat(0x263e36),
    felt = fabric(0x344835)
  const plaster = mat(0xeee3ce),
    cream = mat(0xfff5df),
    iron = mat(0x222527),
    brass = mat(0xc69852, { metalness: 0.68, roughness: 0.3 })
  const stone = mat(0xe6d6bd, { map: flags, bumpMap: flags, bumpScale: 0.008 })
  const lamp = new T.MeshBasicMaterial({ color: new T.Color(3, 1.96, 0.89) })
  const glass = mat(0xb7e1ee, {
    transparent: true,
    opacity: 0.14,
    roughness: 0.08,
    depthWrite: false,
    side: T.DoubleSide
  })
  const shadow = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    map: texture((c) => {
      const g = c.createRadialGradient(256, 256, 0, 256, 256, 255)
      g.addColorStop(0, '#241604b0')
      g.addColorStop(0.55, '#24160473')
      g.addColorStop(1, '#24160400')
      c.fillStyle = g
      c.fillRect(0, 0, 512, 512)
    })
  })
  const parts = new Map()
  function add(g, m, x, y, z) {
    if (!parts.has(m)) parts.set(m, [])
    parts.get(m).push(g.translate(x, y, z))
  }
  function flush(name) {
    const room = new T.Group()
    room.userData.location = name
    room.name = name
    for (const [m, geos] of parts) {
      const mesh = new T.Mesh(mergeGeometries(geos), m)
      mesh.castShadow = !m.transparent && !m.isMeshBasicMaterial
      mesh.receiveShadow = true
      room.add(mesh)
      for (const g of geos) g.dispose()
    }
    group.add(room)
    parts.clear()
  }
  function box(m, x, y, z, w, h, d, r = 0, angle = 0, axis = 'Y') {
    const geo = r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d)
    geo['rotate' + axis](angle)
    if (m === stone) {
      const { uv, position: p } = geo.attributes
      for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + x) / 2.4, (p.getZ(i) + z) / 2.4)
    }
    add(geo.index ? geo.toNonIndexed() : geo, m, x, y, z)
  }
  const ball = (m, x, y, z, a, b = a, c = a) =>
    add(new T.SphereGeometry(1, 24, 16).scale(a, b, c).toNonIndexed(), m, x, y, z)
  const cyl = (m, x, y, z, r, h, b = r) => add(new T.CylinderGeometry(r, b, h, 20).toNonIndexed(), m, x, y, z)
  const shade = (x, z, w, d, y = 0.024) =>
    add(new T.PlaneGeometry(w, d).rotateX(-PI / 2).toNonIndexed(), shadow, x, y, z)
  function light(x, y, z, power, range, shadows = false) {
    const point = new T.SpotLight(0xffe1bd, power, range, 1.35, 0.74, 2)
    point.target.position.set(x, 0, z)
    group.add(point.target)
    // Fixed lights need one shadow projection, even in eight-pass Ultra.
    if (shadows) {
      point.castShadow = true
      point.shadow.mapSize.set(1024, 1024)
      point.shadow.camera.near = 0.09
      point.shadow.bias = -0.00026
      point.shadow.normalBias = 0.012
      point.shadow.autoUpdate = false
      point.shadow.needsUpdate = true
    }
    point.position.set(x, y, z)
    group.add(point)
  }
  function planter(x, y, z, s) {
    cyl(oat, x, y + 0.22 * s, z, 0.25 * s, 0.44 * s, 0.17 * s)
    cyl(dark, x, y + 0.45 * s, z, 0.22 * s, 0.02)
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4,
        h = s * (0.27 + 0.39 * rand())
      add(
        new T.SphereGeometry(1, 7, 5)
          .scale(0.08 * s, h, 0.027 * s)
          .rotateZ(0.22 + rand() * 0.68)
          .rotateY(a)
          .toNonIndexed(),
        i % 3 ? moss : green,
        x - 0.14 * s * Math.cos(a),
        y + 0.4 * s + h * 0.78,
        z + 0.14 * s * Math.sin(a)
      )
    }
  }
  function sconce(x, y, z) {
    cyl(brass, x, y, z, 0.063, 0.32)
    cyl(lamp, x, y, z, 0.066, 0.27)
  }
  function sofa(x, z, dir, m) {
    shade(x, z, 1.75, 3.32, 0.05)
    box(walnut, x, 0.15, z, 0.86, 0.18, 2.16, 0.05)
    box(m, x, 0.29, z, 0.98, 0.22, 2.28, 0.07)
    box(m, x - dir * 0.39, 0.59, z, 0.23, 0.69, 2.26, 0.09)
    for (const side of [-1, 1]) box(m, x, 0.48, z + side * 1.06, 1, 0.51, 0.18, 0.08)
    for (let i = -1; i <= 1; i++) {
      box(m, x + dir * 0.09, 0.46, z + i * 0.645, 0.78, 0.2, 0.645, 0.077)
      box(m, x - dir * 0.21, 0.74, z + i * 0.645, 0.25, 0.57, 0.64, 0.103, -dir * 0.14, 'Z')
      if (i)
        box(i === dir ? wine : moss, x + dir * 0.01, 0.744, z + i * 0.74, 0.22, 0.46, 0.48, 0.099, -dir * 0.37, 'Z')
    }
  }
  function cabinet(m, x, y, z, w, h) {
    box(m, x, y, z, w, h, 0.52)
    box(m, x, y, z - 0.28, w - 0.03, h - 0.04, 0.05, 0.014)
    box(brass, x, y + h * 0.32, z - 0.322, 0.135, 0.018, 0.035, 0.008)
  }
  // Cover the former pool and continue the hall floor through to the link.
  box(stone, 0.9, -0.06, -1.52, 8.18, 0.16, 17.49)
  box(stone, -9.48, -0.04, 0.405, 12.64, 0.12, 2.55)
  box(plaster, -11.02, 0.54, 1.79, 5.58, 1.08, 0.19)
  box(oak, -11.02, 1.12, 1.79, 5.62, 0.08, 0.24)
  for (let i = 0; i < 5; i++) cyl(lamp, -14 + i * 2.25, 2.36, 0.3, 0.066, 0.04)
  box(cream, 2.17, 0.48, -0.21, 0.78, 0.94, 0.78)
  cyl(dark, 2.17, 0.975, -0.21, 0.29, 0.05)
  for (let i = 0; i < 3; i++)
    add(
      new T.TorusGeometry(0.34 - i * 0.045, 0.051, 10, 40)
        .rotateY(i * 0.96)
        .rotateZ(0.4)
        .toNonIndexed(),
      brass,
      2.17,
      1.34,
      -0.21
    )
  light(-6, 2, 0.42, 5, 5)
  flush('Glazed link')
  // Library wall and seating group, leaving a passage on the link side.
  // Opening in the return to the left of the library.
  box(plaster, 1.89, 1.54, -1.27, 6.18, 3.08, 0.14)
  box(plaster, -2.2, 2.64, -1.27, 2, 0.88, 0.14)
  box(dark, 1.86, 1.35, -3.18, 6.22, 2.7, 0.15)
  box(oak, 1.86, 2.72, -3.4, 6.32, 0.1, 0.58)
  const spines = [wine, green, walnut, oat, moss, iron, hide]
  for (let i = 0; i < 8; i++) {
    const x = -0.86 + i * 0.774
    cabinet(oak, x, 0.33, -3.43, 0.77, 0.64)
    for (let k = 0; k < 5; k++) {
      const y = 0.66 + k * 0.41
      box(oak, x, y, -3.42, 0.78, 0.042, 0.42)
      if ((i + k) % 5 === 0) {
        ball(oat, x, y + 0.155, -3.45, 0.127, 0.14, 0.127)
        cyl(oat, x, y + 0.283, -3.45, 0.064, 0.085)
      } else
        for (let j = 0; j < 10; j++) {
          const h = 0.2 + rand() * 0.155
          box(spines[Math.floor(rand() * 7)], x - 0.322 + j * 0.068, y + h / 2 + 0.021, -3.45, 0.062, h, 0.242)
          if (j % 2) box(brass, x - 0.322 + j * 0.068, y + 0.084, -3.574, 0.051, 0.009, 0.006)
        }
    }
    if (i % 2) box(lamp, x, 2.62, -3.68, 0.36, 0.03, 0.05)
  }
  for (let i = 0; i <= 8; i++) box(oak, -1.247 + i * 0.774, 1.66, -3.45, 0.045, 2.05, 0.47)
  for (const z of [-5.4, -1.55, -9.91]) {
    box(oak, 0.9, 2.97, z, 8.18, 0.2, 0.2)
    box(oak, 0.9, 3.75, z, 0.17, 1.56, 0.18)
    for (const s of [-1, 1]) box(oak, 0.9 + s * 1.95, 3.79, z, 4.26, 0.16, 0.18, 0, -s * 0.38, 'Z')
  }
  box(wine, 2.09, 0.032, -5.52, 4.58, 0.022, 3.4)
  for (let i = 0; i < 5; i++)
    box(i % 2 ? walnut : oat, 2.09, 0.044 + i * 0.0005, -5.52, 4.5 - i * 0.087, 0.002, 3.32 - i * 0.087)
  const carpet = fabric(0xb07b5d)
  if (samples.rug) {
    carpet.map = new T.CanvasTexture(samples.rug)
    carpet.map.colorSpace = T.SRGBColorSpace
    carpet.map.wrapS = carpet.map.wrapT = T.MirroredRepeatWrapping
    carpet.map.repeat.set(9, 6)
    carpet.color.setHex(0xffead6)
  }
  box(carpet, 2.09, 0.048, -5.52, 4, 0.002, 2.85)
  sofa(0.49, -5.56, 1, linen)
  sofa(3.82, -5.56, -1, linen)
  shade(2.15, -5.55, 1.53, 2.01, 0.053)
  ball(walnut, 2.15, 0.41, -5.55, 0.44, 0.072, 0.79)
  cyl(walnut, 2.15, 0.21, -5.55, 0.23, 0.35, 0.32)
  planter(2.16, 0.475, -5.39, 0.4)
  planter(-1.64, 0.02, -3.55, 0.98)
  light(1.94, 2.55, -4.72, 12, 6, true)
  if (samples.art) {
    const map = new T.CanvasTexture(samples.art)
    map.colorSpace = T.SRGBColorSpace
    box(brass, -3.12, 1.58, -5.75, 0.06, 1.34, 1.71)
    box(mat(0xffffff, { map }), -3.08, 1.58, -5.75, 0.03, 1.26, 1.63)
  }
  for (let i = 0; i < 3; i++) box(spines[i], 2.14, 0.492 + 0.035 * i, -5.89, 0.25, 0.034, 0.17, 0.005, 0.13 * i)
  flush('Sitting room')
  box(walnut, 0.9, 0.78, -9.42, 1.8, 0.085, 0.77, 0.034)
  for (const x of [0.14, 1.66]) for (const z of [-9.69, -9.14]) box(walnut, x, 0.39, z, 0.056, 0.76, 0.056)
  box(hide, 0.9, 0.49, -8.55, 0.57, 0.14, 0.55, 0.06)
  box(hide, 0.9, 0.78, -8.27, 0.58, 0.64, 0.12, 0.059)
  cyl(iron, 0.9, 0.25, -8.55, 0.055, 0.45)
  cyl(iron, 0.9, 0.065, -8.55, 0.29, 0.08)
  box(iron, 0.88, 1.075, -9.59, 0.6, 0.36, 0.033, 0.015)
  cyl(iron, 0.88, 0.876, -9.59, 0.028, 0.122)
  cyl(brass, 0.24, 1.04, -9.51, 0.017, 0.43)
  cyl(linen, 0.24, 1.24, -9.51, 0.125, 0.23, 0.19)
  planter(1.54, 0.82, -9.53, 0.31)
  sofa(-2.41, -7.76, 1, oat)
  flush('Study')
  // Ground floor golf room. The simulator uses only the fairway portion
  // of the protected golf illustration as its projection.
  box(felt, -4.2, 0.036, 4.51, 7.19, 0.058, 5.4)
  box(felt, -0.64, 1.51, 4.46, 0.14, 3.02, 5.51)
  box(felt, -3.93, 1.37, 1.76, 5.39, 2.74, 0.13)
  box(felt, -7.64, 1.37, 1.76, 0.37, 2.74, 0.13)
  box(felt, -4.2, 2.36, 4.51, 7.22, 0.09, 5.4)
  for (let j = 0; j < 7; j++) {
    box(felt, -1.15 - j * 0.96, 1.31, 7.13, 0.95, 2.55, 0.12, 0.025)
    if (j < 5) box(felt, -1.15 - j * 0.96, 1.31, 1.89, 0.95, 2.55, 0.12, 0.025)
    box(dark, -1.15 - j * 0.96, 2.29, 4.5, 0.062, 0.06, 5.2)
    for (const z of [2.3, 6.6]) cyl(lamp, -1.15 - j * 0.96, 2.26, z, 0.056, 0.045)
  }
  const screen = new T.MeshBasicMaterial({ color: 0x94b581 })
  if (course) {
    const map = new T.Texture(course)
    map.colorSpace = T.SRGBColorSpace
    map.repeat.set(0.422, 0.332)
    map.offset.set(0.459, 0.357)
    map.needsUpdate = true
    screen.map = map
    screen.color.setHex(0xffffff)
  }
  box(iron, -0.77, 1.28, 4.51, 0.12, 2.46, 4.84)
  box(screen, -0.84, 1.28, 4.51, 0.025, 2.29, 4.63)
  box(moss, -3.87, 0.086, 4.53, 1.54, 0.048, 1.54, 0.02)
  ball(cream, -3.87, 0.134, 4.53, 0.023)
  box(iron, -3.72, 0.19, 5.42, 0.14, 0.22, 0.105, 0.022)
  box(cream, -4, 2.21, 4.51, 0.34, 0.16, 0.39, 0.04)
  cyl(iron, -6.26, 0.535, 6.57, 0.19, 0.95, 0.155)
  for (let i = 0; i < 9; i++) {
    const z = 6.57 + 0.13 * Math.sin(i * 2.4),
      x = -6.26 + 0.12 * Math.cos(i * 2.4),
      h = 1.18 + rand() * 0.32
    cyl(brass, x, h / 2, z, 0.01, h)
    ball(iron, x + 0.032, h, z, 0.065, 0.035, 0.032)
  }
  sofa(-7.14, 4.73, 1, hide)
  light(-4.65, 2.16, 4.62, 11, 6)
  flush('Golf simulator')
  // Full-height steel glazing and recessed basin. The water meets the
  // glazing along the north edge without an upstand or surrounding rim.
  box(plaster, 3.02, 1.51, 2.16, 0.13, 3.02, 6.78)
  box(plaster, 3.02, 1.51, 6.98, 0.13, 3.02, 0.5)
  box(plaster, 3.02, 2.62, 6.13, 0.13, 0.78, 1.25)
  box(plaster, 6.38, 2.36, 3, 6.68, 0.115, 8.46)
  box(stone, 5.31, -0.09, 3, 4.55, 0.22, 8.46)
  box(stone, 8.65, -0.09, -0.28, 2.15, 0.22, 1.86)
  box(stone, 8.65, -0.09, 6.45, 2.15, 0.22, 1.56)
  for (let i = 0; i <= 8; i++) box(iron, 9.735, 1.42, -1.22 + i * 1.055, 0.1, 2.84, 0.06)
  for (const y of [0.04, 1.34, 2.35]) box(iron, 9.735, y, 3, 0.09, 0.046, 8.45)
  box(iron, 9.735, 2.73, 3, 0.15, 0.72, 8.45)
  box(glass, 9.73, 1.18, 3, 0.018, 2.34, 8.42)
  const ripple = texture((c) => {
    c.fillStyle = '#679e99'
    c.fillRect(0, 0, 512, 512)
    if (samples.water) c.drawImage(samples.water, 0, 0, 512, 512)
    for (let i = 0; i < 7500; i++) {
      const x = rand() * 512,
        y = rand() * 512
      c.strokeStyle = i % 2 ? '#eeffff54' : '#154f593b'
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(x + 7, y + rand() * 9 - 4, x + rand() * 24, y + rand() * 5 - 2)
      c.stroke()
    }
  })
  const water = mat(0xa4f5f7, {
    map: ripple,
    bumpMap: ripple,
    bumpScale: 0.012,
    roughness: 0.13,
    metalness: 0.24,
    transparent: true,
    opacity: 0.68,
    envMapIntensity: 1.36
  })
  // Trace the reflected view across the pool to the glazing plane. The
  // reflected transom, sky and mullions move with the walking camera.
  water.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 p = cameraPosition - vViewPosition * mat3(viewMatrix);
      vec3 ray = reflect(normalize(p-cameraPosition),normal * mat3(viewMatrix));
      vec3 hit = p + ray * (9.735-p.x)/max(.001,ray.x);
      if(ray.x > .0 && hit.z > -1.22 && hit.z < 7.22 && hit.y > .0 && hit.y < 2.35) {
        float post = abs(fract((hit.z+1.22)/1.055+.5)-.5);
        float clearPane = smoothstep(.015,.052,post) * smoothstep(.012,.042,abs(hit.y-1.34));
        vec3 reflection = mix(vec3(.02,.036,.04),vec3(.78,1.04,1.24),clearPane);
        outgoingLight = mix(outgoingLight,reflection,.52);
      }
      #include <opaque_fragment>`
    )
  }
  const poolTile = mat(0xa2e6dd, { map: ripple, emissive: 0x194745 })
  box(poolTile, 8.65, -1.22, 3.16, 2.25, 0.12, 5.16)
  for (const x of [7.525, 9.775]) box(poolTile, x, -0.59, 3.16, 0.1, 1.18, 5.12)
  for (const z of [0.6, 5.72]) box(poolTile, 8.65, -0.59, z, 2.15, 1.18, 0.1)
  for (let i = 0; i < 4; i++) box(poolTile, 8.65, -0.23 * (i + 1), 5.5 - 0.32 * i, 2.15, 0.19, 0.32)
  box(water, 8.65, 0.005, 3.16, 2.15, 0.008, 5.02)
  for (let i = 0; i < 4; i++) {
    const z = 1.22 + i * 1.075
    shade(4.61, z, 3.19, 1.24)
    for (const x of [3.85, 5.31]) box(oak, x, 0.18, z, 0.1, 0.34, 0.59)
    box(oak, 4.62, 0.35, z, 2.04, 0.11, 0.74, 0.025)
    box(linen, 4.98, 0.49, z, 1.34, 0.18, 0.734, 0.063)
    box(linen, 3.965, 0.675, z, 0.827, 0.18, 0.734, 0.065, -0.54, 'Z')
    box(moss, 3.93, 0.83, z, 0.31, 0.135, 0.55, 0.064, -0.54, 'Z')
    box(i % 2 ? oat : moss, 5.29, 0.591, z, 0.4, 0.028, 0.76, 0.012)
    box(brass, 3.11, 1.53, z, 0.036, 0.84, 0.6)
    box(linen, 3.135, 1.53, z, 0.02, 0.79, 0.55)
    for (let j = 0; j < 7; j++) ball(green, 3.151, 1.32 + j * 0.062, z + 0.046 * (-1) ** j, 0.01, 0.063, 0.055)
  }
  for (const x of [4.2, 6.55, 8.85]) for (const z of [-0.4, 1.7, 3.8, 5.92]) cyl(lamp, x, 2.29, z, 0.057, 0.036)
  planter(9.07, 0.02, -0.55, 1.04)
  planter(9.1, 0.02, 6.59, 0.99)
  light(6.74, 2, 3.27, 7, 5.3, true)
  flush('Spa pool')
  for (let i = 0; i < 6; i++) cabinet(green, 4.86 + i * 0.54, 0.46, 6.902, 0.54, 0.88)
  box(cream, 6.21, 0.933, 6.89, 3.32, 0.065, 0.65)
  box(iron, 6.87, 0.97, 6.84, 0.49, 0.015, 0.31)
  cyl(brass, 6.87, 1.134, 7, 0.019, 0.33)
  box(brass, 6.87, 1.29, 6.93, 0.038, 0.034, 0.17)
  box(iron, 5.27, 1.14, 6.86, 0.4, 0.36, 0.33, 0.03)
  box(brass, 5.27, 1.228, 6.689, 0.28, 0.046, 0.059)
  for (const y of [1.48, 1.887]) {
    box(oak, 6.2, y, 7.02, 3.24, 0.055, 0.34)
    box(lamp, 6.2, y - 0.034, 6.94, 3.12, 0.014, 0.018)
    for (let i = 0; i < 7; i++) cyl(i % 3 ? cream : green, 5.55 + i * 0.184, y + 0.111, 7, 0.059, 0.17)
    planter(7.49, y + 0.03, 7, 0.33)
  }
  box(iron, 4.2, 1.08, 6.88, 0.64, 2.11, 0.64)
  for (let i = 0; i < 10; i++) {
    box(oak, 4.2, 0.19 + i * 0.188, 6.53, 0.56, 0.023, 0.14)
    for (let j = 0; j < 4; j++) ball(green, 4 + j * 0.13, 0.25 + i * 0.188, 6.511, 0.054)
  }
  for (const x of [5.27, 7.24]) {
    cyl(iron, x, 2.13, 6.27, 0.009, 0.49)
    cyl(brass, x, 1.875, 6.27, 0.061, 0.19, 0.17)
    ball(lamp, x, 1.78, 6.27, 0.063)
  }
  flush('Kitchenette')
  // Privacy screen behind the WC, clear of the full-height garden pane.
  box(oak, 6.38, 1.16, -1.09, 1.49, 2.32, 0.09)
  for (let i = 0; i < 29; i++) box(walnut, 5.69 + i * 0.05, 1.16, -1.036, 0.014, 2.31, 0.012)
  box(plaster, 4.075, 1.21, 0.404, 2.0, 2.42, 0.12)
  box(plaster, 7.11, 1.21, -0.4, 0.13, 2.42, 1.67)
  box(plaster, 6.57, 1.21, 0.4, 1.09, 2.42, 0.12)
  box(plaster, 5.55, 2.3, 0.4, 1.02, 0.2, 0.12)
  // Sliding panel left open for the walkthrough.
  box(oak, 6.58, 1.12, 0.49, 1.06, 2.2, 0.052)
  box(brass, 6.14, 1.1, 0.544, 0.032, 0.28, 0.05)
  for (let i = 0; i < 14; i++)
    for (let j = 0; j < 8; j++)
      box(i % 3 ? moss : felt, 3.14 + i * 0.078, 0.16 + j * 0.29, -1.165, 0.075, 0.286, 0.042)
  box(glass, 4.245, 1.05, -0.745, 0.018, 2.1, 0.9)
  cyl(brass, 3.64, 1.085, -1.076, 0.023, 2.12)
  box(brass, 3.64, 2.13, -0.9, 0.04, 0.042, 0.4)
  cyl(brass, 3.64, 2.08, -0.71, 0.156, 0.039)
  for (let i = 0; i < 34; i++) box(i % 3 ? oak : walnut, 4.45 + i * 0.04, 0.633, -0.931, 0.038, 0.495, 0.46)
  box(cream, 5.105, 0.899, -0.93, 1.4, 0.071, 0.54, 0.02)
  ball(oat, 5.11, 0.932, -0.904, 0.284, 0.012, 0.162)
  box(brass, 5.11, 1.126, -1.017, 0.035, 0.035, 0.182, 0.012)
  cyl(brass, 5.11, 1.101, -0.938, 0.02, 0.068)
  cyl(brass, 5.11, 1.025, -1.103, 0.02, 0.19)
  ball(brass, 5.11, 1.572, -1.149, 0.401, 0.524, 0.041)
  const mirror = mat(0xcac2af, { metalness: 0.46, roughness: 0.32 })
  add(new T.CircleGeometry(1, 52).scale(0.386, 0.506, 1).toNonIndexed(), mirror, 5.11, 1.572, -1.102)
  for (const x of [4.49, 5.64]) sconce(x, 1.59, -1.077)
  ball(cream, 6.29, 0.295, -0.86, 0.243, 0.202, 0.336)
  ball(oat, 6.29, 0.487, -0.86, 0.182, 0.011, 0.26)
  box(brass, 6.29, 1.042, -1.014, 0.226, 0.121, 0.032)
  light(5.1, 1.91, -0.48, 2.8, 2.45)
  flush('Shower and WC')
  return group
}
