// Rear details on a transparent 1000 × 500 panel. Leave the painted panels
// clear so that the bodywork underneath still catches the light from the sky.
export function paintRear(ctx, kind) {
  ctx.save()
  ctx.lineJoin = ctx.lineCap = 'round'

  function gradient(y, h, ...stops) {
    const g = ctx.createLinearGradient(0, y, 0, y + h)
    stops.forEach((colour, i) => g.addColorStop(i / (stops.length - 1), colour))
    return g
  }
  const chrome = (y, h) => gradient(y, h, '#fff', '#aab7c2', '#f8f6ee', '#414448', '#878885', '#dddcd5')
  const piano = (y, h) => gradient(y, h, '#121316', '#353a42', '#15161b', '#050507', '#17171b')
  const red = (y, h) => gradient(y, h, '#5a0812', '#ce2731', '#ff5460', '#ca0012', '#76010a', '#e22b25')
  function path(d, fill, edge, weight = 2) {
    const p = typeof d === 'string' ? new Path2D(d) : d
    if (fill) { ctx.fillStyle = fill; ctx.fill(p) }
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = weight; ctx.stroke(p) }
    return p
  }
  const line = (d, colour, weight) => path(d, null, colour, weight)
  function rect(x, y, w, h, r, ...style) {
    const p = new Path2D()
    p.roundRect(x, y, w, h, r)
    return path(p, ...style)
  }
  function oval(x, y, rx, ry, ...style) {
    const p = new Path2D()
    p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    return path(p, ...style)
  }
  function pair(draw) {
    draw()
    ctx.save()
    ctx.translate(1000, 0)
    ctx.scale(-1, 1)
    draw()
    ctx.restore()
  }
  function label(text, x, y, width, size, colour, font = 'bold', spacing = 0) {
    ctx.save()
    ctx.font = font + ' ' + size + 'px Arial, sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    const letters = [...text]
    const length = letters.reduce((n, c) => n + ctx.measureText(c).width, 0) + (letters.length - 1) * spacing
    ctx.translate(x - width / 2, y)
    ctx.scale(width / length, 1)
    ctx.fillStyle = colour
    for (const c of letters) {
      ctx.fillText(c, 0, 0)
      ctx.translate(ctx.measureText(c).width + spacing, 0)
    }
    ctx.restore()
  }
  function badge(text, x, y, w, size, spacing = 4) {
    label(text, x, y + 2, w, size, '#0009', 'bold', spacing)
    label(text, x, y, w, size, chrome(y - size, size), 'bold', spacing)
  }
  function plate(text, x, y, w = 264) {
    const h = Math.round(w * .214)
    rect(x - w / 2 - 5, y - 5, w + 10, h + 12, 6, '#141417')
    rect(x - w / 2, y, w, h, 4, gradient(y, h, '#d38e0d', '#ffc82a', '#ffb315'), '#392b17')
    label(text, x, y + h * .84, Math.min(w * .86, text.length * h * .56), h * .93, '#101110', 'bold', 3)
    for (const s of [-1, 1]) oval(x + s * (w / 2 - 10), y + h / 2, 2, 2, '#946012')
  }
  function rover(x, y) {
    oval(x, y, 27, 14, '#12372d', chrome(y - 14, 28), 3)
    label('LAND', x - 3, y - 1, 29, 10, '#efebcf', 'italic bold')
    label('ROVER', x + 1, y + 8, 37, 10, '#efebcf', 'italic bold')
  }
  function exhaust(x, y, r) {
    oval(x, y, r + 3, r, '#030305', '#030305', 6)
    oval(x, y, r, r * .91, gradient(y - r, 2 * r, '#010101', '#060608', '#242529'), chrome(y - r, r * 2), 4)
  }
  const dark = '#07080b', seam = '#030407aa', glint = '#ffffff48'
  const valance = gradient(330, 170, '#43454a', '#191b1f', '#242529', dark)
  // Very slight reflections and panel breaks on the hatch below the glass.
  path('M26 0 H974 Q942 49 842 49 H158 Q58 49 26 0Z', gradient(0, 50, '#01020935', '#03030900'))

  if (kind === 'velar') {
    pair(() => {
      line('M135 0 L150 101 Q155 137 162 271 Q164 304 193 305 H501', seam, 3)
      line('M171 289 Q175 301 194 301 H501', glint)
    })
    path('M301 166 H699 L703 192 L674 275 H326 L297 192Z', gradient(166, 109, '#0009', '#16151c23', '#ffffff0e'))
    rect(100, 40, 800, 73, 17, piano(40, 73), dark, 3)
    badge('RANGE ROVER', 500, 85, 362, 26, 8)
    pair(() => {
      path('M18 28 Q113 31 262 40 L307 109 Q274 133 55 121 Q19 115 18 28Z', piano(28, 100), dark, 4)
      path('M29 42 L252 53 L282 101 L73 105 Q45 105 29 42Z', gradient(45, 60, '#6e131b', '#380710', '#150811'), '#831423')
      line('M35 49 L247 59 L269 94 L81 97 Q60 96 50 79', red(43, 59), 10)
      line('M38 45 L249 55 L264 78', '#ff8c8477', 2)
      path('M101 68 H227 L236 83 H110Z', chrome(68, 15), '#270f16')
      for (let x = 116; x < 228; x += 9) line('M' + x + ' 71 l4 10', '#4e4245', 1)
      line('M152 35 L178 113', seam, 3)
    })
    plate('VELAR', 500, 193)
    badge('VELAR', 230, 234, 81, 15, 2)
    rover(778, 226)
    path('M16 323 Q500 362 984 323 L966 446 Q897 482 500 484 Q103 482 34 446Z', valance, dark, 3)
    path('M206 396 Q500 416 794 396 L736 465 Q500 482 264 465Z', chrome(394, 112), '#202429', 4)
    pair(() => {
      path('M45 350 L205 361 L187 378 L55 367Z', red(348, 28), dark, 3)
      path('M76 399 L244 410 L216 449 L100 443Z', dark, chrome(397, 52), 8)
      line('M96 410 L224 418', '#363737', 4)
    })
  } else if (kind === 'macan') {
    pair(() => {
      line('M185 0 Q198 47 217 115 L238 203 Q242 221 290 223 H501', seam, 4)
      line('M250 218 Q288 225 500 226', '#ffffff26')
    })
    rect(133, 54, 734, 73, 16, piano(54, 76), dark, 3)
    pair(() => {
      path('M23 25 Q193 15 293 69 L279 124 Q230 161 62 136 Q32 126 23 25Z', piano(25, 114), dark, 5)
      path('M38 40 Q170 28 270 71 L256 114 Q164 147 69 122Z', gradient(37, 95, '#380710', '#820e18', '#1a0308', '#560810'), '#24030a')
      for (let i = 0; i < 4; i++) {
        const x = 69 + i * 46
        path('M' + x + ' 86 l31 1 -7 26 -26 -2 Z', red(84, 33), '#1c030a', 3)
      }
      line('M36 47 Q154 38 272 71 H501', red(40, 37), 12)
      line('M37 44 Q154 35 272 68 H501', '#ff8e8777', 2)
      line('M186 33 L203 140', seam, 4)
    })
    badge('PORSCHE', 500, 111, 324, 25, 9)
    label('Macan GTS', 500, 182, 186, 29, chrome(153, 29), 'italic bold', -1)
    path('M287 252 Q500 243 713 252 L676 348 H324Z', piano(248, 102), dark, 4)
    plate('MACAN GTS', 500, 273, 276)
    path('M18 313 L220 358 Q500 370 780 358 L982 313 L957 436 L742 464 H258 L43 436Z', valance, dark, 5)
    pair(() => {
      path('M45 273 Q108 287 210 296 L201 313 L55 299Z', red(276, 32), dark, 4)
      path('M54 358 L272 393 L294 448 L68 434Z', dark, '#404145', 3)
      exhaust(125, 413, 28)
      exhaust(191, 419, 28)
      for (const x of [304, 383, 460]) path('M' + x + ' 381 l22 2 -10 91 -18 -4Z', dark, '#393b3d', 2)
    })
  } else if (kind === 'discovery') {
    pair(() => {
      line('M161 0 L164 264 Q167 318 195 319 H501', seam, 3)
      line('M181 312 Q190 317 204 316 H501', glint)
    })
    badge('DISCOVERY', 500, 78, 405, 34, 8)
    // The offset plate recess follows the step in the Discovery tailgate.
    path('M181 139 H563 Q585 139 598 157 L651 222 H814 V225 H645 L584 265 H185Z',
      gradient(139, 129, '#0507138c', '#1c1d231c', '#ffffff29'))
    line('M185 139 H558 Q583 139 598 157 L645 219 H819', '#17191d86', 4)
    plate('DISCOVERY', 377, 170)
    rover(741, 191)
    pair(() => {
      path('M23 29 L267 41 Q284 43 272 69 L229 130 L81 143 Q33 140 23 29Z', piano(30, 111), dark, 4)
      path('M33 42 L263 52 L218 118 L72 130Z', gradient(46, 81, '#7b1015', '#44050f', '#240710'), '#951521', 4)
      line('M45 54 L240 61 L207 105 L84 115 Q68 110 56 72', red(39, 86), 14)
      path('M97 72 L208 72 L197 88 L105 94Z', chrome(72, 23), dark)
      line('M161 36 L164 132', seam, 4)
    })
    path('M21 335 Q500 355 979 335 L954 454 Q500 492 46 454Z', valance, dark, 3)
    path('M144 394 Q500 410 856 394 L773 459 Q500 480 227 459Z', gradient(394, 84, '#cfcfd1', '#888c90', '#a7aaab', '#535556'), dark, 3)
    pair(() => {
      path('M49 359 L204 363 L182 385 L59 380Z', red(359, 24), dark, 3)
      line('M258 416 l31 30 h156', '#56595e', 6)
      line('M258 412 l31 30 h156', '#d9dadb', 2)
    })
  } else if (kind === 'mini') {
    pair(() => {
      line('M186 0 Q212 83 216 201 Q217 285 258 299 L500 302', seam, 3)
      line('M222 247 Q228 290 260 296 H500', glint)
      const lamp = 'M105 49 Q185 27 188 99 L191 190 Q191 252 115 246 Q61 242 59 192 L56 108 Q56 60 105 49Z'
      path(lamp, piano(42, 202), '#140f14', 17)
      line(lamp, chrome(46, 201), 11)
      // Half of the Union flag is moulded into each of the F56 lamp lenses.
      const lens = path('M108 63 Q169 48 172 103 L175 187 Q178 236 116 231 Q79 226 76 189 L73 109 Q73 74 108 63Z',
        gradient(62, 170, '#650713', '#9c0918', '#48030b', '#830e14'), dark)
      ctx.save()
      ctx.clip(lens)
      line('M69 68 L162 146 L76 218', '#2a080c', 27)
      line('M71 68 L164 146 L76 218', '#ea2527', 12)
      line('M165 60 V234 M69 145 H165', '#32050d', 36)
      line('M165 60 V234 M69 145 H165', '#f93739', 23)
      line('M82 70 Q121 47 167 68', '#ffe3d699', 14)
      rect(96, 192, 33, 15, 6, chrome(192, 15))
      ctx.restore()
    })
    pair(() => {
      path('M425 48 L500 49 V84 H464Z', chrome(48, 36), dark)
      for (let i = 0; i < 3; i++) line('M' + (437 + i * 10) + ' ' + (56 + i * 8) + ' H479', dark, 3)
    })
    oval(500, 66, 28, 28, dark, chrome(38, 56), 5)
    label('MINI', 500, 71, 42, 14, '#efeff0')
    rect(324, 110, 352, 38, 18, piano(110, 38), '#060607', 3)
    line('M340 118 H660', glint, 2)
    rect(326, 155, 348, 107, 14, gradient(155, 106, '#0009', '#12142115', '#ffffff47'))
    plate('COOPER', 500, 173, 292)
    badge('COOPER', 698, 279, 117, 18, 1)
    path('M17 385 Q500 432 983 385 L966 456 Q500 493 34 456Z', valance, dark, 4)
    pair(() => {
      rect(65, 356, 112, 26, 13, red(356, 26), dark, 3)
      line('M210 429 L500 443', '#33353a', 10)
    })
    exhaust(242, 457, 31)
  }
  ctx.restore()
}
