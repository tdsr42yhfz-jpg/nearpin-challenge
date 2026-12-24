'use strict'

// Use the same priority order as rank(), independent of the display order.
function prizeDistance(grades, index) {
  const { max } = grades[index]
  if (max === 0) return 'ホールインワン'
  const boundary = max ?? grades[index - 1].max
  const meters = Number.isInteger(boundary)
    ? boundary.toFixed(1)
    : String(boundary)
  return meters + 'm' + (max === null ? '超' : '以内')
}

// Use the existing colour keys so saved grades and backups retain their finish.
const gradeMetals = {
  金: { style: 'gold', label: '金（ゴールド）' },
  銀: { style: 'silver', label: '銀（シルバー）' },
  銅: { style: 'bronze', label: '銅（ブロンズ）' },
}

// The public list only receives display fields. Distances use the original
// grade index, even when the administrator reorders the displayed rows.
function startPrizeRow({ name, color, item, balls }, distance) {
  const row = document.createElement('tr')
  const grade = document.createElement('th')
  grade.scope = 'row'
  const badge = document.createElement('b')
  badge.textContent = name
  badge.style.backgroundColor = colors[color]
  if (gradeMetals[color]) badge.className = gradeMetals[color].style
  if (['金', '銀', '銅', '黄', '白'].includes(color))
    badge.style.color = '#172119'
  grade.append(badge)
  const range = document.createElement('td')
  range.textContent = distance
  const prize = document.createElement('td')
  const gift = document.createElement('div')
  const label = document.createElement('span')
  const printed = item.trim().match(/^(.*?)([0-9０-９]+)\s*球$/u)
  label.textContent = printed ? printed[1].trim() : item
  if (label.textContent) gift.append(label)
  const quantity = printed
    ? printed[2]
    : balls > 0 && !/[0-9０-９]\s*球/u.test(item)
      ? balls
      : null
  if (quantity !== null) {
    const count = document.createElement('strong')
    const unit = document.createElement('small')
    unit.textContent = '球'
    count.append(String(quantity), unit)
    gift.append(count)
  }
  prize.append(gift)
  row.append(grade, range, prize)
  return row
}

function fillStartList(board, settings, wide, width, room) {
  const rate =
    (settings[wide ? 'startLandscape' : 'startPortrait'] ?? 100) / 100
  const stacked = !wide && room > width * 1.04
  const normalWidth = Math.min(width * 0.9, room * (wide ? 2.05 : 1.45), 1050)
  // Where the full enlargement won't fit, spread the available space over
  // the whole upper slider range instead of hitting a dead zone at 110%.
  const fit = (base, limit) =>
    rate <= 1
      ? base * rate
      : base + (rate - 1) * Math.min(base, 2 * (limit - base))
  const actualWidth = fit(normalWidth, width)
  const columns = stacked ? 18 : 22.8
  const units = stacked ? 24.5 : 14.8
  const standard = Math.min(normalWidth / columns, room / units)
  let font = fit(standard, Math.min(width / columns, room / (units * 0.95)))
  board.classList.toggle('stacked', stacked)
  board.classList.toggle('nightList', !!settings.premium)
  board.style.width = actualWidth + 'px'
  board.style.fontSize = font + 'px'
  board.innerHTML =
    '<table aria-label="景品一覧"><colgroup><col><col><col></colgroup><thead><tr><th scope="col">等級</th><th scope="col">距離</th><th scope="col">景品</th></tr></thead><tbody></tbody></table>'
  const body = board.querySelector('tbody')
  const rows = inventoryOrder(settings).map((i) =>
    startPrizeRow(settings.grades[i], prizeDistance(settings.grades, i)),
  )
  body.append(...rows)
  // Fit short lists as a unit. For more rows or lengthy descriptions, only
  // turn pages at row boundaries, so no text runs under the start button.
  const height = () => board.offsetHeight
  if (height() > room && rows.length <= 6) {
    font *= Math.max(0.84, (room - 2) / height())
    board.style.fontSize = font + 'px'
  }
  if (height() <= room) return null
  const headroom = () => board.offsetHeight - body.offsetHeight + 2
  const rowHeight = (row) => row.getBoundingClientRect().height
  let max = Math.max(...rows.map(rowHeight))
  for (let i = 0; i < 5 && max + headroom() > room; i++) {
    font *= Math.min(0.94, (room - headroom()) / max)
    board.style.fontSize = font + 'px'
    max = Math.max(...rows.map(rowHeight))
  }
  const available = room - headroom()
  const pages = [[]]
  let used = 0
  for (const row of rows) {
    const h = rowHeight(row)
    if (used && used + h > available) {
      pages.push([])
      used = 0
    }
    pages.at(-1).push(row)
    used += h
  }
  let page = 0
  body.replaceChildren(...pages[0])
  if (pages.length === 1) return null
  return () => {
    page = (page + 1) % pages.length
    body.replaceChildren(...pages[page])
  }
}

function startListArea() {
  const gap = Math.max(6, H * 0.019)
  const top =
    document.querySelector('#intro header').getBoundingClientRect().bottom + gap
  const bottom = $('startYear').getBoundingClientRect().top - gap
  return { top, bottom, room: bottom - top }
}

let prizeTimer
function updateStartList() {
  clearInterval(prizeTimer)
  const board = $('startPrizes')
  board.hidden =
    config.startListVisible === false ||
    state !== 'ready' ||
    !game.classList.contains('opening')
  board.replaceChildren()
  if (board.hidden) return
  const { top, bottom, room } = startListArea()
  const turn = fillStartList(board, config, W > H, W * 0.935, room)
  const position = () => {
    const half = board.offsetHeight / 2
    board.style.top = clamp(H * 0.515, top + half, bottom - half) + 'px'
  }
  position()
  if (turn)
    prizeTimer = setInterval(() => {
      if (admin.open || document.hidden) return
      turn()
      position()
    }, 5000)
}
