'use strict'

// One decoded image for the active game, another only while editing a new logo.
let gameInk, draftInk
const logoSize = (settings) => settings.ballSize ?? 45
const front = [1, 0, 0, 0, 1, 0, 0, 0, 1]
function inkCanvas(w, h = w) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas
}

function getInk(source) {
  if (!source) return
  for (const ink of [gameInk, draftInk]) {
    if (ink?.source === source) return ink
  }
  const ink = { source }
  const image = new Image()
  image.onload = () => {
    if (ink !== gameInk && ink !== draftInk) return
    const scale = Math.min(
      1,
      384 / Math.max(image.naturalWidth, image.naturalHeight),
    )
    const w = Math.max(1, Math.round(image.naturalWidth * scale))
    const h = Math.max(1, Math.round(image.naturalHeight * scale))
    const g = inkCanvas(w, h).getContext('2d')
    g.drawImage(image, 0, 0, w, h)
    const pixels = g.getImageData(0, 0, w, h).data
    // Premultiply before resampling so transparent edges do not acquire a halo.
    for (let i = 0; i < pixels.length; i += 4) {
      const a = pixels[i + 3] / 255
      pixels[i] *= a
      pixels[i + 1] *= a
      pixels[i + 2] *= a
    }
    Object.assign(ink, { pixels, w, h })
    if (ink === gameInk) paint()
    if (ink === draftInk) refreshBallPreview()
  }
  image.src = source
  return ink
}

function syncBallLogo() {
  gameInk = config.ballVisible === false ? undefined : getInk(config.ballLogo)
}

// Precompute visible sphere normals once per rendering resolution. Inverse
// rotation samples only the front-facing surface, including at the silhouette.
const inkLayers = new Map()
function inkLayer(size) {
  if (inkLayers.has(size)) return inkLayers.get(size)
  const canvas = inkCanvas(size)
  const ctx = canvas.getContext('2d')
  const layer = {
    canvas,
    ctx,
    frame: ctx.createImageData(size, size),
    depth: new Float32Array(size * size),
  }
  for (let j = 0, n = 0; j < size; j++) {
    const y = (2 * j + 1) / size - 1
    for (let i = 0; i < size; i++, n++) {
      const x = (2 * i + 1) / size - 1
      layer.depth[n] = Math.sqrt(Math.max(0, 1 - x * x - y * y))
    }
  }
  inkLayers.set(size, layer)
  return layer
}

function printInk(g, ink, percent, m) {
  if (!ink?.pixels) return
  // The stereographic map uses a single scale for both axes. Its inverse
  // keeps the image proportional at the centre and wraps it around the ball.
  const size = g.canvas.width
  const { canvas, ctx, frame, depth } = inkLayer(size)
  const { pixels, w, h } = ink
  const r = percent / 100
  const k = r / (1 + Math.sqrt(1 - r * r))
  const scale = Math.max(w, h) / (2 * k)
  const cap = (k * k * (w * w + h * h)) / Math.max(w, h) ** 2
  const minZ = (1 - cap) / (1 + cap)
  if (m[8] < -Math.sqrt(1 - minZ * minZ)) return
  const dst = frame.data
  dst.fill(0)
  for (let j = 0, n = 0; j < size; j++) {
    const y = (2 * j + 1) / size - 1
    for (let i = 0; i < size; i++, n++) {
      const z = depth[n]
      if (!z) continue
      const x = (2 * i + 1) / size - 1
      const facing = dotAxis(m, 6, x, y, z)
      if (facing < minZ) continue
      const f = scale / (1 + facing)
      let u = f * dotAxis(m, 0, x, y, z) + w / 2
      let v = f * dotAxis(m, 3, x, y, z) + h / 2
      if (u < 0 || u >= w || v < 0 || v >= h) continue
      u = Math.max(0, u - 0.5)
      v = Math.max(0, v - 0.5)
      const x0 = u | 0,
        y0 = v | 0,
        dx = u - x0,
        dy = v - y0
      const a = 4 * (y0 * w + x0),
        b = a + (x0 < w - 1 ? 4 : 0),
        row = y0 < h - 1 ? w * 4 : 0
      const p = n * 4
      for (let ch = 3; ch >= 0; ch--) {
        const top = pixels[a + ch] * (1 - dx) + pixels[b + ch] * dx
        const bottom =
          pixels[a + row + ch] * (1 - dx) + pixels[b + row + ch] * dx
        const value = top * (1 - dy) + bottom * dy
        dst[p + ch] = ch === 3 ? value : (value * 255) / (dst[p + 3] || 1)
        if (ch === 3 && !dst[p + 3]) break
      }
      dst[p + 3] *= Math.min(1, z * 4)
    }
  }
  ctx.putImageData(frame, 0, 0)
  g.save()
  g.resetTransform()
  g.beginPath()
  g.arc(size / 2, size / 2, size * 0.496, 0, Math.PI * 2)
  g.clip()
  g.globalCompositeOperation = 'multiply'
  g.globalAlpha = 0.88
  g.drawImage(canvas, 0, 0)
  g.restore()
}
function dotAxis(m, i, x, y, z) {
  return m[i] * x + m[i + 1] * y + m[i + 2] * z
}

// Cache the stationary ball. Slider edits never modify the game sprite.
function printedBall(settings = config, ink = gameInk) {
  const base = settings.premium === true ? festiveBall() : sprite
  if (!settings.ballLogo || !ink?.pixels || settings.ballVisible === false)
    return base
  const percent = logoSize(settings)
  if (ink.base !== base || ink.percent !== percent) {
    const canvas = (ink.stationary ??= inkCanvas(base.width))
    const g = canvas.getContext('2d')
    g.clearRect(0, 0, canvas.width, canvas.height)
    g.drawImage(base, 0, 0)
    printInk(g, ink, percent, front)
    Object.assign(ink, { base, percent })
  }
  return ink.stationary
}
