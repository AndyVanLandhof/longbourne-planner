import assert from 'node:assert/strict'
import test from 'node:test'
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three'
import { timberOption } from '../photo/timber.js'

// Only the owner of a BIM element has its identity. Its children may split
// the same wall into masonry, glass and other material groups.
function wall(model, prefix, name, layer = 'A_WALL_PROP') {
  const owner = new Group()
  owner.userData = { guid: prefix + '-0000-0000-0000-000000000000', type: 'Wall', layer, id: 'Wall-040' }
  const geometry = new BoxGeometry(3, 2.4, .4).translate(0, 1.2, -5)
  geometry.computeBoundingBox()
  const material = new MeshStandardMaterial({ name })
  const mesh = new Mesh(geometry, material)
  owner.add(mesh)
  model.add(owner)
  return { mesh, owner, geometry, material }
}

function unchanged({ mesh, owner, geometry, material }) {
  assert.equal(mesh.parent, owner)
  assert.equal(mesh.geometry, geometry)
  assert.equal(mesh.material, material)
}

test('the barn switches in place and restores the exact masonry without affecting other walls', () => {
  const model = new Group()
  const gable = wall(model, '7FB4FB8C', 'gable')
  const side = wall(model, '25D6EF99', 'flint')
  const house = wall(model, 'DEADBEEF', 'brick', 'A_WALL_EXG')
  const interior = wall(model, '00000001', 'flint')
  const panes = new Mesh(gable.geometry, new MeshStandardMaterial({ name: 'glass' }))
  const glass = panes.material
  gable.owner.add(panes)
  const original = gable.geometry.attributes.position.array.slice()
  const option = timberOption(model)

  for (const enabled of [false, true, true, false, true, false]) {
    option.set(enabled)
    for (const part of [gable, side]) {
      assert.equal(part.mesh.parent, part.owner)
      assert.equal(part.mesh.geometry !== part.geometry, enabled)
      assert.equal(part.mesh.material !== part.material, enabled)
    }
    unchanged(house)
    unchanged(interior)
    assert.equal(panes.material, glass)
    assert.equal(panes.geometry, gable.geometry)
    assert.deepEqual(gable.geometry.attributes.position.array, original)
  }
  option.dispose()
})

test('horizontal laps project out from the west gable and leave the interior face flush', () => {
  const model = new Group()
  const { mesh, geometry } = wall(model, '7FB4FB8C', 'gable')
  const option = timberOption(model)
  option.set(true)
  const { min, max } = geometry.boundingBox
  const { position, normal, uv } = mesh.geometry.attributes
  for (const attribute of [position, normal, uv]) assert.ok(attribute.array.every(Number.isFinite))

  // Both edges must have the same raised lips, at successive heights.
  const left = new Set(), right = new Set()
  let inside = 0
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i)
    if (z > max.z - .01) {
      assert.ok(Math.abs(z - max.z) < 1e-5)
      inside++
    }
    if (z >= min.z - .01) continue
    const mm = Math.round(position.getY(i) * 1000)
    if (Math.abs(x - min.x) < 1e-5) left.add(mm)
    if (Math.abs(x - max.x) < 1e-5) right.add(mm)
  }
  assert.ok(inside >= 4)
  assert.ok(left.size >= 12)
  assert.deepEqual(left, right)
  option.dispose()
})

test('disposing the option releases the timber resources and leaves the source mesh usable', () => {
  const model = new Group()
  const part = wall(model, '7FB4FB8C', 'gable')
  const option = timberOption(model)
  const released = new Set()
  const observe = item => item.addEventListener('dispose', () => released.add(item))
  observe(part.geometry)
  observe(part.material)
  option.set(true)
  const { geometry, material } = part.mesh
  const maps = Object.values(material).filter(item => item?.isTexture)
  assert.ok(maps.length > 0)
  const timber = new Set([geometry, material, ...maps])
  for (const item of timber) observe(item)
  option.set(false)
  option.dispose()
  unchanged(part)
  assert.equal(released.size, timber.size)
  for (const item of timber) assert.ok(released.has(item))
})

test('an unused option can be disposed before its first timber preview', () => {
  const model = new Group()
  const part = wall(model, '7FB4FB8C', 'gable')
  timberOption(model).dispose()
  unchanged(part)
})

test('the spring loggia stays in house brick while the barn switches to timber', () => {
  const model = new Group()
  const barn = wall(model, '7FB4FB8C', 'gable')
  const loggia = ['804D5C41', 'A2A4366F', 'CFCBF93A'].map(id => wall(model, id, 'flint'))
  const option = timberOption(model)
  for (const enhanced of [true, false, true]) {
    option.set(true, enhanced)
    assert.equal(barn.mesh.material, option.material)
    for (const item of loggia) {
      if (enhanced) unchanged(item)
      else assert.equal(item.mesh.material, option.material)
    }
  }
  option.set(false, true)
  unchanged(barn)
  option.dispose()
})
