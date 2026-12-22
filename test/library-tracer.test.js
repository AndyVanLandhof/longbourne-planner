import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene } from 'three'
import { libraryTracer } from '../photo/library-tracer.js'

function fixture() {
  const scene = new Scene()
  const room = new Group()
  room.name = 'Sitting room'
  const book = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
  book.position.set(1, 1, -4)
  room.add(book)
  scene.add(room)
  const draws = []
  const renderer = {
    autoClear: true,
    target: null,
    getRenderTarget() {
      return this.target
    },
    setRenderTarget(t) {
      this.target = t
    },
    getDrawingBufferSize(v) {
      return v.set(3024, 1964)
    },
    render(object) {
      draws.push({ object, target: this.target, clear: this.autoClear })
    }
  }
  const camera = new PerspectiveCamera()
  camera.position.set(1, 1.65, -8)
  camera.updateMatrixWorld()
  return { renderer, draws, camera, book, tracer: libraryTracer(renderer, scene, scene) }
}

test('Photoreal accumulates only while still and restarts from a clean frame', () => {
  const { renderer, draws, camera, book, tracer } = fixture()
  for (let i = 0; i < tracer.count; i++) tracer.sample(camera, i)
  const samples = draws.filter((d) => d.object.material?.uniforms?.room && d.target)
  assert.equal(samples.length, 64)
  assert.equal(samples[0].clear, true)
  assert.ok(samples.slice(1).every((d) => !d.clear))
  assert.ok(samples[0].target.width * samples[0].target.height < 211000)
  assert.equal(draws.filter((d) => d.target === null).length, 6)
  camera.position.x += 0.3
  camera.updateMatrixWorld()
  tracer.sample(camera, 0)
  assert.equal(draws.at(-1).clear, true)
  assert.equal(draws.at(-1).object.material.uniforms.weight.value, 1)
  assert.equal(draws.at(-1).object.material.uniforms.eye.value.x, 1.3)
  let disposed = false
  book.geometry.addEventListener('dispose', () => {
    disposed = true
  })
  tracer.dispose()
  assert.equal(disposed, false)
  assert.equal(renderer.target, null)
  assert.equal(renderer.autoClear, true)
})

test('the normal viewer retains its render target on trace failure', () => {
  const { renderer, tracer, camera } = fixture()
  renderer.render = () => {
    throw new Error('render error')
  }
  assert.throws(() => tracer.sample(camera, 0), /render error/)
  assert.equal(renderer.target, null)
  assert.equal(renderer.autoClear, true)
  tracer.dispose()
})

test('strip rendering covers the odd-sized light map exactly once and presents only complete passes', () => {
  const { renderer, tracer, camera } = fixture()
  const rows = []
  let shown = 0
  renderer.render = () => {
    if (!renderer.target) shown++
    else if (renderer.target.scissorTest) rows.push(renderer.target.scissor.clone())
  }
  for (let i = 0; i < 4; i++)
    for (let strip = 0; strip < 4; strip++) {
      assert.equal(shown, 0)
      tracer.sample(camera, i, strip, 4)
    }
  assert.equal(shown, 1)
  assert.equal(rows.length, 16)
  const height = Math.round(1964 * Math.sqrt(210000 / (3024 * 1964)))
  for (let i = 0; i < 4; i++) {
    const row = rows[i]
    assert.equal(row.y, i ? rows[i - 1].y + rows[i - 1].w : 0)
  }
  assert.equal(rows[3].y + rows[3].w, height)
  tracer.dispose()
})
