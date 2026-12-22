'use strict'
const $ = (id) => document.getElementById(id),
  esc = (s) =>
    String(s)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('"', '&quot;')
const game = $('game'),
  canvas = $('course'),
  ctx = canvas.getContext('2d'),
  admin = $('admin')
let config = structuredClone(defaults),
  logs = [],
  db,
  rev = 0,
  state = 'loading',
  shots = [],
  targets,
  drag,
  timer,
  active,
  W,
  H,
  R,
  X,
  Y,
  scale,
  back = new Image()
// Migrate only prize definitions, never the historical distribution records.
function updatePrizeNames(settings) {
  let changed = false
  for (const grade of settings.grades) {
    if (!grade.item.includes('練習ボール')) continue
    grade.item = grade.item.replaceAll('練習ボール', 'レンジボール')
    changed = true
  }
  return changed
}
function upgradePrizes(record) {
  const renamed = !record.rangeNames && updatePrizeNames(record.config)
  const merged = !record.firstPrizeCup && mergeSpecialPrize(record.config)
  return renamed || merged
}
const openDB = indexedDB.open('nearpin-event', 1)
openDB.onupgradeneeded = () => {
  openDB.result.createObjectStore('data')
  openDB.result.createObjectStore('logs', { keyPath: 'time' })
}
openDB.onerror = () => message('端末の保存機能を有効にしてください')
openDB.onsuccess = () => {
  db = openDB.result
  const tx = db.transaction(['data', 'logs']),
    a = tx.objectStore('data').get('current'),
    b = tx.objectStore('logs').getAll()
  tx.oncomplete = () => {
    const upgraded = a.result && upgradePrizes(a.result)
    if (a.result) {
      config = { ...config, ...a.result.config }
      rev = a.result.rev
    }
    logs = b.result
    if (upgraded) {
      commit(config).then(reset, (error) => {
        reset()
        message(error.message)
      })
    } else reset()
  }
}
function commit(next, entry = null, replacement = null) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['data', 'logs'], 'readwrite'),
      data = tx.objectStore('data'),
      history = tx.objectStore('logs'),
      q = data.get('current')
    let error = '保存できません。端末の空き容量を確認してください。'
    tx.onabort = () => reject(new Error(error))
    tx.oncomplete = () => {
      rev++
      config = next
      if (entry) logs.push(entry)
      if (replacement) logs = replacement
      resolve()
    }
    q.onsuccess = () => {
      if ((q.result?.rev || 0) !== rev) {
        error = '別の画面で更新されました。再読み込みしてください。'
        tx.abort()
        return
      }
      data.put(
        { config: next, rev: rev + 1, rangeNames: true, firstPrizeCup: true },
        'current',
      )
      if (entry) history.add(entry)
      if (replacement) {
        history.clear()
        replacement.forEach((r) => history.add(r))
      }
    }
  })
}
function message(s) {
  $('notice').textContent = s
  $('notice').hidden = !s
}
function dist(d) {
  if (!d) return 'ホールインワン'
  const mm = Math.ceil(d * 1000 - 1e-9)
  return d < 1 ? mm / 10 + ' cm' : mm / 1000 + ' m'
}
// Navigation never starts a new round. A paused draw keeps its original
// targets and completed shots until the result has been committed.
function setOpening(open) {
  game.classList.toggle('opening', open)
  $('gear').hidden = !open
  $('backToStart').hidden = open
  $('backToStart').disabled = open
  $('startYear').firstElementChild.textContent = shots.length
    ? 'つづきから'
    : 'スタート'
}
$('startYear').onclick = () => {
  if (state !== 'ready' || admin.open || !game.classList.contains('opening')) return
  setOpening(false)
  resize()
}
$('backToStart').onclick = () => {
  if (state !== 'ready' || admin.open || drag || game.classList.contains('opening')) return
  setOpening(true)
  resize()
}
function showClubName(settings) {
  const slot = $('clubName')
  const name = settings.brand && !settings.premium ? settings.store.trim() : ''
  slot.hidden = !name
  slot.firstElementChild.textContent = name
  fitClubName(slot)
}
function fitClubName(slot) {
  if (!slot || slot.hidden || !slot.clientWidth) return
  const text = slot.firstElementChild
  const max = Math.max(13, Math.min(42, slot.clientHeight * 0.79))
  text.style.fontSize = max + 'px'
  text.style.whiteSpace = 'nowrap'
  const available = slot.clientWidth * 0.91
  const size = Math.min(max, (max * available) / Math.max(1, text.scrollWidth))
  if (size < Math.min(max * 0.65, 14) && slot.clientHeight > 22) {
    text.style.whiteSpace = 'normal'
    text.style.fontSize = Math.min(slot.clientHeight / 2.25, size * 1.88) + 'px'
    if (text.scrollHeight > slot.clientHeight) {
      text.style.whiteSpace = 'nowrap'
      text.style.fontSize = size + 'px'
    }
  } else text.style.fontSize = size + 'px'
}

function reset() {
  stopEffects()
  syncAudio()
  mapObserver?.disconnect()
  clearTimeout(timer)
  shots = []
  targets = null
  presentStart()
}
function presentStart() {
  cancelFlick(false)
  active = null
  const c = config
  syncBallLogo()
  state = 'ready'
  $('intro').hidden = false
  $('result').hidden = true
  message('')
  const premium = c.premium === true
  game.classList.toggle('premium', premium)
  setOpening(true)
  const heading = document.querySelector('h1')
  heading.textContent = premium ? '年末ニアピンチャレンジ' : c.title
  if (!premium && c.title === 'ニアピンチャレンジ') {
    const word = document.createElement('span')
    word.textContent = 'チャレンジ'
    heading.replaceChildren('ニアピン', word)
  }
  $('sub').textContent = premium ? 'YEAR-END GOLF CHALLENGE' : c.sub
  showClubName(c)
  $('extra').innerHTML =
    (c.brand
      ? (c.logo ? '<img alt="" src="' + c.logo + '"> ' : '') +
        (premium ? esc(c.store) : '')
      : '') +
    (c.period && (c.start || c.end) ? '　' + c.start + ' 〜 ' + c.end : '')
  $('yards').textContent = c.yards
  $('left').textContent = c.count - shots.length
  $('weather').textContent = c.wind
    ? '風 ' +
      ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][c.dir / 45] +
      ' ' +
      c.speed +
      ' m/s'
    : ''
  $('hint').classList.toggle(
    'teach',
    c.mode === 1 &&
      c.tutorial &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  $('hint').hidden = c.mode === 2
  $('shoot').hidden = c.mode !== 2
  game.style.setProperty(
    '--ink',
    [
      '#034a3c',
      '#04647a',
      '#234123',
      '#844524',
      '#142057',
      '#8d2035',
      '#212247',
      '#982020',
      '#a53e67',
      '#06659a',
      '#8a3614',
      '#552276',
    ][c.theme],
  )
  const ended = !c.grades.some(available)
  game.classList.toggle('ended', ended)
  $('eventEnd').hidden = !ended
  if (ended) {
    state = 'empty'
    $('hint').hidden = $('shoot').hidden = true
  }
  back.onload = paint
  back.onerror = premium
    ? () => {
        back.onerror = null
        back.src = '3.webp'
      }
    : null
  back.src = premium
    ? c.sand
      ? 'year.webp'
      : 'year-plain.webp'
    : c.background || c.theme + '.webp'
  resize()
}
function resize() {
  const width = canvas.clientWidth
  const height = canvas.clientHeight
  if (!width || !height) return
  if (width !== W || height !== H) cancelFlick(false)
  W = width
  H = height
  scale = Math.min(W, H)
  X = W / 2
  Y = H * 0.776
  R = Math.min(H * 0.065, W * 0.109)
  // The result map has its own ResizeObserver. Keep the covered course still.
  if (config.premium === true && !$('result').hidden) return
  const dpr = Math.min(2, devicePixelRatio)
  courseRatio = dpr
  canvas.width = W * dpr
  canvas.height = H * dpr
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  game.classList.remove('sideTitle')
  const title = document.querySelector('h1')
  title.style.fontSize = ''
  if (title.scrollWidth > W * 0.93)
    title.style.fontSize =
      (parseFloat(getComputedStyle(title).fontSize) * W * 0.93) /
        title.scrollWidth +
      'px'
  updatePrizeList()
  fitClubName($('clubName'))
  paint()
}
let courseRatio
// Also run at pointer-down, before Safari's pending resize frame can fire.
function syncCourse() {
  if (state === 'loading') return
  if (
    W !== canvas.clientWidth ||
    H !== canvas.clientHeight ||
    courseRatio !== Math.min(2, devicePixelRatio)
  )
    resize()
}
function oval(g, x, y, a, b, color) {
  g.fillStyle = color
  g.beginPath()
  g.ellipse(x, y, a, b, 0, 0, Math.PI * 2)
  g.fill()
}
function ballSprite(dimpled = true) {
  const s = document.createElement('canvas')
  s.width = s.height = 480
  const g = s.getContext('2d')
  g.translate(240, 240)
  const light = g.createRadialGradient(-95, -118, 10, 0, 0, 245)
  ;['#fff', '#fff', '#f4f6fa', '#d0d7de', '#9aa5ad', '#667580'].forEach(
    (v, i) => light.addColorStop([0, 0.24, 0.5, 0.72, 0.91, 1][i], v),
  )
  oval(g, 0, 0, 239, 239, light)
  if (!dimpled) return s
  for (let row = -9; row <= 9; row++) {
    const a = (row + 0.14) * 0.16,
      n = Math.round(34 * Math.cos(a))
    for (let j = -Math.floor(n / 4); j <= n / 4; j++) {
      const b = ((j + (row % 2) * 0.5 + 0.14) * Math.PI * 2) / n
      if (Math.abs(b) > 1.53) continue
      const x = 238 * Math.cos(a) * Math.sin(b),
        y = 238 * Math.sin(a),
        t = Math.atan2(y, x)
      g.save()
      g.translate(x, y)
      g.rotate(t)
      g.scale(Math.cos(a) * Math.cos(b), 1)
      g.rotate(-t)
      const grad = g.createLinearGradient(-8, -16, 9, 16)
      grad.addColorStop(0, '#23375255')
      grad.addColorStop(0.58, '#5060770b')
      grad.addColorStop(1, '#ffffffb0')
      oval(g, 0, 0, 18, 18, grad)
      g.restore()
    }
  }
  return s
}
const sprite = ballSprite()
function flag(x, y, h, cup) {
  if (config.premium === true) return yearFlag(ctx, x, y, h, cup)
  const g = ctx
  g.save()
  g.translate(x, y)
  oval(g, 0, 0, cup, cup * 0.34, '#242815')
  g.scale(h / 100, h / 100)
  g.fillStyle = '#18350944'
  g.fill(new Path2D('M0 1L95 8L92 6L0 -1'))
  g.fillStyle = '#333'
  g.fillRect(-1.7, -99, 3.4, 99)
  g.fillStyle = 'white'
  g.fillRect(-1, -99, 2.1, 70)
  let f = g.createLinearGradient(0, 0, 52, 0)
  ;['#bd001a', '#ff3132', '#d50815', '#ff3826'].forEach((s, i) =>
    f.addColorStop(i / 3, s),
  )
  g.fillStyle = f
  g.fill(new Path2D('M0 -99C19 -110 32 -88 59 -89C37 -83 27 -65 0 -70Z'))
  oval(g, 0, -100, 2.4, 2.4, '#ffd476')
  g.restore()
}
const grain = document.createElement('canvas')
grain.width = grain.height = 180
const brush = grain.getContext('2d')
for (let i = 0; i < 15000; i++)
  (brush.fillStyle = i % 2 ? '#fff2' : '#13260327'),
    brush.fillRect(Math.random() * 180, Math.random() * 180, 1, 2)
let grass = ctx.createPattern(grain, 'repeat')
const turf = new Image(),
  plain = new Image()
turf.onload = () => {
  grass = ctx.createPattern(turf, 'repeat')
}
turf.src = 'turf.webp'
plain.src = '12.webp'
function paint() {
  if (!W || (config.premium === true && !$('result').hidden)) return
  const c = config,
    g = ctx,
    premium = c.premium === true,
    opening = game.classList.contains('opening'),
    w = Math.max(W, H * (premium ? Math.min(1.28, W / H + 0.38) : 0.94)),
    h = H
  // The sunset and floodlit images share the standard course's cup centre.
  // Draw the pin, cup and guide in the same image space as the tee camera.
  const standardGreen = !c.background && (c.theme === 3 || c.theme === 4)
  const pin = premium
    ? H * 0.522
    : H *
      [
        0.492, 0.54, 0.54, 0.54, 0.54, 0.512, 0.512, 0.512, 0.512, 0.54, 0.54,
        0.54,
      ][standardGreen ? 0 : c.theme]
  g.fillStyle = '#459343'
  g.fillRect(0, 0, W, H)
  if (back.complete && back.naturalWidth) g.drawImage(back, X - w / 2, 0, w, h)
  if (!premium && !c.background && !c.sand && plain.naturalWidth) {
    // Replace the bunker strip with a matching, bunker-free fairway.
    g.save()
    const offset = pin - H * 0.536
    for (const sign of [-1, 1]) {
      g.beginPath()
      g.ellipse(
        X + sign * w * 0.218,
        pin + H * 0.018,
        w * 0.105,
        H * 0.048,
        0,
        0,
        Math.PI * 2,
      )
      g.clip()
      g.drawImage(plain, X - w / 2, offset, w, h)
      g.restore()
      g.save()
    }
    g.restore()
  }
  if (state === 'empty') return
  if (active) {
    flight(active, pin)
    return
  }
  flag(X, pin, (premium ? 0.141 : 0.128) * H, Math.max(6, H * 0.009))
  if (opening) return yearBall(X, H * 0.709, Math.min(R * 1.24, H * 0.077))
  if (c.mode === 1 && c.guide) {
    for (let i = 1; i <= 9; i++)
      oval(
        g,
        X,
        pin + i * (Y - R - pin) * 0.074,
        1 + (1.6 * i) / 9,
        1 + (1.6 * i) / 9,
        '#ffffffbd',
      )
  }
  if (c.mode !== 2 && (c.mode === 0 || c.tutorial)) {
    g.save()
    g.translate(X, Y - R - H * 0.033)
    g.scale(scale * 0.04, scale * 0.04)
    g.lineWidth = 0.18
    g.lineJoin = g.lineCap = 'round'
    g.shadowColor = '#154b15'
    g.shadowBlur = 5
    for (let i = 0; i < 3; i++) {
      g.globalAlpha = 1 - 0.27 * i
      g.strokeStyle = 'white'
      g.stroke(new Path2D('M-.59 0L0 -.44 .59 0'))
      g.translate(0, -0.48)
    }
    g.restore()
  }
  if (drag?.up > 0) {
    g.save()
    g.translate(X, Y)
    g.rotate(Math.atan2(drag.dx, drag.up))
    const power = aim(c, drag.dx, drag.up, Math.max(32, drag.elapsed)).power
    const n =
      R +
      Math.min(
        0.3 * H,
        Math.hypot(drag.dx, drag.up) * scale * (0.4 + 0.6 * power),
      )
    g.strokeStyle = power > 1.14 ? '#ffad4f' : '#ffdd58'
    g.lineWidth = 8
    g.lineCap = 'round'
    g.stroke(new Path2D('M0 0V-' + n + 'm-15 16l15 -16 15 16'))
    g.restore()
  }
  if (premium) return yearBall(X, Y, R)
  g.save()
  g.translate(X, Y)
  g.scale(R, R)
  const shadow = g.createRadialGradient(0.45, 0, 0, 0.45, 0, 1.62)
  shadow.addColorStop(0, '#0e2104c9')
  shadow.addColorStop(1, '#10260000')
  g.save()
  g.translate(0, 1.25)
  g.scale(1, 0.23)
  oval(g, 0.45, 0, 1.62, 1.62, shadow)
  g.restore()
  let tee = g.createLinearGradient(-0.12, 0, 0.12, 0)
  tee.addColorStop(0, '#ff6446')
  tee.addColorStop(0.5, '#e62712')
  tee.addColorStop(1, '#83150c')
  g.fillStyle = tee
  g.fill(new Path2D('M-.32 .92Q-.08 1 -.07 1.26H.07Q.08 1 .32 .92Z'))
  g.drawImage(printedBall(), -1, -1, 2, 2)
  g.restore()
}
function field(g, c, x, y, s, t, w, h) {
  if (c.premium === true) return yearField(g, c, x, y, s, t, w, h)
  g.fillStyle = '#51832d'
  g.fillRect(0, 0, w, h)
  const r = c.radius * s
  g.fillStyle = '#72a935'
  g.fillRect(x - r * 1.16, y, r * 2.32, h)
  for (let i = -5; i <= 5; i += 2) {
    g.fillStyle = '#fff1'
    g.fillRect(x + r * i * 0.21, y, r * 0.21, h)
  }
  if (c.sand)
    for (const sign of [-1, 1]) {
      oval(
        g,
        x + sign * r * 1.45,
        y + 0.45 * r * t,
        r * 0.46,
        r * t * 0.68,
        '#435921',
      )
      oval(
        g,
        x + sign * r * 1.45,
        y + 0.49 * r * t,
        r * 0.44,
        r * t * 0.64,
        '#f5e0ac',
      )
    }
  oval(g, x, y, r * 1.05, r * 1.05 * t, '#679529')
  const lawn = g.createLinearGradient(0, y - r * t, 0, y + r * t)
  lawn.addColorStop(0, '#b6da54')
  lawn.addColorStop(1, '#8abb42')
  oval(g, x, y, r, r * t, lawn)
  g.save()
  g.globalAlpha *= 0.49
  g.translate(x, y)
  g.scale(1, t)
  g.fillStyle = grass
  g.fillRect(-x, -y / t, w, h / t)
  g.restore()
}
// The simulation owns the flight path. Only the painted surface turns.
// Integrate every recorded segment, even when the display skips a frame.
function ballSpin(dt) {
  const basis = [1, 0, 0, 0, 1, 0, 0, 0, 1]
  let landed = false
  function advance(from, to) {
    const dx = to.x - from.x,
      dy = to.y - from.y
    const distance = Math.hypot(dx, dy)
    if (from.z <= 0 && to.z <= 0) landed = true
    if (distance && to.z >= 0) {
      // Backspin until impact. Compress fast roll to avoid aliasing on small balls.
      const angle = landed ? distance / (0.16 + distance / (6 * dt)) : -3.6 * dt
      const ax = dy / distance,
        ay = dx / distance
      const c = Math.cos(angle),
        s = Math.sin(angle)
      for (let i = 0; i < 9; i += 3) {
        const x = basis[i],
          y = basis[i + 1],
          z = basis[i + 2]
        const along = (ax * x + ay * y) * (1 - c)
        basis[i] = c * x + s * ay * z + along * ax
        basis[i + 1] = c * y - s * ax * z + along * ay
        basis[i + 2] = c * z + s * (ax * y - ay * x)
      }
    }
    if (to.z <= 0) landed = true
  }
  return { basis, advance }
}

// Project dimple normals onto the visible hemisphere. Keep the highlight and
// rim lighting stationary as the texture passes under them.
function spinRenderer(premium) {
  const base = ballSprite(false)
  if (premium) yearLighting(base)
  const surface = document.createElement('canvas')
  surface.width = surface.height = 160
  const g = surface.getContext('2d')
  const stamp = document.createElement('canvas')
  stamp.width = stamp.height = 32
  const b = stamp.getContext('2d')
  const shade = b.createLinearGradient(10, 3, 22, 29)
  shade.addColorStop(0, '#1e314e85')
  shade.addColorStop(0.55, '#23344b16')
  shade.addColorStop(1, '#fffffff2')
  oval(b, 16, 16, 15.8, 15.8, shade)
  // A uniform spiral avoids conspicuous straight rows on the moving ball.
  const dimples = Array.from({ length: 240 }, (_, i) => {
    const y = (i + 0.5) / 120 - 1
    const radius = Math.sqrt(1 - y * y)
    const phi = i * Math.PI * (3 - Math.sqrt(5))
    return [radius * Math.cos(phi), y, radius * Math.sin(phi)]
  })
  return (m) => {
    g.resetTransform()
    g.clearRect(0, 0, 160, 160)
    g.drawImage(base, 0, 0, 160, 160)
    for (const [a, b, c] of dimples) {
      const z = m[2] * a + m[5] * b + m[8] * c
      if (z <= 0) continue
      const x = m[0] * a + m[3] * b + m[6] * c
      const y = m[1] * a + m[4] * b + m[7] * c
      // Shorten the radial axis by z, preserving the tangential axis.
      const u = x / (1 + z),
        v = y / (1 + z)
      g.setTransform(
        1 - u * x,
        -u * y,
        -u * y,
        1 - v * y,
        80 + 79 * x,
        80 + 79 * y,
      )
      g.drawImage(stamp, -8, -8, 16, 16)
    }
    if (gameInk) printInk(g, gameInk, logoSize(config), m)
    return surface
  }
}
let movingBall, movingYearBall
function flight({ p, length, rotation }, pin) {
  const g = ctx,
    c = config,
    d = c.yards * 0.9144
  const a = clamp(
    1 -
      Math.hypot(p.x - length.x, p.y - length.y) /
        Math.max(0.01, Math.hypot(length.x, length.y + d)),
    0,
    1,
  )
  // Transition from the tee camera to a tracking camera above the landing area.
  const ease = (n) => n * n * (3 - 2 * n)
  const k = ease(clamp((a - 0.38) / 0.56, 0, 1)),
    zoom = ease(clamp((a - 0.63) / 0.37, 0, 1))
  const s = scale * (0.015 + 0.068 * zoom),
    t = 0.27 + 0.35 * zoom
  const ground = Y - (Y - H * 0.61) * ease(a)
  const ballX =
    X +
    clamp(p.x * scale * 0.04, -W * 0.29, W * 0.29) * (1 - k) +
    clamp(p.x * s * 0.38, -W * 0.23, W * 0.23) * k
  const bx = ballX - p.x * s,
    by =
      ground +
      p.y * s * t -
      clamp(p.y * s * t * 0.32, -H * 0.14, H * 0.14) * zoom
  if (a > 0.45) {
    g.save()
    g.globalAlpha = ease(clamp((a - 0.45) / 0.31, 0, 1))
    field(g, c, bx, by, s, t, W, H)
    g.restore()
  }
  const x = X + (bx - X) * k,
    y = pin + (by - pin) * k
  flag(
    x,
    y,
    H * ((c.premium === true ? 0.141 : 0.128) + 0.19 * zoom),
    Math.max(6, s * 0.065),
  )
  const z =
    by -
    p.y * s * t -
    H * (0.48 * Math.tanh((p.z * 5) / d) + 0.075 * Math.tanh(p.z) * zoom)
  const r =
    R * (0.245 + 0.755 * Math.exp(-a * 22)) * clamp(1 + p.z / 0.09, 0, 1)
  oval(g, ballX, by - p.y * s * t, r * 0.93, r * 0.26, '#23330766')
  g.save()
  g.shadowColor = '#071b3288'
  g.shadowBlur = 5
  if (r > 0) {
    const render =
      c.premium === true
        ? (movingYearBall ??= spinRenderer(true))
        : (movingBall ??= spinRenderer(false))
    g.drawImage(render(rotation), ballX - r, z - 2 * r, 2 * r, 2 * r)
  }
  g.restore()
}
// One Web Audio context per page. Safari may interrupt it without suspending it.
let audio,
  musicSource,
  musicBuffer,
  musicStarted,
  musicOffset = 0
let paused = document.hidden,
  failed = false,
  resumeTimer,
  pendingResume,
  clockCheck
const effects = new Set()

function detach(source) {
  source.onended = null
  try {
    source.stop()
  } catch {}
  source.disconnect()
}
function stopEffects() {
  for (const node of effects) detach(node)
  effects.clear()
}
function stopMusic() {
  if (!musicSource) return
  if (Number.isFinite(musicStarted))
    musicOffset =
      Math.max(0, audio.currentTime - musicStarted) % musicBuffer.duration
  detach(musicSource)
  musicSource = null
}
// Render the existing tune once. Wrap note tails across the loop boundary.
function melody(ctx) {
  const pitches = [
    392, 494, 587, 740, 659, 587, 494, 440, 330, 392, 494, 587, 523, 494, 440,
    330,
  ]
  const rate = 24000,
    beat = rate * 0.63
  const buffer = ctx.createBuffer(1, beat * pitches.length, rate)
  const samples = buffer.getChannelData(0)
  pitches.forEach((freq, i) => {
    for (let n = 0; n < rate * 1.9; n++) {
      const t = n / rate,
        envelope =
          Math.min(1, t / 0.009) *
          Math.exp(-3 * t) *
          Math.min(1, (1.9 - t) / 0.03)
      samples[(i * beat + n) % samples.length] +=
        0.023 * envelope * Math.sin(2 * Math.PI * freq * t)
    }
  })
  return buffer
}
function syncAudio() {
  if (!audio) return
  audioRoute(!paused && !document.hidden && (config.music || config.sound))
  const playable =
    !paused && !document.hidden && audio.state === 'running' && !failed
  if (!config.sound || (!playable && !pendingResume?.gesture)) stopEffects()
  if (!playable || !config.music) {
    stopMusic()
    if (!config.music) musicOffset = 0
    return
  }
  monitorAudio(audio)
  if (musicSource) return
  try {
    musicBuffer ??= melody(audio)
    const node = audio.createBufferSource()
    musicSource = node
    node.buffer = musicBuffer
    node.loop = true
    node.connect(audio.destination)
    musicStarted = audio.currentTime - musicOffset
    node.onended = () => {
      node.disconnect()
      if (musicSource === node) {
        musicSource = null
        // A loop that ended during an audio route change can be restarted.
        if (!paused && !document.hidden && config.music) syncAudio()
      }
    }
    node.start(0, musicOffset)
  } catch {
    failed = true
    stopMusic()
  }
}
// iPadOS can leave Web Audio on the ambient (silent-switch) route. Choose
// playback only while this page has sound enabled and is in the foreground.
function audioRoute(enabled) {
  try {
    const session = navigator.audioSession
    if (!session) return
    const type = enabled ? 'playback' : 'auto'
    if (session.type !== type) session.type = type
  } catch {} // Older Safari versions do not expose Audio Session.
}
let primed = false,
  stalled = false,
  touchPrimedFor
function prime(ctx) {
  // Start a real source synchronously inside the activating event. Safari
  // can reject a first start deferred until the resume promise settles.
  const source = ctx.createBufferSource()
  source.buffer = ctx.createBuffer(1, 128, ctx.sampleRate)
  source.connect(ctx.destination)
  source.onended = () => source.disconnect()
  source.start(0)
  primed = true
}
function clearResume() {
  clearTimeout(resumeTimer)
  pendingResume = null
}
function monitorAudio(ctx) {
  if (
    clockCheck ||
    paused ||
    document.hidden ||
    failed ||
    ctx.state === 'closed' ||
    !(config.music || config.sound)
  )
    return
  const before = ctx.currentTime
  clockCheck = setTimeout(
    () => {
      clockCheck = 0
      if (ctx !== audio || paused || document.hidden || failed) return
      if (ctx.state === 'running' && ctx.currentTime === before) {
        // "running" with a stopped clock is a known WebKit wake-up state.
        // Cycle once. If still stuck, replace the context on the next tap.
        if (stalled) {
          failed = true
          syncAudio()
          return
        }
        stalled = true
        wakeAudio(false, true)
      } else {
        if (ctx.currentTime !== before) stalled = false
        if (ctx.state !== 'running') wakeAudio()
        else if (config.music && !musicSource) syncAudio()
      }
      monitorAudio(ctx)
    },
    stalled ? 900 : 1200,
  )
}
function wakeAudio(gesture = false, cycle = false) {
  if (paused || document.hidden) return
  try {
    if (!config.sound && !config.music && !gesture) return
    if (gesture && (!audio || failed || audio.state === 'closed')) {
      clearResume()
      clearTimeout(clockCheck)
      clockCheck = 0
      if (audio) {
        audio.onstatechange = null
        stopEffects()
        stopMusic()
        if (audio.state !== 'closed') audio.close().catch(() => {})
      }
      audioRoute(config.music || config.sound)
      const Context = window.AudioContext || window.webkitAudioContext
      audio = new Context()
      primed = stalled = failed = false
      const owned = audio
      audio.onstatechange = () => {
        if (owned !== audio) return
        if (owned.state === 'running' && !pendingResume?.cycle) clearResume()
        syncAudio()
        if (
          !failed &&
          !pendingResume &&
          ['interrupted', 'suspended'].includes(owned.state)
        )
          wakeAudio()
      }
    }
    const ctx = audio
    if (!ctx || failed || ctx.state === 'closed') return
    if (gesture && (!primed || ctx.state !== 'running')) prime(ctx)
    monitorAudio(ctx)
    if (!cycle && ctx.state === 'running') {
      if (!pendingResume?.cycle) clearResume()
      syncAudio()
      return
    }
    if (
      pendingResume &&
      (!gesture || (pendingResume.cycle && pendingResume.gesture))
    )
      return
    clearResume()
    const attempt = { gesture, cycle: cycle || ctx.state === 'interrupted' }
    pendingResume = attempt
    const current = () => attempt === pendingResume && ctx === audio
    const finish = () => {
      if (!current()) return
      clearResume()
      if (!paused && ctx.state !== 'running' && gesture) failed = true
      syncAudio()
    }
    resumeTimer = setTimeout(finish, 1200)
    // In the interrupted state WebKit may require suspend before resume.
    // Queue both calls while activation is still valid. Ignore stale promises.
    if (attempt.cycle) ctx.suspend().catch(() => {})
    ctx.resume().then(finish, finish)
  } catch {
    clearResume()
    failed = true
    syncAudio()
  }
}
function pauseAudio() {
  paused = true
  primed = stalled = false
  touchPrimedFor = null
  clearResume()
  clearTimeout(clockCheck)
  clockCheck = 0
  syncAudio()
  if (audio?.state === 'running') audio.suspend().catch(() => {})
}
function restoreAudio() {
  if (document.hidden) return
  paused = false
  if (!audio) return
  audioRoute(config.sound || config.music)
  wakeAudio()
}
document.addEventListener('visibilitychange', () =>
  document.hidden ? pauseAudio() : restoreAudio(),
)
document.addEventListener('freeze', pauseAudio)
document.addEventListener('resume', restoreAudio)
window.addEventListener('pagehide', pauseAudio)
window.addEventListener('pageshow', restoreAudio)
window.addEventListener('focus', restoreAudio)
function unlockAudio(event) {
  if (document.hidden) return
  paused = false
  if (
    !config.sound &&
    !config.music &&
    !(admin.open && (draft?.music || draft?.sound))
  )
    return
  // A touch pointerdown may precede transient user activation on iPad.
  if (event.type === 'touchend' && touchPrimedFor !== audio) primed = false
  wakeAudio(true)
  if (event.type === 'touchend' && primed) touchPrimedFor = audio
}
for (const event of [
  'pointerdown',
  'pointerup',
  'touchstart',
  'touchend',
  'keydown',
  'click',
]) {
  document.addEventListener(event, unlockAudio, {
    capture: true,
    passive: true,
  })
}
document.addEventListener(
  'click',
  (e) => {
    if (e.target.closest('button')) note(800, 0.07, 0.04)
  },
  true,
)

function effect(play) {
  if (!audio || paused || document.hidden || failed || !config.sound) return
  if (audio.state !== 'running' && !pendingResume?.gesture) return
  try {
    const source = play()
    effects.add(source)
    source.onended = () => {
      effects.delete(source)
      source.disconnect()
    }
  } catch {
    failed = true
    syncAudio()
  }
}
function rustle(duration, frequency, level, end) {
  effect(() => {
    const n = Math.ceil(duration * audio.sampleRate),
      buf = audio.createBuffer(1, n, audio.sampleRate),
      data = buf.getChannelData(0)
    for (let i = 0; i < n; i++)
      data[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2
    const noise = audio.createBufferSource(),
      filter = audio.createBiquadFilter(),
      gain = audio.createGain(),
      now = audio.currentTime
    noise.buffer = buf
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(frequency, now)
    filter.frequency.exponentialRampToValueAtTime(end, now + duration)
    gain.gain.value = level
    noise.connect(filter).connect(gain).connect(audio.destination)
    noise.start()
    return noise
  })
}
function note(
  freq,
  duration = 0.1,
  volume = 0.08,
  delay = 0,
  to = freq,
  type = 'sine',
) {
  effect(() => {
    const o = audio.createOscillator(),
      a = audio.createGain(),
      start = audio.currentTime + delay
    o.type = type
    o.frequency.setValueAtTime(freq, start)
    o.frequency.exponentialRampToValueAtTime(to, start + duration)
    a.gain.setValueAtTime(0.0001, start)
    a.gain.exponentialRampToValueAtTime(volume, start + 0.009)
    a.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    o.connect(a).connect(audio.destination)
    o.start(start)
    o.stop(start + duration + 0.02)
    return o
  })
}
function cancelFlick(redraw = true) {
  if (!drag) return
  const { id } = drag
  drag = null
  try {
    if (game.hasPointerCapture(id)) game.releasePointerCapture(id)
  } catch {} // Safari may have discarded the pointer during rotation.
  if (redraw) paint()
}
function coursePoint(e, rect) {
  return {
    x: ((e.clientX - rect.left) * W) / rect.width,
    y: ((e.clientY - rect.top) * H) / rect.height,
  }
}
game.onpointerdown = (e) => {
  if (drag && !game.hasPointerCapture(drag.id)) cancelFlick()
  if (
    state !== 'ready' ||
    game.classList.contains('opening') ||
    admin.open ||
    config.mode === 2 ||
    e.target.closest('button')
  )
    return
  syncCourse()
  if (drag) return
  const rect = canvas.getBoundingClientRect()
  if (!rect.width || !rect.height) return
  const { x, y } = coursePoint(e, rect)
  if (Math.hypot(x - X, y - Y) > Math.max(54, R * 1.65)) return
  try {
    game.setPointerCapture(e.pointerId)
  } catch {
    return
  }
  drag = { id: e.pointerId, x, y, start: e.timeStamp, rect }
}
function updateFlick(e) {
  if (drag?.id !== e.pointerId) return false
  const rect = canvas.getBoundingClientRect()
  const start = drag.rect
  // Never combine samples from two different coordinate systems.
  if (
    !game.hasPointerCapture(e.pointerId) ||
    start.width !== rect.width ||
    start.height !== rect.height ||
    start.left !== rect.left ||
    start.top !== rect.top
  ) {
    cancelFlick()
    syncCourse()
    return false
  }
  const { x, y } = coursePoint(e, rect)
  drag.elapsed = e.timeStamp - drag.start
  drag.dx = (x - drag.x) / scale
  drag.up = (drag.y - y) / scale
  return true
}
// Some touch browsers treat a fast swipe as inertial scrolling and
// swallow the following tap. Only suppress the native pan on the ball.
canvas.addEventListener(
  'touchmove',
  (e) => {
    if (drag && e.cancelable) e.preventDefault()
  },
  { passive: false },
)
game.onpointermove = (e) => {
  if (updateFlick(e)) paint()
}
game.onpointercancel = game.onlostpointercapture = (e) => {
  if (drag?.id === e.pointerId) cancelFlick()
}
game.onpointerup = (e) => {
  if (!updateFlick(e)) return
  const { dx, up, elapsed } = drag
  cancelFlick()
  if (up > 0.045 && elapsed < 1200)
    launch(aim(config, dx, up, Math.max(16, elapsed)))
}
$('shoot').onclick = () => {
  launch({ power: 1, angle: 0 })
}
function launch(input) {
  if (state !== 'ready' || admin.open || game.classList.contains('opening')) return
  // Stock alone decides whether the event has ended. Never draw a prize
  // assigned zero weight, even when it is the only one still available.
  if (
    usesLottery(config) &&
    !config.grades.some((g) => available(g) && g.weight > 0)
  ) {
    alert('スタッフにお声がけください')
    return
  }
  stopPrizePages()
  state = 'flying'
  $('backToStart').disabled = true
  $('intro').hidden = true
  message('')
  if (usesLottery(config)) targets ??= plan(config)
  const { frames, end } = simulate(config, input, targets?.[shots.length])
  rustle(0.14, 4600, 0.65, 950)
  rustle(1.8, 1200, 0.12, 360)
  note(1900, 0.13, 0.22, 0, 160, 'triangle')
  note(3100, 0.055, 0.14)
  note(480, 1.4, 0.035, 0.08, 130)
  const start = performance.now(),
    duration = clamp(frames.length * step * 680, 1950, 4200)
  const spin = ballSpin(duration / (1000 * frames.length))
  let last = 0,
    rolling = false
  function tick(now) {
    const n = clamp(
      Math.floor(((now - start) / duration) * frames.length),
      0,
      frames.length - 1,
    )
    // Don't replay a backlog of impacts after a backgrounded frame.
    const skipped = ((n - last) * duration) / frames.length > 150
    for (let j = last + 1; j <= n; j++) {
      spin.advance(frames[j - 1], frames[j])
      if (!skipped && frames[j - 1].z > 0 && frames[j].z === 0) {
        rustle(0.18, 950, 0.3, 300)
        note(195, 0.12, 0.13, 0, 52)
      }
      if (!rolling && frames[j - 1].z === 0 && frames[j].z === 0) {
        rolling = true
        if (skipped) continue
        rustle(0.65, 800, 0.095, 280)
        for (let i = 0; i < 10; i++) note(82 + i, 0.06, 0.023, i * 0.04)
      }
    }
    last = n
    active = { p: frames[n], length: end, rotation: spin.basis }
    paint()
    if (n < frames.length - 1) requestAnimationFrame(tick)
    else {
      if (!end.d) {
        note(950, 0.16, 0.12)
        note(580, 0.2, 0.1, 0.09)
      }
      shots.push(end)
      setTimeout(finish, 440)
    }
  }
  requestAnimationFrame(tick)
}
async function finish() {
  if (shots.length < config.count) {
    message(shots.length + ' 球目　' + dist(shots.at(-1).d))
    timer = setTimeout(() => {
      active = null
      message('')
      $('left').textContent = config.count - shots.length
      $('intro').hidden = false
      state = 'ready'
      $('backToStart').disabled = false
      resize()
    }, 1600)
    return
  }
  const next = structuredClone(config),
    r = settle(next, shots)
  try {
    await commit(next, r)
  } catch (e) {
    message(e.message)
    return
  }
  showResult(r)
}
let mapObserver
function drawMap(r, hole) {
  const map = $('map')
  if (!map || !map.clientHeight) return
  const ratio = map.clientWidth / map.clientHeight
  map.width = Math.ceil(460 * Math.max(1, ratio))
  map.height = Math.ceil(460 * Math.max(1, 1 / ratio))
  const g = map.getContext('2d'),
    s = 175 / Math.max(0.16, r.best.d)
  g.translate(map.width / 2 - 320, map.height / 2 - 220)
  g.save()
  g.resetTransform()
  field(g, config, map.width / 2, map.height / 2, s, 1, map.width, map.height)
  g.restore()
  const x = 320 + s * r.best.x,
    y = 220 - s * r.best.y
  g.strokeStyle = 'white'
  g.lineWidth = 3
  g.setLineDash([7, 5])
  g.beginPath()
  g.moveTo(x, y)
  g.lineTo(320, 220)
  g.stroke()
  oval(g, 320, 220, 19, 19, 'white')
  oval(g, 320, 220, 16, 16, '#142c23')
  if (config.premium === true) yearFlag(g, 320, 220, 104, 11)
  else {
    g.fillStyle = '#eb2431'
    g.fill(new Path2D('M320 216V143L374 163L320 180'))
  }
  g.shadowColor = '#092b25'
  g.shadowOffsetX = 4
  g.shadowOffsetY = 6
  g.shadowBlur = 6
  g.drawImage(
    printedBall(),
    x - (hole ? 12 : 17),
    y - (hole ? 12 : 17),
    hole ? 24 : 34,
    hole ? 24 : 34,
  )
}
function showResult(r) {
  const win = $('result'),
    hole = !r.best.d
  state = 'result'
  win.hidden = false
  win.style.backgroundImage = config.cover
    ? 'linear-gradient(#002a2266,#002a2266),url(' + config.cover + ')'
    : ''
  win.style.backgroundSize = 'cover'
  win.style.backgroundPosition = 'center'
  win.className = hole && config.fx && config.premium !== true ? 'jackpot' : ''
  win.innerHTML =
    '<article><div class="map"><canvas width="640" height="440" id="map"></canvas></div><div class="award"><div>ベストショット　ピンまで</div><strong>' +
    dist(r.best.d) +
    '</strong><h2 style="border-color:' +
    colors[r.color] +
    '">' +
    esc(r.grade) +
    '</h2>' +
    (r.issued
      ? (r.grade !== r.issued ? '代替景品（' + esc(r.issued) + '）<br>' : '') +
        esc(r.item) +
        ' <b>' +
        r.balls +
        ' 球</b>'
      : '景品はスタッフにお尋ねください') +
    (shots.length > 1
      ? '<div class="records">' +
        shots
          .map(
            (p, i) =>
              (p === r.best ? '★ ' : '') + (i + 1) + '球目 ' + dist(p.d),
          )
          .join('　') +
        '</div>'
      : '') +
    '</div><footer id="again">結果を確認してください</footer></article>'
  if (config.premium === true) yearAward(win, r)
  const observer = new ResizeObserver(() => drawMap(r, hole))
  observer.observe($('map'))
  mapObserver = observer
  drawMap(r, hole)
  if (config.fx)
    win.querySelector('article').animate(
      [
        { transform: 'scale(.86)', opacity: 0.2 },
        { transform: 'scale(1)', opacity: 1 },
      ],
      { duration: 400 },
    )
  ;(hole
    ? [523, 659, 784, 1047, 784, 1047, 1319, 1568]
    : [523, 659, 784, 1047]
  ).forEach((v, i) => note(v, 0.68, 0.12, i * 0.14, v, 'triangle'))
  timer = setTimeout(() => {
    state = 'done'
    $('again').textContent = 'タップして最初に戻る'
    if (config.auto)
      timer = setTimeout(
        reset,
        Math.max(0, config.seconds - config.delay) * 1000,
      )
  }, config.delay * 1000)
}
$('result').onclick = () => {
  if (state === 'done') reset()
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js')
