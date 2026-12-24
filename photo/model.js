import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { timberOption } from './timber.js'
import { finishes } from './finishes.js'
import { addHouse } from './house.js'
import { addCottage } from './cottage.js'
import { addReflections } from './glazing.js'
import { linkLighting } from './link.js'
import { addOcclusion } from './occlusion.js'
import { createGarden } from './garden.js'
import { refinement } from './refinement.js'
import { springBorders } from './borders.js'
import { dressLoggia } from './loggia.js'
import { roofDetails } from './roofs.js'
import { samples } from './samples.js'
import { clearPoolScheme, optionA } from './option-a.js'
import { springSky } from './sky.js'
import { navigation, landscapeViews } from './navigation.js'
import { readLibrary, studio } from './studio.js'
import libraryURL from './library-light.bin'
import skyURL from './immenstadter_horn_1k.hdr'

function afternoon(scene, renderer, sky) {
  if (sky) {
    sky.mapping = THREE.EquirectangularReflectionMapping
    scene.environment = sky
    scene.environmentIntensity = 0.46
    // Place the bright part of the panorama on the sunlit side of the house.
    scene.environmentRotation.y = 1.46
  }
  const ambient = new THREE.HemisphereLight(0xe6f1ff, 0xffe6c9, sky ? 0.55 : 1.03)
  const sun = new THREE.DirectionalLight(0xffedcf, 3.12)
  sun.position.set(-44, 41, -36)
  sun.target.position.set(-15, 0, 0)
  const resolution = Math.min(renderer.capabilities.maxTextureSize, matchMedia('(pointer: coarse)').matches ? 2048 : 4096)
  sun.castShadow = true
  sun.shadow.mapSize.set(resolution, resolution)
  sun.shadow.bias = -0.00024
  sun.shadow.normalBias = 80 / resolution
  // Extend the afternoon shadows across the south lawn to the drive gates.
  Object.assign(sun.shadow.camera, { left: -42, right: 69, top: 39, bottom: -39, near: 1, far: 130 })
  sun.shadow.camera.updateProjectionMatrix()
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const fill = new THREE.DirectionalLight(0xfff6ee, 0.85)
  fill.position.set(-4, 6, 8)
  scene.add(ambient, sun.target, sun, fill)
  return {
    sun,
    setEnhanced(enabled, ultra, isStudio) {
      // A lower, warmer sun on the west elevation, with cooler skylight
      // and less light coming through the building from the east.
      sun.color.setHex(enabled ? 0xffe6c2 : 0xffedcf)
      sun.intensity = enabled ? 3.87 : 3.12
      sun.position.set(-44, enabled ? 36 : 41, enabled ? -41 : -36)
      sun.shadow.bias = enabled ? -.00012 : -.00024
      sun.shadow.normalBias = (enabled ? 62 : 80) / resolution
      fill.intensity = enabled ? .38 : .85
      if (sky) scene.environmentIntensity = enabled ? .53 : .46
      ambient.intensity = ultra ? .46 : sky ? .59 : 1.03
      ambient.color.setHex(ultra ? 0xb9d5ff : 0xe6f1ff)
      if (ultra) {
        // Raking afternoon light reveals the depth of the bays and eaves.
        sun.position.set(-47, 30, -46)
        sun.color.setHex(0xffe5c6)
        sun.intensity = 4.35
        sun.shadow.normalBias = 37 / resolution
        fill.intensity = .12
        if (sky) scene.environmentIntensity = .51
      }
      renderer.toneMapping = ultra ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping
      renderer.toneMappingExposure = 1.09
      if (isStudio) {
        sun.position.set(-62, 26, -37)
        sun.intensity = 4.5
        sun.color.setHex(0xffe6c9)
        ambient.intensity = .44
        fill.intensity = .06
        renderer.toneMappingExposure = 1.01
      }
      renderer.shadowMap.needsUpdate = true
    }
  }
}

export async function createModel(root, bytes, course, artwork = {}) {
  const swatches = samples(artwork)
  const $ = id => root.querySelector('#' + id)
  const canvas = $('canvas'), stage = $('model-stage'), clip = $('clip'), height = $('height')
  const trees = $('trees'), info = $('info'), planting = $('planting'), details = $('details')
  const quality = $('quality'), refining = $('refining')
  const facades = [], landmarks = []
  const scene = new THREE.Scene(), ray = new THREE.Raycaster()
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.5)
  const dome = springSky()
  const fog = new THREE.Fog(0xdbe8f2, 75, 1720)
  const events = new AbortController()
  const on = (el, type, handler, options) => el.addEventListener(type, handler, { ...options, signal: events.signal })
  const geometries = new Set(), materials = new Set(), textures = new Set()
  let nav, renderer, model, observer, lighting, garden, sky, reflections, timber, pending, disposed = false
  let highlighted = [], plan = false, wood = false, enhanced = false
  let palette, setWeathering, borders, loggia, roofs, accumulation, idle, pass, fence

  let trial,
    generation = 0
  let library, loadingLibrary, restoreStudio
  const isUltra = () => quality.value === 'studio' || quality.value === 'ultra' || quality.value === 'photoreal'
  function inLibrary(camera) {
    const { x, y, z } = camera.position
    return x > -3.2 && x < 5 && y > 0 && y < 3.85 && z > -10.4 && z < -3.1
  }
  function interrupt() {
    generation++
    clearTimeout(idle)
    cancelAnimationFrame(pass)
    if (fence) renderer.getContext().deleteSync(fence)
    fence = null
    refining.hidden = true
  }

  async function refine(camera) {
    const ticket = generation
    const tracing = quality.value === 'photoreal' && inLibrary(camera) && !highlighted.length
    function fallback(error) {
      console.warn('Library tracing unavailable', error)
      quality.value = 'ultra'
      setQuality()
    }
    if (tracing && !trial) {
      refining.hidden = false
      refining.textContent = 'Preparing library lighting…'
      try {
        const { libraryTracer } = await import('./library-tracer.js')
        if (ticket !== generation) return
        trial = libraryTracer(renderer, scene, model)
      } catch (error) {
        if (ticket === generation) fallback(error)
        return
      }
    }
    refining.textContent = tracing
      ? 'Tracing library light…'
      : quality.value === 'photoreal'
        ? 'Ultra · outside library'
        : 'Refining light…'

    let i = 0,
      strip = 0
    const strips = 4
    function advance() {
      if (disposed || !stage.clientWidth || !stage.clientHeight || document.hidden) return interrupt()
      // Never queue a whole stack of expensive frames in front of the next
      // mouse or trackpad movement. Check the previous draw without waiting.
      const gl = renderer.getContext()
      if (fence && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) {
        pass = requestAnimationFrame(advance)
        return
      }
      if (fence) gl.deleteSync(fence)
      fence = null
      if (tracing) {
        if (i === trial.count) return interrupt()
        refining.textContent = 'Tracing library light · ' + (i + 1) + ' / ' + trial.count
        try {
          trial.sample(camera, i, strip, strips)
          if (++strip === strips) {
            strip = 0
            i++
          }
        } catch (error) {
          return fallback(error)
        }
      } else {
        accumulation ??= refinement(renderer, scene, lighting.sun)
        if (i === accumulation.count) return interrupt()
        accumulation.sample(camera, i++)
      }
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      pass = requestAnimationFrame(advance)
    }
    refining.hidden = false
    pass = requestAnimationFrame(advance)
  }

  function stop() {
    interrupt()
    nav?.stop()
  }

  // Render on demand, continuing the frame loop only while the camera is moving.
  function schedule() {
    interrupt()
    if (pending || disposed) return
    pending = requestAnimationFrame(time => {
      pending = null
      if (!nav?.camera || !stage.clientWidth || !stage.clientHeight || document.hidden) {
        nav?.stop()
        return
      }
      nav.step(time)
      const camera = nav.camera
      // Keep nearby door reveals visible and avoid depth flicker on distant paving.
      if (camera.isPerspectiveCamera) {
        const near = camera.position.y > 20 ? 0.8 : 0.055
        if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix() }
      }
      fog.near = Math.max(75, camera.position.y * 1.4)
      fog.far = fog.near + (quality.value === 'studio' ? 1570 : isUltra() ? 1910 : enhanced ? 2380 : 1645)
      renderer.render(scene, camera)
      if (!pending && isUltra() && camera.isPerspectiveCamera && !clip.checked) {
        idle = setTimeout(() => refine(camera), 360)
      }
    })
  }

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight
    if (!w || !h) return stop()
    // Cap the memory for two half-float buffers and a depth map on large
    // Retina or external displays. Standard keeps its original resolution.
    const ratio = Math.min(devicePixelRatio, 1.6)
    const limit = Math.sqrt(3600000 / (w * h))
    renderer.setDrawingBufferSize(w, h, enhanced ? Math.min(ratio, limit) : ratio)
    nav.resize()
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

  function pick(e, includeLandscape = false) {
    const r = canvas.getBoundingClientRect()
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) * 2 / r.width - 1, 1 - (e.clientY - r.top) * 2 / r.height), nav.camera)
    // Double-clicking fields can change the orbit focus without treating
    // estimated ground as an inspectable architectural element.
    const targets = [model]
    if (garden.visible) {
      targets.push(...landmarks)
      if (includeLandscape) targets.push(garden.userData.land)
    }
    for (const hit of ray.intersectObjects(targets)) {
      if (hit.object === garden.userData.land) return hit
      if (clip.checked && hit.point.y > plane.constant) continue
      let owner = hit.object
      while (owner && !owner.userData.guid && !owner.userData.location && !facades.includes(owner)) owner = owner.parent
      if (owner?.visible && hit.object.visible) return { owner, point: hit.point }
    }
  }

  function inspect(e) {
    clearSelection()
    const hit = pick(e)
    if (!hit) return
    if (hit.owner.userData.location) {
      $('category').textContent = hit.owner.userData.location
      $('elementName').textContent = hit.owner.name
      $('detail').textContent = hit.owner.parent.name === 'Option A' ? 'Option A · Proposed interior' : 'Illustrative model · Landscape'
      info.hidden = false
      return
    }
    if (facades.includes(hit.owner)) {
      $('category').textContent = 'House details'
      $('elementName').textContent = hit.owner.name
      $('detail').textContent = 'Estimated from photographs · Switch off House details to inspect the BIMx wall.'
      info.hidden = false
      return
    }
    hit.owner.traverse(n => {
      if (!n.isMesh) return
      highlighted.push([n, n.material])
      n.material = n.material.clone()
      n.material.color.setHex(0xf8ac49)
      n.material.emissive.setHex(0x713509)
    })
    const d = hit.owner.userData
    $('category').textContent = d.type || 'Model element'
    $('elementName').textContent = d.id || hit.owner.name
    $('detail').textContent = [d.guid.slice(0, 8), d.layer, d.floor != null ? 'Storey ' + d.floor : null].filter(Boolean).join(' · ')
    info.hidden = false
  }

  function setWoodBuilt(enabled) {
    clearSelection()
    wood = enabled
    timber.set(wood, enhanced)
    renderer.shadowMap.needsUpdate = true
    schedule()
  }

  function loadLibrary() {
    loadingLibrary ??= readLibrary(libraryURL, events.signal).then(texture => {
      if (disposed) return texture.dispose()
      library = texture
      textures.add(texture)
    }).catch(error => {
      if (disposed) return
      console.warn('Studio lighting unavailable', error)
      quality.querySelector('[value=studio]').disabled = true
      if (quality.value === 'studio') quality.value = 'ultra'
    })
    return loadingLibrary
  }

  function setQuality() {
    interrupt()
    const enabled = quality.value !== 'standard'
    if (quality.value !== 'photoreal') {
      trial?.dispose()
      trial = null
    }
    if (quality.value !== 'ultra') {
      accumulation?.dispose()
      accumulation = null
    }
    if (enabled !== enhanced) {
      clearSelection()
      enhanced = enabled
      if (!borders) {
        borders = springBorders(garden)
        loggia = dressLoggia(model)
        garden.add(borders, loggia)
        roofs = roofDetails(model, swatches.clay)
        scene.add(roofs.group)
        trackResources(roofs.group)
      }
      for (const texture of palette.setMasonry(enabled)) textures.add(texture)
      timber.set(wood, enabled)
      roofs.set(enabled)
      borders.visible = loggia.visible = enabled
      borders.userData.setEnhanced(enabled)
      garden.userData.setFoliage(enabled)
      dome.userData.setEnhanced(enabled)
      if (enabled) {
        trackResources(model)
        trackResources(garden)
      }
      surroundings()
      resize()
    }
    const isStudio = quality.value === 'studio'
    if (isStudio && !library) {
      loadLibrary().then(() => {
        if (!disposed && (quality.value === 'studio' || quality.value === 'ultra')) setQuality()
      })
    }
    if (isStudio && library && !restoreStudio) {
      clearSelection()
      restoreStudio = studio(model, garden, dome.material.uniforms.grain.value, library)
    } else if (!isStudio && restoreStudio) {
      restoreStudio()
      restoreStudio = null
    }
    model.getObjectByName('Library details').visible = quality.value === 'photoreal' || isStudio
    renderer.shadowMap.needsUpdate = true
    const ultra = isUltra()
    lighting.setEnhanced(enabled, ultra, isStudio)
    setWeathering(enabled, ultra)
    reflections.setEnhanced(enabled, ultra)
    borders?.userData.setUltra(ultra)
    dome.userData.setUltra(ultra ? sky : null)
    schedule()
  }

  function surroundings() {
    const showSite = !plan && !clip.checked
    dome.visible = showSite && nav.camera.isPerspectiveCamera
    scene.fog = showSite ? fog : null
    const visible = showSite && planting.checked
    const detailed = showSite && details.checked
    for (const facade of facades) {
      if (facade.visible !== detailed) renderer.shadowMap.needsUpdate = true
      facade.visible = detailed
    }
    if (roofs) roofs.group.visible = enhanced && detailed
    details.disabled = !showSite
    if (visible !== garden.visible) renderer.shadowMap.needsUpdate = true
    reflections.show(visible, detailed)
    garden.visible = visible
    if (garden.userData.contextSlab) garden.userData.contextSlab.visible = !visible
    for (const plot of garden.userData.oldPlots) plot.visible = !visible && (!plot.userData.tree || trees.checked)
    planting.disabled = !showSite
    schedule()
  }

  function cut() {
    plane.constant = Number(height.value)
    $('level').textContent = plane.constant.toFixed(2) + ' m'
    renderer.clippingPlanes = clip.checked ? [plane] : []
    renderer.shadowMap.enabled = !clip.checked
    renderer.shadowMap.needsUpdate = true
    surroundings()
    clearSelection()
  }

  function greenery() {
    model.traverse(n => { if (n.userData.tree) n.visible = trees.checked && !(garden.visible && garden.userData.oldPlots.includes(n)) })
    renderer.shadowMap.needsUpdate = true
    clearSelection()
  }

  function reset() {
    clip.checked = trees.checked = false
    planting.checked = details.checked = true
    height.value = 1.5
    greenery()
    nav.setView('aerial')
    cut()
  }

  function onPlace(mode, preset) {
    plan = preset === 'top'
    garden.userData.fenceGuide.visible = preset === 'route'
    if (landscapeViews.has(preset)) planting.checked = true
    if ((mode === 'walk' || landscapeViews.has(preset)) && clip.checked) {
      clip.checked = false
      cut()
    } else surroundings()
  }

  function trackResources(group) {
    group.traverse(n => {
      if (!n.isMesh || n.material === timber?.material) return
      geometries.add(n.geometry)
      materials.add(n.material)
      for (const value of Object.values(n.material)) if (value?.isTexture) textures.add(value)
    })
  }

  function dispose() {
    disposed = true
    events.abort()
    restoreStudio?.()
    observer?.disconnect()
    nav?.dispose()
    clearSelection()
    cancelAnimationFrame(pending)
    trial?.dispose()
    accumulation?.dispose()
    lighting?.sun.shadow.dispose()
    model?.traverse(n => { if (n.isSpotLight) n.shadow.dispose() })
    garden?.traverse(n => { if (n.isInstancedMesh) n.dispose() })
    reflections?.dispose()
    timber?.dispose()
    sky?.dispose()
    dome.material.uniforms.grain.value.dispose()
    dome.material.dispose()
    dome.geometry.dispose()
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
    renderer.toneMapping = THREE.NeutralToneMapping
    renderer.toneMappingExposure = 1.09
    on(canvas, 'webglcontextlost', () => root.dispatchEvent(new Event('modelerror')))
    const manager = new THREE.LoadingManager()
    manager.setURLModifier(url => {
      if (!/^(blob:|data:)/.test(url)) throw Error('The model must include all its assets.')
      return url
    })
    if (quality.value === 'studio') loadLibrary()
    const skyPromise = new RGBELoader().loadAsync(new URL(skyURL, import.meta.url).href).catch(() => null)
    model = (await new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, '')).scene
    trackResources(model)
    palette = finishes(model, swatches)
    facades.push(addHouse(model, palette), addCottage(model))
    trackResources(model)
    model.updateMatrixWorld(true)
    garden = createGarden(model)
    landmarks.push(...garden.children.filter(n => n.userData.location))
    timber = timberOption(model, swatches.oak)
    clearPoolScheme(model)
    model.add(optionA(course, swatches, palette.beams))
    trackResources(model)
    const occlusion = addOcclusion(model, garden, [timber.material])
    if (occlusion) textures.add(occlusion)
    linkLighting(model)
    setWeathering = palette.weathering(dome.material.uniforms.grain.value)
    trackResources(garden)
    scene.add(garden, dome)
    scene.fog = fog
    sky = await skyPromise
    if (loadingLibrary) await loadingLibrary
    lighting = afternoon(scene, renderer, sky)
    reflections = addReflections(model, scene, renderer)
    scene.add(model)
    nav = navigation(root, { on, schedule, pick, inspect, clear: clearSelection, reset, onPlace })
    const ultra = quality.querySelector('[value=ultra]')
    ultra.disabled = !(
      renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float')
    )
    quality.querySelector('[value=studio]').disabled = ultra.disabled || !!(loadingLibrary && !library)
    const photo = quality.querySelector('[value=photoreal]')
    photo.disabled = ultra.disabled || !renderer.extensions.has('EXT_color_buffer_float')
    if (photo.disabled && quality.value === 'photoreal') quality.value = 'ultra'
    if (ultra.disabled) {
      ultra.textContent = 'Ultra unavailable'
      if (isUltra()) quality.value = 'high'
    }
    on(quality, 'change', () => {
      if (
        quality.value === 'photoreal' &&
        (!inLibrary(nav.camera) || clip.checked || !nav.camera.isPerspectiveCamera)
      )
        nav.setView('sitting')
      setQuality()
      canvas.focus({ preventScroll: true })
    })
    observer = new ResizeObserver(resize)
    observer.observe(stage)
    on(document, 'visibilitychange', schedule)
    on(height, 'input', () => { clip.checked = true; cut() })
    on(clip, 'change', cut)
    on(trees, 'change', greenery)
    on(planting, 'change', () => { clearSelection(); surroundings() })
    on(details, 'change', () => { clearSelection(); surroundings() })
    on($('dismiss'), 'click', clearSelection)
    reset()
    setQuality()
    return { dispose, resize, setWoodBuilt, setView: nav.setView, stop }
  } catch (error) {
    dispose()
    throw error
  }
}
