'use strict'

// Each plate has its own measured cup centre in native image coordinates.
// The same camera projects the green, flag and flight origin after rotation.
const courseArt = [
  ['standard', [0.5, 0.379], [0.5, 0.603]],
  ['christmas', [0.5, 0.384], [0.5, 0.561]],
  ['december', [0.5, 0.373], [0.5, 0.598]],
  ['newyear', [0.5, 0.373], [0.5, 0.6]],
  ['sakura', [0.5, 0.386], [0.5, 0.56]],
  ['summer', [0.5, 0.376], [0.5, 0.6]],
  ['autumn', [0.5, 0.386], [0.5, 0.56]],
  ['halloween', [0.5, 0.385], [0.5, 0.567]],
  ['fireworks', [0.5, 0.385], [0.5, 0.606]],
]
const scenery = $('scenery')
const stage = scenery.getContext('2d', { alpha: false })
const pinLayer = $('pinLayer')
const pinBrush = pinLayer.getContext('2d')
const still = matchMedia('(prefers-reduced-motion: reduce)')
let otherView, plateURL, plateKey, plateGeometry, scene, flagFrame
const fileURL = (name) => name + '.webp'

function layoutCourse() {
  const wide = W > H
  const art = courseArt[config.premium ? 8 : config.theme]
  const custom = !config.premium && config.background
  const source = custom || fileURL(art[0] + (wide ? '-wide' : '-tall'))
  if (source !== plateURL) {
    plateURL = source
    plateKey = ''
    // Keep only this hole's two orientations decoded. Switching back
    // while an earlier request is pending cannot install a stale plate.
    const image = otherView?.source === source ? otherView.image : new Image()
    const opposite = custom ? '' : fileURL(art[0] + (wide ? '-tall' : '-wide'))
    const previous = back
    otherView = null
    image.decoding = 'async'
    image.onload = () => {
      if (image !== back) return
      plateKey = ''
      layoutCourse()
      paint()
    }
    image.onerror = () => {
      if (image !== back) return
      image.onerror = null
      image.src = fileURL(wide ? 'standard-wide' : 'standard-tall')
    }
    back = image
    if (!image.src) image.src = source
    if (opposite) {
      const next =
        previous?.getAttribute('src') === opposite ? previous : new Image()
      next.decoding = 'async'
      if (!next.src) next.src = opposite
      otherView = { image: next, source: opposite }
      next.decode?.().catch(() => {})
    }
  }
  const key = [canvas.width, canvas.height, config.sand, !!config.premium].join(
    '/',
  )
  if (plateKey !== key) {
    plateKey = key
    const fallback = back.getAttribute('src') !== source
    const current = fallback ? courseArt[0] : art
    const anchor = custom && !fallback ? [0.5, 0.5] : current[wide ? 2 : 1]
    const iw = back.naturalWidth || W,
      ih = back.naturalHeight || H
    // Frame the entire central course, then blend into foreground turf on
    // tablets. Scale is isotropic even on very wide phone viewports.
    const phone = !custom && !wide && W / H < iw / ih
    const view = phone
      ? Math.max(0.68, (W * ih) / (iw * H))
      : wide && !custom
        ? clamp(0.48 / anchor[1], 0.78, 0.94)
        : 1
    const zoom = Math.max(W / iw, (H * view) / ih)
    const w = iw * zoom,
      h = ih * zoom
    const left = clamp(X - anchor[0] * w, Math.min(0, W - w), 0)
    const top = phone
      ? (H - h) * 0.49
      : clamp(
          H * (wide ? 0.49 : 0.44) - anchor[1] * h,
          Math.min(0, H * view - h),
          0,
        )
    plateGeometry = { x: left + anchor[0] * w, y: top + anchor[1] * h }
    if (back.complete && back.naturalWidth) {
      if (scenery.width !== canvas.width || scenery.height !== canvas.height) {
        scenery.width = canvas.width
        scenery.height = canvas.height
      }
      stage.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0)
      stage.imageSmoothingQuality = 'high'
      stage.drawImage(back, left, top, w, h)
      if (top > 0) skyCap(stage, top, current)
      if (!config.sand && !custom)
        coverBunkers(stage, current, wide, left, top, w, h)
      teeGround(stage, top + h)
    }
  }
  const opening = game.classList.contains('opening')
  const { x, y } = plateGeometry
  const radius = opening ? Math.min(1.24 * R, H * 0.077) : R
  const teeY = opening ? Math.min(H * 0.709, H * 0.817 - radius * 1.46) : Y
  const height = Math.min(
    H * (wide ? 0.147 : 0.114),
    W * 0.19,
    Math.max(H * 0.061, y - H * (opening ? 0.3 : 0.19)),
  )
  scene = { x, y, height, cup: Math.max(4, height * 0.082), teeY, radius }
  layoutFlag()
}

// Leave room for the title and HUD on a tall phone without discarding
// the side scenery. Feather the sky into the course's own atmospheric hue.
function skyCap(g, top, art) {
  const colour = [
    '#2886cf',
    '#458ed9',
    '#995968',
    '#4976ba',
    '#68b6f3',
    '#1177c9',
    '#596898',
    '#211e54',
    '#030b22',
  ][courseArt.indexOf(art)]
  const fade = g.createLinearGradient(
    0,
    top + 1,
    0,
    top + Math.min(top, H * 0.088) + 3,
  )
  fade.addColorStop(0, colour)
  fade.addColorStop(1, colour + '00')
  g.fillStyle = fade
  g.fillRect(0, 0, W, top + H * 0.09 + 4)
}
// A close-cut apron with a feathered leading edge, on the actual foreground turf.
function teeGround(g, bottom) {
  // A single close-up of grass provides the foreground on 4:3 screens.
  // Blend its texture with the local palette near the fairway.
  if (bottom < H - 0.01) {
    const start = bottom - H * 0.128
    const apron = document.createElement('canvas')
    apron.width = Math.min(scenery.width, 1600)
    apron.height = Math.ceil((apron.width * (H - start)) / W)
    const a = apron.getContext('2d')
    const w = apron.width,
      h = apron.height
    const base = a.createLinearGradient(0, 0, w, 0)
    for (let i = 0; i <= 12; i++) {
      const sample = g.getImageData(
        Math.floor(((scenery.width - 8) * i) / 12),
        Math.floor(((bottom - H * 0.034) * scenery.height) / H),
        8,
        8,
      ).data
      const c = [0, 0, 0]
      for (let k = 0; k < sample.length; k += 4)
        for (let j = 0; j < 3; j++) c[j] += sample[k + j]
      base.addColorStop(
        i / 12,
        'rgb(' + c.map((n) => Math.round(n / 64)).join(',') + ')',
      )
    }
    a.fillStyle = base
    a.fillRect(0, 0, w, h)
    if (turf.naturalWidth) {
      const size = Math.max(w, h)
      a.globalCompositeOperation = 'soft-light'
      a.globalAlpha = 0.92
      a.drawImage(turf, 0, 0, size, size)
      a.globalAlpha = 1
      a.globalCompositeOperation = 'multiply'
      a.fillStyle = '#d3dfc8'
      a.fillRect(0, 0, w, h)
    }
    const fade = a.createLinearGradient(
      0,
      0,
      0,
      (h * (bottom - start - 2)) / (H - start),
    )
    fade.addColorStop(0, '#0000')
    fade.addColorStop(1, '#000')
    a.globalCompositeOperation = 'destination-in'
    a.fillStyle = fade
    a.fillRect(0, 0, w, h)
    g.drawImage(apron, 0, start, W, H - start)
  }
  g.save()
  g.translate(X, H * 0.91)
  g.scale(W * 0.64, H * 0.265)
  const lip = g.createRadialGradient(0, 0, 0, 0, 0, 1.1)
  lip.addColorStop(0, '#18270638')
  lip.addColorStop(0.64, '#d4f65c12')
  lip.addColorStop(0.81, '#fffba024')
  lip.addColorStop(0.854, '#14340919')
  lip.addColorStop(1, '#0b250800')
  g.fillStyle = lip
  g.fillRect(-1, -1.1, 2, 1.6)
  g.restore()
}

function layoutFlag() {
  const { x, y, height, cup } = scene
  const pad = Math.ceil(cup * 1.8)
  const w = Math.ceil(height * 1.56) + pad,
    h = Math.ceil(height * 1.42)
  const d = courseRatio
  pinLayer.width = Math.ceil(w * d)
  pinLayer.height = Math.ceil(h * d)
  Object.assign(pinLayer.style, {
    top: y - height * 1.12 + 'px',
    left: x - pad + 'px',
    width: w + 'px',
    height: h + 'px',
  })
  pinBrush.setTransform(pinLayer.width / w, 0, 0, pinLayer.height / h, 0, 0)
  scene.offset = pad
  refreshFlag()
}
function refreshFlag(time = performance.now()) {
  cancelAnimationFrame(flagFrame)
  pinLayer.hidden = state !== 'ready'
  if (!scene || pinLayer.hidden || document.hidden) return
  const { height, cup, offset } = scene
  pinBrush.clearRect(0, 0, pinLayer.width, pinLayer.height)
  drawFlag(pinBrush, offset, height * 1.12, height, cup, time)
  if (!still.matches && !admin.open)
    flagFrame = requestAnimationFrame(refreshFlag)
}
document.addEventListener('visibilitychange', () => refreshFlag())
admin.addEventListener('close', () => refreshFlag())
still.addEventListener('change', () => refreshFlag())

function drawFlag(g, x, y, h, cup, time) {
  const premium = config.premium === true
  const phase = still.matches ? 0 : time * 0.0038
  const k = Math.sin(phase),
    v = Math.cos(phase * 1.26)
  const wave = 4 * k + 1.25 * v
  g.save()
  g.translate(x, y)
  // The lip, pole and its contact shadow meet at the measured point.
  const shade = metallic(g, 0, 0, h * 1.4, 0, [
    '#0e2506a0',
    '#17330555',
    '#12250725',
  ])
  g.save()
  g.scale(h / 100, h / 100)
  g.fillStyle = shade
  g.fill(new Path2D('M0 1L98 18Q125 17 144 25L110 24L78 16L0 -1Z'))
  g.restore()
  oval(g, 0, 0, cup * 1.18, cup * 0.47, '#355318')
  oval(g, 0, 0.35, cup * 1.07, cup * 0.385, '#f9f0cf')
  oval(
    g,
    0,
    -0.14,
    cup,
    cup * 0.34,
    metallic(g, 0, -cup * 0.34, 0, cup * 0.68, [
      '#090f13',
      '#131c18',
      '#6a6142',
    ]),
  )
  g.scale(h / 100, h / 100)
  g.fillStyle = metallic(
    g,
    -1.52,
    0,
    3.04,
    0,
    premium
      ? ['#514021', '#ffe6ad', '#fff7ce', '#ae7428']
      : ['#36404a', '#fff', '#f8fffd', '#797b73'],
  )
  g.fillRect(-1.52, -100, 3.04, 101)
  g.fillStyle = premium ? '#122643' : '#262934'
  for (let i = 0; i < 3; i++) g.fillRect(-1.5, -6 - 19 * i, 3, 9.5)
  const end = 55 + 2 * v
  const cloth = new Path2D(
    'M1 -98C19 ' +
      (-106 + wave) +
      ' 34 ' +
      (-85 - wave) +
      ' ' +
      end +
      ' ' +
      (-92 + wave) +
      'L' +
      (end - 1) +
      ' ' +
      (-62 + wave + 2 * v) +
      'C35 ' +
      (-55 - wave) +
      ' 18 ' +
      (-74 + wave) +
      ' 1 -66Z',
  )
  g.fillStyle = metallic(g, 0, 0, end, 0, [
    '#a2081c',
    '#ff3841',
    '#f0142a',
    '#990b21',
    '#e11627',
    '#ff4940',
  ])
  g.fill(cloth)
  g.save()
  g.clip(cloth)
  g.translate(k * 3, 0)
  g.fillStyle = metallic(g, 0, 0, 52, 3, [
    '#ffffff00',
    '#ffd4c43a',
    '#40001000',
    '#5b001546',
    '#fff7df29',
  ])
  g.fillRect(-4, -110, 68, 60)
  if (premium) {
    g.translate(0, 1.1 * v)
    g.fillStyle = '#fff0a7'
    g.fill(
      new Path2D(
        'M15 -88L22 -82 27 -89 31 -81 40 -85 36 -74 18 -76Z M18 -74L36 -72 36 -70 18 -72Z',
      ),
    )
  }
  g.restore()
  g.strokeStyle = premium ? '#ffda7b' : '#961122ba'
  g.lineWidth = premium ? 1.25 : 0.6
  g.stroke(cloth)
  oval(
    g,
    0,
    -100,
    2.65,
    2.65,
    metallic(g, -2, -2, 4, 4, ['#fffbd9', '#ffd679', '#704201']),
  )
  g.restore()
}

// Reuse the turf immediately in front of each bunker when the admin turns
// sand off. Only the static background pass ever reads pixels.
function coverBunkers(g, art, wide, left, top, width, height) {
  const anchor = art[wide ? 2 : 1]
  const ratioX = scenery.width / W,
    ratioY = scenery.height / H
  const center = plateGeometry.x * ratioX
  const y = Math.max(
    0,
    Math.floor((top + (anchor[1] - (wide ? 0.065 : 0.029)) * height) * ratioY),
  )
  const span = Math.min(
    scenery.height - y,
    Math.ceil((wide ? 0.205 : 0.095) * height * ratioY),
  )
  if (span < 1) return
  const w = scenery.width
  const patch = g.getImageData(0, y, w, span)
  const data = patch.data
  const srcY = Math.min(scenery.height - span, Math.floor(y + span * 1.05))
  const source = g.getImageData(0, srcY, w, span).data
  for (let i = 0; i < data.length; i += 4) {
    const lateral = Math.abs(((i / 4) % w) - center) / (width * ratioX)
    if (lateral < 0.137 || lateral > 0.49) continue
    const r = data[i],
      green = data[i + 1],
      b = data[i + 2]
    // Fairway grass has high green chroma, while sand is warm and neutral.
    const coverage =
      clamp((r - 76) / 35, 0, 1) *
      clamp((b - 64) / 39, 0, 1) *
      clamp((r - green + 29) / 25, 0, 1)
    if (!coverage) continue
    for (let j = 0; j < 3; j++)
      data[i + j] += (source[i + j] * 0.91 - data[i + j]) * coverage
  }
  g.putImageData(patch, 0, y)
}

const ballPhoto = new Image()
const teePhoto = new Image()
ballPhoto.onload = () => {
  const photo = inkCanvas(480)
  photo.getContext('2d').drawImage(ballPhoto, 0, 0, 480, 480)
  sprite = photo
  yearSprite = undefined
  if (W) paint()
  if (admin.open) refreshBallPreview()
}
teePhoto.onload = () => {
  if (W) paint()
}
ballPhoto.src = 'ball.webp'
teePhoto.src = 'tee.webp'

function teeBall(x, y, r) {
  const g = ctx
  g.save()
  g.translate(x, y)
  g.scale(r, r)
  g.save()
  g.translate(0.52, 1.36)
  g.scale(1, 0.145)
  const shade = g.createRadialGradient(-0.16, 0, 0.04, 0, 0, 1.74)
  shade.addColorStop(0, '#081709bd')
  shade.addColorStop(0.48, '#081c0c65')
  shade.addColorStop(1, '#0d1b0900')
  oval(g, 0, 0, 1.74, 1.74, shade)
  g.restore()
  oval(g, 0, 1.36, 0.17, 0.046, '#122109b5')
  g.save()
  g.beginPath()
  g.rect(-0.4, 0.84, 0.8, 0.52)
  g.clip()
  if (teePhoto.naturalWidth) {
    const w = 0.48
    g.drawImage(
      teePhoto,
      -w / 2,
      0.844,
      w,
      (w * teePhoto.naturalHeight) / teePhoto.naturalWidth,
    )
  } else {
    g.fillStyle = metallic(g, -0.085, 0, 0.17, 0, [
      '#977242',
      '#fff2db',
      '#93724b',
    ])
    g.fill(new Path2D('M-.31 .92Q-.07 1 -.06 1.4H.06Q.07 1 .31 .92Z'))
  }
  g.restore()
  g.drawImage(printedBall(), -1, -1, 2, 2)
  g.restore()
}
