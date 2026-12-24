import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { libraryTexture, studio } from '../photo/studio.js'

test('Cycles receivers face both windows and pack into six complete volumes', async () => {
  const packed = await readFile(new URL('../photo/library-light.bin', import.meta.url))
  const bytes = gunzipSync(packed)
  assert.throws(() => libraryTexture(bytes.subarray(1)), /dimensions/)
  const map = libraryTexture(bytes)
  const { width, height, depth, data } = map.image
  assert.deepEqual([width, height, depth], [48, 24, 252])
  const sample = (x, y, z, face) => data[4 * (((z + 42 * face) * height + y) * width + x)]
  // Over the desk, the west doors are brighter than the library behind us.
  assert.ok(sample(25, 9, 7, 5) > sample(25, 9, 7, 2))
  assert.ok(sample(44, 9, 29, 0) > sample(44, 9, 29, 3))
  map.dispose()
})

test('Studio layers over the existing finishes and restores them when switched off', () => {
  const model = new T.Group(),
    garden = new T.Group()
  const joinery = new T.Group()
  joinery.name = 'Studio joinery'
  joinery.visible = false
  const room = new T.Group()
  room.name = 'Sitting room'
  const fabric = new T.MeshStandardMaterial()
  const mesh = new T.Mesh(new T.BoxGeometry(), fabric)
  mesh.position.set(2, 0.75, -5.5)
  // A roof shared with the garden can overlap the lighting volume.
  const tiles = new T.MeshStandardMaterial({ name: 'tiles' })
  const roof = new T.Mesh(mesh.geometry, tiles)
  roof.position.copy(mesh.position)
  room.add(mesh, roof)
  garden.add(roof.clone())
  const roofKey = tiles.customProgramCacheKey()
  model.add(room, joinery)
  const compile = (fabric.onBeforeCompile = (shader) => {
    shader.uniforms.ao = { value: true }
  })
  const key = fabric.customProgramCacheKey()
  const texture = new T.Data3DTexture()
  const restore = studio(model, garden, null, texture)
  const shader = { uniforms: {}, fragmentShader: '#include <opaque_fragment>' }
  fabric.onBeforeCompile(shader)
  assert.equal(shader.uniforms.roomLight.value, texture)
  assert.equal(shader.uniforms.ao.value, true)
  assert.equal(joinery.visible, true)
  restore()
  assert.equal(fabric.onBeforeCompile, compile)
  assert.equal(fabric.customProgramCacheKey(), key)
  assert.equal(joinery.visible, false)
  for (let i = 0; i < 2; i++) {
    const reset = studio(model, garden, null, texture)
    const roofShader = { uniforms: {}, fragmentShader: '#include <map_fragment>' }
    tiles.onBeforeCompile(roofShader)
    assert.deepEqual(Object.keys(roofShader.uniforms), ['clayNoise'])
    assert.equal(roofShader.fragmentShader.match(/uniform sampler2D clayNoise/g).length, 1)
    reset()
    assert.equal(tiles.customProgramCacheKey(), roofKey)
  }
})

test('pool mirror matches the basin and captures once per camera pose', async () => {
  const { addPoolGarden } = await import('../photo/pool-garden.js')
  const { poolReflections } = await import('../photo/pool-reflections.js')
  const scene = new T.Scene(),
    garden = new T.Group()
  const finishes = {}
  for (const name of ['brick', 'paving', 'tiles']) finishes[name] = new T.MeshStandardMaterial({ name })
  scene.add(garden)
  addPoolGarden(garden, finishes)
  const restore = poolReflections(garden, null)
  scene.updateMatrixWorld()
  const mirror = garden.children.find((obj) => obj.isReflector)
  const surface = garden.getObjectByName('Outdoor pool surface')
  const a = new T.Box3().setFromObject(mirror)
  const b = new T.Box3().setFromObject(surface)
  assert.ok(a.min.distanceTo(b.min) < 0.002 && a.max.distanceTo(b.max) < 0.002)
  const camera = new T.PerspectiveCamera(65, 1.6, 0.05, 300)
  let draws = 0
  const renderer = {
    state: { buffers: { depth: { setMask() {} } } },
    getRenderTarget() {},
    setRenderTarget() {},
    autoClear: true,
    xr: { enabled: false },
    shadowMap: { autoUpdate: true },
    render() {
      draws++
      assert.equal(mirror.visible, false)
    }
  }
  function frame(x) {
    camera.position.set(x, 2, 4)
    camera.lookAt(22.5, 0.39, -4)
    camera.updateMatrixWorld()
    mirror.onBeforeRender(renderer, scene, camera)
  }
  frame(0)
  assert.equal(draws, 0)
  frame(22)
  frame(22)
  assert.equal(draws, 1)
  frame(23)
  assert.equal(draws, 2)
  assert.equal(renderer.shadowMap.autoUpdate, true)
  restore()
  assert.equal(mirror.parent, null)
})

test('seat centre sits above its welt with finite normals and texture coordinates', async () => {
  const { paddedBox } = await import('../photo/textiles.js')
  const pad = paddedBox(0.78, 0.2, 0.645, 0.072, 1)
  pad.computeBoundingBox()
  assert.ok(pad.boundingBox.max.y > 0.12 && pad.boundingBox.max.y < 0.15)
  for (const attribute of Object.values(pad.attributes)) assert.ok(attribute.array.every(Number.isFinite))
})
