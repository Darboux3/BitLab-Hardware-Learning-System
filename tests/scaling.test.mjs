import test from 'node:test'
import assert from 'node:assert/strict'
import { assess, summarize } from '../src/evidence.ts'
import { orders, counts, capacityFor, scaleOK, simulated, dataFor, scaleCSV } from '../src/scaling.ts'
import { testSizes } from '../src/measure.ts'

test('four worker counts receive the same inputs and each order position twice', () => {
  for (const n of testSizes) {
    const buffers = Array.from({ length: 8 }, (_, i) => capacityFor(i, n))
    assert.equal(
      buffers.reduce((a, b) => a + b, 0),
      2.5 * n,
    )
    for (const count of counts) {
      const q = n / count
      assert.equal(q % 256, 0)
      for (let i = 0; i < count; i++) assert.ok(q <= buffers[i])
      assert.equal(q * count, n)
    }
  }
  assert.equal(orders.length, 8)
  for (const row of orders) assert.deepEqual([...row].sort(), [0, 1, 2, 3])
  for (let slot = 0; slot < 4; slot++) {
    for (let variant = 0; variant < 4; variant++)
      assert.equal(orders.filter((r) => r[slot] === variant).length, 2)
  }
})
test('one rule for outliers, clock precision, ranking ties, overlap and batched measurements', () => {
  const first = summarize('A', [9, 10, 10, 10, 11])
  for (const [values, re] of [
    [[5, 5.5, 6, 7, 25], /30%/],
    [[2, 3, 0, 3, 3], /精度/],
    [[10.1, 10.3, 10.4, 10.4, 10.5], /5%/],
    [[8, 8, 8, 9, 9], /重叠/],
    [[10, 10, 10, 10, 10], /并列/],
    [[0.8, 0.8, 0.8, 0.8, 0.8], /1 ms/],
  ]) {
    const trial = assess([first, summarize('B', values)])
    assert.match(trial.warnings.join(''), re)
    assert.match(trial.verdict, /暂不/)
  }
  assert.deepEqual(assess([first, summarize('B', [0.8, 0.8, 0.8, 0.8, 0.8])], 6).warnings, [])
})
test('speed and efficiency use a common serial median. No zero denominator is displayed', () => {
  const r = simulated(0)
  assert.equal(scaleOK(r), false)
  assert.equal(dataFor(r).best.count, 8)
  assert.equal(dataFor(simulated(1)).best.count, 4)
  r.samples = orders.map(() => [16, 8, 6, 9])
  r.repeats = 2
  r.at = 10
  assert.equal(scaleOK(r), true)
  const { rows } = dataFor(r)
  assert.deepEqual(
    rows.map((s) => s.actual),
    [8, 4, 3, 4.5],
  )
  assert.equal(rows[2].speed, 16 / 6)
  assert.equal(rows[2].gain, 0.25)
  assert.equal(rows[2].efficiency, 2 / 3)
  assert.equal(rows[3].gain, -0.5)
  assert.equal(scaleCSV(r).split('\r\n').length, 9)
  r.samples.forEach((row) => (row[2] = 0))
  assert.equal(dataFor(r).rows[2].speed, null)
  assert.ok(dataFor(r).warnings.length)
  for (const bad of [
    undefined,
    {},
    null,
    { ...r, samples: [[]] },
    { ...r, repeats: 0 },
    { ...r, workload: 1 },
    { ...r, logical: -1 },
    { ...r, samples: r.samples.map(() => [1e-310, 1, 1, 1]) },
  ])
    assert.equal(scaleOK(bad), false)
})
