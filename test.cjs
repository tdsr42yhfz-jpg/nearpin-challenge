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
