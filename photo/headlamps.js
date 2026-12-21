// Transparent detail layer across the leading face of the bumper. The body
// colour, reflections and curved return into the wings come from the mesh.
export function paintFront(ctx, kind) {
  ctx.save()
  ctx.lineJoin = ctx.lineCap = 'round'
  function both(draw) {
    draw()
    ctx.save()
    ctx.translate(1000, 0)
    ctx.scale(-1, 1)
    draw()
    ctx.restore()
  }
  function shade(y, h, ...tones) {
    const g = ctx.createLinearGradient(0, y, 0, y + h)
    tones.forEach((c, i) => g.addColorStop(i / (tones.length - 1), c))
    return g
  }
  const metal = (y, h) => shade(y, h, '#646e77', '#eeeef1', '#8c99a7', '#34373a', '#888379', '#fafaf5')
  const ink = '#0a0e12', silver = '#d5dce0', ice = '#eef9ff'
  function paint(shape, fill, edge, width = 2) {
    const path = typeof shape === 'string' ? new Path2D(shape) : shape
    if (fill) { ctx.fillStyle = fill; ctx.fill(path) }
    if (edge) { ctx.lineWidth = width; ctx.strokeStyle = edge; ctx.stroke(path) }
  }
  function oval(x, y, w, h, ...style) {
    const p = new Path2D()
    p.ellipse(x, y, w, h, 0, 0, 2 * Math.PI)
    paint(p, ...style)
  }
  function box(x, y, w, h, r, ...style) {
    const p = new Path2D()
    p.roundRect(x, y, w, h, r)
    paint(p, ...style)
  }
  function text(label, y, size, tracking, color, x = 500) {
    ctx.textAlign = 'center'
    ctx.font = `bold ${size}px Arial, sans-serif`
    ctx.letterSpacing = `${tracking}px`
    ctx.fillStyle = color
    ctx.fillText(label, x + tracking / 2, y)
  }
  function plate(label, y) {
    box(360, y - 6, 280, 72, 6, ink, '#54575b')
    box(366, y, 268, 58, 4, shade(y, 58, '#dadbd8', '#f8f8f2'), '#afb3b5')
    text(label, y + 41, 33, 2, ink)
    for (const x of [381, 619]) oval(x, y + 29, 2, 2, '#878a89')
  }
  // Recessed intake with a dark back and a thin lit facet on each louvre.
  function intake(path, y, h, step, edge = '#33393f', rim = 3) {
    // Soft lip in the painted return above the recessed grille.
    paint(path, null, shade(y, h, '#00000066', '#0b0e100f', '#eeeeeb6b'), rim + 7)
    paint(path, '#08090a', edge, rim)
    ctx.save()
    ctx.clip(new Path2D(path))
    for (let v = y + 10; v < y + h; v += step) {
      if (step < 20) {
        for (let x = (v - y) % (step * 2); x < 1030; x += step * 2) {
          box(x - step, v, step * 1.8, step * .78, step * .37, '#050608', '#373d44', 3)
          box(x - step * .7, v, step * 1.16, 1.7, .8, '#737d83')
        }
      } else {
        box(0, v, 1000, 11, 0, shade(v, 11, '#60676a', '#24282b', '#121315'))
      }
    }
    ctx.restore()
    paint(path, null, '#010306aa', 3)
  }
  function lens(x, y, r) {
    oval(x, y, r, r, metal(y - r, r * 2), ink, 3)
    const glass = ctx.createRadialGradient(x, y + r * .33, 1, x, y, r * .86)
    glass.addColorStop(0, '#aabfd1')
    glass.addColorStop(.36, '#43596b')
    glass.addColorStop(.78, '#0b1217')
    glass.addColorStop(1, '#28323c')
    oval(x, y, r * .85, r * .85, glass)
    oval(x, y + r * .12, r * .52, r * .52, null, '#85a5c356', 1.3)
    oval(x + r * .36, y + r * .58, r * .19, r * .08, '#c3dfed99')
    oval(x - r * .18, y - r * .43, r * .32, r * .14, '#e9f6ffcc')
  }
  function led(path, thickness = 6) {
    paint(path, null, '#829bb4', thickness + 5)
    paint(path, null, ice, thickness)
  }
  const glass = shade(35, 146, '#c6d2df', '#384452', '#10171d', '#2f3b48', '#737e85')
  function reflection(path, x, y, w) {
    ctx.save()
    ctx.clip(new Path2D(path))
    ctx.translate(x, y)
    ctx.scale(w / 200, 1)
    paint('M0 0H200V55Q65 40 0 92Z', shade(0, 75, '#abc1d84d', '#f0f9ff55', '#7896ab08'))
    paint('M0 96Q50 36 200 60', null, '#e5f3fa47', 2)
    ctx.restore()
  }
  if (kind === 'discovery' || kind === 'velar') {
    const tall = kind === 'discovery'
    const badge = tall ? 'DISCOVERY' : 'RANGE ROVER'
    text(badge, 38, 25, 13, '#0009')
    text(badge, 35, 25, 13, tall ? '#20252a' : silver)
    const grille = tall
      ? 'M237 60Q500 52 763 60L732 202Q730 213 710 213H290Q270 213 268 202Z'
      : 'M246 60Q500 50 754 60L724 185Q722 195 710 195H290Q278 195 276 185Z'
    intake(grille, 54, 160, tall ? 17 : 12, tall ? metal(58, 152) : '#4b545f', 10)
    if (tall) for (const y of [100, 157]) box(263, y, 474, 12, 4, metal(y, 12), ink)
    both(() => {
      const path = tall
        ? 'M49 36Q135 57 235 58L255 155L226 177L80 168Q39 162 49 36Z'
        : 'M34 53L242 60L260 142L88 138Q46 136 34 53Z'
      paint(path, glass, ink, 6)
      lens(116, 100, tall ? 32 : 24)
      lens(183, 103, tall ? 28 : 20)
      if (tall) {
        led('M70 78L78 126Q80 145 100 145H205L226 124L220 91H208', 9)
        paint('M65 55L221 74', null, silver, 4)
      } else {
        led('M62 78L74 112Q77 123 91 123L218 126L238 116')
        led('M162 75L220 78L230 97', 4)
      }
      reflection(path, 35, 34, 225)
      paint('M8 171Q49 211 154 205L214 202L239 318L206 218Q40 238 8 171Z',
        shade(171, 86, '#0c0e1566', '#0c0e152b', '#ffffff12'))
      paint('M30 200Q80 226 202 213', null, '#ffffff44', 3)
      const vent = tall
        ? 'M68 233L184 238L215 416H94Q65 379 68 233Z'
        : 'M59 222L189 219L202 386L80 418Q57 379 59 222Z'
      intake(vent, 233, 180, tall ? 32 : 13)
      box(81, 273, 98, 13, 6, metal(273, 13), ink)
      if (!tall) paint('M64 232L177 231L188 365', null, '#cd9970', 6)
      oval(244, 263, 6, 6, '#0003', '#0007')
      box(106, 181, 72, 17, 8, null, '#0006', 1.7)
    })
    oval(655, 135, 37, 19, '#153a31', silver, 3)
    text('LAND', 134, 11, 0, ice, 655)
    text('ROVER', 145, 11, 0, ice, 655)
    intake('M243 323Q235 312 252 310H748Q765 312 757 323L718 413H282Z', 314, 105, tall ? 22 : 12)
    paint('M29 413L240 432H760L971 413L949 467L762 492H238L51 467Z', '#171a1b')
    paint('M204 428L796 428L732 470H268Z', tall ? metal(428, 46) : '#30363a')
    plate(tall ? 'DISCOVERY' : 'VELAR', 234)
  } else if (kind === 'macan') {
    both(() => {
      const path = 'M41 133Q38 16 122 9Q198 3 234 126Q241 162 208 170L77 159Q47 158 41 133Z'
      paint(path, glass, ink, 7)
      lens(131, 87, 44)
      for (const x of [83, 172]) {
        led(`M${x - 9} 53L${x + 8} 54`, 8)
        led(`M${x - 5} 122L${x + 15} 123`, 8)
      }
      paint('M60 138Q138 148 215 143', null, '#899dac', 4)
      reflection(path, 41, 4, 193)
      paint('M194 0Q248 33 267 155L313 199Q251 174 241 126Q225 43 194 0Z',
        shade(0, 185, '#a1b1c212', '#9eb0c831', '#b9cfe400'))
      paint('M25 205Q160 178 333 189', null, '#bfcad538', 4)
      intake('M53 224L238 205L262 441L39 416Z', 219, 217, 37)
      paint('M73 265L223 252', null, ink, 24)
      led('M73 265L223 252', 8)
      paint('M71 304L206 299L222 417', null, '#343a40', 17)
      paint('M71 298L211 293L225 410', null, '#6e7478', 2.6)
      oval(273, 195, 6, 6, '#17191c', '#454d55')
    })
    paint('M477 57Q500 51 523 57Q525 94 500 101Q475 94 477 57Z', '#b68c46', '#f9d899')
    for (const x of [480, 505]) for (const y of [63, 74]) box(x, y, 14, 6, 1, x === 480 ? '#862514' : ink)
    oval(500, 78, 7, 10, ink)
    intake('M269 211Q500 199 731 211L711 443H289Z', 198, 248, 27)
    for (const x of [337, 404, 596, 663]) box(x - 6, 212, 12, 226, 2, '#25292c')
    paint('M30 428L300 450H700L970 428L955 471L707 496H293L45 471Z', shade(429, 62, '#393e41', ink, '#323539'))
    paint('M50 453L297 476H703L950 453', null, '#646a6c', 4)
    plate('MACAN GTS', 262)
  } else if (kind === 'mini') {
    both(() => {
      oval(142, 121, 98, 110, metal(12, 220), '#303438', 4)
      oval(142, 121, 86, 97, glass, ink, 6)
      oval(142, 121, 74, 84, null, '#b2bec9', 13)
      oval(142, 121, 74, 84, null, ice, 8)
      lens(142, 108, 52)
      box(100, 157, 84, 17, 8, metal(157, 17), ink)
      reflection('M56 121A86 97 0 1 0 228 121A86 97 0 1 0 56 121', 56, 24, 172)
      paint('M43 190Q81 250 230 244L212 253Q91 266 43 190Z', '#171c2524')
      paint('M40 259Q119 271 217 260', null, '#ffffff5a', 4)
      oval(145, 358, 62, 58, ink, '#393937', 6)
      lens(145, 358, 37)
      paint('M398 38H472V74H434Z', metal(38, 36), '#343636')
      for (let i = 0; i < 3; i++) box(412 + 9 * i, 44 + 9 * i, 59 - 9 * i, 4, 1, ink)
    })
    oval(500, 56, 37, 38, ink, metal(18, 74), 7)
    text('MINI', 63, 19, 1, ice)
    intake('M290 152Q307 118 344 118H656Q693 118 710 152L759 265Q773 298 734 315Q500 363 266 315Q227 298 241 265Z', 120, 218, 28, metal(118, 212), 19)
    box(271, 197, 458, 14, 6, metal(197, 14))
    plate('COOPER', 243)
    intake('M265 385Q500 409 735 385L684 449H316Z', 383, 64, 13)
    paint('M16 413Q500 493 984 413L952 464Q500 536 48 464Z', '#232624')
  }
  ctx.restore()
}
