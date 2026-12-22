import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial, Raycaster, Vector3 } from 'three'
import { addPoolGarden, pool, supersededGarden } from '../photo/pool-garden.js'
import { northRun, poolFenceZ } from '../photo/fence-route.js'
import { level, walkingLevel } from '../photo/terrain.js'

test('the 15 m outdoor basin sits below uninterrupted paving on all four sides', () => {
  const materials = {}
  for (const name of ['brick', 'paving', 'tiles']) materials[name] = new MeshStandardMaterial({ name })
  const garden = addPoolGarden(new Group(), materials)
  const water = garden.children.find((m) => m.material.transparent)
  const size = new Box3().setFromObject(water).getSize(new Vector3())
  assert.ok(Math.abs(size.x - 5) < 0.001 && Math.abs(size.z - 15) < 0.001)
  function surface(x, z) {
    return new Raycaster(new Vector3(x, 3, z), new Vector3(0, -1, 0)).intersectObject(garden)[0]
  }
  for (const [x, z] of [
    [17.5, -3.5],
    [26, -2],
    [22, -12.5],
    [22, 4.5]
  ]) {
    const hit = surface(x, z)
    assert.equal(hit.object.material, materials.paving)
    assert.ok(Math.abs(hit.point.y - walkingLevel(x, z)) < 0.001)
  }
  const centre = surface(22.5, -4.3)
  assert.equal(centre.object, water)
  assert.ok(centre.point.y < pool.deck)
  assert.ok(surface(22.5, -11.2).point.y > pool.deck)

  // At the barn threshold the view of the water must clear the coping.
  const eye = new Vector3(5.1, walkingLevel(5.1, -11.58) + 1.65, -11.58)
  const sightline = new Vector3(24.4, centre.point.y, -4.3).sub(eye).normalize()
  const first = new Raycaster(eye, sightline).intersectObject(garden)[0]
  assert.equal(first.object, water)
  const roof = garden.children.find((m) => m.material === materials.tiles)
  assert.ok(new Box3().setFromObject(roof).min.x > pool.north)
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
    const m = new Mesh(new BoxGeometry(20.4, 0.3, 10))
    m.position.set(x, 0.34, z)
    m.userData = { layer: 'A_FLOOR', type: 'Slab' }
    return supersededGarden(m)
  }
  assert.equal(slab(26.38, 18), true)
  assert.equal(slab(26.38, -3), true)
  assert.equal(slab(26.38, -20), true)
})

test('the grade meets the back of the north wall and rises towards the copse', () => {
  for (const z of [-13, -4, 4]) {
    assert.ok(level(31.53, z) < pool.deck)
    const soil = level(31.83, z)
    assert.ok(soil > pool.deck && soil < 2.35)
    assert.equal(walkingLevel(32, z), level(32, z))
    assert.ok(level(40, z) > soil && level(52, z) > level(40, z))
  }
})

test('east brickwork stays straight against the fence and the western outlook is clear', () => {
  const materials = {}
  for (const name of ['brick', 'paving', 'tiles']) materials[name] = new MeshStandardMaterial({ name })
  const garden = addPoolGarden(new Group(), materials)
  const brick = garden.children.find((m) => m.material === materials.brick)
  const edge = poolFenceZ
  const start = northRun.findIndex(([x]) => x === 31.83)
  assert.deepEqual(northRun.slice(start, start + 2), [[31.83, edge], [15.89, edge]])
  for (const x of [16, 17.9, 20, 21.9, 27, 31.4]) {
    const wall = new Raycaster(new Vector3(x, 1.5, edge + 1), new Vector3(0, 0, -1)).intersectObject(brick)[0]
    assert.ok(Math.abs(wall.point.z - (edge - 0.08)) < 0.001)
    const flags = new Raycaster(new Vector3(x, 1, edge - 0.4), new Vector3(0, -1, 0)).intersectObject(garden)[0]
    assert.equal(flags.object.material, materials.paving)
    assert.ok(Math.abs(flags.point.y - walkingLevel(x, edge - 0.4)) < 0.001)
  }
  const west = new Raycaster(new Vector3(23, 1.55, 5.6), new Vector3(0, 0, -1))
  assert.equal(west.intersectObject(garden).length, 0)
})
