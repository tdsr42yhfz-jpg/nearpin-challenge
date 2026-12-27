'use strict'
const modes = ['実力', 'アシスト', '抽選']
const themes = [
  'スタンダード',
  'クリスマス',
  '年末',
  'お正月',
  '桜・春',
  '夏',
  '紅葉・秋',
  'ハロウィン',
]
// The new eight-course order starts at zero. The catalogue marker lives
// alongside the data, including in backups, so a second load is idempotent.
const courseSet = 2
function migrateCourses(record) {
  if (!record?.config || record.courseSet === courseSet) return false
  const old = record.config.theme
  if (!Number.isInteger(old) || old < 0 || old > 11) return false
  record.config.theme = Math.max(0, old - 4)
  record.courseSet = courseSet
  return true
}
const colors = {
  金: '#daaa38',
  銀: '#98abb9',
  赤: '#ce3544',
  青: '#217bcc',
  黄: '#ffd951',
  緑: '#198556',
  紫: '#8449bc',
  白: '#ffffff',
  黒: '#222222',
  銅: '#cd895a',
}
const defaults = {
  title: 'ニアピンチャレンジ',
  sub: 'ピンに近づけて、景品をゲット！',
  store: '',
  brand: true,
  period: true,
  start: '',
  end: '',
  theme: 0,
  mode: 1,
  yards: 50,
  count: 1,
  radius: 10,
  slope: 0.5,
  sand: true,
  wind: false,
  dir: 90,
  speed: 2,
  sensitivity: 100,
  assist: 1,
  guide: true,
  tutorial: true,
  sound: true,
  music: false,
  fx: true,
  delay: 2,
  auto: false,
  seconds: 15,
  pin: '',
  grades: [50, 30, 20, 10, 3].map((balls, i) => ({
    name: i + 1 + '等',
    item: 'レンジボール',
    balls,
    max: [0, 1, 3, 5, null][i],
    weight: [5, 10, 15, 30, 40][i],
    color: ['金', '銀', '銅', '緑', '青'][i],
    limited: true,
    limit: [2, 2, 5, 5, 75][i],
    extra: 0,
    won: 0,
  })),
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const stockBalance = (g) => g.limit + g.extra - (g.removed ?? 0) - g.won
const available = (g) => !g.limited || stockBalance(g) > 0
// The game always uses grades in prize priority order. The admin and customer lists
// use this optional permutation, including when loading pre-update backups.
function inventoryOrder(c) {
  const order = c.stockOrder,
    n = c.grades.length
  if (
    Array.isArray(order) &&
    order.length === n &&
    new Set(order).size === n &&
    order.every((i) => Number.isInteger(i) && i >= 0 && i < n)
  )
    return order.slice()
  return c.grades.map((_, i) => i)
}

// The retired tier contributes only its draw weight. Keep the original
// first prize's stock, wins, colour and quantity, and never rewrite history.
function mergeSpecialPrize(c) {
  const [special, first] = c.grades
  if (
    c.grades.length < 3 ||
    special.name.trim() !== '特賞' ||
    first.name.trim() !== '1等'
  )
    return false
  if (c.stockOrder)
    c.stockOrder = inventoryOrder(c)
      .filter((i) => i !== 0)
      .map((i) => i - 1)
  c.grades.shift()
  first.max = 0
  first.weight = Math.min(
    100,
    Number((first.weight + special.weight).toFixed(10)),
  )
  return true
}
const rank = (grades, d) =>
  grades.findIndex((g) => g.max === null || d <= g.max)
const isAssistDraw = (c) => c.mode === 1 && c.assistDraw === true
const usesLottery = (c) => c.mode === 2 || isAssistDraw(c)
function draw(grades, random = Math.random) {
  const odds = grades.map((g) => (available(g) ? g.weight : 0))
  let n = odds.reduce((a, b) => a + b, 0) * random()
  return odds.findIndex((w) => (n -= w) < 0)
}
// One draw per participant. All other attempts finish farther from the cup.
function plan(c) {
  const i = draw(c.grades)
  if (i < 0) return null
  const lo = c.grades[i - 1]?.max || 0,
    hi = c.grades[i].max ?? lo + 5
  const best = lo + (0.2 + 0.6 * Math.random()) * (hi - lo)
  const k = Math.floor(Math.random() * c.count)
  return Array.from({ length: c.count }, (_, j) => {
    const d = j === k ? best : best + 0.25 + 7 * Math.random(),
      a = Math.random() * Math.PI * 2
    return { x: d * Math.sin(a), y: d * Math.cos(a) }
  })
}
function settle(c, shots) {
  const best = shots.reduce((a, b) => (a.d <= b.d ? a : b)),
    i = rank(c.grades, best.d)
  const prize = c.grades.slice(i).find(available)
  if (prize) prize.won++
  return {
    time: Date.now(),
    mode: c.mode,
    ...(isAssistDraw(c) ? { assistDraw: true } : {}),
    shots,
    best,
    grade: c.grades[i].name,
    issued: prize?.name || '',
    item: prize?.item || '',
    balls: prize?.balls || 0,
    color: c.grades[i].color,
  }
}
function terrain(c, x, y) {
  const r = c.radius
  if (Math.hypot(x, y) <= r) return 'green'
  if (
    c.sand &&
    Math.hypot((Math.abs(x) - 1.45 * r) / 0.44, (y + 0.45 * r) / 0.64) < r
  )
    return 'sand'
  return Math.abs(x) < r * 1.16 && y < 0 ? 'fair' : 'rough'
}
function aim(c, dx, up, ms) {
  let angle = Math.atan2(dx, up),
    power = clamp(
      (((Math.hypot(dx, up) * 1000) / ms) * c.sensitivity) / 100 / 1.15,
      0.05,
      2,
    )
  if (c.mode === 1) {
    const k = [0.46, 0.76, 0.91][c.assist]
    angle *= 1 - k
    power = 1 + clamp(power - 1, -0.68, 0.75) * (1 - k)
  }
  return { angle, power }
}
const step = 1 / 180
// A flick still controls the shape and side of the flight. The sampled
// distance is fixed before launch and is never changed by the animation.
function assistedFlight(c, angle, power, target, length, gravity, frames) {
  const x =
    Math.abs(angle) > 0.015 ? Math.sign(angle) * Math.abs(target.x) : target.x
  const y = target.y < -length * 0.6 ? -target.y : target.y
  const distance = Math.hypot(x, y + length)
  const surface = terrain(c, x, y)
  const speed = Math.min(
    distance * 0.2,
    surface === 'sand' ? 0.5 : surface === 'rough' ? 0.95 : 1.55,
  )
  const decel = surface === 'sand' ? 8 : surface === 'rough' ? 4 : 1.35
  const flightSteps = Math.ceil(
    (Math.sqrt((2 * distance) / gravity) *
      clamp(1 + (power - 1) * 0.35, 0.87, 1.13)) /
      step,
  )
  const duration = flightSteps * step
  const lift = Math.min(1.65, gravity * duration * 0.075)
  const bounce = Math.ceil((2 * lift) / gravity / step)
  const hop = Math.ceil(bounce * 0.32)
  const roll = Math.ceil(speed / decel / step)
  const runout = speed * step * (bounce + hop + roll / 2)
  const bend = Math.sin(angle) * Math.min(distance, 36) * 0.62
  for (let j = 1; j <= flightSteps; j++) {
    const a = j / flightSteps
    const along = a * (1 - runout / distance)
    frames.push({
      x: x * along + bend * a * (1 - a) ** 2,
      y: -length + (y + length) * along,
      z: (gravity * duration ** 2 * a * (1 - a)) / 2,
    })
  }
  // Solve backwards from rest, with continuous speed into the roll.
  for (let j = 1; j <= bounce + hop + roll; j++) {
    const remaining = bounce + hop - j
    const gap =
      speed *
      step *
      (remaining >= 0
        ? remaining + roll / 2
        : (roll + remaining) ** 2 / (2 * roll))
    const up =
      j <= bounce
        ? j * (bounce - j)
        : j <= bounce + hop
          ? (j - bounce) * remaining
          : 0
    frames.push({
      x: x - (x * gap) / distance,
      y: y - ((y + length) * gap) / distance,
      z: (gravity * step ** 2 * up) / 2,
    })
  }
  return { x, y }
}
// Coordinates in metres, cup at origin. Fixed time steps independent of rendering.
function simulate(c, { angle, power }, target) {
  const length = c.yards * 0.9144,
    frames = [],
    g = 9.81
  let x = 0,
    y = -length,
    z = 0
  const carry = (length * power) / (1.046 + 0.59 / length)
  const v = Math.sqrt((carry * g) / 2),
    wx = c.wind ? 0.25 * c.speed * Math.sin((c.dir * Math.PI) / 180) : 0,
    wy = c.wind ? 0.25 * c.speed * Math.cos((c.dir * Math.PI) / 180) : 0
  let vx = v * Math.sin(angle),
    vy = v * Math.cos(angle),
    vz = v,
    bounces = 0,
    hole = false
  const record = () => frames.push({ x, y, z })
  record()
  if (target && isAssistDraw(c)) {
    const stop = assistedFlight(c, angle, power, target, length, g, frames)
    x = stop.x
    y = stop.y
    hole = !x && !y
  } else if (target) {
    const t = Math.sqrt((2 * length) / g),
      n = Math.ceil(t / step)
    for (let j = 1; j <= n; j++) {
      const a = j / n
      x = target.x * a
      y = -length + (length + target.y - 0.98) * a
      z = 4 * a * (1 - a) * length * 0.25
      record()
    }
    bounces = 1
    for (let j = 1; j <= 180; j++) {
      const a = j / 180
      y = target.y - 0.98 * (1 - a) ** 2
      z =
        a < 0.32
          ? 6 * a * (0.32 - a)
          : a < 0.45
            ? 4 * (a - 0.32) * (0.45 - a)
            : 0
      record()
    }
    hole = !x && !y
  } else {
    for (let n = 0; n < 5400; n++) {
      const surface = terrain(c, x, y),
        air = z > 0 || vz > 0
      if (air) {
        vx += wx * step
        vy += wy * step
        z += vz * step - 0.5 * g * step ** 2
        vz -= g * step
        if (z <= 0) {
          z = 0
          bounces++
          const f =
            surface === 'sand' ? 0.07 : surface === 'rough' ? 0.21 : 0.35
          vz = bounces < 3 ? -vz * f * 0.55 : 0
          vx *= f
          vy *= f
        }
      } else {
        if (surface === 'green') vx += c.slope * 0.0981 * step
        const speed = Math.hypot(vx, vy),
          loss = { green: 1.35, fair: 2.2, rough: 4, sand: 8 }[surface] * step
        if (speed <= loss) break
        vx *= 1 - loss / speed
        vy *= 1 - loss / speed
      }
      x += vx * step
      y += vy * step
      if (
        z < 0.008 &&
        Math.hypot(x, y) < 0.046 &&
        Math.hypot(vx, vy, vz) < 1.7
      ) {
        hole = true
        record()
        break
      }
      record()
    }
  }
  if (hole) {
    const a = x,
      b = y
    for (let j = 1; j <= 50; j++) {
      x = a * (1 - j / 50)
      y = b * (1 - j / 50)
      z = -0.09 * (j / 50) ** 2
      record()
    }
  }
  return { frames, end: { x, y, d: Math.hypot(x, y) } }
}
