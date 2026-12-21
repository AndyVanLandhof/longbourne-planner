import test from 'node:test'
import assert from 'node:assert/strict'
import { DirectionalLight, Fog, PerspectiveCamera, Scene, Vector2, Vector3 } from 'three'
import { refinement } from '../photo/refinement.js'

test('Ultra gathers centred samples and always restores the live camera, sun and screen', () => {
  const scene = new Scene(), camera = new PerspectiveCamera(53, 2, .055, 3200)
  scene.fog = new Fog(0xffffff, 75, 2400)
  const sun = new DirectionalLight()
  sun.position.set(-44, 36, -41)
  sun.target.position.set(-15, 0, 0)
  const live = sun.position.clone()
  const projection = camera.projectionMatrix.clone()
  const lens = new Vector2(), disc = new Vector3()
  let draws = 0, presentations = 0, target, fail = false
  const renderer = {
    autoClear: true, shadowMap: {},
    getDrawingBufferSize: size => size.set(1400, 700),
    setRenderTarget: value => { target = value },
    render(object, view) {
      if (fail) throw Error('interrupted')
      if (object === scene) {
        assert.notEqual(view, camera)
        assert.equal(target.width, 1400)
        assert.ok(target.depthTexture)
        assert.ok(renderer.shadowMap.needsUpdate)
        const { elements: e } = view.projectionMatrix
        lens.x += e[8]
        lens.y += e[9]
        disc.add(sun.position)
        draws++
      } else if (target) {
        assert.equal(object.material.uniforms.weight.value, 1 / draws)
        assert.equal(this.autoClear, draws === 1)
      } else presentations++
    }
  }
  const passes = refinement(renderer, scene, sun)
  function restored() {
    assert.equal(target, null)
    assert.equal(scene.fog.far, 2400)
    assert.ok(renderer.autoClear)
    assert.deepEqual(sun.position, live)
    assert.deepEqual(camera.projectionMatrix, projection)
  }
  for (let i = 0; i < passes.count; ++i) {
    passes.sample(camera, i)
    restored()
  }
  assert.equal(draws, 8)
  assert.equal(presentations, 2)
  assert.ok(lens.length() < 1e-10)
  assert.ok(disc.divideScalar(draws).distanceTo(live) < 1e-10)
  fail = true
  assert.throws(() => passes.sample(camera, 0), /interrupted/)
  restored()
  passes.dispose()
})
