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
let yearSprite
function festiveBall() {
  if (yearSprite) return yearSprite
  yearSprite = inkCanvas(sprite.width)
  const surface = yearSprite.getContext('2d')
  surface.drawImage(sprite, 0, 0)
  surface.translate(240, 240)
  yearLighting(yearSprite)
  return yearSprite
}
function yearLighting(ball) {
  const g = ball.getContext('2d')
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
  // The first prize now shares the hole-in-one slot. Keep the other
  // prizes at their original effect levels and out of the FIRST PRIZE banner.
  const index = rank(config.grades, r.best.d)
  const tier = index > 0 && config.grades[0].name === '1等' ? index + 1 : index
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
