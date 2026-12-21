import assert from 'node:assert/strict'
import test from 'node:test'
import { Group } from 'three'
import { parking, terraceSeat } from '../photo/forecourt.js'
import { cars } from '../photo/cars.js'
import { bearing, level, walkingLevel } from '../photo/terrain.js'
import { boundary, dividerHeight } from '../photo/boundary.js'
import { addDeerFence, fenceHeight } from '../photo/deer-fence.js'
import { addGates } from '../photo/gates.js'

test('the four vehicles fit on the east gravel with room between mirrors', () => {
  assert.deepEqual(parking.map(p => p.kind).sort(), ['discovery', 'macan', 'mini', 'velar'])
  const bounds = parking.map(({ kind, x, z, yaw }) => {
    const { length, width } = cars[kind]
    const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw))
    const mirrors = width + .34
    const dx = (mirrors * c + length * s) / 2, dz = (length * c + mirrors * s) / 2
    assert.ok(bearing(x, z)[1] > 0)
    assert.ok(z - dz > 19.93 && z + dz < 26.13, kind)
    assert.ok(x - dx > -49.31 && x + dx < -22.51, kind)
    assert.equal(walkingLevel(x, z), -.15)
    return [x - dx, x + dx]
  }).sort(([a], [b]) => a - b)
  for (let i = 1; i < bounds.length; i++) assert.ok(bounds[i][0] - bounds[i - 1][1] > .65)
})

test('the seated poodle faces map west from the top terrace', () => {
  const { x, z, yaw } = terraceSeat
  const [n, e] = bearing(x, z)
  const [aheadN, aheadE] = bearing(x - Math.sin(yaw), z - Math.cos(yaw))
  assert.ok(Math.abs(aheadN - n) < 1e-6)
  assert.ok(Math.abs(aheadE - e + 1) < 1e-6)
  assert.ok(x > -37.16 && x < -33.59 && z > -14.65 && z < -12)
  assert.equal(walkingLevel(x, z), -.15)
})

test('the gateposts terminate the fence on each side of the entrance', () => {
  const entry = addGates(new Group())
  assert.equal(boundary[0][0], entry.position.x)
  assert.equal(boundary.at(-1)[0], entry.position.x)
  assert.ok(boundary[0][1] < 11 && boundary.at(-1)[1] > 15.85)
  assert.equal(dividerHeight, 12 * .3048)
  // No fence crosses the gravel drive between the road and the house.
  for (const [x, z] of boundary) if (x < -49.3) assert.ok(z < 11 || z > 15.85)
})

test('deer mesh follows the bank and lower lawn at six feet without closing across the gates', () => {
  const group = new Group()
  addDeerFence(group, boundary)
  const wire = group.children.find(child => child.material.transparent)
  const p = wire.geometry.getAttribute('position')
  assert.equal(fenceHeight, 6 * .3048)
  // The second half forms the horizontal face of the tension wire.
  const net = p.count / 2
  for (let i = 0; i < net; i += 2) {
    const x = p.getX(i), z = p.getZ(i)
    assert.ok(Math.abs(p.getY(i) - level(x, z)) < .0001)
    assert.ok(Math.abs(p.getY(i + 1) - p.getY(i) - fenceHeight) < .0001)
    assert.equal(p.getY(net + i), p.getY(i + 1))
    if (i > 0) assert.ok(Math.hypot(x - p.getX(i - 2), z - p.getZ(i - 2)) < .56)
  }
  assert.equal(wire.geometry.index.count, (net / 2 - 1) * 12)
})
