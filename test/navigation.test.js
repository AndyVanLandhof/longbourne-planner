import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { navigation } from '../photo/navigation.js'
import { walkingLevel } from '../photo/terrain.js'

// Exercise the real Walk camera and event handlers without WebGL or a DOM.
test('the trackpad and keypad turn in place and arrows walk at eye height', t => {
  const elements = new Map()
  const root = {
    querySelector(id) {
      if (!elements.has(id)) elements.set(id, { dataset: {}, clientWidth: 1200, clientHeight: 800 })
      return elements.get(id)
    },
    querySelectorAll: () => []
  }
  globalThis.window = {}
  globalThis.document = {}
  globalThis.matchMedia = () => ({ matches: false })
  t.after(() => {
    delete globalThis.window
    delete globalThis.document
    delete globalThis.matchMedia
  })
  root.querySelector('#planting').checked = true
  const nav = navigation(root, {
    on: (target, name, handler) => { target[name] = handler },
    schedule() {}, reset() {}, clear() {}, onPlace() {}
  })
  function tap(code) {
    let caught = false
    const event = { code, target: { matches: () => false }, preventDefault() { caught = true } }
    root.keydown(event)
    window.keyup(event)
    assert.ok(caught)
  }

  nav.setView('approach')
  const start = nav.camera.position
  assert.equal(start.y, 1.65 + walkingLevel(start.x, start.z))
  nav.setView('inside')
  const camera = nav.camera, origin = camera.position.clone()
  assert.equal(origin.y, 1.65)
  const yaw = camera.rotation.y, pitch = camera.rotation.x
  // With natural scrolling, swiping right on a Mac trackpad sends negative deltaX.
  root.querySelector('#canvas').wheel({ deltaX: -230, deltaY: -180, deltaMode: 0, preventDefault() {} })
  assert.ok(camera.rotation.y < yaw && camera.rotation.x > pitch)
  root.querySelector('#canvas').wheel({ deltaX: 230, deltaY: 180, deltaMode: 0, preventDefault() {} })
  assert.ok(Math.abs(camera.rotation.y - yaw) < 1e-8 && Math.abs(camera.rotation.x - pitch) < 1e-8)
  const newYaw = camera.rotation.y
  tap('Numpad4')
  assert.ok(camera.rotation.y > newYaw)
  assert.deepEqual(camera.position, origin)

  const forward = camera.getWorldDirection(new Vector3()).setY(0).normalize()
  const right = forward.clone().cross(camera.up)
  for (const [code, axis] of [
    ['ArrowUp', forward], ['ArrowDown', forward.clone().negate()],
    ['ArrowRight', right], ['ArrowLeft', right.clone().negate()]
  ]) {
    const before = camera.position.clone()
    tap(code)
    assert.ok(camera.position.clone().sub(before).dot(axis) > .1, code)
    assert.equal(camera.position.y, 1.65)
  }
  nav.setView('downhill')
  const drive = nav.camera.position
  assert.equal(drive.y, walkingLevel(drive.x, drive.z) + 1.65)
  assert.ok(nav.camera.getWorldDirection(new Vector3()).y < 0)
  const atCourt = drive.y
  tap('ArrowUp')
  assert.ok(drive.y < atCourt)
  assert.equal(drive.y, walkingLevel(drive.x, drive.z) + 1.65)
  nav.dispose()
})
