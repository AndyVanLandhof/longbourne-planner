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
