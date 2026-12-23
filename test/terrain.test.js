import assert from 'node:assert/strict'
import test from 'node:test'
import { bearing, fromBearing, level, walkingLevel, westEdge } from '../photo/terrain.js'
import { crest, hanger, mapBearing, houseDatum } from '../photo/relief.js'
import { laneBends, woods } from '../photo/district.js'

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
  near(level(-49.3, 14), -.218)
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

test('the wooded face runs south-west to north-east and flattens into the plateau', () => {
  for (const [e, foot, top] of [[-390, 278, 512], [0, 503, 776], [270, 763, 952]]) {
    const at = n => level(...fromBearing(n,e)) + houseDatum
    assert.ok(Math.abs(crest(e) - top) < 20)
    assert.ok(at(foot) > 120 && at(foot) < 140)
    assert.ok(at(top) >= 210 && at(top) <= 225)
    assert.ok(at(top + 175) > 195)
    assert.equal(hanger((foot + top) / 2, e), 1)
    assert.equal(hanger(foot - 60, e), 0)
  }
})

test('Home Copse rises above the house, the western hollow and Soal Farm', () => {
  const height = (u,v) => level(...fromBearing(...mapBearing(u,v))) + houseDatum
  const home = height(850,736)
  assert.ok(home > houseDatum && home < houseDatum + 6)
  assert.ok(height(750,845) < 101 && height(575,845) > 109)
  assert.ok(height(1100,845) < 101 && height(1260,845) < 95)
  assert.ok(height(905,1030) < 100)
  const [n,e] = bearing(...woods[0][0])
  assert.ok(n > 40 && n < 55 && e < -60 && e > -80)
})

test('Lythe Lane bends past the gate, then turns towards the foot of the scarp', () => {
  const path = laneBends.map(p => bearing(...p))
  const [south, east] = path[0], [north, west] = path.at(-1)
  assert.ok(south < -240 && east > 240)
  assert.ok(path.some(([n,e]) => Math.abs(n) < 5 && e > 40 && e < 55))
  assert.ok(path.some(([n,e]) => n > 140 && e > 55))
  assert.ok(north > 420 && west < -90 && hanger(north, west) > 0)
})

test('walking surfaces follow the court, loggia, terrace steps and lower lawn', () => {
  near(walkingLevel(-78.5, 14), -.15 - 29.2 / 30)
  near(walkingLevel(-35, 14), -.15)
  near(walkingLevel(-14.6, -4.96), -.02)
  near(walkingLevel(.9, -9.88), 0)
  near(walkingLevel(-3.5, -21), -.15)
  near(walkingLevel(22, -15), .49)
  near(walkingLevel(-35.4, -14.8), -.15)
  near(walkingLevel(-35.4, -17.4), -1.578)
  for (const [x, top] of [[-35.4, -15.1], [-50, -1.25]]) {
    let previous = walkingLevel(x, top)
    for (let i = 1; i <= 25; i++) {
      const y = walkingLevel(x, top - i * .1)
      assert.ok(y <= previous && previous - y < .1)
      previous = y
    }
    near(previous, -1.578)
  }
})

test('the drive falls gently from the level court through the gates to the lane', () => {
  const start = walkingLevel(-49.3, 14)
  near(start, walkingLevel(-35, 14))
  for (let i = 0; i <= 392; i++) {
    const x = -49.3 - i / 10
    const surface = start - i / 300
    for (const z of [12.3, 14, 15.7]) {
      near(walkingLevel(x, z), surface)
      near(level(x, z), surface - .068)
    }
    near(level(x, 10.12), level(x, 17.93))
  }
  near(walkingLevel(-78.5, 11.5), walkingLevel(-78.5, 14))
})

test('the garden meets the mapped fields continuously along every bearing', () => {
  for (let degrees = 0; degrees < 360; degrees += 5) {
    const a = degrees * Math.PI / 180
    const height = r => level(...fromBearing(r * Math.cos(a), r * Math.sin(a)))
    let last = height(115)
    for (let r = 116; r <= 215; r++) {
      const y = height(r)
      assert.ok(Math.abs(y - last) < .35, `Step at ${degrees}°, ${r} m`)
      last = y
    }
  }
})
