import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { aphrodite, replacedInCourt, statueSite } from '../photo/aphrodite.js'

test('Aphrodite stands on the lawn facing the centre of the library north window', () => {
  const statue = aphrodite()
  const bounds = new Box3().setFromObject(statue)
  assert.ok(Math.abs(bounds.min.y + 0.15) < 0.001)
  assert.ok(bounds.max.y > 2 && bounds.max.y < 2.4)
  assert.ok(bounds.min.x > 5.6 && bounds.max.x < 9.86)
  const centre = new Vector3(5.6, statueSite.y, (-6.38 - 4.28) / 2)
  assert.ok(statue.getWorldDirection(new Vector3()).dot(centre.sub(statue.position).normalize()) > 0.9999)
  for (const mesh of statue.children) {
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
    assert.ok(mesh.geometry.attributes.normal.array.every(Number.isFinite))
  }
})

test('the garden replaces the old statue, stone surround and plinth but keeps turf and glazing', () => {
  const replaced = (id) => replacedInCourt({ userData: { guid: id + '-test' } })
  for (const id of ['06084258', '944D4D2B', '196CBCEA', '4D2704FA', 'C8E0EB1C']) assert.ok(replaced(id))
  for (const id of ['F93CACBF', 'A22E3E77', '7B274619', 'E614EACC']) assert.ok(!replaced(id))
})
