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
  const text = document.createElement('span')
  text.textContent = name
  badge.append(text)
  badge.style.backgroundColor = colors[color]
  badge.dataset.color = color
  if (gradeMetals[color]) badge.className = gradeMetals[color].style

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
    count.append(String(quantity) + '\u2060', unit)
    gift.append(count)
  }
  prize.append(gift)
  row.append(grade, range, prize)
  return row
}

function fillStartList(board, settings, wide, page = 0) {
  const rate =
    (settings[wide ? 'startLandscape' : 'startPortrait'] ?? 100) / 100
  board.style.setProperty('--scale', rate)
  board.classList.toggle('nightList', !!settings.premium)
  board.innerHTML =
    '<table aria-label="景品一覧"><thead><tr><th scope="col">等級</th><th scope="col">距離</th><th scope="col">景品</th></tr></thead><tbody></tbody></table>'
  const indices = inventoryOrder(settings)
  const visible =
    board.id === 'startPrizes' ? indices.slice(page * 5, page * 5 + 5) : indices
  board
    .querySelector('tbody')
    .append(
      ...visible.map((i) =>
        startPrizeRow(settings.grades[i], prizeDistance(settings.grades, i)),
      ),
    )
}
let prizeTimer,
  prizePage = 0,
  pausedList = false
function updateStartList() {
  clearInterval(prizeTimer)
  const board = $('startPrizes')
  const pages = $('pages')
  board.hidden =
    config.startListVisible === false ||
    state !== 'ready' ||
    !game.classList.contains('opening')
  const count = Math.ceil(config.grades.length / 5)
  pages.hidden = board.hidden || count <= 1
  if (board.hidden) {
    prizePage = 0
    board.replaceChildren()
    return
  }
  prizePage = Math.min(prizePage, count - 1)
  fillStartList(board, config, W > H, prizePage)
  if (pages.hidden) return
  $('pageNumber').textContent = prizePage + 1 + ' / ' + count
  const paused = pausedList || still.matches
  $('pauseList').hidden = still.matches
  $('pauseList').textContent = paused ? '再開' : '停止'
  if (!paused)
    prizeTimer = setInterval(() => {
      if (!still.matches && !admin.open && !document.hidden)
        changePage(1, false)
    }, 5000)
}
function changePage(dir, manual = true) {
  const count = Math.ceil(config.grades.length / 5)
  if (manual) pausedList = true
  prizePage = (prizePage + count + dir) % count
  updateStartList()
}
$('prevPage').onclick = () => changePage(-1)
$('nextPage').onclick = () => changePage(1)
$('pauseList').onclick = () => {
  pausedList = !pausedList
  updateStartList()
}
