import { MathUtils, OrthographicCamera, PerspectiveCamera, Vector3 } from 'three'
import { driveHeight, level, walkingLevel, north } from './terrain.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

// The converted BIMx scene is in metres. +X is plan north and +Y is up.
// Horizontal field of view keeps the same building frontage on different screens.
const eyeHeight = 1.65
const views = {
  aphrodite: { eye: [5.92, 1.46, -6.86], target: [8.2, 1.02, -5.33], fov: 89 },
  northwindow: { eye: [4.43, 1.65, -5.87], target: [8.2, 1.25, -5.33], fov: 84, walk: true },
  pool: { eye: [3.2, 12.8, -17.8], target: [23.8, .85, -4.4], fov: 66 },
  barnpool: { eye: [5.1, 1.5, -11.58], target: [16.1, 1.52, -11.135], fov: 65, walk: true },
  poolarch: { eye: [10.6, 1.5, -11.135], target: [16.04, 1.44, -11.135], fov: 72, walk: true },
  poolwest: { eye: [23, 2.14, 5.6], target: [23, 1.22, -14.6], fov: 79, walk: true },
  poolside: { eye: [18.15, 2.14, 4.15], target: [23.7, 1.16, -5.2], fov: 89, walk: true },
  aerial: { eye: [-43, 62, -109.5], target: [-7, 2.7, -1.5], fov: 43 },
  // The overhead view is rotated to the supplied map, independent of the
  // original plan view. A small offset fixes the heading at the zenith.
  setting: { eye: [29 - .01 * north[0], 218, -31 - .01 * north[1]], target: [29, 0, -31], span: [224, 197] },
  country: { eye: [-137, 79, -133], target: [19, 0, -3], fov: 69 },
  district: { eye: [120 - .01 * north[0], 930, -95 - .01 * north[1]], target: [120, 0, -95], span: [1590, 1110] },
  hanger: { eye: [-50, 24, -43], target: [95, 28, 16], fov: 84 },
  slope: { eye: [-107, 12, -65], target: [-5, -9, -50], fov: 84 },
  gates: { eye: [-88.5, driveHeight(-88.5) + eyeHeight, 14], target: [-78.5, driveHeight(-78.5) + 1.61, 13.38], fov: 85 },
  front: { eye: [-77.95, driveHeight(-77.95) + eyeHeight, 14.89], target: [-64.5, driveHeight(-64.5) + 1.4, 27.65], fov: 82 },
  route: { eye: [30 - .01 * north[0], 275, -67 - .01 * north[1]], target: [30, 0, -67], span: [307, 282] },
  fence: { eye: [-15, level(-15, -154.6) + eyeHeight, -154.6], target: [-3, level(-3, -159.7) + 1, -159.7], fov: 75 },
  lythe: { eye: [-164, 93, -41], target: [-22, 0, 72], fov: 81 },
  footpath: { eye: [132, 2.5, 122.4], target: [174, 3.6, 117.1], fov: 80, walk: true },
  lane: { eye: [-111, 6.7, -4.2], target: [-75, 1.4, 23], fov: 72 },
  // Match the cameras used to set out the Spring views.
  lawn:   { eye: [-21, 2.3, -66], target: [-21, 4.56, -8], fov: 53 },
  garden: { eye: [12.65, 5.76, -31.25], target: [-2.3, 2, -3.5], fov: 83 },
  east:   { eye: [-35.39, 1.85, 19.2], target: [-35.39, 4.38, 4], fov: 89 },
  parking: { eye: [-34.92, 2.56, 30.95], target: [-32.64, 1.51, 23], fov: 92 },
  poodle: { eye: [-35.78, .62, -16.2], target: [-35.85, .27, -14.23], fov: 59 },
  drive:  { eye: [-67, driveHeight(-67) + eyeHeight, 14], target: [-34, 3.78, 1.15], fov: 78 },
  downhill: { eye: [-50.85, driveHeight(-50.85) + eyeHeight, 14], target: [-78.5, driveHeight(-78.5) + 1.2, 14], fov: 71, walk: true },
  willow: { eye: [-64.1, 2.15, -27], target: [-60.7, 4.3, -.2], fov: 84 },
  south:  { eye: [-65, .31, -4.4], target: [-47, 3.99, -3.68], fov: 72 },
  terrace: { eye: [-53.5, 1.95, -6.55], target: [-47.1, 1.63, -3.3], fov: 67 },
  bay:    { eye: [-40.35, 1.48, -20.9], target: [-43.75, 2.95, -12.8], fov: 71 },
  cottage: { eye: [-40, 1.7, 11.65], target: [-22.5, 2.95, 11.65], fov: 63 },
  side:   { eye: [25, 8, 17], target: [-16, 1, -4], fov: 75 },
  barn:   { eye: [-10, 3, -31], target: [-5.1, 2.5, -7.5], fov: 64 },
  approach: { eye: [-3.5, eyeHeight, -21], target: [0.8, 2.1, -10], walk: true },
  doors:  { eye: [1.57, eyeHeight, -16.32], target: [.9, 1.64, -10.833], fov: 68, walk: true },
  loggia: { eye: [-14.6, eyeHeight, -4.96], target: [-4, 1.2, -3.55], walk: true },
  sitting: { eye: [1.95, eyeHeight, -8.38], target: [1.84, 1.39, -3.4], fov: 106, walk: true },
  study: { eye: [1.22, eyeHeight, -6.53], target: [1.16, 1.36, -9.85], fov: 104, walk: true },
  link: { eye: [-14.94, eyeHeight, .41], target: [1.85, 1.36, .36], walk: true },
  golf: { eye: [-6.57, eyeHeight, 5.87], target: [-1.7, 1.06, 3.24], fov: 101, walk: true },
  spa: { eye: [6.24, eyeHeight, 6.12], target: [6.65, .81, .14], fov: 98, walk: true },
  kitchenette: { eye: [6.64, eyeHeight, .72], target: [6.33, .97, 6.82], fov: 93, walk: true },
  shower: { eye: [5.21, eyeHeight, .18], target: [5.21, 1.16, -1.12], fov: 113, walk: true },
  inside: { eye: [0.9, eyeHeight, -9.88], target: [0.9, 1.3, 4], walk: true },
  out:    { eye: [2.17, eyeHeight, -3.99], target: [.9, 1.25, -10.6], walk: true },
  west:   { eye: [-18, 8, -87], target: [-18, 4, 0], span: [65, 15] },
  top:    { eye: [-17.01, 110, 0], target: [-17, 0, 0], span: [40, 66] }
}
export const landscapeViews = new Set(['aphrodite', 'northwindow', 'poolwest', 'poolarch', 'barnpool', 'pool', 'poolside', 'drive', 'downhill', 'willow', 'setting', 'district', 'country', 'hanger', 'slope', 'lythe', 'footpath', 'lane', 'gates', 'front', 'fence', 'route', 'parking', 'poodle'])
const keys = {
  KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right'
}
const lookKeys = { Numpad4: 'lookLeft', Numpad6: 'lookRight', Numpad8: 'lookUp', Numpad2: 'lookDown' }
const flyKeys = { KeyQ: 'down', KeyE: 'up' }
const help = {
  orbit: 'Drag to orbit · Shift-drag to pan · Scroll to zoom\nClick to inspect · Double-click to focus',
  walk: 'Arrow keys or WASD to walk · Shift for speed · Esc to orbit\nLook with two fingers on the trackpad, drag or use numpad 4/6/8/2',
  fly: 'Drag to look · WASD to fly · E up · Q down\nShift for speed · Esc to orbit'
}
const clamp = MathUtils.clamp
const up = new Vector3(0, 1, 0)

function verticalFov(horizontal, aspect, orbit) {
  const half = MathUtils.degToRad(horizontal / 2)
  return clamp(2 * MathUtils.radToDeg(Math.atan(Math.tan(half) / aspect)), orbit ? 15 : 46, 100)
}

export function navigation(root, { on, schedule, pick, inspect, clear, reset, onPlace }) {
  const $ = id => root.querySelector('#' + id)
  const stage = $('model-stage'), canvas = $('canvas'), menu = $('viewpoint')
  const held = new Map(), direction = new Vector3(), right = new Vector3()
  let orbit, camera, mode, span, horizontal, lastFrame, tapUntil, pointer, glide, fast = false
  const landscape = $('planting')
  const eyeLevel = pos => eyeHeight + (landscape.checked && !landscape.disabled ? walkingLevel(pos.x, pos.z) : 0)
  const focus = () => canvas.focus({ preventScroll: true })

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight
    if (!camera || !w || !h) return
    const aspect = w / h
    if (camera.isOrthographicCamera) {
      const vertical = Math.max(span[1], span[0] / aspect)
      camera.left = -vertical * aspect / 2
      camera.right = vertical * aspect / 2
      camera.top = vertical / 2
      camera.bottom = -vertical / 2
    } else {
      camera.aspect = aspect
      // Wide laptop windows still need room for the chimney pots and steps.
      const framing = mode === 'orbit' ? Math.min(aspect, 1.86) : aspect
      camera.fov = verticalFov(horizontal, framing, mode === 'orbit')
    }
    camera.updateProjectionMatrix()
    schedule()
  }

  function stop() {
    held.clear()
    fast = false
    pointer = lastFrame = glide = null
  }

  function place(next, eye, target, preset = '') {
    stop()
    orbit?.dispose()
    orbit = null
    mode = stage.dataset.mode = next
    const view = views[preset]
    span = view?.span
    horizontal = view?.fov || 88
    camera = span ? new OrthographicCamera(-1, 1, 1, -1, 0.05, 3200) : new PerspectiveCamera(55, 1, 0.035, 3200)
    camera.position.copy(eye)
    camera.rotation.order = 'YXZ'
    camera.lookAt(target)
    if (mode === 'orbit') {
      orbit = new OrbitControls(camera, canvas)
      orbit.target.copy(target)
      orbit.minDistance = 0.16
      orbit.maxDistance = 1150
      orbit.minZoom = 0.25
      orbit.maxZoom = 150
      // Keep the aerial presets upright, but let a visitor looking up at
      // the rafters start orbiting from exactly the same position.
      orbit.maxPolarAngle = preset ? Math.PI * 0.53 : Math.PI
      orbit.zoomToCursor = true
      orbit.update()
      orbit.addEventListener('change', () => { menu.value = ''; schedule() })
    }
    menu.value = preset
    for (const b of root.querySelectorAll('button[data-mode]')) {
      b.setAttribute('aria-pressed', String(b.dataset.mode === mode))
    }
    for (const b of root.querySelectorAll('.zoom [data-move]')) b.hidden = mode !== 'fly'
    root.querySelector('.pad').hidden = mode === 'orbit'
    $('plus').hidden = $('minus').hidden = mode !== 'orbit'
    $('help').textContent = mode === 'walk' && matchMedia('(pointer: coarse)').matches
      ? 'Hold the Walk arrows to move · Swipe or use Look to turn'
      : help[mode]
    clear()
    onPlace(mode, preset)
    // Placing a viewpoint can also restore the landscape after a cut or plan.
    if (mode === 'walk') camera.position.y = eyeLevel(camera.position)
    resize()
  }

  function setView(name) {
    const view = views[name]
    if (view) place(view.walk ? 'walk' : 'orbit', new Vector3(...view.eye), new Vector3(...view.target), name)
  }

  function switchMode(next) {
    if (next === mode) return
    const eye = camera.position.clone()
    const look = camera.getWorldDirection(new Vector3())
    if (next === 'walk') {
      // From the aerial or plan view, land on the lawn facing the arched entrance.
      if (eye.y - eyeLevel(eye) > 20 || Math.abs(look.y) > 0.9) return setView('approach')
      eye.y = eyeLevel(eye)
      look.y = 0
      look.normalize()
    } else if (orbit) {
      // Change to the wider flight lens while keeping the subject in frame.
      const halfHeight = camera.isOrthographicCamera ? camera.top / camera.zoom
        : eye.distanceTo(orbit.target) * Math.tan(MathUtils.degToRad(camera.fov / 2))
      const flightFov = verticalFov(88, stage.clientWidth / stage.clientHeight, false)
      eye.copy(orbit.target).addScaledVector(look, -halfHeight / Math.tan(MathUtils.degToRad(flightFov / 2)))
    }
    const distance = next === 'orbit' ? clamp(eye.y / Math.max(.45, -look.y), 4, 270) : 1
    place(next, eye, eye.clone().addScaledVector(look, distance))
  }

  function move(side, forward, lift, distance) {
    const length = Math.hypot(side, forward, lift)
    if (!length) return
    camera.getWorldDirection(direction)
    right.crossVectors(direction, up).normalize()
    if (mode === 'walk') {
      direction.y = 0
      direction.normalize()
    }
    const amount = distance / length
    camera.position.addScaledVector(direction, forward * amount)
      .addScaledVector(right, side * amount).addScaledVector(up, lift * amount)
    if (mode === 'walk') camera.position.y = eyeLevel(camera.position)
    if (mode === 'fly') camera.position.y = clamp(camera.position.y, -65, 420)
    menu.value = ''
    glide = null
    schedule()
  }

  function look(dx, dy) {
    camera.rotation.y -= dx
    camera.rotation.x = clamp(camera.rotation.x - dy, -1.55, 1.55)
    menu.value = ''
    glide = null
    schedule()
  }

  function drive(active, dt) {
    const yaw = active.has('lookRight') - active.has('lookLeft')
    const pitch = active.has('lookDown') - active.has('lookUp')
    if (yaw || pitch) look(yaw * dt * 1.6, pitch * dt * 1.2)
    const speed = mode === 'walk' ? 1.55 : clamp(camera.position.y * 0.5, 4, 32)
    move(active.has('right') - active.has('left'), active.has('forward') - active.has('back'),
      active.has('up') - active.has('down'), dt * speed * (fast ? 3 : 1))
  }

  function step(time) {
    if (glide) {
      const t = clamp((time - glide.start) / 460, 0, 1)
      camera.position.lerpVectors(glide.from, glide.to, t * t * (3 - 2 * t))
      if (t < 1) schedule()
      else glide = null
    }
    if (mode === 'walk') camera.position.y = eyeLevel(camera.position)
    if (!held.size) return
    const dt = clamp((time - lastFrame) / 1000, 0, .1)
    lastFrame = Math.max(time, lastFrame)
    drive(new Set(held.values()), dt)
  }

  function press(code, action) {
    if (held.has(code)) return
    const now = performance.now()
    if (held.size) step(now)
    // Give a single quick tap a small step without adding a jump to held keys.
    tapUntil = held.size ? 0 : now + 75
    lastFrame = now
    glide = null
    held.set(code, action)
    schedule()
  }

  function release(code, cancelled = false) {
    if (!held.has(code)) return
    if (!cancelled) step(Math.max(performance.now(), tapUntil))
    held.delete(code)
    if (held.size) schedule()
  }

  function zoom(factor) {
    if (!orbit) return
    if (camera.isOrthographicCamera) {
      camera.zoom = clamp(camera.zoom * factor, orbit.minZoom, orbit.maxZoom)
      camera.updateProjectionMatrix()
    } else camera.position.lerp(orbit.target, 1 - 1 / factor)
    orbit.update()
    schedule()
  }

  function goTo(e) {
    const hit = pick(e, true)
    if (!hit) return
    clear()
    menu.value = ''
    if (orbit) {
      if (camera.isOrthographicCamera) {
        camera.position.add(hit.point.clone().sub(orbit.target))
        zoom(1.7)
      } else camera.position.lerp(hit.point, 0.5)
      orbit.target.copy(hit.point)
      orbit.update()
    } else {
      const from = camera.position.clone(), to = hit.point.clone()
      if (mode === 'walk') to.y = eyeLevel(to)
      const distance = from.distanceTo(to)
      if (distance < .45) return
      to.lerp(from, .4 / distance)
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) camera.position.copy(to)
      else glide = { from, to, start: performance.now() }
    }
    schedule()
  }

  on(menu, 'change', () => { setView(menu.value); focus() })
  for (const b of root.querySelectorAll('button[data-mode]')) {
    on(b, 'click', () => { switchMode(b.dataset.mode); focus() })
  }
  for (const b of root.querySelectorAll('[data-move]')) {
    const action = b.dataset.move
    on(b, 'pointerdown', e => {
      if (e.button !== 0) return
      e.preventDefault()
      focus()
      b.setPointerCapture(e.pointerId)
      press(e.pointerId, action)
    })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      on(b, type, e => release(e.pointerId, type !== 'pointerup'))
    }
    on(b, 'click', e => { if (!e.detail) drive(new Set([action]), .075) })
  }
  on(canvas, 'pointerdown', e => {
    focus()
    if (orbit && !e.isPrimary) { pointer = null; return }
    if (pointer || e.button !== 0) return
    if (!orbit) canvas.setPointerCapture(e.pointerId)
    pointer = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId }
    glide = null
  })
  on(canvas, 'pointermove', e => {
    if (pointer?.id !== e.pointerId) return
    const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y
    if (!pointer.moved && Math.hypot(dx, dy) < 4) return
    pointer.moved = true
    pointer.x = e.clientX
    pointer.y = e.clientY
    if (orbit) return
    const sensitivity = 2.6 / Math.max(500, stage.clientWidth)
    look(dx * sensitivity, dy * sensitivity)
  })
  on(canvas, 'pointerup', e => {
    if (pointer?.id !== e.pointerId) return
    if (!pointer.moved) inspect(e)
    pointer = null
  })
  for (const type of ['pointercancel', 'lostpointercapture']) {
    on(canvas, type, e => { if (pointer?.id === e.pointerId) pointer = null })
  }
  on(canvas, 'dblclick', goTo)
  on(canvas, 'wheel', e => {
    if (orbit) return
    e.preventDefault()
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? stage.clientHeight : 1
    if (mode === 'walk') {
      const sensitivity = .0025 * unit
      look(-e.deltaX * sensitivity, e.deltaY * sensitivity)
    } else {
      move(0, 1, 0, clamp(-e.deltaY * unit * clamp(camera.position.y * .002, .015, .09), -10, 10))
    }
  }, { passive: false })

  on(root, 'keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.matches('input,select')) return
    if (e.key === 'Escape') {
      if (!$('info').hidden) clear()
      else switchMode('orbit')
      focus()
    }
    if (e.key === 'Home') { reset(); focus() }
    if (['+', '='].includes(e.key)) zoom(1.3)
    if (e.key === '-') zoom(1 / 1.3)
    if (orbit) return
    fast = e.shiftKey
    const action = keys[e.code] || (mode === 'walk' ? lookKeys : flyKeys)[e.code]
    if (!action) return
    e.preventDefault()
    if (!e.repeat) press(e.code, action)
  })
  on(window, 'keyup', e => { fast = e.shiftKey; release(e.code) })
  on(window, 'blur', stop)
  on(document, 'visibilitychange', stop)
  on($('plus'), 'click', () => zoom(1.3))
  on($('minus'), 'click', () => zoom(1 / 1.3))
  on($('reset'), 'click', () => { reset(); focus() })

  return {
    get camera() { return camera },
    setView, step, resize, stop,
    dispose() { stop(); orbit?.dispose() }
  }
}
