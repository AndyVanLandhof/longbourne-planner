import assert from 'node:assert/strict'
import test from 'node:test'
import { bearing, crest, fromBearing, level, walkingLevel, westEdge } from '../photo/terrain.js'

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-6, `Expected ${expected}, got ${actual}`)
}

test('the overhead map and the model share a house centre and compass axes', () => {
  const [n, e] = bearing(-35.386, -3.683)
  near(n, 0)
  near(e, 0)
  for (const [x, z] of [[-88, 14], [60, -33], [540, 470]]) {
    const [u, v] = fromBearing(...bearing(x, z))
    near(u, x)
    near(v, z)
  }
  assert.ok(bearing(-88, 14)[1] > 0, 'drive entrance is east of the house')
  assert.ok(bearing(60, -33)[0] > 0, 'copse is north of the house')
})

test('garden, bank and drive meet the existing levels', () => {
  near(level(-35, -25), -1.578)
  near(level(-10, -18), -.218)
  near(level(25, 0), .422)
  near(level(-88, 14), -.218)
  near(walkingLevel(-35, -3), 0)
  near(walkingLevel(0, 4), 0)
})

test('the camera and the west field descend together at ten degrees', () => {
  for (const x of [-35, 0]) {
    const edge = westEdge(x)
    const fall = level(x, edge - 10) - level(x, edge - 65)
    near(Math.atan(fall / 55) * 180 / Math.PI, 10)
    near(walkingLevel(x, edge - 65), level(x, edge - 65))
  }
})

test('the ground rises gently to the north and north-east before the wooded ridge', () => {
  for (const ratio of [0, 1]) {
    const rise = level(...fromBearing(160, 160 * ratio)) - level(...fromBearing(90, 90 * ratio))
    assert.ok(rise > 0 && rise < 5)
  }
  near(level(...fromBearing(crest(0), 0)), 91.44)
})
