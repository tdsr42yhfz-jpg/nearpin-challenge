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

function prizeRow({ name, item, balls, color }, distance) {
  const row = document.createElement('div')
  const badge = document.createElement('b')
  const gift = document.createElement('span')
  badge.textContent = name
  badge.style.backgroundColor = colors[color]
  badge.style.color = ['赤', '青', '緑', '紫', '黒'].includes(color)
    ? '#fff'
    : '#12221a'
  // Older prize names sometimes already include the configured ball count.
  const label =
    item.trim() === 'レンジボール' + balls + '球' ? 'レンジボール' : item
  gift.textContent = label.replaceAll('レンジボール', distance)
  if (gift.textContent === 'ホールインワン')
    gift.style.letterSpacing = '-0.08em'
  row.append(badge, gift)
  if (balls > 0 && !/[0-9０-９]\s*球/.test(label)) {
    const amount = document.createElement('strong')
    amount.textContent = balls + '球'
    row.append(amount)
  }
  if (name.length > 5 || balls > 9999) row.className = 'longPrize'
  return row
}

let prizeTimer
function stopPrizePages() {
  clearInterval(prizeTimer)
}
function updatePrizeList() {
  stopPrizePages()
  const board = $('prizeList')
  board.hidden = state !== 'ready' || game.classList.contains('opening')
  board.replaceChildren()
  board.style.maxHeight = ''
  if (board.hidden) return

  const score = $('score').getBoundingClientRect()
  const header = document.querySelector('#intro header')
  const gap = clamp(scale * 0.014, 6, 14)
  const left = score.left
  const title = header.getBoundingClientRect()
  const top = score.bottom + gap
  const font = clamp(scale * 0.021, 12, 20)
  let width = Math.min(
    X - left - gap,
    Math.max(14 * font, Math.min(score.width, 15.5 * font)),
  )
  // Use the full height of the left margin when it lies outside the green.
  const margin = W >= H ? W * 0.29 - left : 0
  if (margin >= 12 * font) width = Math.min(width, margin)
  const besideTitle = title.left - left - gap
  if (besideTitle >= 12 * font) width = Math.min(width, besideTitle)
  const size = Math.min(font, width / 13.6)
  const right = left + width
  const bottom = H * (width <= margin ? 0.676 : 0.445)
  if (title.width && title.left < right + gap - 0.5 && title.bottom > top) {
    // Retain the full course and the original ball/target geometry.
    game.classList.add('sideTitle')
    header.style.setProperty('--title-left', right + gap + 'px')
    header.style.setProperty('--title-top', top + 'px')
    header.style.setProperty('--title-width', W - right - 2 * gap + 'px')
    const h1 = header.querySelector('h1')
    h1.style.fontSize = ''
    const maxTitleHeight = H * 0.35 - top
    const initial = parseFloat(getComputedStyle(h1).fontSize)
    for (
      let s = initial;
      s > 15 && header.offsetHeight > maxTitleHeight;
      s -= 2
    )
      h1.style.fontSize = s - 2 + 'px'
  }
  const height = bottom - top
  Object.assign(board.style, {
    left: left + 'px',
    top: top + 'px',
    width: width + 'px',
    fontSize: size + 'px',
  })
  const lines = Math.min(6, config.grades.length)
  board.style.setProperty(
    '--prize-row',
    clamp((height - size) / lines, size * 1.7, size * 2.12) + 'px',
  )
  const rows = inventoryOrder(config).map((i) =>
    prizeRow(config.grades[i], prizeDistance(config.grades, i)),
  )
  board.append(...rows)
  // Paginate at whole row boundaries. No scroll or touch layer over the game.
  const heights = rows.map((row) => row.getBoundingClientRect().height)
  const room =
    height -
    (board.getBoundingClientRect().height - heights.reduce((a, b) => a + b, 0))
  const pages = [[]]
  let used = 0
  rows.forEach((row, i) => {
    if (used && used + heights[i] > room + 0.5) {
      pages.push([])
      used = 0
    }
    pages.at(-1).push(row)
    used += heights[i]
  })
  // An unusually long custom label can occupy more than one screenful.
  // Keep the board out of the playing area and reveal the rest in steps.
  board.style.maxHeight = height + 'px'
  if (pages.length > 1 || heights[0] > room) {
    let current = 0
    board.replaceChildren(...pages[0])
    prizeTimer = setInterval(() => {
      if (admin.open || document.hidden) return
      if (board.scrollTop + board.clientHeight + 1 < board.scrollHeight) {
        board.scrollTop += Math.max(size, board.clientHeight - 2 * size)
        return
      }
      board.scrollTop = 0
      current = (current + 1) % pages.length
      board.replaceChildren(...pages[current])
    }, 5000)
  }
}
