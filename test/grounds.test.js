import assert from 'node:assert/strict'
import test from 'node:test'
import { Group } from 'three'
import { parking, terraceSeat } from '../photo/forecourt.js'
import { cars } from '../photo/cars.js'
import { bearing, lawnLevel, walkingLevel } from '../photo/terrain.js'
import { fenceRuns, westRun, northRun } from '../photo/fence-route.js'
import { dividerHeight } from '../photo/boundary.js'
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

test('the drive gates sit on the slope and both field runs leave the entrance clear', () => {
  const entry = addGates(new Group())
  assert.equal(entry.position.y, walkingLevel(entry.position.x, 14))
  assert.equal(dividerHeight, 12 * .3048)
  assert.equal(fenceRuns.length, 2)
  assert.ok(westRun.every(([x, z]) => z < -65 && bearing(x, z)[1] < 0))
  assert.ok(northRun.every(([x, z]) => x > -13 && (x > 11.9 || z > 11.63)))
  assert.ok(Math.min(...westRun.map(p => p[1])) < -160)
  assert.ok(northRun[0][0] > 100)
})

test('the two open six-foot nets follow the ground, with separate matching map lines', () => {
  const group = new Group()
  const guide = addDeerFence(group, fenceRuns)
  const wires = group.children.filter(child => child.material?.transparent)
  assert.equal(wires.length, 2)
  assert.equal(guide.visible, false)
  assert.equal(guide.children.length, 2)
  assert.equal(fenceHeight, 6 * .3048)
  for (const [run, wire] of wires.entries()) {
    const path = fenceRuns[run]
    const line = guide.children[run].geometry
    assert.equal(line.attributes.instanceStart.count, path.length - 1)
    const p = wire.geometry.getAttribute('position')
    // The second half forms the horizontal face of the tension wire.
    const net = p.count / 2
    for (const [i, [x, z]] of [[0, path[0]], [net - 2, path.at(-1)]]) {
      assert.ok(Math.hypot(p.getX(i) - x, p.getZ(i) - z) < .001)
    }
    for (let i = 0; i < net; i += 2) {
      const x = p.getX(i), z = p.getZ(i)
      assert.ok(Math.abs(p.getY(i) - lawnLevel(x, z)) < .0001)
      assert.ok(Math.abs(p.getY(i + 1) - p.getY(i) - fenceHeight) < .0001)
      assert.equal(p.getY(net + i), p.getY(i + 1))
      if (i > 0) assert.ok(Math.hypot(x - p.getX(i - 2), z - p.getZ(i - 2)) < .56)
    }
    assert.equal(wire.geometry.index.count, (net / 2 - 1) * 12)
  }
})
