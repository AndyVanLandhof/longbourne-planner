import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferGeometry, Float32BufferAttribute, PlaneGeometry } from 'three'
import { dress, existingCover, mapAperture } from '../photo/aperture.js'

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-5, `Expected ${expected}, got ${actual}`)
}

test('the angled bay uses a continuous frame across panes and excludes masonry', () => {
  const g = new BufferGeometry()
  const angle = 52.07 * Math.PI / 180
  const x = Math.cos(angle), z = Math.sin(angle)
  const points = [-30, -1, -18] // unreferenced vertex of the surrounding wall
  for (const u of [-.5, -.02, .02, .5]) {
    for (const y of [.1, 2.7]) points.push(-42 + u * x, y, -12 + u * z)
  }
  g.setAttribute('position', new Float32BufferAttribute(points, 3))
  g.setIndex([1, 2, 3, 3, 2, 4, 5, 7, 6, 7, 8, 6])
  const uv = new Float32BufferAttribute(new Float32Array(18).fill(.3), 2)
  g.setAttribute('uv', uv)
  mapAperture(g)
  const { opening, across } = g.attributes
  for (const i of g.index.array) {
    near(across.getX(i), x)
    near(across.getY(i), z)
    near(opening.getX(i), [-.5, -.02, .02, .5][Math.floor((i - 1) / 2)])
    near(opening.getY(i), i % 2 ? -1.3 : 1.3)
    near(opening.getZ(i), 1)
    near(opening.getW(i), 2.6)
  }
  mapAperture(g)
  assert.equal(g.attributes.opening, opening)
  assert.equal(g.attributes.across, across)
  assert.equal(g.attributes.uv, uv)
  assert.ok(uv.array.every(v => v === Math.fround(.3)))
})

test('non-indexed return glazing uses the Z axis and ignores a horizontal cap', () => {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute([
    0, 0, 0, 2, 0, 1, 0, 0, 1,
    0, 0, 0, 0, 0, 1, 0, .8, 1
  ], 3))
  mapAperture(g)
  near(g.attributes.across.getX(0), 0)
  near(g.attributes.across.getY(0), 1)
  near(g.attributes.opening.getZ(0), 1)
  near(g.attributes.opening.getW(0), .8)
})

test('empty or collapsed geometry produces no invalid shader inputs', () => {
  const g = new BufferGeometry()
  mapAperture(g)
  g.setAttribute('position', new Float32BufferAttribute(new Float32Array(9), 3))
  mapAperture(g)
  const { opening, across } = g.attributes
  assert.ok(opening.array.every(Number.isFinite))
  assert.ok(opening.getZ(0) > 0 && opening.getW(0) > 0)
  near(Math.hypot(across.getX(0), across.getY(0)), 1)
})

test('repeated bay lights retain individual dressings without changing the shared mesh', () => {
  const shared = new PlaneGeometry(1, 1.87)
  const north = dress(shared.clone(), existingCover('WD-203', { x: -27 }))
  const south = dress(shared.clone(), existingCover('WD-203', { x: -44 }))
  assert.equal(shared.getAttribute('cover'), undefined)
  for (const i of north.index.array) {
    const a = north.getAttribute('cover'), b = south.getAttribute('cover')
    assert.ok(a.getX(i) + a.getY(i) >= 1)
    assert.ok(b.getX(i) + b.getY(i) < 1)
    near(b.getZ(i), .12)
  }
})

test('conservatory lights, fanlights and barn glazing have no coverings', () => {
  for (const id of ['WD-107', 'WD-108', 'DR-606', 'WD-501', 'DR-04', 'WD-02', 'WD-L02']) {
    assert.equal(existingCover(id, {}), undefined)
  }
  const clear = dress(new PlaneGeometry(.5, 1.7))
  assert.ok(clear.getAttribute('cover').array.every(value => value === 0))
})
