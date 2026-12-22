import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial, Raycaster, Vector3 } from 'three'
import { addPoolGarden, pool, supersededGarden } from '../photo/pool-garden.js'
import { level, walkingLevel } from '../photo/terrain.js'

test('the 15 m outdoor basin sits below uninterrupted paving on all four sides', () => {
  const materials = {}
  for (const name of ['brick', 'paving', 'tiles']) materials[name] = new MeshStandardMaterial({ name })
  const garden = addPoolGarden(new Group(), materials)
  const water = garden.children.find((m) => m.material.transparent)
  const size = new Box3().setFromObject(water).getSize(new Vector3())
  assert.ok(Math.abs(size.x - 15) < 0.001 && Math.abs(size.z - 5) < 0.001)
  function surface(x, z) {
    return new Raycaster(new Vector3(x, 3, z), new Vector3(0, -1, 0)).intersectObject(garden)[0]
  }
  for (const [x, z] of [
    [17.5, -3.5],
    [35, -2],
    [25, -7],
    [25, 0]
  ]) {
    const hit = surface(x, z)
    assert.equal(hit.object.material, materials.paving)
    assert.ok(Math.abs(hit.point.y - walkingLevel(x, z)) < 0.001)
  }
  const centre = surface(26, -3.5)
  assert.equal(centre.object, water)
  assert.ok(centre.point.y < pool.deck)
  assert.ok(surface(33, -3.5).point.y > pool.deck)
})

test('the NE plots revert to pasture while the west lawn and access remain raised', () => {
  for (const [x, z] of [
    [6, 17],
    [27, 18],
    [34, 30]
  ])
    assert.equal(walkingLevel(x, z), level(x, z))
  assert.equal(walkingLevel(21, -11), pool.deck)
  function slab(x, z) {
    const m = new Mesh(new BoxGeometry(10, 0.3, 10))
    m.position.set(x, 0.34, z)
    m.userData = { layer: 'A_FLOOR', type: 'Slab' }
    return supersededGarden(m)
  }
  assert.equal(slab(26, 18), true)
  assert.equal(slab(26, -3), true)
  assert.equal(slab(26, -20), false)
})
