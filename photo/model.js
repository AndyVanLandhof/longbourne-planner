import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

// Camera coordinates are in the converted scene's metre units, with +Y up and
// +X north. Perspective presets use horizontal FOV, orthographic ones use span.
const views = {
  aerial: { eye: [-53, 60, -109.5], target: [-19, 2.7, -1.5], fov: 31 },
  garden: { eye: [12.65, 5.76, -31.25], target: [-2.3, 2, -3.5], fov: 83 },
  barn:   { eye: [-10, 3, -31], target: [-5.1, 2.5, -7.5], fov: 64 },
  west:   { eye: [-18, 8, -87], target: [-18, 4, 0], span: [65, 15] },
  top:    { eye: [-17.01, 110, 0], target: [-17, 0, 0], span: [40, 66] }
}

function elementFor(node) {
  while (node && !node.userData.guid) node = node.parent
  return node
}

function afternoon(scene, renderer) {
  const ambient = new THREE.HemisphereLight(0xe6f1ff, 0xffe6c9, 1.03)
  const sun = new THREE.DirectionalLight(0xfff0da, 2.73)
  sun.position.set(14, 44, -33)
  sun.target.position.set(-15, 0, 0)
  // A fixed sun allows reuse of the shadow map throughout camera movement.
  const resolution = Math.min(renderer.capabilities.maxTextureSize, matchMedia('(pointer: coarse)').matches ? 2048 : 4096)
  sun.castShadow = true
  sun.shadow.mapSize.set(resolution, resolution)
  sun.shadow.bias = -0.00024
  sun.shadow.normalBias = 80 / resolution
  Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 39, bottom: -39, near: 1, far: 130 })
  sun.shadow.camera.updateProjectionMatrix()
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const fill = new THREE.DirectionalLight(0xe1edff, 0.42)
  fill.position.set(-4, 6, 8)
  scene.add(ambient, sun.target, sun, fill)
  return sun
}

// The model contains white placeholder faces on the existing building.
// Generate a small repeating swatch for each replacement surface.
function surfaceMap(kind) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 512
  const c = canvas.getContext('2d')
  let seed = 73
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const flint = kind === 'flint', tiled = kind === 'tiles'
  const base = flint ? '#d0c3a8' : tiled ? '#492e29' : '#bba58c'
  c.fillStyle = base
  c.fillRect(0, 0, 768, 512)
  const rows = tiled ? 16 : 24, h = 512 / rows
  const reds = ['#aa5536','#a55740','#994c39','#bb6442','#874539','#9f523e']
  const stones = ['#827e74','#bbb19d','#9d968a','#c2b9aa','#655f56','#918d88']
  const tiles = ['#683e32','#753d2d','#603832','#7d4333','#965441','#714438']
  for (let r = 0; r < rows; ++r) {
    const y = r * h
    const w = flint ? 24 : tiled ? 48 : 96
    for (let x = -(r % 2) * w / 2; x < 768; x += w) {
      if (flint) {
        c.beginPath()
        for (let i = 0; i < 9; i++) {
          const angle = i * Math.PI * 2 / 9, radius = 0.27 + random() * 0.22
          c.lineTo(x + w * (0.5 + radius * Math.cos(angle)), y + h * (0.5 + radius * Math.sin(angle)))
        }
        c.closePath()
        c.fillStyle = stones[Math.floor(random() * stones.length)]
        c.fill()
        c.strokeStyle = '#e0d8c6'
        c.lineWidth = 1.6
        c.stroke()
      } else if (tiled) {
        c.fillStyle = tiles[Math.floor(random() * tiles.length)]
        c.fillRect(x, y, w - 1, h - 3)
        c.fillStyle = '#ffffff22'
        c.fillRect(x, y + h - 5, w - 1, 2)
      } else {
        c.fillStyle = random() < 0.12 ? '#635657' : reds[Math.floor(random() * reds.length)]
        c.fillRect(x + 1, y + 1, 29, h - 2.6)
        c.fillStyle = reds[Math.floor(random() * reds.length)]
        c.fillRect(x + 33, y + 1, 61, h - 2.6)
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 4
  return texture
}

// Supply missing UVs in local metres. Use the dominant face direction so
// roof tiles follow each pitched plane and wall courses line up at corners.
function project(mesh, kind) {
  const geometry = mesh.geometry
  const { position, normal } = geometry.attributes
  const uv = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    const nx = normal.getX(i), nz = normal.getZ(i)
    const side = Math.abs(nx) > Math.abs(nz)
    if (kind === 'gable') {
      uv[i * 2] = (x + 3.76) / 9.45
      uv[i * 2 + 1] = (y + 0.225) / 5.4
    } else {
      const flat = Math.abs(normal.getY(i)) > 0.99
      uv[i * 2] = (side && !flat ? z : x) / 2.7
      uv[i * 2 + 1] = flat ? z / 1.8 : y / (kind === 'tiles' ? 1.12 : 1.8)
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

function finishes(model) {
  const surfaces = new Map()
  const tint = (name, color, extra = {}) => {
    if (!surfaces.has(name)) surfaces.set(name, new THREE.MeshStandardMaterial({
      color, side: THREE.DoubleSide, roughness: 0.78, ...extra
    }))
    return surfaces.get(name)
  }
  // The west gable has a shallow fanlight with two narrower sidelights.
  // Compose the dressings in metres across that one wall. This leaves all
  // Archicad openings, reveals, levels and element IDs intact.
  const gableMap = () => {
    const canvas = document.createElement('canvas')
    canvas.width = 2016
    canvas.height = 1152
    const c = canvas.getContext('2d')
    c.scale(canvas.width / 9.45, -canvas.height / 5.4)
    c.translate(0, -5.175)
    const swatch = kind => {
      const pattern = c.createPattern(surfaces.get(kind).map.image, 'repeat')
      pattern.setTransform(new DOMMatrix().scale(2.7 / 768, 1.8 / 512))
      return pattern
    }
    c.fillStyle = swatch('flint')
    c.fillRect(0, -0.225, 9.45, 5.4)
    c.fillStyle = swatch('brick')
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
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    return texture
  }
  for (const kind of ['brick', 'flint', 'tiles', 'gable']) {
    const map = kind === 'gable' ? gableMap() : surfaceMap(kind)
    tint(kind, 0xffffff, { map, bumpMap: map, bumpScale: 0.006 })
  }
  const masonry = (mesh, kind) => {
    project(mesh, kind)
    return surfaces.get(kind)
  }
  model.traverse(node => {
    const { layer, type, id } = elementFor(node)?.userData || {}
    if (['A_SETOUTPT', 'A_HIDDEN', 'A_STRU-GRID'].includes(node.userData.layer)) node.visible = false
    if (!node.isMesh) return
    const mat = node.material
    const opening = type === 'Door' || type === 'Window'
    const existing = layer === 'A_WALL_EXG'
    if (opening && mat.transparent) {
      node.material = tint('glass', 0x536e78, {
        transparent: true, opacity: 0.53, depthWrite: false, roughness: 0.11, metalness: 0.2,
        side: THREE.FrontSide
      })
    } else if (opening && !mat.map) {
      const steel = !existing || ['WD-107', 'WD-108', 'DR-606'].includes(id)
      node.material = steel ? tint('steel', 0x262728, { metalness: 0.36, roughness: 0.4 }) : tint('sash', 0xe9e3d6)
    } else if (type === 'Wall' && existing && !mat.map && !mat.transparent && mat.color.r > 0.9) {
      node.material = masonry(node, 'brick')
    } else if (type === 'Wall' && layer === 'A_WALL_PROP' && mat.map && node.geometry.boundingBox?.max.y > 2.2) {
      const { min, max } = node.geometry.boundingBox
      const gable = min.z < -10 && max.z < -10 && max.y > 4
      node.material = masonry(node, gable ? 'gable' : 'flint')
    } else if (type === 'Roof' && layer === 'A_ROOFS' && !mat.map && !mat.transparent && mat.color.r > 0.9) {
      node.material = masonry(node, 'tiles')
    } else if (layer === 'A_SERV_DRAIN-RAIN') {
      node.material = tint('iron', 0x2d2c2a, { metalness: 0.27 })
    } else if (layer === 'A_FLOOR' && !mat.map && !mat.transparent && mat.color.r > 0.95) {
      node.material = tint('paving', 0xc7b99f)
    }
    node.receiveShadow = true
    node.castShadow = !node.material.transparent
  })
}

export async function createModel(root, bytes) {
  const $ = id => root.querySelector('#' + id)
  const canvas = $('canvas'), stage = $('model-stage'), clip = $('clip'), height = $('height')
  const trees = $('trees'), info = $('info'), presets = root.querySelectorAll('[data-camera]')
  const scene = new THREE.Scene(), ray = new THREE.Raycaster()
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.5)
  const events = new AbortController()
  const on = (el, type, handler) => el.addEventListener(type, handler, { signal: events.signal })
  const geometries = new Set(), materials = new Set(), textures = new Set()
  let camera, controls, renderer, model, observer, sun, pending, disposed = false
  let view = 'aerial', down = null, highlighted = []

  function schedule() {
    if (pending || disposed || !camera || !model) return
    pending = requestAnimationFrame(() => {
      pending = null
      if (stage.clientWidth && stage.clientHeight) renderer.render(scene, camera)
    })
  }

  function resize() {
    const { clientWidth: width, clientHeight: depth } = stage
    if (!camera || !width || !depth || disposed) return
    const aspect = width / depth
    const { fov, span } = views[view]
    renderer.setSize(width, depth)
    if (span) {
      const vertical = Math.max(span[1], span[0] / aspect)
      camera.left = -vertical * aspect / 2
      camera.right = vertical * aspect / 2
      camera.top = vertical / 2
      camera.bottom = -vertical / 2
    } else {
      camera.aspect = aspect
      const vertical = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) / aspect)
      camera.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(vertical), 15, 100)
    }
    camera.updateProjectionMatrix()
    schedule()
  }

  function setView(key) {
    if (disposed || !Object.hasOwn(views, key)) return
    view = key
    controls?.dispose()
    const { eye, target, span } = views[key]
    camera = span ? new THREE.OrthographicCamera(-10, 10, 10, -10, 0.05, 800) : new THREE.PerspectiveCamera(45, 1, 0.04, 800)
    camera.position.fromArray(eye)
    resize()
    controls = new OrbitControls(camera, canvas)
    controls.target.fromArray(target)
    controls.minDistance = 0.25
    controls.maxDistance = 300
    controls.minZoom = 0.25
    controls.maxZoom = 150
    controls.maxPolarAngle = Math.PI * 0.56
    controls.zoomToCursor = true
    controls.addEventListener('change', schedule)
    controls.addEventListener('start', () => presets.forEach(p => p.setAttribute('aria-pressed', 'false')))
    controls.update()
    presets.forEach(p => p.setAttribute('aria-pressed', String(key === p.dataset.camera)))
    clearSelection()
  }

  function zoom(mult) {
    if (camera.isOrthographicCamera) {
      camera.zoom = THREE.MathUtils.clamp(camera.zoom * mult, 0.25, 150)
      camera.updateProjectionMatrix()
    } else camera.position.sub(controls.target).multiplyScalar(1 / mult).add(controls.target)
    controls.update()
    schedule()
  }

  function clearSelection() {
    for (const [node, material] of highlighted) {
      node.material.dispose()
      node.material = material
    }
    highlighted = []
    info.hidden = true
    schedule()
  }

  function inspect(e) {
    const r = canvas.getBoundingClientRect()
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) * 2 / r.width - 1, 1 - (e.clientY - r.top) * 2 / r.height), camera)
    clearSelection()
    for (const hit of ray.intersectObject(model, true)) {
      if (clip.checked && hit.point.y > plane.constant) continue
      const owner = elementFor(hit.object)
      if (!owner || !owner.visible || !hit.object.visible) continue
      owner.traverse(n => {
        if (!n.isMesh) return
        highlighted.push([n, n.material])
        n.material = n.material.clone()
        n.material.color.setHex(0xf8ac49)
        n.material.emissive.setHex(0x713509)
      })
      const d = owner.userData
      $('category').textContent = d.type || 'Model element'
      $('elementName').textContent = d.id || owner.name
      $('detail').textContent = [d.guid.slice(0, 8), d.layer, d.floor != null ? 'Storey ' + d.floor : null].filter(Boolean).join(' · ')
      info.hidden = false
      break
    }
  }

  function cut() {
    plane.constant = Number(height.value)
    $('level').textContent = plane.constant.toFixed(2) + ' m'
    renderer.clippingPlanes = clip.checked ? [plane] : []
    renderer.shadowMap.enabled = !clip.checked
    renderer.shadowMap.needsUpdate = true
    clearSelection()
  }

  function greenery() {
    model.traverse(n => { if (n.userData.tree) n.visible = trees.checked })
    renderer.shadowMap.needsUpdate = true
    clearSelection()
  }

  function reset() {
    clip.checked = false
    trees.checked = false
    height.value = 1.5
    cut()
    greenery()
    setView('aerial')
  }

  function trackResources() {
    model.traverse(n => {
      if (!n.isMesh) return
      geometries.add(n.geometry)
      materials.add(n.material)
      for (const map of [n.material.map, n.material.bumpMap]) if (map) textures.add(map)
    })
  }

  function dispose() {
    if (disposed) return
    disposed = true
    events.abort()
    observer?.disconnect()
    controls?.dispose()
    clearSelection()
    cancelAnimationFrame(pending)
    sun?.shadow.dispose()
    for (const g of geometries) g.dispose()
    for (const m of materials) m.dispose()
    for (const t of textures) {
      t.dispose()
      t.image?.close?.()
    }
    renderer?.dispose()
  }

  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7))
    renderer.toneMapping = THREE.NeutralToneMapping
    renderer.toneMappingExposure = 1.04
    sun = afternoon(scene, renderer)
    on(canvas, 'webglcontextlost', () => root.dispatchEvent(new Event('modelerror')))
    const manager = new THREE.LoadingManager()
    manager.setURLModifier(url => {
      if (!/^(blob:|data:)/.test(url)) throw Error('The model must include all its assets.')
      return url
    })
    model = (await new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, '')).scene
    trackResources()
    finishes(model)
    trackResources()
    scene.add(model)
    model.updateMatrixWorld(true)
    observer = new ResizeObserver(resize)
    observer.observe(stage)
    on(canvas, 'pointerdown', e => { down = { x: e.clientX, y: e.clientY } })
    on(canvas, 'pointerup', e => {
      if (e.button === 0 && down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) inspect(e)
      down = null
    })
    on(canvas, 'pointercancel', () => { down = null })
    on(root, 'keydown', e => {
      if (e.key === 'Escape' && !info.hidden) {
        clearSelection()
        canvas.focus()
      }
      if (e.target !== canvas) return
      if (['+', '='].includes(e.key)) zoom(1.3)
      if (e.key === '-') zoom(1 / 1.3)
      if (e.key === 'Home') reset()
    })
    on(height, 'input', () => { clip.checked = true; cut() })
    on(clip, 'change', cut)
    on(trees, 'change', greenery)
    on($('plus'), 'click', () => zoom(1.3))
    on($('minus'), 'click', () => zoom(1 / 1.3))
    on($('dismiss'), 'click', clearSelection)
    on($('reset'), 'click', reset)
    presets.forEach(p => on(p, 'click', () => setView(p.dataset.camera)))
    reset()
    return { dispose, resize, setView }
  } catch (error) {
    dispose()
    throw error
  }
}
