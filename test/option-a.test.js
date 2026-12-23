import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { BoxGeometry, Group, Mesh, Raycaster, Vector3 } from 'three'
import { clearPoolScheme, optionA } from '../photo/option-a.js'
import { neutralCream } from '../photo/interior-finishes.js'
import { rooms } from '../photo/scenes.js'
import { navigation } from '../photo/navigation.js'
import { walkingLevel } from '../photo/terrain.js'

test('the pool retrofit retains the shell, basement staircase and loggia furnishings', () => {
  const model = new Group()
  function element(layer, guid, x = 0, z = 0) {
    const mesh = new Mesh(new BoxGeometry())
    mesh.position.set(x, 0.5, z)
    mesh.userData = { layer, guid }
    model.add(mesh)
    return mesh
  }
  const retained = [
    element('A_WALL_PROP', '89A52D34'),
    element('A_STAIRS'),
    element('A_INTERNAL FURNITURE', '', -6, -3)
  ]
  const replaced = [
    element('A_POND'),
    element('A_SANITARYWARE'),
    element('A_INTERNAL FURNITURE', '', 6, 2),
    element('A_WALL_PROP', '580320E3')
  ]
  clearPoolScheme(model)
  for (const n of retained) assert.ok(n.visible)
  for (const n of replaced) assert.ok(!n.visible)
})

test('each illustration has an eye-level Walk viewpoint and a menu entry', async (t) => {
  const markup = await readFile(new URL('../photo/view.html', import.meta.url), 'utf8')
  const nodes = new Map()
  const root = {
    querySelector(id) {
      if (!nodes.has(id)) nodes.set(id, { dataset: {}, clientWidth: 1200, clientHeight: 800 })
      return nodes.get(id)
    },
    querySelectorAll: () => []
  }
  globalThis.window = {}
  globalThis.document = {}
  globalThis.matchMedia = () => ({ matches: false })
  t.after(() => {
    delete globalThis.window
    delete globalThis.document
    delete globalThis.matchMedia
  })
  root.querySelector('#planting').checked = true
  const nav = navigation(root, { on() {}, schedule() {}, clear() {}, onPlace() {} })
  for (const name of Object.keys(rooms)) {
    assert.ok(markup.includes('<option value="' + name + '">'), name)
    nav.setView(name)
    assert.equal(root.querySelector('#viewpoint').value, name)
    assert.equal(root.querySelector('#model-stage').dataset.mode, 'walk')
    const { x, y, z } = nav.camera.position
    assert.equal(y, walkingLevel(x, z) + 1.65)
  }
  nav.dispose()
})

test('the hall bridges the old pool, the simulator sits on the ground floor and the spa has a recessed basin', (t) => {
  const ctx = {
    fillRect() {},
    drawImage() {},
    strokeRect() {},
    beginPath() {},
    moveTo() {},
    quadraticCurveTo() {},
    stroke() {},
    createRadialGradient: () => ({ addColorStop() {} })
  }
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  t.after(() => {
    delete globalThis.document
  })
  const model = optionA()
  model.updateMatrixWorld()
  const library = model.getObjectByName('Sitting room')
  const beams = library.children.find(m => m.material.name === 'Natural oak beams').material
  assert.ok(beams.map && beams.bumpMap)
  assert.ok(beams.roughness >= .85)
  assert.ok(library.children.some(m => m.material.map && m.material.color.getHex() === 0xc39062))
  const walls = []
  model.traverse(node => {
    const m = node.material
    if (m?.name === 'Cream plaster' || m?.userData.linkFinish === 'lime') walls.push(m)
  })
  assert.ok(walls.length >= 3)
  for (const wall of walls) {
    assert.equal(wall.color.getHex(), neutralCream)
    assert.equal(wall.map, null)
    assert.equal(wall.bumpMap, null)
  }
  function down(x, z) {
    const cast = new Raycaster(new Vector3(x, 1.65, z), new Vector3(0, -1, 0))
    return cast.intersectObject(model).filter((h) => !h.object.material.isMeshBasicMaterial)
  }
  assert.ok(Math.abs(down(-0.84, -4.86)[0].point.y - 0.02) < 0.001)
  // The link finish stops at the stair guard. No floor or handrail
  // should bridge the flight, and the walking line must remain clear.
  const passage = model.getObjectByName('Glazed link')
  assert.equal(down(-11, 0.41)[0].object.material.userData.linkFinish, 'stone')
  assert.equal(down(-11, 2.8).length, 0)
  const along = new Raycaster(new Vector3(-14.94, 1.65, 0.41), new Vector3(1, 0, 0), 0, 11)
  assert.equal(along.intersectObject(passage).length, 0)
  for (const x of [-13.407, -9.707, -6.007]) {
    const opening = new Raycaster(new Vector3(x, 1.65, 0.41), new Vector3(0, 0, -1), 0, 2)
    assert.equal(opening.intersectObject(passage).length, 0)
    opening.ray.origin.y = 2.19
    assert.equal(opening.intersectObject(passage)[0].object.material.userData.linkFinish, 'lime')
  }
  assert.equal(down(-3.6, 4.45)[0].object.parent.name, 'Golf simulator')
  const pool = down(8.8, 3)
  assert.ok(pool[0].object.material.transparent)
  assert.ok(Math.abs(pool[0].point.y) < 0.02)
  assert.ok(pool.some((hit) => hit.point.y < -1))
  assert.equal(model.children.filter((node) => node.isSpotLight && node.castShadow).length, 2)
})

test('soft furnishings batch with the room meshes and follow the furniture edges', async () => {
  const { cushion, curtain, throwOver } = await import('../photo/textiles.js')
  const pieces = [cushion()]
  const add = (geometry, material, x, y, z) => pieces.push(geometry.translate(x, y, z))
  curtain(add, {}, 4.78, -6.83)
  throwOver(add, {}, 5.29, 0.604, 0, 0.413, 0.735, 0.167)
  for (const g of pieces) {
    assert.equal(g.index, null)
    for (const attr of ['position', 'normal', 'uv']) assert.ok(g.attributes[attr].array.every(Number.isFinite))
    g.computeBoundingBox()
  }
  assert.ok(pieces[1].boundingBox.min.y > 0)
  assert.ok(pieces[2].boundingBox.max.z > 0.735)
  assert.ok(pieces[2].boundingBox.min.y < 0.42)
  assert.ok(
    pieces.slice(3).every((g) => g.boundingBox.min.y > 0 && g.boundingBox.min.y < pieces[2].boundingBox.min.y)
  )
})
