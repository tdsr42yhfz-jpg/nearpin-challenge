'use strict'

// Profiles are in judging order, never the independently sorted display order.
// One unit is 0.01 percentage point. Only grades[].weight reaches the draw.
const oddsNames = ['普通', '難しい', '激ムズ', 'カスタム']
const oddsScale = 10000
const oddsSum = (a) => a.reduce((sum, n) => sum + n, 0)

// Redistribute whole units by largest remainder. Equal remainders are
// resolved by judging order. If all weights are zero, use equal shares.
function shares(weights, units) {
  const sum = oddsSum(weights)
  const divisor = sum || weights.length
  const products = weights.map((w) => (sum ? w : 1) * units)
  const result = products.map((p) => Math.floor(p / divisor))
  const order = weights
    .map((_, i) => i)
    .sort((a, b) => (products[b] % divisor) - (products[a] % divisor) || a - b)
  const missing = units - oddsSum(result)
  for (let k = 0; k < missing; k++) result[order[k]]++
  return result
}

function initialOdds(level, count) {
  const standard = [
    defaults.grades.map((g) => Math.round(g.weight * 100)),
    [200, 500, 1000, 2800, 5500],
    [50, 150, 500, 1800, 7500],
  ][level === 3 ? 0 : level]
  // Keep the cup-in chance intact. Interpolate the cumulative probability
  // of the remaining four intervals onto however many grades are in use.
  const values = [standard[0]]
  let last = 0
  for (let i = 1; i < count; i++) {
    const x = (4 * i) / (count - 1)
    const whole = Math.floor(x)
    const end =
      oddsSum(standard.slice(1, whole + 1)) +
      Math.round((x - whole) * (standard[whole + 1] || 0))
    values.push(end - last)
    last = end
  }
  return values
}

function validOdds(data, n) {
  return (
    Number.isInteger(data?.selected) &&
    data.selected >= 0 &&
    data.selected < 4 &&
    Array.isArray(data.profiles) &&
    data.profiles.length === 4 &&
    data.profiles.every(
      (p) =>
        Array.isArray(p?.values) &&
        p.values.length === n &&
        p.values.every(
          (v) => Number.isInteger(v) && v >= 0 && v <= oddsScale,
        ) &&
        oddsSum(p.values) === oddsScale &&
        Array.isArray(p.locks) &&
        p.locks.length === n &&
        p.locks.every((v) => typeof v === 'boolean'),
    )
  )
}

function oddsFor(c) {
  const n = c.grades.length
  if (validOdds(c.drawOdds, n)) return c.drawOdds
  const profiles = oddsNames.map((_, level) => ({
    values: initialOdds(level, n),
    locks: Array(n).fill(false),
  }))
  const old = c.grades.map((g) => Math.round(g.weight * 100))
  const selected = old.some((v, i) => v !== profiles[0].values[i]) ? 3 : 0
  if (selected && oddsSum(old)) profiles[3].values = shares(old, oddsScale)
  return { selected, profiles }
}

function applyOdds(c) {
  const { selected, profiles } = c.drawOdds
  c.grades.forEach((g, i) => (g.weight = profiles[selected].values[i] / 100))
}

function redistribute(p, weights, fixed = -1) {
  const free = []
  let units = oddsScale
  p.values.forEach((v, i) => {
    if (p.locks[i] || i === fixed) units -= v
    else free.push(i)
  })
  if (!free.length) return units === 0
  const values = shares(
    free.map((i) => weights[i]),
    units,
  )
  free.forEach((i, j) => (p.values[i] = values[j]))
  return true
}

function changeChance(p, index, units, base = p.values) {
  if (p.locks[index] || !Number.isFinite(units)) return
  const free = oddsSum(p.values.filter((_, i) => !p.locks[i]))
  if (p.locks.filter((v) => !v).length < 2) return
  p.values[index] = Math.max(
    0,
    Math.min(free, Math.round(units + Math.abs(units) * Number.EPSILON)),
  )
  redistribute(p, base, index)
}

// Stage all four changes before mutating the draft. A deletion cannot
// transfer a positive share into a profile whose other rows are all locked.
function resizeOdds(c, index, adding) {
  const next = structuredClone(oddsFor(c))
  for (const [level, p] of next.profiles.entries()) {
    const original = initialOdds(level, p.values.length)
    const unchanged =
      level !== 3 && p.values.every((v, i) => v === original[i] && !p.locks[i])
    if (adding) {
      p.values.splice(index, 0, 0)
      p.locks.splice(index, 0, false)
    } else {
      p.values.splice(index, 1)
      p.locks.splice(index, 1)
    }
    if (unchanged) p.values = initialOdds(level, p.values.length)
    else if (!redistribute(p, p.values)) return oddsNames[level]
  }
  c.drawOdds = next
  return ''
}

let oddsOrigin,
  oddsReturnScroll = 0
function openOdds(index) {
  oddsOrigin =
    index == null
      ? tab === 2
        ? '.editOdds'
        : '#openOdds'
      : '#stockPanel .editOdds'
  oddsReturnScroll = $('body').scrollTop
  draft.drawOdds = oddsFor(draft)
  applyOdds(draft)
  renderOdds()
  admin.scrollTop = 0
  if (index != null) {
    const row = $('chance' + index)
    row.scrollIntoView({ block: 'nearest' })
    focusControl(focusables(row)[0])
  }
}
function closeOdds() {
  render(true)
  $('body').scrollTop = oddsReturnScroll
  admin.querySelector(oddsOrigin)?.focus()
}
function selectedOdds() {
  return draft.drawOdds.profiles[draft.drawOdds.selected]
}

function oddsRow(i) {
  const g = draft.grades[i]
  const title = esc(g.name)
  return `<div class="chance" id="chance${i}" data-grade="${i}">
    <div class="chanceName"><b style="border-color:${colors[g.color]}">${title}</b><small>${esc(g.item)}${g.balls && !/[0-9０-９]\s*球/.test(g.item) ? ' ' + g.balls + '球' : ''}</small></div>
    <input class="chanceRange" type="range" min="0" max="100" step="0.01" aria-label="${title}の確率スライダー">
    <div class="chanceStep">
      <button aria-label="${title}を1ポイント下げる" onclick="stepChance(${i},-100)">−</button>
      <div><input type="number" min="0" max="100" step="0.01" inputmode="decimal" aria-label="${title}の抽選確率（%）"><span>%</span></div>
      <button aria-label="${title}を1ポイント上げる" onclick="stepChance(${i},100)">＋</button>
    </div>
    <button class="chanceLock" aria-label="${title}の確率を固定" onclick="toggleChance(${i})">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
        <rect x="5" y="10" width="14" height="11" rx="2"/><path d="M12 14v3"/>
        <path class="shackle" d="M8 10V7a4 4 0 0 1 8 0v3"/>
      </svg><span></span>
    </button>
  </div>`
}

function renderOdds() {
  admin.innerHTML = `<div id="panel" class="oddsPanel">
    <div class="heading"><h2>抽選確率の設定</h2><button onclick="closeOdds()">${tab === 2 ? '基本設定に戻る' : '在庫に戻る'}</button></div>
    <div id="body" tabindex="0" aria-label="確率の調整">
      <div class="oddsChoices" role="group" aria-label="抽選の難易度">
        ${oddsNames.map((name, i) => btn(name, 'chooseOdds(' + i + ')')).join('')}
      </div>
      <p id="oddsHint"></p><small>0〜100%（0.01%刻み）。固定以外で合計100%に調整します。</small>
      <div class="oddsActions">
        <span>固定以外を調整</span>
        ${btn('均等配分', 'spreadOdds(true)')}
        ${btn('初期値に戻す', 'spreadOdds(false)')}
      </div>
      ${inventoryOrder(draft).map(oddsRow).join('')}
    </div>
    <footer><div><span role="alert" id="error"></span><b id="sum" role="status"></b></div>
    <button class="primary" id="save" onclick="save()">設定を保存</button></footer>
  </div>`
  for (const el of admin.querySelectorAll('.chance input')) {
    const i = +el.closest('.chance').dataset.grade
    // Use one baseline for a whole drag or edit, including a trip to 100%.
    // Repeatedly rounding the previous event would erode the other ratios.
    let base
    el.onfocus = el.onpointerdown = () => {
      base = selectedOdds().values.slice()
    }
    el.oninput = () => {
      if (el.type === 'number') {
        const error = !el.value || !el.validity.valid
        inlineValidation(
          el,
          error ? '0〜' + el.max + '%の範囲で0.01%刻みで入力してください' : '',
        )
        if (error) {
          if (Number.isFinite(el.valueAsNumber)) {
            changeChance(
              selectedOdds(),
              i,
              clamp(el.valueAsNumber, 0, 100) * 100,
              base,
            )
            refreshOdds(el)
          }
          validate()
          return
        }
      }
      if (!Number.isFinite(el.valueAsNumber)) return
      changeChance(
        selectedOdds(),
        i,
        clamp(el.valueAsNumber, 0, 100) * 100,
        base,
      )
      refreshOdds(el)
    }
    el.onchange = el.onblur = () => {
      base = undefined
      if (!el.hasAttribute('aria-invalid')) refreshOdds()
    }
  }
  refreshOdds()
  focusControl(admin.querySelector('.oddsChoices [aria-pressed=true]'))
}
function chooseOdds(i) {
  draft.drawOdds.selected = i
  refreshOdds()
}
function stepChance(i, delta) {
  const p = selectedOdds()
  changeChance(p, i, p.values[i] + delta)
  refreshOdds()
}
function toggleChance(i) {
  const p = selectedOdds()
  p.locks[i] = !p.locks[i]
  refreshOdds()
}
function spreadOdds(equal) {
  const p = selectedOdds()
  redistribute(
    p,
    equal
      ? p.values.map(() => 1)
      : initialOdds(draft.drawOdds.selected, p.values.length),
  )
  refreshOdds()
}
function refreshOdds(editing) {
  applyOdds(draft)
  const p = selectedOdds(),
    level = draft.drawOdds.selected
  const free = p.values.filter((_, i) => !p.locks[i])
  const limit = oddsSum(free)
  const disabled = free.length < 2 || limit === 0
  admin.querySelectorAll('.oddsChoices button').forEach((button, i) => {
    button.setAttribute('aria-pressed', String(i === level))
  })
  const initial = initialOdds(level, p.values.length)
  $('oddsHint').textContent = disabled
    ? '調整するには固定を解除してください'
    : (level !== 3 && p.values.some((v, i) => v !== initial[i])
        ? '調整済みの配分'
        : [
            '標準の配分',
            '上位が当たりにくい配分',
            '上位が非常に当たりにくい配分',
            '自由に配分',
          ][level]) + '　・　抽選にのみ適用'
  for (const button of admin.querySelectorAll('.oddsActions button'))
    button.disabled = disabled
  for (const row of admin.querySelectorAll('.chance')) {
    const i = +row.dataset.grade
    const locked = p.locks[i],
      value = p.values[i]
    const [minus, plus, lock] = row.querySelectorAll('button')
    const [range, input] = row.querySelectorAll('input')
    lock.setAttribute('aria-pressed', String(locked))
    lock.querySelector('span').textContent = locked ? '固定中' : '固定'
    minus.disabled = disabled || locked || value === 0
    plus.disabled = disabled || locked || value >= limit
    range.disabled = input.disabled = disabled || locked
    for (const element of [range, input, minus, plus]) {
      if (!element.disabled) element.removeAttribute('title')
      else
        element.title = locked
          ? '固定中です'
          : disabled
            ? '他の等級の固定を解除してください'
            : element === minus
              ? '下限です'
              : '上限です'
    }
    range.value = value / 100
    range.setAttribute('aria-valuetext', value / 100 + '%')
    input.max = (locked ? value : limit) / 100
    if (!editing || editing === range) inlineValidation(input, '')
    if (
      !input.hasAttribute('aria-invalid') &&
      (editing !== input || input.valueAsNumber !== value / 100)
    )
      input.value = value / 100
  }
  validate()
}
