import * as T from 'three'

// Square cloth panels with a bowed centre and four pinched corners. Keep
// the pattern flat in UV space so it follows the folds around both faces.
export function cushion() {
  const g = new T.SphereGeometry(1, 32, 20)
  const { position: p, uv } = g.attributes
  const puff = (a) => Math.sign(a) * Math.pow(Math.abs(a), 0.56)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = puff(p.getY(i)),
      z = puff(p.getZ(i))
    const crease = 0.007 * Math.sin(z * 17 + y * 5) * y ** 4 + 0.006 * Math.cos(y * 19) * z ** 4
    p.setXYZ(i, 0.106 * x + crease, y * (0.211 + 0.055 * z * z), z * (0.209 + 0.055 * y * y))
    uv.setXY(i, 0.5 + 0.5 * z, 0.5 + 0.5 * y)
  }
  g.computeVertexNormals()
  return g.toNonIndexed()
}

// Drop a folded throw over a seat edge. The fringe follows the same
// ripples as the cloth, even on the return below the cushion.
export function throwOver(add, material, x, y, z, width, span, drop) {
  const direction = Math.sign(span)
  span = Math.abs(span)
  const point = (u, v) => {
    const a = u * 2 * Math.PI
    const fold = 0.014 * Math.sin(5 * a) + 0.006 * Math.sin(9 * a + v) + 0.009 * Math.cos(2 * a)
    const t = Math.min(v, span)
    const angle = Math.min(Math.PI / 2, Math.max(0, v - span) / 0.046)
    const r = 0.046 + fold
    return new T.Vector3(
      x + width * (u - 0.5),
      y - 0.046 + r * Math.cos(angle) - Math.max(0, v - span - 0.072),
      z + direction * (t + r * Math.sin(angle))
    )
  }
  const grid = new T.PlaneGeometry(1, 1, 60, 26)
  const { position: p, uv } = grid.attributes
  const end = span + 0.072 + drop
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i)
    const pt = point(u, v * end)
    p.setXYZ(i, pt.x, pt.y, pt.z)
    uv.setXY(i, u * 2, v * 4)
  }
  grid.computeVertexNormals()
  material.side = T.DoubleSide
  add(grid.toNonIndexed(), material, 0, 0, 0)
  for (let j = 0; j < 40; j++) {
    const tip = point(j / 39, end)
    add(
      new T.CylinderGeometry(0.004, 0.002, 0.072 + 0.013 * Math.sin(j), 4, 1, true).toNonIndexed(),
      material,
      tip.x,
      tip.y - 0.033,
      tip.z
    )
  }
}

export function curtain(add, m, x, z) {
  const g = new T.PlaneGeometry(1, 1, 72, 12)
  const { position: p, uv } = g.attributes
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i)
    const a = u * Math.PI * 16 + 0.41 * Math.sin(u * 16 + v * 3) * (1 - v)
    p.setXYZ(
      i,
      x + 0.06 * Math.sin(a) + 0.018 * Math.cos(a * 2),
      0.034 + v * 2.62 + 0.012 * Math.sin(a),
      z + (u - 0.5) * (0.68 - 0.15 * v)
    )
    uv.setXY(i, 2 * u, 6 * v)
  }
  g.computeVertexNormals()
  m.side = T.DoubleSide
  add(g.toNonIndexed(), m, 0, 0, 0)
}

// Loosely filled seat and back pads. Round the perimeter, then let the
// centre swell and gather the cover into shallow folds at the seams.
export function paddedBox(w, h, d, radius, phase) {
  const g = new T.BoxGeometry(w, h, d, 16, 12, 16)
  const { position, uv } = g.attributes
  const p = new T.Vector3(),
    q = new T.Vector3()
  const size = new T.Vector3(w / 2, h / 2, d / 2)
  const inner = size.clone().addScalar(-radius),
    low = inner.clone().negate()
  const back = h > w
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    const u = back ? p.y / size.y : p.x / size.x
    const v = p.z / size.z
    const fullness = (1 - u * u) * (1 - v * v)
    q.copy(p).clamp(low, inner)
    p.sub(q)
    if (p.lengthSq()) p.setLength(radius)
    p.add(q)
    const ripple = Math.sin(23 * v + 3 * u + phase) + 0.57 * Math.sin(28 * u + 7 * v)
    const bulge = (0.031 + 0.004 * Math.cos(phase)) * fullness + 0.004 * ripple * (1 - fullness)
    if (back) p.x += (bulge * p.x) / size.x
    else p.y += (bulge * p.y) / size.y
    position.setXYZ(i, p.x, p.y, p.z)
    uv.setXY(i, (p.x + p.y) * 2.2 + phase, (p.z + p.y * 0.4) * 2.2)
  }
  g.computeVertexNormals()
  return g.toNonIndexed()
}

// Weave small, worn rosettes into the existing rug sample. Work on a copy
// so that Ultra keeps its original colour, repeat and pattern.
export function libraryRug(source) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 736
  const c = canvas.getContext('2d')
  c.fillStyle = '#b99271'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.globalAlpha = 0.64
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      c.save()
      c.translate(128 * (x + (x % 2)), 92 * (y + (y % 2)))
      c.scale(x % 2 ? -1 : 1, y % 2 ? -1 : 1)
      c.drawImage(source, 0, 14, source.width, source.height * 0.68, 0, 0, 128, 92)
      c.restore()
    }
  const rosette = (x, y, scale, dark) => {
    c.save()
    c.translate(x, y)
    c.scale(scale, scale)
    c.fillStyle = dark ? '#443c31' : '#e0be8c'
    c.strokeStyle = dark ? '#dab684' : '#54392c'
    c.lineWidth = 2
    for (let i = 0; i < 8; i++) {
      c.rotate(Math.PI / 4)
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(8, 16)
      c.lineTo(0, 27)
      c.lineTo(-8, 16)
      c.closePath()
      c.fill()
      c.stroke()
    }
    c.restore()
  }
  for (let j = 0; j < 17; j++)
    for (let i = 0; i < 12; i++) {
      const x = (i + 0.5) * 86 + (j % 2) * 43
      const y = 24 + j * 43
      rosette(x, y, j % 2 ? 0.65 : 1, j % 2 === 0)
      rosette(x - 43, y, 0.31, j % 2 !== 0)
    }
  c.globalAlpha = 1
  const image = c.getImageData(0, 0, canvas.width, canvas.height)
  for (let i = 0; i < image.data.length; i += 4) {
    const wear = 33 * (Math.sin(i * 1.74) + Math.cos(i * 0.057)) * 0.5
    for (let k = 0; k < 3; k++) image.data[i + k] += wear
  }
  c.putImageData(image, 0, 0)
  const rug = new T.CanvasTexture(canvas)
  rug.colorSpace = T.SRGBColorSpace
  rug.anisotropy = 8
  return rug
}
