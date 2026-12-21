import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { timberOption } from './timber.js'
import { finishes } from './finishes.js'
import { addHouse } from './house.js'
import { addCottage } from './cottage.js'
import { addReflections } from './glazing.js'
import { addOcclusion } from './occlusion.js'
import { createGarden } from './garden.js'
import { springSky } from './sky.js'
import { navigation, landscapeViews } from './navigation.js'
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
  return sun
}

export async function createModel(root, bytes) {
  const $ = id => root.querySelector('#' + id)
  const canvas = $('canvas'), stage = $('model-stage'), clip = $('clip'), height = $('height')
  const trees = $('trees'), info = $('info'), planting = $('planting'), details = $('details')
  const facades = [], landmarks = []
  const scene = new THREE.Scene(), ray = new THREE.Raycaster()
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.5)
  const dome = springSky()
  const fog = new THREE.Fog(0xdbe8f2, 75, 1720)
  const events = new AbortController()
  const on = (el, type, handler, options) => el.addEventListener(type, handler, { ...options, signal: events.signal })
  const geometries = new Set(), materials = new Set(), textures = new Set()
  let nav, renderer, model, observer, sun, garden, sky, reflections, timber, pending, disposed = false
  let highlighted = [], plan = false

  // Render on demand, continuing the frame loop only while the camera is moving.
  function schedule() {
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
      fog.far = fog.near + 1645
      renderer.render(scene, nav.camera)
    })
  }

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight
    if (!w || !h) return nav.stop()
    renderer.setSize(w, h, false)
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
      $('detail').textContent = 'Illustrative model · Landscape'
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
    timber.set(enabled)
    renderer.shadowMap.needsUpdate = true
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
    details.disabled = !showSite
    if (visible !== garden.visible) renderer.shadowMap.needsUpdate = true
    reflections.show(visible, detailed)
    garden.visible = visible
    if (garden.userData.contextSlab) garden.userData.contextSlab.visible = !visible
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
    model.traverse(n => { if (n.userData.tree) n.visible = trees.checked })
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
      if (!n.isMesh) return
      geometries.add(n.geometry)
      materials.add(n.material)
      for (const value of Object.values(n.material)) if (value?.isTexture) textures.add(value)
    })
  }

  function dispose() {
    disposed = true
    events.abort()
    observer?.disconnect()
    nav?.dispose()
    clearSelection()
    cancelAnimationFrame(pending)
    sun?.shadow.dispose()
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
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6))
    renderer.toneMapping = THREE.NeutralToneMapping
    renderer.toneMappingExposure = 1.09
    on(canvas, 'webglcontextlost', () => root.dispatchEvent(new Event('modelerror')))
    const manager = new THREE.LoadingManager()
    manager.setURLModifier(url => {
      if (!/^(blob:|data:)/.test(url)) throw Error('The model must include all its assets.')
      return url
    })
    const skyPromise = new RGBELoader().loadAsync(new URL(skyURL, import.meta.url).href).catch(() => null)
    model = (await new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, '')).scene
    trackResources(model)
    const palette = finishes(model)
    facades.push(addHouse(model, palette), addCottage(model))
    trackResources(model)
    model.updateMatrixWorld(true)
    garden = createGarden(model)
    landmarks.push(...garden.children.filter(n => n.userData.location))
    timber = timberOption(model)
    const occlusion = addOcclusion(model, garden, [timber.material])
    if (occlusion) textures.add(occlusion)
    trackResources(garden)
    scene.add(garden, dome)
    scene.fog = fog
    sky = await skyPromise
    sun = afternoon(scene, renderer, sky)
    reflections = addReflections(model, scene, renderer)
    scene.add(model)
    nav = navigation(root, { on, schedule, pick, inspect, clear: clearSelection, reset, onPlace })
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
    return { dispose, resize, setWoodBuilt, setView: nav.setView, stop: nav.stop }
  } catch (error) {
    dispose()
    throw error
  }
}
