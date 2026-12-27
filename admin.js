'use strict'
let draft,
  tab,
  filter = {},
  pending = 0
const cal = $('calendar'),
  labels = ['景品・在庫管理', 'イベント設定', '基本設定']
const btn = (name, fn, cls = '') =>
  '<button class="' + cls + '" onclick="' + fn + '">' + esc(name) + '</button>'
const options = (list, selected) =>
  list
    .map(
      (v, i) =>
        '<option value="' +
        i +
        '" ' +
        (selected === i ? 'selected' : '') +
        '>' +
        esc(v) +
        '</option>',
    )
    .join('')
const select = (k, label, list) =>
  '<label>' +
  label +
  '<select onchange="draft.' +
  k +
  '=+this.value;render(true)">' +
  options(list, draft[k]) +
  '</select></label>'
function fieldInput(k, label, min, max, step = 1, i = -1) {
  const obj = i < 0 ? draft : draft.grades[i],
    v = obj[k],
    type =
      typeof v === 'boolean'
        ? 'checkbox'
        : typeof v === 'number'
          ? 'number'
          : 'text'
  const attr =
    type === 'checkbox'
      ? v
        ? 'checked'
        : ''
      : type === 'number'
        ? 'inputmode="decimal" min="' +
          min +
          '" max="' +
          max +
          '" step="' +
          step +
          '" value="' +
          v +
          '"'
        : 'value="' + esc(v) + '" maxlength="' + (max || 32) + '"'
  return (
    '<label>' +
    label +
    '<input type="' +
    type +
    '" ' +
    attr +
    ' oninput="edit(this,\'' +
    k +
    "'," +
    i +
    ')"></label>'
  )
}
function edit(el, k, i) {
  const obj = i < 0 ? draft : draft.grades[i]
  obj[k] =
    el.type === 'number'
      ? el.valueAsNumber
      : el.type === 'checkbox'
        ? el.checked
        : el.value
  if (el.type === 'number')
    inlineValidation(
      el,
      el.value !== '' && el.validity.valid
        ? ''
        : el.min +
            '〜' +
            el.max +
            'の範囲で入力してください（' +
            el.step +
            '刻み）',
    )
  if (['name', 'item', 'title'].includes(k))
    inlineValidation(
      el,
      el.value.trim() ? '' : '空欄です。名称を入力してください',
    )
  if (k === 'max' && el.validity.valid && el.value !== '') {
    const lo = draft.grades[i - 1].max,
      hi = draft.grades[i + 1].max
    if (obj.max <= lo || (hi !== null && obj.max >= hi))
      inlineValidation(
        el,
        lo +
          'mより大きく' +
          (hi === null ? '' : '、' + hi + 'mより小さく') +
          '設定してください',
      )
  }
  if (
    k === 'name' &&
    el.value.trim() &&
    draft.grades.some(
      (other) => other !== obj && other.name.trim() === el.value.trim(),
    )
  )
    inlineValidation(el, '他の等級と違う名前を入力してください')
  if (k === 'limited') {
    render(true)
    return
  }
  if (k === 'store' || k === 'brand') previewClub()
  if (i >= 0) updateRow(i)
  validate()
}
function valid(c, restoring = false) {
  if (!c || !Array.isArray(c.grades) || c.grades.length < 2)
    return '等級を2つ以上設定してください'
  for (const k of Object.keys(defaults))
    if (typeof c[k] !== typeof defaults[k]) return '設定形式を確認してください'
  const lightError = festivalError(c)
  if (lightError) return lightError
  if (!c.title.trim()) return 'イベント名を入力してください'
  // Optional fields keep earlier device settings and backup files valid.
  if (
    ('startListVisible' in c && typeof c.startListVisible !== 'boolean') ||
    ['startPortrait', 'startLandscape'].some(
      (key) =>
        key in c && (!Number.isInteger(c[key]) || c[key] < 50 || c[key] > 150),
    )
  )
    return '一覧の表示サイズは50〜150%にしてください'
  if ('pinEnabled' in c && typeof c.pinEnabled !== 'boolean')
    return 'PINコード認証の設定を確認してください'
  if (
    (pinActive(c) || c.pin) &&
    !/^\d{1,6}$/.test(c.pin) &&
    !(restoring && pinActive(c) && /^\d{7,8}$/.test(c.pin))
  )
    return 'PINは数字1〜6桁で設定してください'
  if (c.start && c.end && c.end < c.start) return '開催期間が正しくありません'
  if (
    ('ballSize' in c &&
      (!Number.isInteger(c.ballSize) || c.ballSize < 15 || c.ballSize > 80)) ||
    ('ballVisible' in c && typeof c.ballVisible !== 'boolean') ||
    ('ballLogo' in c && typeof c.ballLogo !== 'string')
  )
    return 'ボール設定を確認してください'
  for (const k of ['logo', 'background', 'cover', 'ballLogo'])
    if (
      c[k] &&
      !/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(c[k])
    )
      return '画像形式を確認してください'
  for (const k of ['start', 'end'])
    if (c[k] && !/^\d{4}-\d\d-\d\d$/.test(c[k])) return '日付を確認してください'
  for (const [k, min, max, step = 1] of limits) {
    const n = c[k]
    if (
      !Number.isFinite(n) ||
      n < min ||
      n > max ||
      Math.abs(n / step - Math.round(n / step)) > 1e-6
    )
      return '基本設定の数値を確認してください'
  }
  const names = new Set()
  for (const [i, g] of c.grades.entries()) {
    if (
      !g.name.trim() ||
      names.has(g.name.trim()) ||
      !g.item.trim() ||
      !Object.hasOwn(colors, g.color)
    )
      return '等級名の重複・空欄を確認してください'
    names.add(g.name.trim())
    if (
      i === 0
        ? g.max !== 0
        : i === c.grades.length - 1
          ? g.max !== null
          : !Number.isFinite(g.max) ||
            g.max <= c.grades[i - 1].max ||
            g.max > 100 ||
            g.max < 0.05
    )
      return '距離は重複せず上から昇順にしてください（0.05〜100 m）'
    if (
      ![g.balls, g.won, g.limit, g.extra, g.removed ?? 0].every(
        (x) => Number.isSafeInteger(x) && x >= 0 && x <= 99999999,
      ) ||
      !Number.isFinite(g.weight) ||
      g.weight < 0 ||
      g.weight > 100
    )
      return '球数・個数・確率を確認してください'
  }
  if ('assistDraw' in c && typeof c.assistDraw !== 'boolean')
    return 'アシストの判定方式を確認してください'
  if (usesLottery(c) && Math.abs(total(c) - 100) > 1e-8)
    return '抽選確率の合計を100%にしてください'
  return ''
}
const limits = [
  ['mode', 0, 2],
  ['theme', 0, themes.length - 1],
  ['yards', 10, 250],
  ['count', 1, 999],
  ['sensitivity', 10, 300],
  ['assist', 0, 2],
  ['radius', 3, 30, 0.5],
  ['slope', -8, 8, 0.1],
  ['dir', 0, 315, 45],
  ['speed', 0, 25, 0.5],
  ['delay', 0, 60, 0.1],
  ['seconds', 1, 3600],
]
const total = (c) => c.grades.reduce((s, g) => s + g.weight, 0)
// A paused participant keeps the same draw, distance rules and shot count.
function roundError(c) {
  if (!shots.length) return ''
  if (
    c.count !== config.count ||
    c.mode !== config.mode ||
    isAssistDraw(c) !== isAssistDraw(config) ||
    c.grades.length !== config.grades.length ||
    c.grades.some((g, i) => {
      const current = config.grades[i]
      return (
        g.max !== current.max ||
        g.weight !== current.weight ||
        (available(current) && !available(g))
      )
    })
  )
    return '判定・回数の変更や在庫切れの設定はプレイ終了後に行ってください'
  return ''
}
function validate() {
  const error =
    valid(draft) ||
    roundError(draft) ||
    (admin.querySelector('[aria-invalid=true]')
      ? '入力内容を確認してください'
      : '')
  $('error').textContent = error || (pending ? '画像の処理中です…' : '')
  $('save').disabled = !!error || pending > 0
  if ($('sum'))
    $('sum').textContent =
      ($('openOdds')
        ? oddsNames[oddsFor(draft).selected] + '　'
        : '抽選確率 ') + oddsTotal(draft)
}
// Settings share a single hit-test surface. Keep the controls mounted while
// Safari updates the layout viewport, visible area and keyboard independently.
const viewportLayer = $('settingsViewport')
const resetDialog = $('resetWins')
const dialogs = [admin, cal, resetDialog, $('decision'), $('aimPanel')]
function syncDialogs() {
  const top = topLayer()
  game.inert = !!top
  for (const d of dialogs) d.inert = d.open && d !== top
}
function openSettingsDialog(dialog, origin) {
  const source = origin || invokingButton || document.activeElement
  dialog.setAttribute('aria-modal', 'true')
  dialog.show()
  stopFestival()
  syncDialogs()
  layoutSettings()
  queueLayout()
  activateLayer(dialog, source)
}
for (const dialog of dialogs) {
  dialog.addEventListener('close', () => {
    syncDialogs()
    if (!admin.open) {
      lastBounds = undefined
      $('login')?.remove()
    }
    if (!dialog.open) returnFocus(dialog)
    queueLayout()
    syncFestival()
  })
}
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing)
    return
  const dialog = topLayer()
  if (!dialog) return
  event.preventDefault()
  if (dialog === admin && ($('panel')?.inert || $('login')?.inert)) return
  if (dialog.dispatchEvent(new Event('cancel', { cancelable: true })))
    dialog.close()
})

let layoutFrame, settleTimer, finalTimer, lastBounds
function layoutSettings() {
  if (!dialogs.some((d) => d.open)) return
  const v = window.visualViewport
  const width = document.documentElement.clientWidth || innerWidth
  const height = document.documentElement.clientHeight || innerHeight
  // A stale landscape width cannot be a portrait keyboard. Ignore the
  // inconsistent pair until both dimensions fit the current layout viewport.
  const usable =
    v &&
    v.width > 0 &&
    v.height > 0 &&
    v.width <= width + 1 &&
    v.height <= height + 1
  const w = usable ? Math.min(width, v.width) : width
  const h = usable ? Math.min(height, v.height) : height
  const x = usable ? clamp(v.offsetLeft, 0, width - w) : 0
  const y = usable ? clamp(v.offsetTop, 0, height - h) : 0
  const bounds = [width, height, x, y, w, h].join(',')
  if (lastBounds === bounds) return
  cancelHold?.()
  lastBounds = bounds
  // Never pin a full-size viewport to the old orientation in pixels.
  // CSS follows rotation immediately, even before Safari dispatches resize.
  viewportLayer.classList.toggle('shortViewport', h < 285)
  const style = viewportLayer.style
  style.left = x ? x + 'px' : ''
  style.top = y ? y + 'px' : ''
  style.width = w < width - 1 ? w + 'px' : ''
  style.height = h < height - 1 ? h + 'px' : ''
  style.setProperty('--dialog-width', style.width)
  style.setProperty('--dialog-height', style.height)
  if ($('listPreview')) previewStartList()
  if ($('lightPreview')) previewFestival()
  const scroller =
    topLayer() !== admin ||
    !$('body')?.clientHeight ||
    admin.scrollHeight > admin.clientHeight
      ? topLayer()
      : $('body')
  if (!scroller || resetDialog.open) return
  const focus = document.activeElement
  if (!scroller.contains(focus) || !focus.matches('input,select,textarea'))
    return
  const rect = focus.getBoundingClientRect(),
    area = scroller.getBoundingClientRect()
  if (rect.top < area.top) scroller.scrollTop += rect.top - area.top
  else if (rect.bottom > area.bottom)
    scroller.scrollTop += rect.bottom - area.bottom
}
function queueLayout() {
  if (layoutFrame) return
  layoutFrame = requestAnimationFrame(() => {
    layoutFrame = 0
    syncCourse()
    layoutSettings()
  })
}
function viewportChanged() {
  queueLayout()
  // iOS may settle after the last resize event, including in standalone mode.
  clearTimeout(settleTimer)
  clearTimeout(finalTimer)
  settleTimer = setTimeout(queueLayout, 160)
  finalTimer = setTimeout(queueLayout, 850)
}
function interruptInput() {
  cancelFlick()
  cancelHold?.()
}
function rotateViewport() {
  interruptInput()
  lastBounds = undefined
  viewportChanged()
}
window.addEventListener('blur', interruptInput)
window.addEventListener('pagehide', interruptInput)
window.addEventListener('resize', viewportChanged)
window.addEventListener('orientationchange', rotateViewport)
window.screen.orientation?.addEventListener('change', rotateViewport)
window.addEventListener('pageshow', viewportChanged)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) interruptInput()
  else viewportChanged()
})
window.visualViewport?.addEventListener('resize', viewportChanged)
window.visualViewport?.addEventListener('scroll', queueLayout)
new ResizeObserver(viewportChanged).observe(game)

function pinActive(settings) {
  return settings.pinEnabled ?? Boolean(settings.pin)
}
function pinFields() {
  return `<label>PINコード認証<input id="pinEnabled" type="checkbox"
    ${pinActive(draft) ? 'checked' : ''}
    onchange="draft.pinEnabled=this.checked;validate()"></label>
    <label>管理者PIN<input id="pinCode" type="password" inputmode="numeric"
    autocomplete="new-password" maxlength="6" placeholder="数字1〜6桁"
    value="${esc(draft.pin)}" oninput="editPin(this)"></label>`
}
function editPin(input) {
  inlineValidation(
    input,
    input.value && !/^\d{1,6}$/.test(input.value)
      ? '半角の数字1〜6桁で入力してください'
      : '',
  )
  draft.pin = input.value
  $('pinEnabled').checked = draft.pinEnabled = Boolean(draft.pin)
  validate()
}
$('gear').onclick = () => {
  if (
    !game.classList.contains('opening') ||
    !['ready', 'empty'].includes(state) ||
    admin.open ||
    drag ||
    stockSaving
  )
    return
  if (pinActive(config)) {
    login()
    openSettingsDialog(admin)
    $('login').focus({ preventScroll: true })
  } else {
    enter()
    openSettingsDialog(admin)
  }
}
function login(migrate = false) {
  // Only an exact match against an existing long PIN unlocks migration.
  const legacy = /^\d{7,8}$/.test(config.pin)
  const limit = legacy && !migrate ? config.pin.length : 6
  const message = migrate
    ? '数字1〜6桁で新しいPINを設定してください'
    : '数字キーでPINを入力してください'
  const keys = [
    '1',
    '2',
    '3',
    '4',
    '5',
    '6',
    '7',
    '8',
    '9',
    'クリア',
    '0',
    '1字消す',
  ]
  admin.innerHTML = `<form id="login" aria-labelledby="loginTitle" tabindex="-1">
    <div class="loginHeading">
      <svg aria-hidden="true" viewBox="0 0 56 68" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round">
        <path d="M13 27V18a15 15 0 0 1 30 0v9"/>
        <rect x="4" y="27" width="48" height="36" rx="8"/>
        <path d="M28 42v6"/>
      </svg>
      <h2 id="loginTitle">${migrate ? '新しい管理者PIN' : '管理者ログイン'}</h2>
      <div>景品・在庫管理　v${esc(document.documentElement.dataset.version)}</div>
    </div>
    <div id="pinDisplay" role="status" aria-label="PINコード 未入力">PINコード</div>
    <p id="pinHelp" role="alert">${message}</p>
    <div class="pinKeys">${keys
      .map(
        (key) =>
          '<button type="button"' +
          (key.length > 1 ? ' class="pinEdit"' : '') +
          '>' +
          key +
          '</button>',
      )
      .join('')}</div>
    <div class="pinActions">
      <button type="button" class="pinCancel">キャンセル</button>
      <button class="primary" type="submit">${migrate ? '保存' : 'ログイン'}</button>
    </div>
  </form>`
  const f = $('login')
  const display = $('pinDisplay')
  const error = $('pinHelp')
  const count = document.createElement('span')
  count.className = 'srOnly'
  count.setAttribute('role', 'status')
  f.append(count)
  display.removeAttribute('role')
  // Only the mask is rendered. No editable element can summon a software keyboard.
  let code = ''
  function showPin(warning = '') {
    display.textContent = code ? '●'.repeat(code.length) : 'PINコード'
    display.classList.toggle('filled', !!code)
    display.setAttribute(
      'aria-label',
      'PINコード ' + (code ? code.length + '桁' : '未入力'),
    )
    count.textContent = display.getAttribute('aria-label')
    error.textContent = warning || message
    error.classList.toggle('pinError', !!warning)
  }
  f.querySelector('.pinKeys').onclick = (event) => {
    const key = event.target.closest('button')?.textContent
    if (!key || f.inert) return
    if (key === 'クリア') code = ''
    else if (key === '1字消す') code = code.slice(0, -1)
    else if (code.length < limit) code += key
    showPin()
  }
  f.querySelector('.pinCancel').onclick = () => admin.close()
  f.onsubmit = async (event) => {
    event.preventDefault()
    if (!admin.open || !f.isConnected || f.inert) return
    if (!code) return showPin('PINコードを入力してください')
    if (!migrate) {
      if (code !== config.pin) {
        code = ''
        showPin('PINが違います')
        return
      }
      if (legacy) {
        login(true)
        $('login').focus({ preventScroll: true })
        return
      }
    } else {
      if (!/^\d{1,6}$/.test(code))
        return showPin('数字1〜6桁で入力してください')
      f.inert = true
      try {
        await commit({ ...config, pin: code })
      } catch (e) {
        f.inert = false
        showPin(e.message)
        return
      }
    }
    if (admin.open && f.isConnected) {
      enter()
      focusControl(admin.querySelector('nav .on'))
    }
  }
}
function enter() {
  draft = structuredClone(config)
  previewWide = W > H
  editor = -1
  stockKey = ''
  originalRows = draft.grades.slice()
  tab = 0
  filter = { period: 0 }
  render()
}
function render(keep = false) {
  cancelHold?.()
  if (!keep) {
    editor = -1
    stockKey = ''
  }
  const restoreControl = rememberControl(admin)
  const scroll = keep ? $('body')?.scrollTop : 0
  admin.innerHTML =
    '<div id="panel"><div class="heading"><h2>管理者設定</h2>' +
    '<div class="headingActions">' +
    (tab === 0
      ? '<button class="resetWins" onclick="askResetWins()">当選済み<wbr>一括リセット</button>' +
        btn('一括補充', 'refillAll()', 'refill')
      : '') +
    btn('閉じる', 'admin.close()') +
    '</div>' +
    '</div><nav>' +
    labels
      .map((v, i) => btn(v, 'tab=' + i + ';render()', tab === i ? 'on' : ''))
      .join('') +
    '</nav><div id="body" tabindex="0" aria-label="' +
    labels[tab] +
    '">' +
    (tab === 0
      ? '<div id="stockHeaders" class="stockLine"><span>等級・景品</span><span>初期在庫</span><span>当選済み</span><span>残り在庫</span><span></span><span></span></div>'
      : '') +
    [prizes, eventForm, basic][tab]() +
    '</div><footer><div><span id="error" role="alert"></span>' +
    (tab === 0
      ? '<button id="openOdds" onclick="openOdds()"><span>抽選確率を設定</span><b id="sum"></b></button>'
      : '') +
    '</div><button class="primary" id="save" onclick="save()">設定を保存</button></footer></div>'
  if (tab !== 0) groupSettings()
  if (tab === 0) enhanceRows()
  enhanceForm()
  if (tab === 1) {
    refreshBallPreview()
    previewClub()
    previewFestival()
    previewStartList()
  }
  if (tab === 2) report()
  if (stockSaving) $('panel').inert = true
  $('body').scrollTop = scroll || 0
  if (!keep) admin.scrollTop = 0
  validate()
  if (admin.open) restoreControl()
}
async function save() {
  if ($('save').disabled || valid(draft) || roundError(draft)) return
  $('save').disabled = true
  busy(true)
  try {
    await commit(draft)
    admin.close()
    notify('保存しました')
    syncAudio()
    presentStart()
  } catch (e) {
    validate()
    savingError(e)
  } finally {
    busy(false)
  }
}
function setAssistDecision(value) {
  draft.assistDraw = value === 'draw'
  if (isAssistDraw(draft) && Math.abs(total(draft) - 100) > 1e-8) {
    draft.drawOdds = oddsFor(draft)
    applyOdds(draft)
  }
  render(true)
}
function assistDecision() {
  if (draft.mode !== 1) return ''
  return (
    '<label>判定方式<select id="assistDecision" onchange="setAssistDecision(this.value)">' +
    '<option value="skill">実力アシスト方式</option><option value="draw" ' +
    (isAssistDraw(draft) ? 'selected' : '') +
    '>確率抽選方式</option></select></label>' +
    (isAssistDraw(draft)
      ? '<small>フリックでショットし、設定した当選確率で抽選します。</small>' +
        btn(
          '抽選確率を設定　' + oddsNames[oddsFor(draft).selected] + '　›',
          'openOdds()',
          'editOdds',
        )
      : '')
  )
}
const historyMode = (r) =>
  isAssistDraw(r) ? 'アシスト（確率抽選）' : modes[r.mode]
function basic() {
  const f = fieldInput
  return (
    '<h3>チャレンジ</h3>' +
    select(
      'mode',
      'モード',
      modes.map((m) => m + 'モード'),
    ) +
    assistDecision() +
    '<div>難易度<div class="row">' +
    [30, 50, 100]
      .map((n, i) =>
        btn(
          ['やさしい', 'ふつう', 'むずかしい'][i] + ' ' + n + ' yd',
          'draft.yards=' + n + ';render(true)',
          draft.yards === n ? 'on' : '',
        ),
      )
      .join('') +
    '</div></div>' +
    f('yards', 'ピンまで（yd）', 10, 250) +
    '<h3>ショット回数・操作</h3>' +
    '<div class="row">' +
    [1, 2, 3, 5]
      .map((n) =>
        btn(
          n + '球',
          'draft.count=' + n + ';render(true)',
          draft.count === n ? 'on' : '',
        ),
      )
      .join('') +
    '</div>' +
    f('count', '1人あたりの球数（球）', 1, 999) +
    f('sensitivity', 'フリック感度（%）', 10, 300) +
    (draft.mode === 1
      ? select('assist', 'アシストの強さ', ['弱', '中', '強']) +
        (isAssistDraw(draft)
          ? '<small>アシストの強さは飛び方にのみ影響します。</small>'
          : '<small>方向と飛距離を補正し、弱いショットを補助して飛びすぎを抑えます。</small>') +
        f('guide', 'ピン方向ガイド') +
        f('tutorial', 'フリックのお手本')
      : '') +
    '<h3>コース</h3>' +
    f('radius', 'グリーン半径（m）', 3, 30, 0.5) +
    f('slope', '傾斜（−左 / ＋右、%）', -8, 8, 0.1) +
    f('sand', 'バンカー') +
    f('wind', '風') +
    '<label>風の向き<select onchange="draft.dir=45*this.selectedIndex">' +
    options(
      [
        '↑ 追い風',
        '↗ 右奥',
        '→ 右',
        '↘ 右手前',
        '↓ 向かい風',
        '↙ 左手前',
        '← 左',
        '↖ 左奥',
      ],
      draft.dir / 45,
    ) +
    '</select></label>' +
    f('speed', '風速（m/s）', 0, 25, 0.5) +
    '<h3>サウンド</h3>' +
    f('sound', '効果音') +
    f('music', 'BGM') +
    '<h3>結果画面</h3>' +
    f('fx', '当選演出') +
    f('delay', 'タップ解禁まで（秒）', 0, 60, 0.1) +
    f('auto', '自動で最初に戻る') +
    f('seconds', '結果表示時間（秒）', 1, 3600) +
    '<h3>管理者PIN</h3><small>数字1〜6桁。先頭の0も使えます。PINを空欄にすると認証はオフになります。</small>' +
    pinFields() +
    '<h3>履歴と端末データ</h3><details ontoggle="if(this.open)this.scrollIntoView()"><summary>履歴・集計・CSV出力</summary><div id="search"></div><div id="data"></div></details>' +
    '<details><summary>バックアップと復元</summary><p>保存済みの設定・PIN・画像・在庫・全履歴が含まれます。ファイルは安全に保管してください。</p>' +
    btn('バックアップを保存', 'backup()') +
    '<label>復元<input type="file" accept=".json" onchange="restore(this)"></label></details><details><summary>データのリセット</summary><p>リセットはすぐに反映されます。</p>' +
    btn('履歴・当選個数をリセット', 'clearHistory()', 'danger') +
    '</details>'
  )
}
function previewClub() {
  const preview = $('clubPreview')
  if (!preview) return
  const name = draft.brand ? draft.store.trim() : ''
  preview.hidden = !name || draft.premium === true
  preview.firstElementChild.textContent = name
  if (!config.premium) showClubName(draft)
}
admin.addEventListener('close', () => {
  showClubName(config)
  if (game.classList.contains('opening')) updateStartList()
})
function eventForm() {
  const f = fieldInput
  return (
    themeSelector(draft.premium === true) +
    festivalSettings() +
    startListSettings() +
    ballSettings() +
    '<h3>イベント情報</h3>' +
    f('title', 'イベント名', 0, 24) +
    f('sub', 'サブタイトル', 0, 36) +
    select('theme', 'コーステーマ', themes) +
    (draft.premium
      ? ''
      : '<img class="themeView" alt="コースのプレビュー" src="' +
        (draft.background || fileURL(selectedArt(draft)[0] + '-wide')) +
        '">') +
    f('store', '店舗名') +
    '<div id="clubPreview" aria-label="店舗名プレビュー" hidden><span></span></div>' +
    f('brand', '店舗名・ロゴを表示') +
    '<h3>開催期間</h3>' +
    dates('draft') +
    f('period', '開催期間を表示') +
    '<h3>画像</h3>' +
    ['cover', 'background', 'logo']
      .map(
        (k, i) =>
          '<div class="file">' +
          ['カバー画像（結果画面）', '背景画像（コース）', '店舗ロゴ'][i] +
          (draft[k]
            ? '<img src="' +
              draft[k] +
              '">' +
              btn('削除', "removeArt('" + k + "')", 'danger')
            : '') +
          '<input type="file" accept="image/*" onchange="upload(this,\'' +
          k +
          '\')"></div>',
      )
      .join('')
  )
}
function ballSettings() {
  const exists = !!draft.ballLogo
  const size = logoSize(draft)
  const disabled = exists ? '' : 'disabled'
  return `<h3 id="ballHeading">ボール設定</h3>
  <section class="ballSettings" aria-labelledby="ballHeading">
    <div class="ballStage">
      <canvas id="ballPreview" width="400" height="400" role="img" aria-label="ゴルフボールのプレビュー"></canvas>
    </div>
    <div class="ballControls">
      <div class="ballActions">
        <input id="ballFile" type="file" accept="image/png,image/jpeg,image/webp" hidden onchange="upload(this,'ballLogo')">
        <button class="on" onclick="$('ballFile').click()" ${pending ? 'disabled' : ''}>${exists ? '画像を変更' : 'ロゴ画像を選択'}</button>
        ${exists ? '<button class="danger" onclick="removeBallLogo()" ' + (pending ? 'disabled' : '') + '>削除</button>' : ''}
      </div>
      <small>PNG・JPEG・WebP。画像を選ぶと表示とサイズを変更できます。</small>
      <label>ロゴを表示<input id="ballVisible" type="checkbox" ${disabled} ${exists && draft.ballVisible !== false ? 'checked' : ''}
        onchange="draft.ballVisible=this.checked;refreshBallPreview()"></label>
      <label for="ballSize">ロゴサイズ<output id="ballValue" for="ballSize">${size}%</output></label>
      <input id="ballSize" type="range" min="15" max="80" value="${size}" ${disabled}
        oninput="draft.ballSize=+this.value;$('ballValue').value=this.value+'%';refreshBallPreview()">
    </div>
  </section>`
}
let previewFrame
function refreshBallPreview() {
  const canvas = $('ballPreview')
  if (!canvas || !admin.open) return
  draftInk = getInk(draft.ballLogo)
  cancelAnimationFrame(previewFrame)
  previewFrame = requestAnimationFrame(() => {
    if (canvas !== $('ballPreview') || !admin.open) return
    const g = canvas.getContext('2d')
    g.clearRect(0, 0, 400, 400)
    g.drawImage(printedBall(draft, draftInk), 0, 0, 400, 400)
  })
}
async function removeArt(key) {
  const name = {
    cover: 'カバー画像',
    logo: '店舗ロゴ',
    background: '背景画像',
  }[key]
  if (
    !(await askUser(
      name + 'を削除しますか？',
      '保存すると元に戻せません。保存前に設定を閉じると変更を破棄できます。',
      '削除する',
    ))
  )
    return
  delete draft[key]
  render(true)
}
async function removeBallLogo() {
  if (
    !(await askUser(
      'ボールのロゴ画像を削除しますか？',
      '保存すると元に戻せません。保存前に設定を閉じると変更を破棄できます。',
      '削除する',
    ))
  )
    return
  delete draft.ballLogo
  delete draft.ballVisible
  delete draft.ballSize
  render(true)
}
admin.addEventListener('close', () => {
  cancelAnimationFrame(previewFrame)
  draftInk = undefined
})
async function upload(el, key) {
  const file = el.files[0]
  if (!file) return
  const ball = key === 'ballLogo'
  if (ball) {
    el.value = ''
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      reportFailure('PNG・JPEG・WebPの画像を選択してください')
      return
    }
    for (const button of admin.querySelectorAll('.ballActions button'))
      button.disabled = true
  }
  pending++
  validate()
  const img = new Image(),
    url = URL.createObjectURL(file),
    owner = draft
  try {
    img.src = url
    await img.decode()
    if (owner !== draft || !admin.open) return
    const c = document.createElement('canvas'),
      k = Math.min(1, (ball ? 384 : 1920) / Math.max(img.width, img.height))
    c.width = ball ? Math.max(1, Math.round(img.width * k)) : img.width * k
    c.height = ball ? Math.max(1, Math.round(img.height * k)) : img.height * k
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
    if (ball) {
      const png = c.toDataURL('image/png')
      const webp = c.toDataURL('image/webp', 0.94)
      owner[key] = png.length <= webp.length ? png : webp
      owner.ballVisible = true
      owner.ballSize = logoSize(owner)
    } else owner[key] = c.toDataURL('image/webp', 0.91)
  } catch {
    reportFailure('画像を読み込めませんでした')
  } finally {
    URL.revokeObjectURL(url)
    pending--
    if (admin.open && owner === draft) render(true)
    else if (admin.open && $('save')) validate()
  }
}
let editor = -1,
  stockKey = ''
function toggleEditor(i, key = '') {
  const closing = editor === i && stockKey === key
  editor = closing ? -1 : i
  stockKey = closing ? '' : key
  render(true)
  if (closing) {
    const back = $('stock' + i).querySelector('.' + (key || 'editBtn'))
    back.focus()
    back.scrollIntoView({ block: 'nearest' })
  }
  if (editor !== -1) {
    const panel = $('stockPanel')
    focusControl(panel.querySelector('b'))
    if (admin.scrollHeight > admin.clientHeight)
      panel.scrollIntoView({ block: 'nearest' })
    const body = $('body')
    const row = panel.parentNode.getBoundingClientRect()
    const bounds = body.getBoundingClientRect()
    const top = bounds.top
    if (row.top < top || row.height > bounds.bottom - top)
      body.scrollTop += row.top - top
    else if (row.bottom > bounds.bottom)
      body.scrollTop += row.bottom - bounds.bottom
  }
}
function remaining(g) {
  return Math.max(0, stockBalance(g))
}
function stockStatus(g) {
  if (!g.limited) return 'unlimited'
  if (!remaining(g)) return 'sold'
  return remaining(g) <= Math.max(3, Math.ceil(g.limit * 0.2))
    ? 'low'
    : 'plenty'
}
const stockLabels = {
  unlimited: '無制限',
  sold: '在庫切れ',
  low: '残りわずか',
  plenty: '在庫十分',
}
function quantity(g, key) {
  if (!g.limited) return '∞'
  const value = key === 'limit' ? g.limit : remaining(g)
  return Number.isSafeInteger(value) && value >= 0 ? value : '—'
}
function updateRow(i) {
  const g = draft.grades[i],
    row = $('stock' + i)
  row.dataset.status = stockStatus(g)
  row.querySelector('.stockName b').textContent =
    g.name + '　配布' + g.balls + '球'
  row.querySelector('.stockName span').textContent = g.item
  for (const k of ['limit', 'left']) {
    const el = row.querySelector('.' + k)
    showQuantity(el, g, k)
    el.classList.toggle('long', String(quantity(g, k)).length > 4)
    el.setAttribute(
      'aria-label',
      g.name +
        ' ' +
        (k === 'limit' ? '初期在庫' : '残り在庫') +
        ' ' +
        quantity(g, k) +
        (g.limited ? '個' : '') +
        ' ' +
        stockLabels[row.dataset.status] +
        'を変更',
    )
  }
}
function stockControl(g, i, key) {
  const value = quantity(g, key)
  return (
    '<button class="stockNumber ' +
    key +
    (String(value).length > 4 ? ' long' : '') +
    '" onclick="toggleEditor(' +
    i +
    ",'" +
    key +
    '\')" aria-label="' +
    esc(g.name) +
    ' ' +
    (key === 'limit' ? '初期在庫' : '残り在庫') +
    ' ' +
    value +
    (g.limited ? '個' : '') +
    ' ' +
    stockLabels[stockStatus(g)] +
    'を変更">' +
    value +
    '</button>'
  )
}
function prizes() {
  return (
    '<div id="inventory" class="' +
    (draft.grades.length > 7 ? 'dense' : '') +
    '">' +
    inventoryOrder(draft)
      .map((i) => {
        const g = draft.grades[i]
        const open = editor === i
        return (
          '<section class="tier" data-index="' +
          i +
          '"><div class="stockLine stockRow" id="stock' +
          i +
          '" data-status="' +
          stockStatus(g) +
          '">' +
          '<div class="stockName"><b style="border-color:' +
          colors[g.color] +
          '">' +
          esc(g.name) +
          '　配布' +
          g.balls +
          '球</b><span>' +
          esc(g.item) +
          '</span></div>' +
          stockControl(g, i, 'limit') +
          '<span class="won">' +
          g.won +
          '</span>' +
          stockControl(g, i, 'left') +
          btn(
            open && !stockKey ? '閉じる' : '編集',
            'toggleEditor(' + i + ')',
            'editBtn',
          ) +
          '<button class="grip" aria-label="' +
          esc(g.name) +
          'を並び替え" title="長押しで並び替え" onpointerdown="hold(event,' +
          i +
          ')" onkeydown="if(event.key===&#39;ArrowUp&#39;||event.key===&#39;ArrowDown&#39;){event.preventDefault();shiftGrade(' +
          i +
          ',event.key===&#39;ArrowUp&#39;?-1:1)}">≡</button>' +
          '</div>' +
          (open
            ? '<div id="stockPanel">' +
              (stockKey ? adjustPanel(g, i) : gradeEditor(g, i)) +
              '</div>'
            : '') +
          '</section>'
        )
      })
      .join('') +
    btn('＋ 等級を追加', 'addGrade()', 'addGrade') +
    '</div>'
  )
}
function adjustPanel(g, i) {
  const label = stockKey === 'limit' ? '初期在庫' : '残り在庫'
  return (
    '<div class="stockTitle"><b tabindex="-1">' +
    esc(g.name) +
    '　' +
    label +
    'を変更</b>' +
    btn('閉じる', 'toggleEditor(' + i + ',stockKey)') +
    '</div>' +
    (g.limited
      ? '<div class="stepper">' +
        btn('−', 'stockStep(-1)') +
        '<input id="quantity" type="number" min="0" step="1" max="199999998" inputmode="numeric" aria-label="' +
        label +
        '" value="' +
        quantity(g, stockKey) +
        '" oninput="changeQuantity(this)">' +
        btn('＋', 'stockStep(1)') +
        '</div>'
      : '<p>現在は無制限です</p>') +
    fieldInput('limited', '個数を制限', 0, 0, 1, i)
  )
}
function stockStep(n) {
  const el = $('quantity')
  el.value = Math.max(0, (el.valueAsNumber || 0) + n)
  changeQuantity(el)
}
function changeQuantity(el) {
  const g = draft.grades[editor],
    v = el.valueAsNumber
  const invalid = !Number.isSafeInteger(v) || v < 0 || v > +el.max
  inlineValidation(
    el,
    invalid ? '0〜' + el.max + 'の整数で入力してください' : '',
  )
  if (stockKey === 'limit') g.limit = v
  else {
    // Keep the initial inventory and the count of awarded prizes intact.
    const delta = v + g.won - g.limit
    if (
      !Number.isSafeInteger(v) ||
      v < 0 ||
      !Number.isSafeInteger(delta) ||
      Math.abs(delta) > 99999999
    ) {
      inlineValidation(
        el,
        '補充・減算の上限は99999999個です。個数を確認してください',
      )
      $('error').textContent = '個数を確認してください'
      $('save').disabled = true
      return
    }
    g.extra = Math.max(0, delta)
    g.removed = Math.max(0, -delta)
  }
  updateRow(editor)
  validate()
}
function gradeEditor(g, i) {
  const f = (k, l) => fieldInput(k, l, 0, 99999999, 1, i)
  return (
    '<div class="stockTitle"><b tabindex="-1">' +
    esc(g.name) +
    '　' +
    (i === 0
      ? 'ホールインワン'
      : g.max === null
        ? '上記以外'
        : i + ' 番目の距離枠') +
    '</b><div>' +
    btn('↑', 'shiftGrade(' + i + ',-1)') +
    btn('↓', 'shiftGrade(' + i + ',1)') +
    '</div></div>' +
    f('name', '等級名') +
    f('item', '景品名') +
    f('balls', '配布球数（球）') +
    (i && g.max !== null
      ? fieldInput('max', '距離（m 以内）', 0.05, 100, 0.01, i)
      : '') +
    btn('抽選確率　' + g.weight + '%　›', 'openOdds(' + i + ')', 'editOdds') +
    '<label>カラー' +
    (gradeMetals[g.color]
      ? '<span class="metalSample ' +
        gradeMetals[g.color].style +
        '" aria-hidden="true"></span>'
      : '') +
    '<select onchange="draft.grades[' +
    i +
    '].color=this.value;render(true)">' +
    Object.keys(colors)
      .map(
        (v) =>
          '<option value="' +
          v +
          '" ' +
          (v === g.color ? 'selected' : '') +
          '>' +
          (gradeMetals[v]?.label ?? v) +
          '</option>',
      )
      .join('') +
    '</select></label>' +
    f('limited', '個数を制限') +
    (g.limited
      ? f('limit', '初期在庫（個）') +
        f('extra', '補充数（個）') +
        (g.removed ? f('removed', '減算数（個）') : '')
      : '') +
    '<div class="row">' +
    btn('在庫を初期値に戻す', 'resetGrade(' + i + ')') +
    (draft.grades.length > 2
      ? btn('等級を削除', 'deleteGrade(' + i + ')', 'danger')
      : '') +
    '</div>' +
    btn('一覧に戻る', 'toggleEditor(' + i + ')', 'backToList')
  )
}
async function deleteGrade(i) {
  if (
    !(await askUser(
      '「' + draft.grades[i].name + '」を削除しますか？',
      'この等級と在庫を削除します。履歴は残ります。設定を保存すると取り消せません。',
      '削除する',
    ))
  )
    return
  const blocked = resizeOdds(draft, i, false)
  if (blocked) {
    reportFailure(
      '「' +
        blocked +
        '」で他の等級がすべて固定されています。抽選確率の固定を解除してから削除してください。',
    )
    return
  }
  draft.stockOrder = inventoryOrder(draft)
    .filter((k) => k !== i)
    .map((k) => (k > i ? k - 1 : k))
  draft.grades.splice(i, 1)
  applyOdds(draft)
  normalize()
  editor = -1
  render(true)
}
async function resetGrade(i) {
  const g = draft.grades[i]
  if (
    await askUser(
      '「' + g.name + '」の在庫を初期値に戻しますか？',
      '当選済み個数と補充・減算数を0にします。履歴は残ります。設定を保存すると取り消せません。',
      '初期値に戻す',
    )
  ) {
    Object.assign(g, { won: 0, extra: 0, removed: 0 })
    render(true)
  }
}
function normalize() {
  draft.grades[0].max = 0
  draft.grades.at(-1).max = null
}
function addGrade() {
  const a = draft.grades
  const last = a.length - 1
  const order = inventoryOrder(draft).map((i) => (i === last ? i + 1 : i))
  order.splice(order.indexOf(last + 1), 0, last)
  resizeOdds(draft, last, true)
  draft.stockOrder = order
  a.splice(-1, 0, {
    ...defaults.grades[3],
    // Custom additions retain their original unlimited, yellow template.
    color: '黄',
    limited: false,
    limit: 10,
    name: '新等級' + a.length,
    max: a.at(-2).max + 1,
    weight: 0,
  })
  applyOdds(draft)
  editor = -1
  toggleEditor(a.length - 2)
}
let originalRows,
  stockSaving = false,
  cancelHold = null
async function saveInventory(next, rollback, refreshGame = false) {
  stockSaving = true
  render(true)
  busy(true)
  try {
    await commit(next)
    notify('在庫管理の変更を保存しました')
  } catch (e) {
    rollback()
    render(true)
    savingError(e)
    return
  } finally {
    stockSaving = false
    busy(false)
    focusControl(
      admin.querySelector('#stockPanel b') || admin.querySelector('nav .on'),
    )
  }
  if (refreshGame && (state === 'empty') !== !config.grades.some(available)) {
    presentStart()
  } else {
    // Display order is auto-saved even if the settings dialog is just closed.
    updateStartList()
  }
}
admin.addEventListener('cancel', (e) => {
  if (stockSaving || cancelHold) {
    e.preventDefault()
    cancelHold?.()
  }
})
admin.addEventListener('close', () => cancelHold?.())

function askResetWins() {
  if (stockSaving || cancelHold || resetDialog.open) return
  openSettingsDialog(resetDialog)
  resetDialog.querySelector('button').focus({ preventScroll: true })
}
function resetAllWins() {
  if (!resetDialog.open || stockSaving) return
  resetDialog.close()
  syncDialogs()
  // Persist only the counts. Keep unsaved editor changes in the draft.
  const next = structuredClone(config)
  const before = draft.grades.map((g) => g.won)
  for (const grade of next.grades) grade.won = 0
  for (const grade of draft.grades) grade.won = 0
  saveInventory(
    next,
    () => {
      draft.grades.forEach((g, i) => (g.won = before[i]))
    },
    true,
  )
}

async function refillAll() {
  if (
    stockSaving ||
    cancelHold ||
    !(await askUser(
      'すべての景品を初期在庫数まで補充しますか？',
      '個数制限のある景品を一括で補充して保存します。当選済み個数と履歴は残ります。取り消せません。',
      '補充する',
    ))
  )
    return
  const next = structuredClone(config)
  const prior = []
  for (const g of draft.grades) {
    if (!g.limited) continue
    prior.push([g, g.extra, g.removed])
    // Remaining = limit + extra - removed - won. Do not reset wins.
    g.extra = g.won
    g.removed = 0
    const saved = next.grades[originalRows.indexOf(g)]
    if (saved?.limited) {
      saved.extra = saved.won
      saved.removed = 0
    }
  }
  if (!prior.length) return notify('すべて無制限のため補充は不要です')
  saveInventory(
    next,
    () => {
      for (const [g, extra, removed] of prior) {
        g.extra = extra
        if (removed === undefined) delete g.removed
        else g.removed = removed
      }
    },
    true,
  )
}

function shiftGrade(i, delta) {
  const order = inventoryOrder(draft)
  moveGrade(i, order.indexOf(i) + delta)
}
function moveGrade(i, to) {
  const before = inventoryOrder(draft),
    from = before.indexOf(i)
  if (stockSaving || from === to || from < 0 || to < 0 || to >= before.length)
    return
  const order = before.slice()
  order.splice(from, 1)
  order.splice(to, 0, i)
  draft.stockOrder = order
  // Map only previously saved rows. Unsaved additions, deletions and other
  // edits stay in the editor until the administrator presses Save.
  const next = structuredClone(config)
  const existing = order
    .map((k) => originalRows.indexOf(draft.grades[k]))
    .filter((k) => k !== -1)
  const visible = new Set(existing)
  let index = 0
  next.stockOrder = inventoryOrder(config).map((k) =>
    visible.has(k) ? existing[index++] : k,
  )
  saveInventory(next, () => {
    draft.stockOrder = before
  }).then(() => {
    const grip = $('stock' + i)?.querySelector('.grip')
    grip?.focus()
  })
}

function hold(e, i) {
  if (!e.isPrimary || e.button !== 0 || stockSaving || cancelHold) return
  const handle = e.currentTarget,
    body = admin.scrollHeight > admin.clientHeight ? admin : $('body'),
    inventory = $('inventory')
  const rows = Array.from(inventory.querySelectorAll('.tier'))
  const source = handle.closest('.tier'),
    from = rows.indexOf(source)
  const id = e.pointerId,
    initialY = e.clientY
  const gripOffset = initialY - source.getBoundingClientRect().top
  let y = initialY,
    to = from,
    frame,
    positions,
    height,
    started = false
  const events = new AbortController()
  const opts = { signal: events.signal }
  try {
    handle.setPointerCapture(id)
  } catch {
    return
  }
  const timer = setTimeout(() => {
    if (!source.isConnected) return finish(false)
    started = true
    inventory.classList.add('moving')
    positions = rows.map((row) => {
      const rect = row.getBoundingClientRect()
      return rect.top + body.scrollTop + rect.height / 2
    })
    height = source.getBoundingClientRect().height
    source.classList.add('lifted')
    follow()
  }, 350)

  function follow() {
    const bounds = body.getBoundingClientRect()
    const top = bounds.top,
      bottom = bounds.bottom
    if (y < top + 28) body.scrollTop -= Math.min(9, (top + 28 - y) * 0.22)
    else if (y > bottom - 28)
      body.scrollTop += Math.min(9, (y - bottom + 28) * 0.22)
    position(top, bottom)
    frame = requestAnimationFrame(follow)
  }
  function position(top, bottom) {
    const center =
      clamp(
        y - gripOffset + height / 2,
        top + height / 2,
        bottom - height / 2,
      ) + body.scrollTop
    source.style.transform =
      'translate3d(0,' + (center - positions[from]) + 'px,0)'
    let dest = from
    while (dest > 0 && center < (positions[dest - 1] + positions[dest]) / 2)
      dest--
    while (
      dest < rows.length - 1 &&
      center > (positions[dest] + positions[dest + 1]) / 2
    )
      dest++
    if (dest === to) return
    to = dest
    rows.forEach((row, k) => {
      if (k === from) return
      const dy =
        k > from && k <= to ? -height : k < from && k >= to ? height : 0
      row.style.transform = 'translate3d(0,' + dy + 'px,0)'
    })
  }
  function finish(drop) {
    events.abort()
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    cancelHold = null
    // Rotation may have already invalidated the pointer in Safari.
    try {
      if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id)
    } catch {}
    if (!started) return
    inventory.classList.remove('moving')
    source.classList.remove('lifted')
    for (const row of rows) row.style.transform = ''
    if (drop && to !== from) {
      editor = -1
      stockKey = ''
      moveGrade(i, to)
    }
  }
  cancelHold = () => finish(false)
  handle.addEventListener('contextmenu', (ev) => ev.preventDefault(), opts)
  handle.addEventListener(
    'pointermove',
    (ev) => {
      if (ev.pointerId !== id) return
      y = ev.clientY
      if (!started && Math.abs(y - initialY) > 12) finish(false)
    },
    opts,
  )
  handle.addEventListener(
    'pointerup',
    (ev) => {
      if (ev.pointerId !== id) return
      if (started) {
        y = ev.clientY
        const bounds = body.getBoundingClientRect()
        position(bounds.top, bounds.bottom)
      }
      finish(true)
    },
    opts,
  )
  for (const type of ['pointercancel', 'lostpointercapture'])
    handle.addEventListener(type, cancelHold, opts)
  window.addEventListener('resize', cancelHold, opts)
}
const dayKey = (d) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
function dates(owner) {
  const obj = owner === 'draft' ? draft : filter
  return ['start', 'end']
    .map(
      (k, i) =>
        '<div class="row dateRow" data-key="' +
        k +
        '">' +
        (i ? '終了日' : '開始日') +
        btn(obj[k] || '日付を選択', 'choose(' + owner + ",'" + k + "')") +
        btn('×', 'setDay(' + owner + ",'" + k + "','')") +
        '</div>',
    )
    .join('')
}
function setDay(obj, k, value) {
  if (incorrect(obj, k, value)) return
  obj[k] = value
  if (obj === draft) render(true)
  else report()
  const target = admin.querySelector('.dateRow[data-key="' + k + '"] button')
  if (cal.open || returnTargets.has(cal)) returnTargets.set(cal, target)
  else focusControl(target)
}
function incorrect(obj, k, value) {
  return (
    value &&
    (k === 'start'
      ? obj.end && obj.end < value
      : obj.start && obj.start > value)
  )
}
let dateState
function choose(obj, k) {
  const selected = obj[k] || dayKey(new Date())
  dateState = {
    obj,
    k,
    selected,
    date: new Date(selected.slice(0, 7) + '-01T12:00:00'),
  }
  drawCalendar()
  openSettingsDialog(cal)
  cal.scrollTop = 0
  cal.querySelector('.grid').scrollTop = 0
}
function drawCalendar() {
  const { obj, k, selected, date } = dateState,
    y = date.getFullYear(),
    m = date.getMonth(),
    today = dayKey(new Date())
  const activeIndex = focusables(cal).indexOf(document.activeElement)
  const gridScroll = cal.querySelector('.grid')?.scrollTop || 0
  let html =
    '<h2 id="calendarTitle">' +
    (k === 'start' ? '開始日' : '終了日') +
    'を選択</h2><div class="row">' +
    btn('‹', 'month(-1)') +
    '<select aria-label="年" onchange="dateState.date.setFullYear(+this.value);drawCalendar()">' +
    Array.from(
      { length: 101 },
      (_, i) =>
        '<option value="' +
        (y + i - 50) +
        '" ' +
        (i === 50 ? 'selected' : '') +
        '>' +
        (y + i - 50) +
        '年</option>',
    ).join('') +
    '</select><select aria-label="月" onchange="dateState.date.setMonth(+this.value);drawCalendar()">' +
    options(
      Array.from({ length: 12 }, (_, i) => i + 1 + '月'),
      m,
    ) +
    '</select>' +
    btn('›', 'month(1)') +
    '</div><div class="grid">'
  html +=
    [...'日月火水木金土'].map((s) => '<span>' + s + '</span>').join('') +
    '<i></i>'.repeat(date.getDay())
  for (let i = 1; i <= new Date(y, m + 1, 0).getDate(); i++) {
    const v = dayKey(new Date(y, m, i))
    html +=
      '<button aria-label="' +
      v +
      ' ' +
      '日月火水木金土'[new Date(y, m, i).getDay()] +
      '曜日" aria-pressed="' +
      (selected === v) +
      '" ' +
      (incorrect(obj, k, v) ? 'disabled' : '') +
      ' class="' +
      (selected === v ? 'on' : today === v ? 'today' : '') +
      '" onclick="dateState.selected=\'' +
      v +
      '\';drawCalendar()">' +
      i +
      '<span>日（' +
      '日月火水木金土'[new Date(y, m, i).getDay()] +
      '）</span>' +
      '</button>'
  }
  cal.innerHTML =
    html +
    '</div><p id="dayError" role="alert">' +
    (obj.start && k === 'end'
      ? obj.start + ' 以降が選べます'
      : obj.end && k === 'start'
        ? obj.end + ' 以前が選べます'
        : '') +
    '</p><div class="row">' +
    btn('今日', 'goToday()') +
    btn('クリア', "acceptDay('')") +
    '</div><div class="row">' +
    btn('キャンセル', 'cal.close()') +
    btn('決定', 'acceptDay(dateState.selected)', 'primary') +
    '</div>'
  cal.querySelector('button').setAttribute('aria-label', '前月')
  cal.querySelector('[onclick="month(1)"]').setAttribute('aria-label', '翌月')
  if (cal.open) cal.querySelector('.grid').scrollTop = gridScroll
  if (cal.open && activeIndex >= 0)
    focusControl(focusables(cal)[activeIndex] || cal.querySelector('button'))
}
function month(n) {
  dateState.date.setMonth(dateState.date.getMonth() + n)
  drawCalendar()
}
function goToday() {
  const d = new Date()
  dateState.selected = dayKey(d)
  d.setDate(1)
  dateState.date = d
  drawCalendar()
}
function acceptDay(v) {
  const { obj, k } = dateState
  if (incorrect(obj, k, v)) {
    $('dayError').textContent = '終了日は開始日以降を指定してください'
    return
  }
  cal.close()
  setDay(obj, k, v)
}
const periods = ['全期間', '今日', '昨日', '今週', '今月', '期間指定']
function range() {
  const d = new Date(),
    today = dayKey(d)
  switch (filter.period) {
    case 1:
      return [today, today]
    case 2:
      d.setDate(d.getDate() - 1)
      return [dayKey(d), dayKey(d)]
    case 3:
      d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
      return [dayKey(d), today]
    case 4:
      return [today.slice(0, 8) + '01', today]
    case 5:
      return [filter.start, filter.end]
    default:
      return []
  }
}
function filtered() {
  const [a, b] = range()
  return logs.filter((r) => {
    const date = dayKey(new Date(r.time))
    return (
      (!a || date >= a) &&
      (!b || date <= b) &&
      (!filter.grade || r.grade === filter.grade) &&
      (filter.mode == null || r.mode === filter.mode) &&
      (!filter.word || r.item.toLowerCase().includes(filter.word.toLowerCase()))
    )
  })
}
// Use the current palette for matching names. Retired grades keep their
// recorded colour without updating any historical entries.
const reportPalette = new Map()
function reportGrade(name) {
  const color = reportPalette.get(name)
  return color
    ? '<span class="reportGrade" style="--grade:' +
        color +
        '">' +
        esc(name) +
        '</span>'
    : esc(name)
}
function report() {
  const back = rememberControl($('search'))
  reportPalette.clear()
  for (const r of logs) {
    if (Object.hasOwn(colors, r.color))
      reportPalette.set(r.grade, colors[r.color])
  }
  for (const g of config.grades) reportPalette.set(g.name, colors[g.color])
  const names = [
    ...new Set([
      ...config.grades.map((g) => g.name),
      ...logs.map((r) => r.grade),
    ]),
  ]
  $('search').innerHTML =
    '<div class="row">' +
    periods
      .map((s, i) =>
        btn(
          s,
          'filter.period=' + i + ';report()',
          filter.period === i ? 'on' : '',
        ),
      )
      .join('') +
    '</div>' +
    (filter.period === 5 ? dates('filter') : '') +
    '<div class="row">' +
    names
      .map(
        (n, i) =>
          '<button class="' +
          (filter.grade === n ? 'on' : '') +
          '" onclick="filter.grade=namesForFilter[' +
          i +
          '];report()">' +
          reportGrade(n) +
          '</button>',
      )
      .join('') +
    '</div><div class="row">' +
    modes
      .map((n, i) =>
        btn(n, 'filter.mode=' + i + ';report()', filter.mode === i ? 'on' : ''),
      )
      .join('') +
    btn('絞り込み解除', 'filter={period:0};report()') +
    '</div><div class="row"><label>景品名で検索<input type="search" value="' +
    esc(filter.word || '') +
    '" oninput="filter.word=this.value;stats()"></label>' +
    btn('検索クリア', "filter.word='';report()") +
    '</div>' +
    '<div class="row">' +
    btn('日別', 'filter.month=false;report()', !filter.month ? 'on' : '') +
    btn('月別', 'filter.month=true;report()', filter.month ? 'on' : '') +
    btn('CSV出力', 'csv()') +
    '</div>'
  window.namesForFilter = names
  enhanceChoices($('search'))
  stats()
  back()
}
function sum(rows, f) {
  return rows.reduce((a, r) => a + f(r), 0)
}
function stats() {
  const rows = filtered(),
    n = rows.length,
    today = dayKey(new Date()),
    now = rows.filter((r) => dayKey(new Date(r.time)) === today)
  const groups = new Map(),
    counts = new Map()
  for (const r of rows) {
    const key = dayKey(new Date(r.time)).slice(0, filter.month ? 7 : 10)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(r)
    counts.set(r.grade, (counts.get(r.grade) || 0) + 1)
  }
  const balls = (a) => sum(a, (r) => r.balls)
  $('data').innerHTML =
    '<h3 role="status">検索結果 ' +
    n +
    ' 件</h3><p>累計参加 ' +
    n +
    ' 回　 本日 ' +
    now.length +
    ' 回<br>累計ショット ' +
    sum(rows, (r) => r.shots.length) +
    ' 球<br>累計配布 ' +
    balls(rows) +
    ' 球　 本日 ' +
    balls(now) +
    ' 球<br>ホールインワン ' +
    sum(rows, (r) => r.shots.filter((s) => !s.d).length) +
    ' 回<br>平均 ' +
    (n ? dist(sum(rows, (r) => r.best.d) / n) : '—') +
    '　最短 ' +
    (n ? dist(rows.reduce((v, r) => Math.min(v, r.best.d), Infinity)) : '—') +
    '</p><p>' +
    modes
      .map((v, i) => v + ' ' + rows.filter((r) => r.mode === i).length + '回')
      .join('　') +
    '</p>' +
    window.namesForFilter
      .map(
        (v) =>
          reportGrade(v) +
          ' ' +
          (counts.get(v) || 0) +
          '回（' +
          (((counts.get(v) || 0) * 100) / (n || 1)).toFixed(1) +
          '%）',
      )
      .join('　') +
    '<h3>期間別集計</h3>' +
    [...groups]
      .reverse()
      .map(
        ([k, a]) => k + '　参加 ' + a.length + ' 回　配布 ' + balls(a) + ' 球',
      )
      .join('<br>') +
    '<h3>チャレンジ履歴</h3><div id="entries"></div>'
  if (!rows.length)
    $('entries').textContent = logs.length
      ? '条件に一致する履歴はありません（0件）'
      : 'チャレンジ履歴はまだありません（0件）'
  more(0, rows)
}
function more(from, rows = filtered()) {
  $('next')?.remove()
  $('entries').insertAdjacentHTML(
    'beforeend',
    rows
      .slice()
      .reverse()
      .slice(from, from + 50)
      .map(
        (r) =>
          '<p>' +
          new Date(r.time).toLocaleString('ja-JP') +
          '　' +
          historyMode(r) +
          '<br>' +
          r.shots.map((s) => dist(s.d)).join(' / ') +
          '<br>ベスト ' +
          dist(r.best.d) +
          '　獲得 ' +
          reportGrade(r.grade) +
          '<br>配布 ' +
          (r.issued ? reportGrade(r.issued) : 'スタッフ対応') +
          ' ' +
          esc(r.item) +
          ' ' +
          r.balls +
          '球</p>',
      )
      .join('') +
      (rows.length > from + 50
        ? '<button id="next" onclick="more(' +
          (from + 50) +
          ')">次の50件</button>'
        : ''),
  )
}
function download(str, type, ext) {
  const a = document.createElement('a')
  a.download = 'ニアピン_' + dayKey(new Date()) + '.' + ext
  a.href = URL.createObjectURL(new Blob([str], { type }))
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
function csv() {
  const lines = [
    [
      '日時',
      'モード',
      '各ショット(m)',
      'ベスト(m)',
      '獲得等級',
      '配布等級',
      '配布景品',
      '配布球数',
    ],
    ...filtered().map((r) => [
      new Date(r.time).toLocaleString('ja-JP'),
      historyMode(r),
      r.shots.map((p) => p.d.toFixed(4)).join(' / '),
      r.best.d.toFixed(4),
      r.grade,
      r.issued,
      r.item,
      r.balls,
    ]),
  ]
  download(
    '\ufeff' +
      lines
        .map((row) =>
          row
            .map(
              (v) =>
                '"' +
                String(v)
                  .replace(/^([\s]*[=+@-])/, "'$1")
                  .replaceAll('"', '""') +
                '"',
            )
            .join(','),
        )
        .join('\r\n'),
    'text/csv',
    'csv',
  )
}
function backup() {
  download(
    JSON.stringify({
      version: 1,
      courseSet,
      rangeNames: true,
      firstPrizeCup: true,
      config,
      logs,
    }),
    'application/json',
    'json',
  )
}
async function replaceData(c, rows) {
  busy(true)
  try {
    await commit(c, null, rows)
    admin.close()
    notify('保存しました')
    syncAudio()
    presentStart()
  } catch (e) {
    savingError(e)
  } finally {
    busy(false)
  }
}
async function restore(input) {
  if (!input.files.length || $('panel')?.inert) return
  if (shots.length) {
    input.value = ''
    reportFailure('プレイ終了後にバックアップを復元してください')
    return
  }
  try {
    const file = input.files[0]
    input.disabled = true
    const data = JSON.parse(await file.text())
    input.disabled = false
    migrateCourses(data)
    if (
      data.version !== 1 ||
      valid(data.config, true) ||
      !Array.isArray(data.logs) ||
      !data.logs.every(
        (r) =>
          Number.isSafeInteger(r.time) &&
          modes[r.mode] &&
          typeof r.item === 'string' &&
          typeof r.grade === 'string' &&
          Number.isFinite(r.best.d) &&
          Number.isSafeInteger(r.balls) &&
          r.shots.every((s) => Number.isFinite(s.d)),
      )
    )
      throw Error()
    if (
      input.isConnected &&
      admin.open &&
      !$('panel').inert &&
      (await askUser(
        'バックアップを復元しますか？',
        '端末の設定・PIN・在庫と全履歴をファイルの内容（履歴' +
          data.logs.length +
          '件）で上書きします。未保存の変更は失われ、取り消せません。',
        '復元する',
        'キャンセル',
        input,
      ))
    ) {
      upgradePrizes(data)
      await replaceData(data.config, data.logs)
    }
  } catch {
    input.disabled = false
    reportFailure(
      'このバックアップは読み込めません。保存したJSONファイルを選択してください。',
    )
  }
  input.value = ''
}
async function clearHistory() {
  if (
    !(await askUser(
      '履歴と当選個数をリセットしますか？',
      '履歴' +
        logs.length +
        '件をすべて削除し、全等級の当選個数を0に戻します。未保存の変更も破棄します。取り消せません。',
      'リセットする',
    ))
  )
    return
  const c = structuredClone(config)
  c.grades.forEach((g) => (g.won = 0))
  replaceData(c, [])
}

let previewWide = false
function startListSettings() {
  const slider = (key, title) =>
    `<label class="listScale" for="${key}">${title}
      <input type="range" min="50" max="150" step="1" id="${key}" value="${draft[key] ?? 100}"
        oninput="draft[this.id]=this.valueAsNumber;previewStartList(this.id);validate()"
        onfocus="previewStartList(this.id)" onpointerdown="previewStartList(this.id)">
      <output for="${key}"></output></label>`
  return `<h3>スタート画面の景品一覧</h3>
    <label class="listSwitch">一覧を表示
      <input type="checkbox" id="startListVisible" ${draft.startListVisible !== false ? 'checked' : ''}
        onchange="draft.startListVisible=this.checked;previewStartList();validate()">
    </label>
    <div id="listSettings">
      <div class="listControls">
        ${slider('startPortrait', '縦画面')}
        ${slider('startLandscape', '横画面')}
        <button type="button" onclick="resetListSizes()">標準サイズに戻す</button>
        <small>文字は16px相当以上で表示します。</small>
      </div>
      <div><div id="listPreviewTitle"></div>
        <div id="listPreview"><div id="previewPrizes" class="awardList"></div></div>
      </div>
    </div>`
}
function resetListSizes() {
  for (const key of ['startPortrait', 'startLandscape']) {
    draft[key] = 100
    $(key).value = '100'
    $(key).dispatchEvent(new Event('refresh'))
  }
  previewStartList()
  validate()
}
function previewStartList(key) {
  const preview = $('listPreview')
  if (!preview || !admin.open) return
  if (key) previewWide = key === 'startLandscape'
  $('listSettings').hidden = draft.startListVisible === false
  if ($('listSettings').hidden) return
  for (const field of ['startPortrait', 'startLandscape']) {
    const control = $(field)
    control.nextElementSibling.textContent = control.value + '%'
    control.parentElement.classList.toggle(
      'activeSize',
      (field === 'startLandscape') === previewWide,
    )
  }
  $('listPreviewTitle').textContent =
    (previewWide ? '横画面' : '縦画面') + 'プレビュー'
  const art = selectedArt(draft)
  const src =
    (!draft.premium && draft.background) ||
    fileURL(art[0] + (previewWide ? '-wide' : '-tall'))
  if (seasonal(draft)) previewListLight(preview, previewWide)
  else preview.style.backgroundImage = 'url("' + src + '")'
  const list = $('previewPrizes')
  fillStartList(list, draft, previewWide)
}
