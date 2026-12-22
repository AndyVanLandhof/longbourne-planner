import { variation } from './samples.js'
// Open piers and fascia, rear glazed wall and the narrow band above it.
const loggiaWalls = new Set(['804D5C41', 'A2A4366F', 'CFCBF93A'])
export const isLoggiaWall = guid => loggiaWalls.has(guid?.slice(0, 8))

// Hand-moulded clay, knapped flint and lime mortar. The height and roughness
// channels follow the actual fractured edges of every stone. All detail is
// in the maps, so the extra finish doesn't increase the number of triangles.
const clay = [
  [176, 79, 51], [145, 61, 46], [177, 82, 56], [157, 68, 45], [167, 73, 45],
  [188, 91, 55], [150, 62, 49], [177, 79, 55], [154, 65, 47], [176, 85, 60]
]
const fired = [[77, 66, 67], [68, 61, 60], [101, 64, 55], [81, 68, 72]]
const flint = [
  [63, 63, 68], [127, 119, 109], [127, 122, 111], [161, 151, 133], [186, 171, 149],
  [82, 83, 85], [150, 139, 122], [97, 92, 89], [164, 159, 153], [72, 69, 66],
  [130, 127, 129], [178, 171, 157], [81, 85, 87], [147, 131, 113], [201, 190, 172]
]
const clamp = t => Math.min(1, Math.max(0, t))
const mix = (a, b, t) => a + (b - a) * t

// Tileable value noise at different frequencies. The broadest field bends
// the courses a little. Finer fields break the arrises and pit the clay.
function field(random, width, height) {
  const samples = Float32Array.from({ length: 256 * 256 }, () => random() - .5)
  return (x, y, nx, ny) => {
    const u = x * nx / width, v = y * ny / height
    const i = Math.floor(u), j = Math.floor(v)
    const a = (j & (ny - 1)) * 256, b = ((j + 1) & (ny - 1)) * 256
    const c = i & (nx - 1), d = (i + 1) & (nx - 1)
    return mix(mix(samples[a + c], samples[a + d], u - i),
      mix(samples[b + c], samples[b + d], u - i), v - j)
  }
}

export function masonrySwatch(kind, random, surface, sample) {
  const detail = variation(sample)
  const stone = kind === 'flint', arch = kind === 'arch'
  // 480 pixels per metre. The arch UVs use a metre high repeat.
  const width = 1296, height = arch ? 480 : 864
  const c = surface(width, height), h = surface(width, height)
  const colour = c.createImageData(width, height), relief = h.createImageData(width, height)
  const rgb = colour.data, rg = relief.data
  const noise = field(random, width, height)
  const pick = palette => palette[Math.floor(random() * palette.length)]

  // Each row starts at a different point in the bond. Flint widths vary
  // within a course, with the last joint registering across the map seam.
  const rows = Array.from({ length: stone ? 18 : arch ? 1 : 24 }, (_, row) => {
    const count = stone ? 19 + Math.floor(random() * 5) : arch ? 36 : 16
    const offset = stone ? random() * width : arch ? 0 : (row % 2) * 81
    const lookup = []
    let left = 0
    for (let n = 0; n < count; n++) {
      const right = stone ? Math.round(width / count * (n + 1 + (n === count - 1 ? 0 : .61 * random() - .305)))
        : left + (arch ? 36 : n % 2 ? 108 : 54)
      const block = {
        centre: (left + right) / 2, half: (right - left) / 2,
        tint: stone ? pick(flint) : !arch && !(n % 2) && random() < .22 ? pick(fired) : pick(clay),
        tilt: random() - .5, slope: random() - .5, depth: random() - .5,
        rind: random(), angle: random()
      }
      for (let i = left; i < right; i++) lookup.push(block)
      left = right
    }
    return { offset, lookup }
  })
  const pitch = height / rows.length
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = 4 * (x + y * width)
      const weather = noise(x, y, 8, 8)
      const cloud = noise(x, y, 32, 32)
      const grain = noise(x, y, 128, 128)
      const chips = noise(x, y, 256, 256)
      const grit = random() - .5
      const warp = stone ? 17 * cloud + 5 * grain : 2.6 * cloud + 1.4 * grain
      const v = (y + height + warp + chips) % height
      const row = rows[Math.floor(v / pitch)]
      const u = (x + width + row.offset + (stone ? 6 * grain : 1.4 * grain) + chips) % width
      const block = row.lookup[Math.floor(u)]
      const dx = u - block.centre, dy = v % pitch - pitch / 2
      const [red, green, blue] = block.tint
      const sand = 17 * weather + 13 * cloud + 16 * grain + 13 * chips + 35 * grit
      let face, shade, rim, depth, roughness, shadow
      if (stone) {
        // Tilt the split face, then clip its corners at different angles.
        // A pale chalk cortex survives around part of the perimeter.
        const a = dx / block.half + block.tilt * .32 * dy / pitch
        const b = dy * 2 / pitch + block.slope * .28 * dx / block.half
        const radius = Math.max(Math.abs(a), Math.abs(b),
          Math.abs(a + b) * (.58 + block.angle * .17), Math.abs(a - b) * (.77 - block.rind * .22))
        const edge = .865 - radius + .13 * chips + .046 * grit
        face = clamp(edge * 16)
        shadow = 29 * clamp(1 + 4.2 * edge)
        const cleft = Math.abs(a * block.tilt + b * block.slope + .42 * grain + .21 * chips)
        rim = clamp(1.7 - edge * 8 - block.rind + 2.8 * grain + .88 * grit)
        const vein = clamp(1 - 40 * cleft) * 20
        shade = sand + vein + 35 * grain - 39 * cleft
        depth = 99 + 69 * clamp(edge * 3) + block.depth * 53 - 48 * cleft + sand * .38
        roughness = 135 + 48 * block.rind + 41 * rim
      } else {
        // 225 × 75 mm Flemish bond with a recessed 9–10 mm lime joint.
        // The arch uses rubbed voussoirs with a narrower joint.
        const edge = Math.min(block.half - Math.abs(dx),
          arch ? Infinity : pitch / 2 - Math.abs(dy + block.tilt * dx * .038))
          - (arch ? 1.3 : 2.3) + .8 * chips + .64 * grit
        face = clamp(edge + .48)
        shadow = 27 * clamp(1 + .48 * edge)
        rim = .23 * clamp(1 - edge / 1.25)
        const crease = noise(x, y + 6 * grain + 9 * cloud, 32, 256)
        const fold = 37 * clamp(10 * (crease - .31)) - 28 * clamp(10 * (crease + .42) * -1)
        const fleck = grit > .485 ? random() * 74 - 45 : 0
        shade = sand * .8 + 14 * crease - fold + fleck + 14 * block.slope * dx / block.half
        depth = 119 + 57 * clamp(edge / 1.4) + block.depth * 31 + sand * .42 - fold * .54 + fleck * .45
        roughness = 206 + 19 * block.angle - fleck * .2
      }
      const grainDetail = stone ? detail(x*.45, y*.4)*.54 : detail(x*.36, y*.26)*.29
      shade += grainDetail
      depth += grainDetail*.53
      const mortar = sand - shadow
      rgb[i] = mix(201 + mortar, mix(red, 225, rim) + shade, face)
      rgb[i + 1] = mix(182 + mortar, mix(green, 214, rim) + shade, face)
      rgb[i + 2] = mix(158 + mortar, mix(blue, 194, rim) + shade, face)
      rg[i] = mix(51 + sand * .57, depth, face)
      rg[i + 1] = mix(243, roughness, face) - 16 * chips + 12 * grit
      rg[i + 3] = rgb[i + 3] = 255
    }
  }
  c.putImageData(colour, 0, 0)
  h.putImageData(relief, 0, 0)
  return [c, h]
}
