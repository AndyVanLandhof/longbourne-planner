import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Raycaster, Vector3 } from 'three'
import { farmTurn } from '../photo/district.js'
import { addLane, centre, farmDistance, onRoute } from '../photo/lane.js'
import { bearing, level } from '../photo/terrain.js'

function point(d) {
  return centre.getPointAt((farmDistance + d) / centre.getLength())
}

test('Lythe Lane runs nearly straight to Lythe Farm and clears the BIM cottage', () => {
  const turn = point(0)
  assert.ok(Math.hypot(turn.x - farmTurn[0], turn.z - farmTurn[1]) < .01)
  const start = point(-170)
  const axis = turn.clone().sub(start).normalize()
  const corner = new Vector3(-26.16, 0, 64.08) // projecting roof corner in the original BIM
  let east = -Infinity
  for (let d = -170; d <= 0; d++) {
    const p = point(d)
    const distance = Math.abs((p.z - start.z) * axis.x - (p.x - start.x) * axis.z)
    assert.ok(p.distanceTo(corner) > 5, 'allow for the eaves and inside hedge')
    const e = bearing(p.x, p.z)[1]
    if (d < -5) assert.ok(e > east - .02, 'no westward dogleg by the cottage')
    east = e
    assert.ok(distance < 4.5, `off axis by ${distance} m at ${d}`)
  }
})

test('the path swings west, east and west again on its climb to the trees', () => {
  const path = [0, 180, 230, 340].map(point)
  const [farm, bend, turn, wood] = path.map(p => bearing(p.x, p.z)[1])
  assert.ok(farm > bend && turn > bend && wood < turn)
  assert.ok(level(path[3].x, path[3].z) - level(path[0].x, path[0].z) > 15)
  for (let d = 0; d < 345; d++) {
    const p = point(d)
    assert.ok(onRoute(p.x, p.z), 'keep field hedges off the path')
  }
})

test('the cambered road and hedges narrow to an open earth path beyond the farm', () => {
  const group = new Group()
  addLane(group, level, () => {}, () => {})
  const lane = group.getObjectByName('Hedged lane and drive entrance')
  function height(d, offset) {
    const p = point(d)
    const dir = centre.getTangentAt((farmDistance + d) / centre.getLength())
    p.x -= offset * dir.z
    p.z += offset * dir.x
    p.y = 40
    const hit = new Raycaster(p, new Vector3(0, -1, 0)).intersectObject(lane)[0]
    return hit && hit.point.y - level(p.x, p.z)
  }
  assert.ok(height(-60, 0) > .08)
  for (const side of [-1, 1]) {
    assert.ok(height(-60, side * 3.7) > 1.4)
    assert.equal(height(30, side * 3.7), undefined)
    assert.equal(height(160, side * 2), undefined)
  }
  for (const d of [0, 4, 20, 100, 200, 310]) {
    const y = height(d, 0)
    assert.ok(y > .025 && y < .1)
  }
})
