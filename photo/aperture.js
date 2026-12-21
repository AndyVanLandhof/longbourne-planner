import { BufferAttribute, Vector3 } from 'three'

// One continuous local frame for all panes and both leaves of a sash. The
// same geometry can occur on different elevations, with different rotations.
export function mapAperture(geometry) {
  const { index, attributes: { position, opening, across } } = geometry
  if (!position || (opening && across)) return
  const count = index ? index.count : position.count
  if (!count) return
  const vertex = i => index ? index.getX(i) : i

  // The face with greatest vertically projected area gives the pane plane,
  // including the oblique sides of a bay. Ignore horizontal edges and caps.
  const a = new Vector3(), b = new Vector3(), c = new Vector3()
  let largest = 0, ux = 1, uz = 0
  for (let i = 0; i + 2 < count; i += 3) {
    a.fromBufferAttribute(position, vertex(i))
    b.fromBufferAttribute(position, vertex(i + 1)).sub(a)
    c.fromBufferAttribute(position, vertex(i + 2)).sub(a)
    const normal = b.cross(c)
    const area = Math.hypot(normal.x, normal.z)
    if (area <= largest) continue
    largest = area
    // Choose a consistent sign even if the back of the pane comes first.
    const dominant = Math.abs(normal.z) >= Math.abs(normal.x) ? normal.z : -normal.x
    const scale = (dominant < 0 ? -1 : 1) / area
    ux = normal.z * scale
    uz = -normal.x * scale
  }

  // Archicad shares a position buffer across glass, frame and stonework.
  // Only the indices of this primitive contribute to the glass bounds.
  const along = i => position.getX(i) * ux + position.getZ(i) * uz
  let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity
  for (let i = 0; i < count; i++) {
    const j = vertex(i), x = along(j), y = position.getY(j)
    left = Math.min(left, x)
    right = Math.max(right, x)
    bottom = Math.min(bottom, y)
    top = Math.max(top, y)
  }
  const cx = (left + right) / 2, cy = (bottom + top) / 2
  // Keep shader divisions finite even for a collapsed pane.
  const width = Math.max(right - left, 1e-5), height = Math.max(top - bottom, 1e-5)
  const coords = new BufferAttribute(new Float32Array(position.count * 4), 4)
  const axis = new BufferAttribute(new Float32Array(position.count * 2), 2)
  for (let i = 0; i < position.count; i++) {
    coords.setXYZW(i, along(i) - cx, position.getY(i) - cy, width, height)
    axis.setXY(i, ux, uz)
  }
  geometry.setAttribute('opening', coords)
  geometry.setAttribute('across', axis)
}

// Coverage of a single opening, viewed from outside. The left and right
// lengths describe curtain panels, the drop a blind from the head.
export function dress(geometry, [left = 0, right = 0, drop = 0] = []) {
  mapAperture(geometry)
  const { position } = geometry.attributes
  const cover = new BufferAttribute(new Float32Array(position.count * 3), 3)
  for (let i = 0; i < position.count; i++) cover.setXYZ(i, left, right, drop)
  geometry.setAttribute('cover', cover)
  return geometry
}

// Only the existing residential windows have dressings. Keep the glazed
// conservatory, fanlights, service doors and all proposed glazing clear.
export function existingCover(id, point) {
  switch (id) {
    case 'WD-120':
      return point.z < -11 ? [.055, .28] : [.17, .18, .12]
    case 'WD-203':
      return point.x > -35 ? [.51, .50] : [.06, .24, .12]
    case 'WD-210': return [.08, .10, point.x < -35 ? .46 : .31]
    case 'WD-302': return [.18, .21, .16]
    case 'WD-301': return [0, 0, point.x < -45 ? .84 : .34]
    case 'WD-201':
    case 'WD-204': return [0, 0, .35]
  }
}
