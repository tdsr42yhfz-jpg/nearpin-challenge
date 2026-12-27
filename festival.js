'use strict'

// Optional fields: older installations and backups continue to select the original plate.
const yearCourses = {
  classic: courseArt[8],
  garden: ['garden', [0.5, 0.425], [0.5, 0.529]],
  fuji: ['fuji', [0.5, 0.408], [0.5, 0.553]],
}
const dayParts = ['morning', 'day', 'evening', 'night']
const phaseNames = ['朝', '昼', '夕方', '夜']
const phaseStarts = ['06:00', '10:00', '16:00', '18:00']
function selectedArt(c) {
  return c.premium
    ? yearCourses[c.yearDesign] || yearCourses.classic
    : courseArt[c.theme]
}
function seasonal(c) {
  return c.premium && (c.yearDesign === 'garden' || c.yearDesign === 'fuji')
}
function festivalError(c) {
  if (
    ('yearDesign' in c && !Object.keys(yearCourses).includes(c.yearDesign)) ||
    ('dayPhase' in c && !['auto', ...dayParts].includes(c.dayPhase)) ||
    ('fireworks' in c && typeof c.fireworks !== 'boolean')
  )
    return '年末デザインの設定を確認してください'
  const times = c.dayTimes
  if (
    'dayTimes' in c &&
    (!Array.isArray(times) ||
      times.length !== 4 ||
      !dayParts.every(
        (_, i) =>
          typeof times[i] === 'string' &&
          /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(times[i]) &&
          (!i || times[i] > times[i - 1]),
      ))
  )
    return '開始時刻は朝、昼、夕方、夜の順に設定してください'
  return ''
}
function localPhase(c, date = new Date()) {
  if (dayParts.includes(c.dayPhase)) return c.dayPhase
  const times = c.dayTimes || phaseStarts
  // Compare wall-clock minutes rather than elapsed time since midnight (DST).
  const now = date.getHours() * 60 + date.getMinutes()
  for (let i = 3; i >= 0; i--)
    if (now >= Number(times[i].slice(0, 2)) * 60 + Number(times[i].slice(3)))
      return dayParts[i]
  return 'night'
}
function festivalSettings() {
  if (!draft.premium) return ''
  const names = ['花火の夜景', '朱橋の庭園', '雪富士の湖畔']
  const cards = Object.keys(yearCourses)
    .map(
      (key, i) =>
        '<button type="button" aria-pressed="' +
        ((draft.yearDesign || 'classic') === key) +
        '" ' +
        'onclick="draft.yearDesign=\'' +
        key +
        '\';render(true)">' +
        '<img alt="" src="' +
        fileURL(yearCourses[key][0] + '-wide') +
        '"><span>' +
        names[i] +
        '</span></button>',
    )
    .join('')
  const heading =
    '<h3>年末デザイン</h3><div class="themes yearCourses">' + cards + '</div>'
  if (!seasonal(draft))
    return (
      heading +
      '<small>従来の夜景です。時間連動と花火演出は、朱橋の庭園と雪富士の湖畔で使えます。</small>'
    )
  return (
    heading +
    '<div id="dayPreview"><canvas id="lightPreview" aria-label="年末デザインのプレビュー"></canvas><span id="lightLabel"></span></div>' +
    '<label>時間帯<select id="dayPhase" onchange="draft.dayPhase=this.value;updateFestivalPreview()">' +
    ['auto', ...dayParts]
      .map(
        (value, i) =>
          '<option value="' +
          value +
          '" ' +
          ((draft.dayPhase || 'auto') === value ? 'selected' : '') +
          '>' +
          ['自動（端末時刻）', ...phaseNames][i] +
          '</option>',
      )
      .join('') +
    '</select></label><div class="dayTimes">' +
    phaseNames
      .map(
        (name, i) =>
          '<label>' +
          name +
          'の開始<input type="time" required value="' +
          esc((draft.dayTimes || phaseStarts)[i]) +
          '" oninput="editTime(' +
          i +
          ',this.value)"></label>',
      )
      .join('') +
    '</div><label>花火演出（夜のみ）<input type="checkbox" id="fireworksSwitch" ' +
    (draft.fireworks !== false ? 'checked' : '') +
    ' onchange="draft.fireworks=this.checked;updateFestivalPreview()"></label>'
  )
}
function editTime(index, value) {
  draft.dayTimes ??= phaseStarts.slice()
  draft.dayTimes[index] = value
  updateFestivalPreview()
}
function updateFestivalPreview() {
  validate()
  previewFestival()
  previewStartList()
}
// Preview is one still frame on demand, never another animation loop.
function previewFestival() {
  const display = $('lightPreview')
  if (!display || !admin.open || festivalError(draft)) return
  const wide = W > H,
    phase = localPhase(draft)
  const name = draft.yearDesign + (wide ? '-wide' : '-tall')
  const bursts = phase === 'night' && draft.fireworks !== false
  const key = [name, phase, bursts].join('/')
  $('lightLabel').textContent =
    phaseNames[dayParts.indexOf(phase)] +
    'のプレビュー' +
    (bursts ? ' ・ 花火あり' : '')
  paintPreview(display, key, name, wide, phase, bursts)
}
function previewListLight(preview, wide) {
  if (festivalError(draft)) return
  const phase = localPhase(draft),
    name = draft.yearDesign + (wide ? '-wide' : '-tall')
  const bursts = phase === 'night' && draft.fireworks !== false
  paintPreview(
    preview,
    [name, phase, bursts].join('/'),
    name,
    wide,
    phase,
    bursts,
  )
}
function paintPreview(display, key, name, wide, phase, bursts) {
  if (display.dataset.view === key) return
  display.dataset.view = key
  const img = new Image()
  img.onload = () => {
    if (!admin.open || !display.isConnected || display.dataset.view !== key)
      return
    const picture =
      display.id === 'lightPreview' ? display : document.createElement('canvas')
    picture.width = wide ? 900 : 324
    picture.height = wide ? 450 : 576
    const g = picture.getContext('2d')
    const lights = illuminate(
      img,
      phase,
      selectedArt(draft)[wide ? 2 : 1][1],
      picture.width,
      picture.height,
    )
    g.drawImage(lights.canvas, 0, 0)
    lights.canvas.width = 0
    if (bursts) previewBursts(g, picture.width, picture.height, lights.edge)
    if (picture !== display) {
      display.style.backgroundImage =
        'url("' + picture.toDataURL('image/jpeg', 0.87) + '")'
      picture.width = 0
    }
  }
  img.src = fileURL(name)
}

// Re-light each unmarked blue-hour photograph only when its orientation or phase
// changes. Derive the real tree/mountain outline once, also used to mask fireworks.
const lightProfiles = {
  morning: ['#347cbf', '#9dcfed', '#ffe1ad', [1.08, 1.0, 0.89]],
  day: ['#0856bb', '#46a8fa', '#caefff', [1, 1.06, 1.03]],
  evening: ['#2a235d', '#bf5571', '#ffbd68', [1.04, 0.79, 0.67]],
  night: ['#030925', '#111f46', '#4c4a71', [0.52, 0.69, 0.83]],
}
function illuminate(
  image,
  phase,
  cup,
  w = image.naturalWidth,
  h = image.naturalHeight,
) {
  const result = document.createElement('canvas')
  result.width = w
  result.height = h
  const g = result.getContext('2d', { alpha: false, willReadFrequently: true })
  const [from, mid, to, gain] = lightProfiles[phase]
  const limit = Math.ceil(h * 0.38)
  g.drawImage(image, 0, 0, w, h)
  const pixels = g.getImageData(0, 0, w, h)
  const data = pixels.data
  const edge = new Uint16Array(w)
  const night = phase === 'night',
    late = phase === 'evening'
  const warm = late || phase === 'morning'
  let seed = 27135
  const noise = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let x = 0; x < w; x++) {
    let y = Math.floor(h * 0.186)
    while (y < limit) {
      const i = (y * w + x) * 4
      const prev = i - 4 * w * Math.max(2, Math.round(0.003 * h))
      if (
        data[i + 1] < data[prev + 1] - 16 ||
        data[i + 2] < data[prev + 2] - 18 ||
        data[i + 2] - data[i + 1] < 38 ||
        data[i] > data[i + 1] - 12
      )
        break
      y++
    }
    edge[x] = y
  }

  for (let y = 0; y < h; y++) {
    const v = y / h
    const turf = clamp((v - cup + 0.042) * 10, 0, 1)
    const flood = night
      ? 0.18 * Math.exp(-Math.pow((v - cup) / 0.06, 2)) + 0.08 * turf
      : 0
    const mist = warm ? Math.max(0, 1 - Math.abs(v - 0.278) * 7) : 0
    for (let x = 0, i = y * w * 4; x < w; x++, i += 4) {
      if (y < edge[x]) continue
      const r = data[i],
        green = data[i + 1],
        b = data[i + 2]
      const lamp =
        (1 - turf) *
        clamp((r - 160) / 70, 0, 1) *
        clamp((green - b + 10) / 42, 0, 1)
      const light = flood + lamp * (night ? 0.49 : late ? 0.2 : -0.15)
      data[i] = r * (gain[0] + light) + mist * (late ? 68 : 48)
      data[i + 1] = green * (gain[1] + light * 0.77) + mist * 30
      data[i + 2] = b * (gain[2] + light * 0.38) + mist * 18 + (night ? 11 : 0)
    }
  }
  g.putImageData(pixels, 0, 0)
  const sky = g.createLinearGradient(0, 0, 0, h * (w > h ? 0.35 : 0.308))
  sky.addColorStop(0, from)
  sky.addColorStop(0.69, mid)
  sky.addColorStop(1, to)
  g.save()
  g.clip(skyPath(edge, 0, 0, w, h, w, h))
  g.fillStyle = sky
  g.fillRect(0, 0, w, limit)
  if (warm) {
    const sx = w * (late ? 0.71 : 0.29),
      sy = h * 0.275
    const sun = g.createRadialGradient(sx, sy, 0, sx, sy, h * 0.29)
    sun.addColorStop(0, '#fffde2')
    sun.addColorStop(0.055, '#ffedaf')
    sun.addColorStop(0.21, '#ffd47b99')
    sun.addColorStop(1, '#ffb87100')
    g.fillStyle = sun
    g.fillRect(0, 0, w, limit)
  }
  if (night) {
    g.fillStyle = '#fff8e0'
    for (let n = 0; n < (w * h) / 5500; n++) {
      const size = (0.0004 + 0.0011 * noise()) * Math.min(w, h)
      g.globalAlpha = 0.16 + noise() * 0.64
      g.fillRect(w * noise(), limit * noise(), size, size)
    }
  }
  g.restore()
  return { canvas: result, edge }
}
function skyPath(edge, left, top, w, h, iw, ih) {
  const path = new Path2D()
  path.moveTo(left, top)
  for (let x = 0; x < iw; x++)
    path.lineTo(left + ((x + 0.5) * w) / iw, top + (edge[x] * h) / ih)
  path.lineTo(left + w, top)
  path.closePath()
  return path
}

// Fireworks own a private random stream; no visual event consumes a game draw.
const burstColors = ['#ffd387', '#fff5df', '#ff545e', '#ffae59', '#cbdfff']
const flares = []
function glow(g, color, x, y, r, opacity) {
  if (!flares[color]) {
    const tile = document.createElement('canvas')
    tile.width = tile.height = 96
    const brush = tile.getContext('2d')
    const light = brush.createRadialGradient(48, 48, 0, 48, 48, 48)
    light.addColorStop(0, '#fff9ed')
    light.addColorStop(0.09, burstColors[color] + 'd5')
    light.addColorStop(0.3, burstColors[color] + '66')
    light.addColorStop(1, burstColors[color] + '00')
    brush.fillStyle = light
    brush.fillRect(0, 0, 96, 96)
    flares[color] = tile
  }
  g.globalAlpha = opacity
  g.drawImage(flares[color], x - r, y - r, 2 * r, 2 * r)
}
function newShell() {
  return { age: 10, particles: new Float32Array(144 * 4) }
}
function fillShell(shell, rand, x, y, r, base, color, count) {
  shell.age = -0.68 - rand() * 0.42
  shell.lift = -shell.age
  shell.duration = 1.65 + rand() * 0.95
  shell.color = color
  shell.inner = color === 2 ? 0 : rand() < 0.5 ? 1 : color
  shell.x = x
  shell.y = y
  shell.r = r
  shell.base = base
  shell.slant = (rand() - 0.5) * r * 0.88
  shell.drift = (rand() - 0.5) * 0.16
  shell.n = count
  const p = shell.particles
  const willow = rand() > 0.57
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996323 + rand() * 0.045
    const z = i / count
    const v = Math.sqrt(1 - z * z) * (0.83 + rand() * 0.19)
    p[i * 4] = v * Math.cos(a)
    p[i * 4 + 1] = v * Math.sin(a)
    p[i * 4 + 2] = (0.31 + rand() * 0.24) * (willow ? 1.65 : 1)
    p[i * 4 + 3] = 0.67 + rand() * 0.33
  }
}
function drawShell(g, s, lite = false) {
  const r = s.r
  g.lineCap = 'round'
  if (s.age < 0) {
    const t = 1 + s.age / s.lift
    const trail = 1 - t
    const x = s.x + s.slant * trail,
      y = s.y + (s.base - s.y) * trail * (1 - 0.49 * t)
    g.strokeStyle = '#ffcc82'
    g.lineWidth = Math.max(0.7, r * 0.011)
    g.beginPath()
    for (let j = 0; j < 19; j++) {
      const u = t - j * 0.017
      if (u < 0) break
      const px = s.x + s.slant * (1 - u),
        py = s.y + (s.base - s.y) * (1 - u) * (1 - 0.49 * u)
      g.globalAlpha = 0.84 - j * 0.042
      if (j) {
        g.lineTo(px, py)
        g.stroke()
        g.beginPath()
        if (j % 2 === 0)
          g.fillRect(px + Math.sin(u * 125) * r * 0.018, py, 1, 1.4)
      }
      g.moveTo(px, py)
    }
    glow(g, 0, x, y, r * 0.13, 0.91)
    return
  }
  const t = s.age / s.duration
  if (t >= 1) return
  // Radial velocity decays with drag. Each ember keeps its own gravity and
  // lifetime. Sample a continuous curve for the tail even on a dropped frame.
  const p = s.particles
  const life = 1 - t * t
  const size = (1 - Math.exp(-4.1 * t)) * r
  const tail = Math.max(0, t - 0.28 - 0.2 * t)
  const behind = (1 - Math.exp(-4.1 * tail)) * r
  const middle = (t + tail) * 0.5
  const mid = (1 - Math.exp(-4.1 * middle)) * r
  const d = r * t * t,
    e = r * tail * tail,
    f = r * middle * middle
  const controlRadius = 2 * mid - 0.5 * (size + behind)
  const bend = 2 * f - 0.5 * (d + e)
  glow(g, s.color, s.x, s.y, r * (0.85 + size / r), 0.24 * life)
  const heat = clamp(5 * t, 0.05, 1)
  // The launcher trail lingers briefly after ignition.
  if (t < 0.27) {
    g.globalAlpha = 0.44 * (1 - t / 0.27)
    g.strokeStyle = '#ffdaa2'
    g.lineWidth = Math.max(0.65, r * 0.009)
    g.beginPath()
    g.moveTo(s.x, s.y)
    g.quadraticCurveTo(
      s.x + s.slant * 0.5,
      s.y + (s.base - s.y) * 0.28,
      s.x + s.slant,
      s.base,
    )
    g.stroke()
  }
  glow(g, 0, s.x, s.y, r * 0.43, life * 0.96)
  for (let group = 0; group < 3; group++) {
    const color = group === 2 ? s.inner : s.color
    const first = Math.floor((group * s.n) / 3) * 4
    const end = Math.floor(((group + 1) * s.n) / 3) * 4
    g.beginPath()
    for (let i = first; i < end; i += 4) {
      if (p[i + 3] < t) continue
      const vx = p[i],
        vy = p[i + 1],
        fall = p[i + 2]
      g.moveTo(s.x + vx * behind + s.drift * e, s.y + vy * behind + fall * e)
      g.quadraticCurveTo(
        s.x + vx * controlRadius + s.drift * bend,
        s.y + vy * controlRadius + fall * bend,
        s.x + vx * size + s.drift * d,
        s.y + vy * size + fall * d,
      )
    }
    g.strokeStyle = burstColors[color]
    if (!lite) {
      g.lineWidth = Math.max(1.6, 0.037 * r)
      g.globalAlpha = 0.13 * life * heat
      g.stroke()
    }
    g.lineWidth = Math.max(lite ? 1 : 0.54, r * (lite ? 0.014 : 0.01))
    g.globalAlpha = (0.82 - 0.13 * group) * life * heat
    g.stroke()
    g.fillStyle = color === 2 ? '#ffc0a2' : '#fff4cf'
    // Batch the bright tips and omit secondary sparks on slow devices.
    if (lite) {
      g.beginPath()
      const sizeTip = Math.max(1.45, r * 0.018)
      for (let i = first; i < end; i += 4) {
        if (p[i + 3] < t) continue
        g.rect(
          s.x + p[i] * size + s.drift * d - sizeTip * 0.5,
          s.y + p[i + 1] * size + p[i + 2] * d - sizeTip * 0.5,
          sizeTip,
          sizeTip,
        )
      }
      g.globalAlpha = life * heat * (0.77 + 0.19 * Math.sin(45 * t + group))
      g.fill()
      continue
    }
    for (let i = first; i < end; i += 4) {
      const remaining = p[i + 3] - t
      if (remaining < 0) continue
      const x = s.x + p[i] * size + s.drift * d
      const y = s.y + p[i + 1] * size + p[i + 2] * d
      const intensity =
        heat * Math.min(1, remaining * 4) * (0.68 + 0.32 * Math.cos(i + 50 * t))
      const tip = Math.max(0.8, r * 0.012)
      if (i % 8 === 0) glow(g, color, x, y, tip * 4, intensity * 0.57)
      g.globalAlpha = intensity
      g.fillRect(x - tip * 0.5, y - tip * 0.5, tip, tip)
      g.globalAlpha = intensity * 0.65
      // Flecks along the same curved trail break up the continuous ribbons.
      for (let j = 0; j < 2; j++) {
        const u = (p[i + 3] - 0.67) * 1.55 + 0.45 * j
        const a =
          behind * (1 - u) * (1 - u) +
          2 * controlRadius * u * (1 - u) +
          size * u * u
        const b = e * (1 - u) * (1 - u) + 2 * bend * u * (1 - u) + d * u * u
        g.fillRect(
          s.x + p[i] * a + s.drift * b,
          s.y + p[i + 1] * a + p[i + 2] * b,
          tip * 0.82,
          tip * 0.82,
        )
      }
    }
  }
}
function previewBursts(g, w, h, edge) {
  let seed = 2000
  const rand = () => (seed = Math.imul(48271, seed) >>> 0) / 4294967296
  const s = newShell()
  g.save()
  g.clip(skyPath(edge, 0, 0, w, h, w, h))
  g.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 5; i++) {
    fillShell(
      s,
      rand,
      (w * (i + 1)) / 6,
      h * (i % 2 ? 0.112 : 0.168),
      h * (i === 2 ? 0.132 : 0.099),
      h * 0.34,
      [2, 0, 0, 2, 1][i],
      90,
    )
    s.age = 0.62 + i * 0.078
    drawShell(g, s)
  }
  g.restore()
}

const skyCanvas = $('fireSky')
const skyOutput = skyCanvas.getContext('2d')
// When compositing is slow, batch the smaller frame into one upload.
const lowBuffer = document.createElement('canvas')
let sparks = skyOutput
const shells = Array.from({ length: 7 }, newShell)
let skySeed = (performance.now() * 1000 + Date.now()) >>> 0
function fireRand() {
  skySeed = (Math.imul(1664525, skySeed) + 1013904223) >>> 0
  return skySeed / 4294967296
}
let quality =
  navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 4 ? 1 : 2
let skyFrame = 0,
  nextDraw = 0,
  lastDraw = 0,
  nextShell = 0,
  volley = 0,
  frames = 0,
  sampleMs = 0
let lighting, skyWindow, clockTimer, fade
const oldLight = $('oldLight')
function clearFade() {
  fade?.cancel()
  fade = null
  oldLight.hidden = true
  oldLight.width = oldLight.height = 0
}
function resetSky() {
  cancelAnimationFrame(skyFrame)
  skyFrame = 0
  skyCanvas.hidden = true
  for (const shell of shells) shell.age = 10
  nextDraw = lastDraw = nextShell = frames = sampleMs = volley = 0
}
function updateLights(image, phase, left, top, w, h) {
  if (!phase) {
    if (lighting) {
      clearFade()
      resetSky()
      if (skyWindow?.mask) skyWindow.mask.width = 0
      lighting.canvas.width = 0
      lighting = skyWindow = null
      skyCanvas.width = lowBuffer.width = 0
    }
    return image
  }
  const resizeSky =
    !skyWindow || skyWindow.width !== W || skyWindow.height !== H
  if (lighting?.image !== image || lighting.phase !== phase || resizeSky) {
    clearFade()
    resetSky()
    const transition =
      !resizeSky &&
      lighting?.image === image &&
      state === 'ready' &&
      !document.hidden &&
      !still.matches
    if (transition) {
      oldLight.width = scenery.width
      oldLight.height = scenery.height
      oldLight.getContext('2d').drawImage(scenery, 0, 0)
      oldLight.hidden = false
      fade = oldLight.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: config.dayPhase && config.dayPhase !== 'auto' ? 1100 : 6500,
        easing: 'ease-in-out',
      })
      fade.onfinish = clearFade
    }
    if (lighting?.image !== image || lighting.phase !== phase) {
      if (lighting) lighting.canvas.width = 0
      lighting = {
        image,
        phase,
        ...illuminate(image, phase, selectedArt(config)[W > H ? 2 : 1][1]),
      }
    }
    const { edge, canvas: plate } = lighting
    const horizon = Math.max(
      0,
      top + (h * edge[Math.floor(edge.length * 0.5)]) / plate.height,
    )
    if (skyWindow?.mask) skyWindow.mask.width = 0
    skyWindow = {
      width: W,
      height: H,
      horizon,
      limit: Math.ceil(top + (h * Math.max(...edge)) / plate.height),
      minY: Math.max(0, top + (h * Math.min(...edge)) / plate.height - 4),
      path: skyPath(edge, left, top, w, h, plate.width, plate.height),
    }
  }
  return lighting.canvas
}
function prepareSky() {
  const h = skyWindow.limit
  const ratio = Math.min(
    devicePixelRatio,
    [0.8, 1.25, 1.65][quality],
    Math.sqrt([230000, 620000, 820000][quality] / (W * h)),
  )
  skyCanvas.style.height = h + 'px'
  skyCanvas.width = Math.round(W * ratio)
  skyCanvas.height = Math.round(h * ratio)
  if (quality === 0) {
    lowBuffer.width = skyCanvas.width
    lowBuffer.height = skyCanvas.height
    sparks = lowBuffer.getContext('2d', { willReadFrequently: true })
  } else {
    lowBuffer.width = 0
    sparks = skyOutput
  }
  sparks.setTransform(skyCanvas.width / W, 0, 0, skyCanvas.height / h, 0, 0)
  sparks.globalCompositeOperation = quality === 0 ? 'source-over' : 'lighter'
  // Rasterize the silhouette once. Safari can then composite a single narrow
  // strip instead of clipping every streak and flare to a complex path.
  const mask = (skyWindow.mask ??= document.createElement('canvas'))
  const minY = Math.max(0, Math.floor((skyWindow.minY * skyCanvas.height) / h))
  mask.width = skyCanvas.width
  mask.height = skyCanvas.height - minY
  const brush = mask.getContext('2d')
  brush.setTransform(skyCanvas.width / W, 0, 0, skyCanvas.height / h, 0, -minY)
  brush.fillRect(0, 0, W, h)
  brush.globalCompositeOperation = 'destination-out'
  brush.fill(skyWindow.path)
  brush.globalCompositeOperation = 'source-over'
  brush.lineWidth = 3 / ratio
  brush.stroke(skyWindow.path)
  skyCanvas.hidden = false
}
function fireFrame(time) {
  skyFrame = requestAnimationFrame(fireFrame)
  const elapsed = lastDraw ? time - lastDraw : 16.7
  // Keep a 60 Hz cadence even if a 60/120 Hz display delivers uneven timestamps.
  if (time < nextDraw - 3.5) return
  nextDraw = Math.max(time - 3, nextDraw) + 1000 / 60
  lastDraw = time
  frames++
  sampleMs += elapsed
  // Two-second samples, asymmetric thresholds and a resolution ceiling on
  // large Retina displays avoid reacting to an isolated delayed frame.
  if (sampleMs > 2200) {
    const old = quality
    if (sampleMs / frames > 22 && quality > 0) quality--
    else if (
      sampleMs / frames < 17.4 &&
      quality < 2 &&
      navigator.hardwareConcurrency > 4 &&
      !(navigator.deviceMemory <= 4)
    )
      quality++
    frames = sampleMs = 0
    if (quality !== old) prepareSky()
  }
  const dt = Math.min(0.064, elapsed * 0.001)
  nextShell -= dt
  if (nextShell <= 0) {
    const s = shells.find(
      (item) => item.age >= item.duration || item.age === 10,
    )
    if (s) {
      const sky = skyWindow.horizon
      const r = Math.min(W * 0.29, sky * (0.326 + fireRand() * 0.21))
      const inset = Math.min(0.23, Math.max(0.1, (r * 0.81) / W))
      let u = inset + fireRand() * (1 - 2 * inset)
      for (
        let tries = 0;
        tries < 4 &&
        shells.some(
          (other) => other.age < 1.3 && Math.abs(u * W - other.x) < r * 1.15,
        );
        tries++
      )
        u = inset + fireRand() * (1 - 2 * inset)
      // Keep the centre of each bloom out from under the shot HUD.
      let height = sky * (0.39 + fireRand() * 0.18)
      if (!game.classList.contains('opening')) {
        const score = $('score').getBoundingClientRect()
        if (u * W < score.right + r * 0.26)
          height = Math.min(
            sky * 0.72,
            Math.max(height, score.bottom + r * 0.36),
          )
      }
      const tint = fireRand()
      fillShell(
        s,
        fireRand,
        u * W,
        height,
        r,
        sky * 1.23,
        tint < 0.39
          ? 0
          : tint < 0.66
            ? 2
            : tint < 0.82
              ? 1
              : tint < 0.9
                ? 3
                : 4,
        [54, 92, 144][quality],
      )
      if (volley === 0)
        volley =
          (quality === 0 ? 2 : 3) +
          Math.floor(fireRand() * (quality === 0 ? 2 : 3))
      nextShell =
        --volley === 0 ? 1.16 + 0.88 * fireRand() : 0.18 + 0.32 * fireRand()
    }
  }
  sparks.clearRect(0, 0, W, skyWindow.limit)
  for (const s of shells) {
    if (s.age >= 10 || s.age >= s.duration) continue
    s.age += dt
    drawShell(sparks, s, quality === 0)
  }
  const mask = skyWindow.mask
  sparks.save()
  sparks.resetTransform()
  sparks.globalAlpha = 1
  sparks.globalCompositeOperation = 'destination-out'
  sparks.drawImage(mask, 0, skyCanvas.height - mask.height)
  sparks.restore()
  if (sparks !== skyOutput) {
    skyOutput.globalCompositeOperation = 'copy'
    skyOutput.drawImage(sparks.canvas, 0, 0)
  }
}
function stopFestival() {
  clearTimeout(clockTimer)
  clockTimer = 0
  if (skyFrame) resetSky()
  if (fade) clearFade()
}
function syncFestival() {
  if (
    !seasonal(config) ||
    state !== 'ready' ||
    admin.open ||
    $('aimPanel').open ||
    document.hidden ||
    drag ||
    !W
  ) {
    stopFestival()
    return
  }
  const phase = localPhase(config)
  if (
    back.complete &&
    back.naturalWidth &&
    back.getAttribute('src') === plateURL &&
    lighting &&
    back === lighting.image &&
    lighting.phase !== phase
  ) {
    layoutCourse()
    return
  }
  clearTimeout(clockTimer)
  clockTimer = 0
  if (!config.dayPhase || config.dayPhase === 'auto')
    clockTimer = setTimeout(syncFestival, 60030 - (Date.now() % 60000))
  if (
    still.matches ||
    phase !== 'night' ||
    config.fireworks === false ||
    lighting?.image !== back ||
    !back.complete ||
    skyWindow.horizon < 32
  ) {
    if (skyFrame) resetSky()
    return
  }
  if (!skyFrame) {
    if (!skyWindow.mask) prepareSky()
    else {
      skyOutput.clearRect(0, 0, skyCanvas.width, skyCanvas.height)
      skyCanvas.hidden = false
    }
    skyFrame = requestAnimationFrame(fireFrame)
  }
}
document.addEventListener('visibilitychange', syncFestival)
window.addEventListener('pagehide', stopFestival)
window.addEventListener('pageshow', syncFestival)
admin.addEventListener('close', syncFestival)
