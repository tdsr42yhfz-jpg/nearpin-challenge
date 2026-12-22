const assert = require('node:assert/strict')
const fs = require('node:fs')
const {
  defaults,
  simulate,
  aim,
  plan,
  settle,
  rank,
  draw,
  available,
  stockBalance,
  mergeSpecialPrize,
} = Function(
  fs.readFileSync(__dirname + '/engine.js', 'utf8') +
    ';return {defaults,simulate,aim,plan,settle,rank,draw,available,stockBalance,mergeSpecialPrize}',
)()
const skill = { ...defaults, mode: 0 }
for (const width of [375, 390, 768, 1024]) {
  const flick = (dx, v, c = skill) =>
    simulate(c, aim(c, (dx * width) / width, (0.23 * width) / width, v)).end
  assert(flick(-0.05, 200).x < 0 && flick(0.05, 200).x > 0)
  assert(flick(0, 300).y < flick(0, 200).y && flick(0, 200).y < flick(0, 150).y)
  assert(flick(0.06, 300, defaults).d < flick(0.06, 300).d)
  assert.deepEqual(flick(0, 200), flick(0, 200, { ...skill, grades: [] }))
}
let g = structuredClone(defaults.grades)
assert.deepEqual(
  [0, 0.001, 0.3, 1, 1.001, 3, 5, 5.001].map((n) => rank(g, n)),
  [0, 1, 1, 1, 2, 2, 3, 4],
)
assert.deepEqual(
  g.map((p) => p.weight),
  [5, 10, 15, 30, 40],
)
assert.deepEqual(
  g.map((p) => p.balls),
  [50, 30, 20, 10, 5],
)
assert.equal(
  draw(g, () => 0.04999),
  0,
)
assert.equal(
  draw(g, () => 0.05),
  1,
)
const old = structuredClone(defaults)
Object.assign(old.grades[0], { max: 0.3, weight: 4, limited: true, won: 3 })
old.grades.unshift({
  ...old.grades[0],
  name: '特賞',
  balls: 100,
  max: 0,
  weight: 1,
  won: 7,
})
old.stockOrder = [2, 0, 1, 5, 3, 4]
assert(mergeSpecialPrize(old))
assert(!mergeSpecialPrize(old))
assert.deepEqual(old.stockOrder, [1, 0, 4, 2, 3])
assert.deepEqual(old.grades, [
  { ...g[0], limited: true, won: 3 },
  ...g.slice(1),
])
assert.equal(settle(old, [{ d: 0 }]).balls, 50)
assert.equal(settle(old, [{ d: 0.001 }]).balls, 30)
assert.equal(simulate({ ...skill, yards: 30 }, { angle: 0, power: 1 }).end.d, 0)
assert(simulate({ ...skill, yards: 30 }, { angle: 0.01, power: 1 }).end.d > 0)
for (const n of [1, 3, 5]) {
  const counts = g.map(() => 0)
  for (let i = 0; i < 50000; i++) {
    const c = { ...defaults, mode: 2, count: n },
      targets = plan(c)
    const shots = targets.map((p) => ({ ...p, d: Math.hypot(p.x, p.y) }))
    const r = settle(c, shots)
    counts[rank(g, r.best.d)]++
    if (i < 100)
      targets.forEach((t, j) =>
        assert.deepEqual(simulate(c, { angle: 0, power: 1 }, t).end, shots[j]),
      )
  }
  console.log(
    n,
    counts.map((v) => v / 500),
  )
  counts.forEach((v, i) => assert(Math.abs(v / 500 - g[i].weight) < 1))
}
assert.equal(
  defaults.grades.reduce((a, g) => a + g.won, 0),
  150000,
)
g[0].limited = true
g[0].limit = 0
assert.equal(
  draw(g, () => 0),
  1,
)
assert.equal(
  draw(g, () => 10.01 / 95),
  2,
)
const r = settle({ grades: g, mode: 1 }, [{ d: 3 }, { d: 0 }])
assert.equal(r.grade, '1等')
assert.equal(r.issued, '2等')
assert.equal(g[1].won, 1)
g.forEach((v) => {
  v.limited = true
  v.limit = 0
})
assert.equal(draw(g), -1)
assert.equal(settle({ grades: g, mode: 1 }, [{ d: 7 }]).balls, 0)

// A saved grade from before the inventory editor has no removed field.
const prior = {
  ...defaults.grades[0],
  limited: true,
  limit: 10,
  extra: 2,
  won: 9,
}
assert.equal(stockBalance(prior), 3)
assert(available(prior))
const reduced = { ...prior, removed: 3 }
assert.equal(stockBalance(reduced), 0)
assert(!available(reduced))
assert(available({ ...reduced, limited: false }))
assert.equal(
  draw([reduced, prior], () => 0),
  1,
)
const lower = { ...prior, name: '代替', max: null }
const result = settle({ grades: [reduced, lower], mode: 0 }, [{ d: 0 }])
assert.equal(result.issued, '代替')
assert.equal(reduced.won, 9)
assert.equal(lower.won, 10)

// Check the editor against the real draw and its sold-out exclusions.
const {
  oddsFor,
  initialOdds,
  validOdds,
  changeChance,
  redistribute,
  resizeOdds,
  applyOdds,
} = Function(
  'defaults',
  fs.readFileSync(__dirname + '/odds.js', 'utf8') +
    ';return {oddsFor, initialOdds, validOdds, changeChance, redistribute, resizeOdds, applyOdds}',
)(defaults)
const cfg = structuredClone(defaults)
cfg.drawOdds = oddsFor(cfg)
assert.equal(cfg.drawOdds.selected, 0)
for (const [level, weights] of [
  [0, [5, 10, 15, 30, 40]],
  [1, [2, 5, 10, 28, 55]],
  [2, [0.5, 1.5, 5, 18, 75]],
]) {
  cfg.drawOdds.selected = level
  applyOdds(cfg)
  assert.deepEqual(
    cfg.grades.map((g) => g.weight),
    weights,
  )
  const counts = weights.map(() => 0)
  for (let n = 0; n < 10000; n++)
    counts[draw(cfg.grades, () => (n + 0.5) / 10000)]++
  assert.deepEqual(
    counts,
    weights.map((v) => v * 100),
  )
}
const limited = structuredClone(cfg.grades)
Object.assign(limited[0], { limited: true, limit: 0 })
const counts = limited.map(() => 0)
for (let n = 0; n < 9950; n++) counts[draw(limited, () => (n + 0.5) / 9950)]++
assert.deepEqual(counts, [0, 150, 500, 1800, 7500])
const custom = cfg.drawOdds.profiles[3]
custom.locks[0] = true
changeChance(custom, 1, 10500)
assert.deepEqual(custom.values, [500, 9500, 0, 0, 0])
changeChance(custom, 1, -1)
assert.deepEqual(custom.values, [500, 0, 3167, 3167, 3166])
redistribute(
  custom,
  custom.values.map(() => 1),
)
assert.deepEqual(custom.values, [500, 2375, 2375, 2375, 2375])
changeChance(custom, 0, 3000)
assert.equal(custom.values[0], 500)
custom.locks.fill(true)
const before = structuredClone(cfg)
assert.equal(resizeOdds(cfg, 2, false), 'カスタム')
assert.deepEqual(cfg, before)
custom.locks.fill(false)
assert.equal(resizeOdds(cfg, 4, true), '')
cfg.grades.splice(4, 0, { ...cfg.grades[3] })
assert(validOdds(cfg.drawOdds, 6))
assert.equal(resizeOdds(cfg, 4, false), '')
cfg.grades.splice(4, 1)
assert(validOdds(cfg.drawOdds, 5))
for (let count = 2; count <= 30; count++) {
  for (let level = 0; level < 4; level++) {
    const values = initialOdds(level, count)
    const p = { values, locks: values.map((_, i) => i % 4 === 1) }
    const start = values.slice()
    for (let i = 0; i < 100; i++) {
      changeChance(p, i % count, (i * 703.11) % 10100)
      assert.equal(
        values.reduce((a, b) => a + b, 0),
        10000,
      )
      assert(
        values.every(
          (v, j) =>
            Number.isInteger(v) && v >= 0 && (!p.locks[j] || v === start[j]),
        ),
      )
    }
  }
}
console.log('PASS draw profiles, stock, locks and exact totals')
