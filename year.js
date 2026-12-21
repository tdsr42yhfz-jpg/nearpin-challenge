'use strict'
// Visuals only. The optional flag leaves pre-existing settings and backups valid.
function themeSelector(premium) {
  return (
    '<h3>デザインテーマ</h3><div class="themes">' +
    ['通常デザイン', '年末プレミアムデザイン']
      .map(
        (label, i) =>
          '<button aria-pressed="' +
          (premium === Boolean(i)) +
          '" onclick="draft.premium=' +
          Boolean(i) +
          ';render(true)">' +
          '<img alt="" src="' +
          (i ? 'year-thumb.webp' : 'standard-thumb.webp') +
          '">' +
          '<span>' +
          label +
          '</span></button>',
      )
      .join('') +
    '</div>' +
    (premium
      ? '<small>年末版では専用のタイトルとコースを表示します。通常版の設定は保持されます。</small>'
      : '')
  )
}
function metallic(g, x, y, w, h, stops) {
  const gradient = g.createLinearGradient(x, y, x + w, y + h)
  stops.forEach((color, i) =>
    gradient.addColorStop(i / (stops.length - 1), color),
  )
  return gradient
}
function yearFlag(g, x, y, h, cup) {
  g.save()
  g.translate(x, y)
  oval(g, 0, 0, cup, cup * 0.34, '#352b12')
  g.scale(h / 100, h / 100)
  g.fillStyle = '#26150961'
  g.fill(new Path2D('M0 -1L97 9Q104 14 146 10Q131 15 96 11L0 1Z'))
  g.fillStyle = metallic(g, -1.5, 0, 3, 0, [
    '#f8d285',
    '#fffbe5',
    '#765025',
    '#302115',
  ])
  g.fillRect(-1.5, -98, 3, 98)
  g.fillStyle = '#391620'
  for (let i = 1; i < 4; i++) g.fillRect(-1.3, -i * 16, 2.6, 7)
  const fabric = new Path2D(
    'M1 -97C22 -106 35 -82 61 -91L59 -63C34 -52 24 -77 1 -67Z',
  )
  g.fillStyle = metallic(g, 0, 0, 61, 0, [
    '#820915',
    '#e52a2b',
    '#bb0816',
    '#860713',
    '#c11520',
    '#ed3432',
  ])
  g.lineWidth = 1.2
  g.strokeStyle = '#ffdc84'
  g.fill(fabric)
  g.stroke(fabric)
  g.fillStyle = '#ffeaaf'
  g.fill(
    new Path2D(
      'M18 -89L25 -83L29 -90L33 -81L41 -84L38 -74L20 -78Z M20 -77L38 -73L37 -71L21 -75Z',
    ),
  )
  oval(
    g,
    0,
    -100,
    3,
    3,
    metallic(g, -2, -2, 4, 4, ['#fffdc6', '#ffd75b', '#7d4809']),
  )
  g.restore()
}
let yearSprite
function festiveBall() {
  if (yearSprite) return yearSprite
  yearSprite = ballSprite()
  const g = yearSprite.getContext('2d')
  g.globalCompositeOperation = 'source-atop'
  const cast = g.createRadialGradient(-110, -160, 0, 0, 0, 240)
  cast.addColorStop(0, '#fff4beaa')
  cast.addColorStop(0.42, '#fff4de42')
  cast.addColorStop(0.76, '#3b30400e')
  cast.addColorStop(1, '#271b1666')
  oval(g, 0, 0, 240, 240, cast)
  g.fillStyle = metallic(g, -200, -110, 180, 215, [
    '#fff9dbec',
    '#ffcf6700',
    '#ffffff00',
  ])
  g.fillRect(-240, -240, 480, 480)
  // Small club stamp on the ball, embossed by the dimples underneath.
  g.translate(0, 6)
  g.rotate(-0.12)
  g.globalAlpha = 0.87
  g.fillStyle = '#03372a'
  for (let i = 0; i < 2; i++) {
    g.fill(
      new Path2D(
        'M-54 -51L-46 -58L-18 -24L-20 -22L45 44Q58 62 30 59Q11 57 23 48Q29 44 41 48L-24 -18L-26 -20Z',
      ),
    )
    g.scale(-1, 1)
  }
  oval(g, 0, -40, 12, 12, '#94671e')
  g.fillStyle = '#91621b'
  g.fill(new Path2D('M-69 2L-28 0L-32 5ZM69 2L28 0L32 5Z'))
  return yearSprite
}
function yearBall(x, y, r) {
  const g = ctx
  g.save()
  g.translate(x, y)
  g.scale(r, r)
  g.save()
  g.translate(0, 1.22)
  g.rotate(0.08)
  g.scale(1, 0.21)
  const shadow = g.createRadialGradient(0.7, 0, 0.04, 0.7, 0, 2.05)
  shadow.addColorStop(0, '#0c1503ed')
  shadow.addColorStop(1, '#10180100')
  oval(g, 0.7, 0, 2.05, 2.05, shadow)
  g.restore()
  g.fillStyle = metallic(g, -0.11, 0, 0.23, 0, [
    '#fff3ab',
    '#fac761',
    '#836023',
    '#412a0c',
  ])
  g.fill(new Path2D('M-.35 .91Q-.08 1 -.06 1.24H.06Q.08 1 .35 .91Z'))
  g.drawImage(festiveBall(), -1, -1, 2, 2)
  g.restore()
}
function yearField(g, c, x, y, s, t, w, h) {
  g.save()
  const r = c.radius * s
  g.fillStyle = '#405622'
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#698128'
  g.fillRect(x - r * 1.16, y, 2.32 * r, h)
  if (c.sand)
    for (const side of [-1, 1]) {
      const bx = x + side * r * 1.45,
        by = y + 0.45 * r * t
      oval(g, bx, by, r * 0.47, r * t * 0.68, '#334a16')
      oval(
        g,
        bx,
        by,
        r * 0.44,
        r * t * 0.64,
        metallic(g, bx, by - r * t * 0.64, 0, r * t * 0.56, [
          '#816339',
          '#e6c98a',
          '#ffe5ac',
        ]),
      )
    }
  oval(g, x, y, r * 1.065, r * 1.065 * t, '#537220')
  oval(
    g,
    x,
    y,
    r,
    r * t,
    metallic(g, 0, y - r * t, 0, r * t * 2, ['#b1bf3d', '#91aa36', '#769235']),
  )
  g.save()
  g.translate(x, y)
  g.scale(1, t)
  g.rotate(-0.5)
  const extent = Math.hypot(w, h / t)
  g.globalAlpha *= 0.055
  g.fillStyle = '#fff2a4'
  const stripe = Math.max(28, Math.min(r * 0.2, w * 0.24))
  const center = (w / 2 - x) * Math.cos(0.5) - ((h / 2 - y) / t) * Math.sin(0.5)
  for (
    let i = Math.floor((center - extent) / stripe / 2) * 2;
    i * stripe < center + extent;
    i += 2
  )
    g.fillRect(
      i * stripe,
      -extent - Math.hypot(x, y / t),
      stripe,
      (extent + Math.hypot(x, y / t)) * 2,
    )
  g.restore()
  g.save()
  g.translate(x, y)
  g.scale(0.68, 0.68 * t)
  g.globalAlpha *= 0.48
  g.fillStyle = grass
  g.fillRect(-x / 0.68, -y / (t * 0.68), w / 0.68, h / (t * 0.68))
  g.restore()
  g.fillStyle = metallic(g, 0, 0, w, h, ['#ffca534a', '#ffcf6009', '#03281263'])
  g.fillRect(0, 0, w, h)
  g.restore()
}
function yearAward(win, r) {
  const tier = rank(config.grades, r.best.d)
  const level = Math.max(1, 6 - tier)
  win.classList.toggle('grand', tier <= 1)
  win.style.setProperty('--glow', String(0.07 + level * 0.065))
  const award = win.querySelector('.award')
  const heading = award.querySelector('h2')
  const prize = document.createElement('div')
  prize.className = 'prize'
  while (
    heading.nextSibling &&
    !heading.nextSibling.classList?.contains('records')
  )
    prize.append(heading.nextSibling)
  heading.after(prize)
  const title = document.createElement('div')
  title.className = 'honour'
  title.textContent =
    tier === 0
      ? 'HOLE IN ONE'
      : tier === 1
        ? 'FIRST PRIZE'
        : 'YEAR-END GOLF CHALLENGE'
  if (tier <= 1) {
    const crest = document
      .querySelector('header .crest')
      .outerHTML.replace(/metal|sprig|leaf/g, 'prize-$&')
    title.insertAdjacentHTML('afterbegin', crest)
  }
  award.prepend(title)
  if (!config.fx || matchMedia('(prefers-reduced-motion: reduce)').matches)
    return
  win.classList.add('reveal')
  const foil = document.createElement('div')
  foil.className = 'foil'
  foil.setAttribute('aria-hidden', 'true')
  win.append(foil)
  // One short flourish per reveal. Separate from the lottery random stream.
  for (let i = 0; i < level * 4 + (tier <= 1 ? 26 : 0); i++) {
    const shard = document.createElement('i')
    foil.append(shard)
    shard.style.left = ((i * 61.8) % 100) + '%'
    shard.style.background = ['#ffdb74', '#fff9de', '#d09b45'][i % 3]
    shard.animate(
      [
        { transform: 'translateY(-4vh)', opacity: 1 },
        {
          transform:
            'translate(' +
            Math.sin(i) * 12 +
            'vw,76vh) rotateZ(' +
            i * 97 +
            'deg) rotateY(620deg)',
          opacity: 0,
        },
      ],
      {
        delay: (i * 89) % 420,
        duration: 950 + ((i * 37) % 800),
        fill: 'forwards',
      },
    )
  }
  setTimeout(() => foil.remove(), 2300)
}
