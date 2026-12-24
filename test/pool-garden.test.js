import { northFace, southFace, wallHeight, stairGaps, thickness } from '../photo/pool-boundary.js'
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

  // The former sightline through the hedge is now screened by brick.
  const eye = new Vector3(5.1, walkingLevel(5.1, -11.58) + 1.65, -11.58)
  const sightline = new Vector3(24.4, centre.point.y, -4.3).sub(eye).normalize()
  const first = new Raycaster(eye, sightline).intersectObject(garden)[0]
  assert.equal(first.object.material.name, 'brick')
  assert.ok(Math.abs(first.point.x - southFace) < 0.001)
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
    assert.ok(level(northFace(z) - thickness, z) < pool.deck)
    const soil = level(northFace(z), z)
    assert.ok(soil > pool.deck && soil < 2.35)
    assert.equal(walkingLevel(32, z), pool.deck)
    assert.equal(walkingLevel(35, z), level(35, z))
    assert.ok(level(40, z) > soil && level(52, z) > level(40, z))
  }
})

test('east brickwork stays straight against the fence and the western outlook is clear', () => {
  const materials = {}
  for (const name of ['brick', 'paving', 'tiles']) materials[name] = new MeshStandardMaterial({ name })
  const garden = addPoolGarden(new Group(), materials)
  const brick = garden.children.find((m) => m.material === materials.brick)
  const edge = poolFenceZ
  const start = northRun.findIndex(([x]) => x === northFace(edge))
  assert.deepEqual(northRun.slice(start, start + 2), [
    [northFace(edge), edge],
    [southFace, edge]
  ])
  for (const x of [16.4, 17.9, 20, 21.9, 27, 31.4, 34]) {
    const wall = new Raycaster(new Vector3(x, 1.5, edge + 1), new Vector3(0, 0, -1)).intersectObject(brick)[0]
    assert.ok(Math.abs(wall.point.z - (edge - 0.08)) < 0.001)
    const flags = new Raycaster(new Vector3(x, 1, edge - 0.4), new Vector3(0, -1, 0)).intersectObject(garden)[0]
    assert.equal(flags.object.material, materials.paving)
    assert.ok(Math.abs(flags.point.y - walkingLevel(x, edge - 0.4)) < 0.001)
  }
  const west = new Raycaster(new Vector3(23, 1.55, 5.6), new Vector3(0, 0, -1))
  assert.equal(west.intersectObject(garden).length, 0)
})

test('the northern brick face follows the yellow line with both stair arches clear', () => {
  const materials = {}
  for (const name of ['brick', 'paving', 'tiles']) materials[name] = new MeshStandardMaterial({ name })
  const garden = addPoolGarden(new Group(), materials)
  const along = (x, y, z, dir) => new Raycaster(new Vector3(x, y, z), new Vector3(dir, 0, 0)).intersectObject(garden)[0]
  for (const z of [-14, -9, -4, 0, 4, 8]) {
    const hit = along(39, 1.8, z, -1)
    assert.equal(hit.object.material.name, 'brick')
    assert.ok(Math.abs(hit.point.x - northFace(z)) < 0.001)
  }
  for (const [a, b] of stairGaps) {
    for (const z of [a + 0.04, (a + b) / 2, b - 0.04]) {
      assert.ok(along(14, pool.deck + 1.9, z, 1).point.x > 16.3)
      assert.ok(along(14, pool.deck + 2.33, z, 1).point.x <= 16)
      assert.equal(walkingLevel(15.89, z), pool.deck)
      assert.ok(walkingLevel(15.55, z) > walkingLevel(15.25, z))
    }
  }
  for (const z of [-13.4, -8, -5, 0, 4, 7.5]) {
    const wall = new Raycaster(new Vector3(16.04, 4, z), new Vector3(0, -1, 0)).intersectObject(garden)[0]
    assert.ok(Math.abs(wall.point.y - (pool.deck + wallHeight)) < 0.001)
  }
})
