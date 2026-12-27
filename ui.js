'use strict'

// Keep focus within the top visible layer even on Safari's visual viewport.
const decision = $('decision'),
  aimPanel = $('aimPanel')
const buttonSelector =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), summary, [tabindex="0"]'
const returnTargets = new WeakMap()
function focusables(root) {
  return [...root.querySelectorAll(buttonSelector)].filter(
    (el) => el.getClientRects().length && !el.closest('[inert]'),
  )
}
function topLayer() {
  return [decision, resetDialog, cal, aimPanel, admin].find((d) => d.open)
}
function focusControl(el) {
  if (el?.isConnected && !el.closest('[inert]'))
    el.focus({ preventScroll: true })
}
function activateLayer(layer, source) {
  returnTargets.set(layer, source)
  focusControl(layer.querySelector('nav .on') || focusables(layer)[0] || layer)
}
function returnFocus(layer) {
  const target = returnTargets.get(layer)
  returnTargets.delete(layer)
  if (layer.open) return
  if (target?.isConnected && target.getClientRects().length)
    focusControl(target)
  else if (topLayer()) focusControl(focusables(topLayer())[0])
  else if (!$('gear').hidden) focusControl($('gear'))
  else focusControl($(config.mode === 2 ? 'shoot' : 'hint'))
}
document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.isComposing) return
  const dialog = topLayer()
  if (e.key === 'Tab' && dialog) {
    const items = focusables(dialog)
    const i = items.indexOf(document.activeElement)
    if (
      i < 0 ||
      (!e.shiftKey && i === items.length - 1) ||
      (e.shiftKey && i === 0)
    ) {
      e.preventDefault()
      items[e.shiftKey ? items.length - 1 : 0]?.focus()
    }
  }
  if (dialog === admin && $('login') && !e.altKey && !e.ctrlKey && !e.metaKey) {
    if (/^\d$/.test(e.key) || e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault()
      const key =
        e.key === 'Backspace'
          ? '1字消す'
          : e.key === 'Delete'
            ? 'クリア'
            : e.key
      ;[...document.querySelectorAll('.pinKeys button')]
        .find((b) => b.textContent === key)
        ?.click()
    } else if (
      e.key === 'Enter' &&
      (document.activeElement === $('login') ||
        document.activeElement.closest('.pinKeys'))
    ) {
      e.preventDefault()
      $('login').requestSubmit()
    }
  }
  if (
    !dialog &&
    state === 'done' &&
    !e.repeat &&
    e.key === 'Enter' &&
    document.activeElement === $('result')
  )
    $('again').click()
})
let invokingButton
document.addEventListener(
  'click',
  (e) => {
    invokingButton = e.target.closest('button,summary,input')
    queueMicrotask(() => {
      invokingButton = null
    })
  },
  true,
)
function askUser(
  title,
  text,
  action = '実行する',
  cancel = 'キャンセル',
  origin,
) {
  if (decision.open) return Promise.resolve(false)
  decision.innerHTML =
    '<h2 id="decisionTitle">' +
    esc(title) +
    '</h2><p id="decisionText">' +
    esc(text) +
    '</p><div class="row"><button autofocus>' +
    esc(cancel) +
    '</button><button class="primary">' +
    esc(action) +
    '</button></div>'
  decision.returnValue = ''
  return new Promise((resolve) => {
    const [no, yes] = decision.querySelectorAll('button')
    no.onclick = () => decision.close('cancel')
    yes.onclick = () => decision.close('ok')
    decision.addEventListener(
      'close',
      () => resolve(decision.returnValue === 'ok'),
      { once: true },
    )
    openSettingsDialog(decision, origin)
    no.focus()
  })
}
let toastTimeout
function notify(text, failure = false) {
  const box = $('status')
  box.hidden = false
  box.classList.toggle('failure', failure)
  box.textContent = text
  clearTimeout(toastTimeout)
  toastTimeout = setTimeout(
    () => {
      box.hidden = true
    },
    failure ? 7000 : 3000,
  )
}
function loadFailed() {
  const box = $('notice')
  box.hidden = false
  box.setAttribute('role', 'alert')
  box.innerHTML =
    '設定・在庫・履歴を読み込めませんでした。端末の保存機能を確認してください。<button onclick="location.reload()">再読み込み</button>'
}
window.addEventListener('offline', () =>
  notify('通信が切れました。読み込み済みの内容で続けられます。', true),
)
window.addEventListener('online', () => notify('通信が復旧しました。'))
still.addEventListener('change', () => {
  if (still.matches) clearFade()
  syncFestival()
  updateStartList()
})

function resultContent(r) {
  const exchange = r.issued && r.grade !== r.issued
  const distance = dist(r.best.d)
  const item = r.issued
    ? '<div class="gift">' +
      (exchange ? '<span>代替景品　' + esc(r.issued) + '</span>' : '') +
      '<span>' +
      esc(r.item) +
      '</span><b>' +
      r.balls +
      '&#8288;球</b></div>'
    : '<div class="gift">景品はスタッフにお尋ねください</div>'
  const records =
    shots.length > 1
      ? '<div class="records">' +
        shots
          .map(
            (p, i) =>
              '<span>' +
              (p === r.best ? 'ベスト　' : '') +
              (i + 1) +
              '球目　' +
              dist(p.d) +
              '</span>',
          )
          .join('') +
        '</div>'
      : ''
  return (
    '<article><div class="map"><canvas width="640" height="440" id="map" role="img" aria-label="ベストショットの位置"></canvas></div><div class="award" role="status"><div>ベストショット　ピンまで</div><strong>' +
    distance +
    '</strong><h2 style="border-color:' +
    colors[r.color] +
    '">獲得 ' +
    esc(r.grade) +
    '</h2>' +
    item +
    records +
    '</div><button class="primary" id="again" disabled>結果を確認してください</button></article>'
  )
}

// Keep the tap target on the same projected ball, leaving room below its tee.
function layoutHud() {
  if (game.classList.contains('opening') || state !== 'ready') return
  const button = $(config.mode === 2 ? 'shoot' : 'hint')
  game.classList.remove('sideControl')
  const bottom = button.getBoundingClientRect().top
  const space = bottom - R * 1.42 - 8
  const side = space < scene.y + R + 8 && W > H
  game.classList.toggle('sideControl', side)
  Y = side
    ? Math.max(H * 0.776, scene.y + R + 8)
    : Math.min(H * 0.776, Math.max(space, scene.y + R + 8))
  scene.teeY = Y
  const top = $('score').getBoundingClientRect().top
  game.style.setProperty(
    '--sky-room',
    Math.max(48, scene.y - scene.height - top - 8) + 'px',
  )
}
$('hint').onclick = () => {
  if (state !== 'ready' || drag || aimPanel.open || config.mode === 2) return
  aimPanel.innerHTML =
    '<h2>方向と強さで打つ</h2><p>方向と速さを選びます。フリックと同じ条件で飛距離が決まります。</p>' +
    '<label>方向（左 −80° 〜 右 80°）<input id="shotAngle" type="number" min="-80" max="80" step="1" value="0"></label>' +
    '<label>速さ（10〜250%）<input id="shotSpeed" type="number" min="10" max="250" step="1" value="80"></label>' +
    '<p role="alert"></p><div class="row"><button onclick="aimPanel.close()">キャンセル</button><button class="primary">ショットする！</button></div>'
  aimPanel.querySelector('.primary').onclick = () => {
    if (!aimPanel.open || state !== 'ready') return
    const a = $('shotAngle'),
      s = $('shotSpeed')
    for (const field of [a, s]) {
      if (!field.value || !field.validity.valid) {
        field.setAttribute('aria-invalid', 'true')
        aimPanel.querySelector('[role=alert]').textContent =
          field === a
            ? '方向は−80〜80の整数で指定してください'
            : '速さは10〜250の整数で指定してください'
        field.focus()
        return
      }
      field.removeAttribute('aria-invalid')
    }
    const rad = (a.valueAsNumber * Math.PI) / 180,
      distance = (0.23 * s.valueAsNumber) / 100
    aimPanel.close()
    launch(aim(config, Math.sin(rad) * distance, Math.cos(rad) * distance, 200))
  }
  openSettingsDialog(aimPanel, $('hint'))
}
aimPanel.addEventListener('close', syncFestival)
function busy(start) {
  const panel = $('panel')
  if (!panel) return
  panel.inert = start
  admin.setAttribute('aria-busy', String(start))
  if (start) {
    notify('保存中…')
    clearTimeout(toastTimeout)
  } else if ($('status').textContent === '保存中…') $('status').hidden = true
}
function savingError(e) {
  const label = $('error') || $('pinHelp')
  const text = '保存に失敗しました。' + e.message + ' 入力内容は残っています。'
  if (label) {
    label.textContent = text
    label.setAttribute('role', 'alert')
    label.scrollIntoView({ block: 'nearest' })
    requestAnimationFrame(() => focusControl($('save')))
  } else notify(text, true)
}
function oddsTotal(c) {
  const n = +total(c).toFixed(6)
  if (!Number.isFinite(n)) return '確率を確認してください'
  return (
    '合計 ' +
    n +
    '%' +
    (n === 100
      ? ''
      : n < 100
        ? '、あと ' + +(100 - n).toFixed(6) + '%'
        : '、' + +(n - 100).toFixed(6) + '% 超過')
  )
}
function inlineValidation(input, text) {
  const key = input.dataset.errorId || 'validation' + ++validationSequence
  input.dataset.errorId = key
  let note = $(key)
  if (!text) {
    note?.remove()
    input.removeAttribute('aria-invalid')
    input.removeAttribute('aria-errormessage')
    return
  }
  if (!note) {
    note = document.createElement('small')
    note.className = 'fieldError'
    note.setAttribute('role', 'alert')
    note.id = key
    const parent = input.closest('.stepper,.chanceStep,label') || input
    parent.after(note)
  }
  note.textContent = text
  input.setAttribute('aria-invalid', 'true')
  input.setAttribute('aria-errormessage', key)
}
let validationSequence = 0
function enhanceForm() {
  const panel = $('panel')
  if (!panel) return
  enhanceChoices(panel)
  // A wrapping label keeps the full selection legible at large text sizes.
  for (const field of panel.querySelectorAll('label select')) {
    const shell = document.createElement('span')
    shell.className = 'selection'
    const value = document.createElement('span')
    value.setAttribute('aria-hidden', 'true')
    const reflect = () => {
      value.textContent = field.selectedOptions[0]?.textContent
    }
    field.before(shell)
    shell.append(field, value)
    field.addEventListener('change', reflect)
    reflect()
  }
  for (const field of panel.querySelectorAll('input[type=number]')) {
    if (
      field.id === 'quantity' ||
      field.closest('.chance') ||
      field.classList.contains('sliderNumber')
    )
      continue
    const label = field.closest('label')
    if (!label || !field.max) continue
    const range = document.createElement('small')
    range.textContent =
      field.min +
      '〜' +
      field.max +
      (field.step && field.step !== '1' ? '（' + field.step + '刻み）' : '')
    label.append(range)
  }
  for (const slider of panel.querySelectorAll('input[type=range][id]')) {
    const step = document.createElement('div')
    step.className = 'sliderStep'
    step.innerHTML =
      '<button type="button">−</button><button type="button">＋</button>'
    const name = slider.labels[0]?.firstChild.textContent.trim() || 'サイズ'
    const label = slider.closest('label') || slider
    label.after(step)
    const buttons = step.querySelectorAll('button')
    const update = () => {
      slider.setAttribute('aria-valuetext', slider.value + '%')
      buttons[0].disabled = slider.disabled || +slider.value <= +slider.min
      buttons[1].disabled = slider.disabled || +slider.value >= +slider.max
    }
    buttons.forEach((button, i) => {
      button.setAttribute('aria-label', name + (i ? 'を増やす' : 'を減らす'))
      button.onclick = () => {
        if (i) slider.stepUp()
        else slider.stepDown()
        slider.dispatchEvent(new Event('input', { bubbles: true }))
      }
    })
    const range = document.createElement('small')
    range.textContent = slider.min + '〜' + slider.max + '%'
    step.append(range)
    slider.addEventListener('input', update)
    slider.addEventListener('refresh', update)
    update()
  }
}

function rememberControl(root) {
  const el = invokingButton || document.activeElement
  const action = el?.getAttribute('onclick') || el?.getAttribute('onchange')
  const id = el?.id
  const inside = root.contains(el)
  const expanded = [...root.querySelectorAll('details')].map((d) => d.open)
  return () => {
    if (!inside) return
    root.querySelectorAll('details').forEach((d, i) => {
      if (expanded[i]) d.open = true
    })
    const target =
      (id && $(id)) ||
      (action &&
        [...root.querySelectorAll('[onclick],[onchange]')].find((node) =>
          [
            node.getAttribute('onclick'),
            node.getAttribute('onchange'),
          ].includes(action),
        ))
    focusControl(target || root.querySelector('nav .on'))
  }
}
function reportFailure(text) {
  notify(text, true)
}
function groupSettings() {
  const body = $('body')
  let group
  for (const el of [...body.children]) {
    if (el.tagName === 'H3') {
      group = document.createElement('section')
      group.className = 'settingsGroup'
      body.append(group)
    }
    group.append(el)
  }
  body.className = 'settingsGrid'
  if (tab === 2) {
    const note = document.createElement('small')
    note.textContent =
      'ゲーム条件・サウンド・PINの変更は「設定を保存」で反映されます。'
    body.prepend(note)
  }
  for (const field of body.querySelectorAll('.file')) {
    const label = field.firstChild.textContent
    field.querySelector('input').setAttribute('aria-label', label)
    const image = field.querySelector('img')
    if (image) {
      image.alt = label + 'のプレビュー'
      field.querySelector('button').setAttribute('aria-label', label + 'を削除')
    }
  }
}
function enhanceChoices(root) {
  for (const b of root.querySelectorAll('.row button, nav button')) {
    const cmd = b.getAttribute('onclick') || ''
    if (
      /^(tab=|draft\.(yards|count)=|filter\.(period|grade|mode|month)=)/.test(
        cmd,
      )
    )
      b.setAttribute('aria-pressed', String(b.classList.contains('on')))
  }
  for (const row of root.querySelectorAll('.dateRow')) {
    const [choose, clear] = row.querySelectorAll('button')
    const name = row.firstChild.textContent
    choose.setAttribute('aria-label', name + ' ' + choose.textContent)
    clear.setAttribute('aria-label', name + 'を消去')
    clear.hidden = choose.textContent === '日付を選択'
  }
}
function showQuantity(el, g, k) {
  const value = quantity(g, k)
  el.replaceChildren()
  const label = document.createElement('span')
  label.className = 'stockLabel'
  label.textContent = k === 'limit' ? '初期' : '残り'
  const number = document.createElement('b')
  number.textContent = value + (g.limited ? '\u2060個' : '')
  el.append(label, number)
  if (k === 'left') {
    const status = document.createElement('small')
    status.textContent = stockLabels[stockStatus(g)]
    el.append(status)
  }
}
function enhanceRows() {
  const order = inventoryOrder(draft)
  for (const [position, i] of order.entries()) {
    const g = draft.grades[i],
      row = $('stock' + i)
    const editButton = row.querySelector('.editBtn')
    editButton.setAttribute(
      'aria-label',
      g.name + 'の編集' + (editor === i && !stockKey ? 'を閉じる' : ''),
    )
    for (const el of row.querySelectorAll('button:not(.grip)'))
      el.setAttribute(
        'aria-expanded',
        String(editor === i && el.classList.contains(stockKey || 'editBtn')),
      )
    row.querySelector('.won').innerHTML =
      '<span class="stockLabel">当選済み</span><span>' +
      g.won +
      '&#8288;個</span>'
    row.querySelector('.grip').onclick = () => {
      if (!cancelHold && editor !== i) toggleEditor(i)
    }
    row.querySelector('.grip').innerHTML =
      '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path d="M3 6h18M3 12h18M3 18h18"/></svg>'
    for (const k of ['limit', 'left'])
      showQuantity(row.querySelector('.' + k), g, k)
    if (editor !== i) continue
    const panel = $('stockPanel')
    const title = panel.querySelector('.stockTitle b')
    title.setAttribute('role', 'heading')
    title.setAttribute('aria-level', '3')
    if (stockKey) {
      const field = $('quantity')
      if (!field) continue
      field.max =
        stockKey === 'limit'
          ? 99999999
          : Math.min(199999998, g.limit - g.won + 99999999)
      const name =
        g.name + 'の' + (stockKey === 'limit' ? '初期在庫' : '残り在庫')
      field.setAttribute('aria-label', name + '（個）')
      panel
        .querySelectorAll('.stepper button')
        .forEach((b, j) =>
          b.setAttribute('aria-label', name + (j ? 'を増やす' : 'を減らす')),
        )
      const note = document.createElement('small')
      note.textContent = '0〜' + field.max + '個（整数）'
      field.parentElement.after(note)
    } else {
      panel.querySelectorAll('.stockTitle button').forEach((b, j) => {
        b.setAttribute('aria-label', g.name + (j ? 'を下へ移動' : 'を上へ移動'))
        b.disabled = position === (j ? order.length - 1 : 0)
      })
      const note = document.createElement('small')
      note.textContent =
        (position === 0
          ? '先頭です。'
          : position === order.length - 1
            ? '末尾です。'
            : '') + '表示順のみ移動後すぐに保存します。'
      title.parentElement.after(note)
    }
  }
}
