import test from 'node:test'
import assert from 'node:assert/strict'
import {
  defaults,
  gateOut,
  seq,
  addBits,
  cpu,
  cache,
  patterns,
  threads,
  gpu,
  roof,
  estimate,
  frames,
} from '../src/model.ts'
import { course } from '../src/course.ts'
import { connect, presets, truthRows, addNode, evaluate } from '../src/circuit.ts'
import { median, csvLog } from '../src/measure.ts'

test('All four gate truth tables, including ignored B for NOT', () => {
  for (const [gate, target] of ['0001', '0111', '0110', '1100'].entries()) {
    assert.equal(
      seq(4)
        .map((i) => gateOut({ gate, a: i >> 1, b: i & 1 }))
        .join(''),
      target,
    )
  }
})
test('All 256 pairs in a ripple carry adder', () => {
  for (const a of seq(16))
    for (const b of seq(16)) {
      const trace = addBits({ a, b })
      assert.equal(trace.reduce((acc, t) => acc + (t.sum << t.i), 0) + (trace[3].cout << 4), a + b)
      for (let i = 1; i < 4; i++) assert.equal(trace[i - 1].cout, trace[i].cin)
    }
})
test('Writes occur after the correct CPU stage', () => {
  for (const tick of seq(10)) {
    const s = cpu({ base: 6, add: 5, tick })
    assert.equal(s.mem, tick === 9 ? 11 : 6)
    assert.equal(s.reg, tick >= 6 ? 11 : tick >= 3 ? 6 : 0)
    assert.equal(s.pc, Math.floor(tick / 3))
  }
})
test('Cache hit rate, conflicts and total time for all 4 streams', () => {
  patterns.forEach((_, pattern) => {
    const c = cache({ pattern, step: 16 })
    assert.equal(c.hits, [12, 0, 14, 0][pattern])
    assert.deepEqual(
      [c.counts.首次未命中, c.counts.容量未命中, c.counts.冲突未命中],
      [
        [4, 0, 0],
        [4, 12, 0],
        [2, 0, 0],
        [2, 0, 14],
      ][pattern],
    )
    for (let step = 1; step <= 16; step++) {
      const r = cache({ pattern, step })
      assert.equal(
        Object.values(r.counts).reduce((a, b) => a + b),
        step,
      )
      const e = r.last
      if (e.kind === '冲突未命中') assert.ok(e.associativeHit)
      if (!r.events.slice(0, -1).some((x) => x.block === e.block)) assert.equal(e.kind, '首次未命中')
    }
    assert.equal(c.cost, [56, 176, 36, 176][pattern])
    assert.equal(c.pct, [75, 0, 87.5, 0][pattern])
  })
})
test('Amdahl scaling hits an eight-core limit and allows regressions', () => {
  for (const workers of [1, 2, 4, 8, 16])
    for (let parallel = 0; parallel <= 100; parallel += 5) {
      const t = threads({ workers, parallel, tax: 0 })
      assert.equal(t.time, 100 - parallel + parallel / Math.min(workers, 8))
      assert(t.speed <= Math.min(8, workers))
    }
  assert(threads({ workers: 16, parallel: 50, tax: 4 }).time > 100)
})
test('Launch and copy overhead, divergence, Roofline units, device estimator', () => {
  const r = gpu(defaults[5])
  assert(Math.abs(r.total - 2.2) < 1e-10)
  assert.equal(gpu({ ...defaults[5], diverge: 1 }).kernel, 2 * r.kernel)
  assert(Math.abs(gpu({ batch: 128, resident: 1, diverge: 0 }).total - 1.88) < 1e-10)
  assert.deepEqual(roof(defaults[6]), {
    balance: 20,
    compute: 2,
    load: 2.5,
    time: 2.5,
    ceiling: 6.4,
    bottleneck: '带宽受限',
  })
  for (const profile of [0, 1, 2])
    assert.equal(estimate({ ...defaults[7], profile, size: 128, workers: 2 }).best, [1, 2, 0][profile])
})
test('Every practice goal is reachable, every quiz has three distinct choices and a valid answer', () => {
  const solutions = [
    [{ b: 0 }, { gate: 1, a: 0 }, { gate: 2 }],
    [
      { a: 1, b: 1 },
      { a: 7, b: 1 },
      { a: 15, b: 1 },
    ],
    [
      { base: 6, tick: 3 },
      { base: 6, add: 5, tick: 6 },
      { base: 6, add: 5, tick: 9 },
    ],
    [{ step: 2 }, { pattern: 1, step: 16 }, { pattern: 2, step: 16 }],
    [{ workers: 4 }, { workers: 8, parallel: 50 }, { workers: 16, parallel: 50, tax: 4 }],
    [{ batch: 1 }, {}, { batch: 128, resident: 1 }],
    [{ ai: 1 }, { ai: 20 }, { ai: 64, peak: 16 }],
    [
      { size: 128, workers: 2 },
      { profile: 1, size: 128, device: 2 },
      { profile: 2, device: 0 },
    ],
  ]
  assert.equal(course.length, 8)
  course.forEach(({ tasks, quiz, terms }, id) => {
    assert.equal(tasks.length, 3)
    assert.equal(quiz.length, 3)
    assert(terms.length >= 3)
    tasks.forEach(([name, , , criterion], i) =>
      assert(criterion({ ...defaults[id], ...solutions[id][i] }), name),
    )
    quiz.forEach(([q, opts, n, hint]) => {
      assert.equal(new Set(opts).size, 3, q)
      assert(opts[n] && hint.length > 5, q)
    })
    const state = { ...defaults[id] }
    for (const { state: s, caption } of frames(id, state)) {
      Object.assign(state, s)
      assert(Object.values(state).every(Number.isFinite))
      assert(!caption.includes('undefined'))
    }
  })
})
test('Circuit assembly, connection replacement, open inputs, fan-out, no cycles', () => {
  let c = presets[3]
  for (const kind of ['INPUT', 'NOT', 'LED', 'NOT']) c = addNode(c, kind)
  const output = (id) => ({ id, pin: -1 }),
    input = (id) => ({ id, pin: 0 })
  assert.equal(evaluate(c).get(3), null)
  c = connect(c, input(2), output(1))
  c = connect(c, output(2), input(3))
  assert.equal(evaluate(c).get(3), 1)
  c = connect(c, output(2), input(4))
  c = connect(c, output(4), input(3))
  assert.equal(c.edges.length, 3)
  assert.equal(evaluate(c).get(3), 0)
  assert.throws(() => connect(c, input(2), output(4)), /环路/)
  assert.throws(() => connect(c, input(2), output(2)), /环路/)
  assert.throws(() => connect(c, input(3), input(2)))
  assert.throws(() => connect(c, output(2), output(4)))
})
test('Workshop half adder and majority circuit are correct for every binary input', () => {
  truthRows(presets[1]).rows.forEach(({ bits, out }) => assert.equal(out[0] + out[1] * 2, bits[0] + bits[1]))
  truthRows(presets[2]).rows.forEach(({ bits, out }) =>
    assert.equal(out[0], Number(bits.filter(Boolean).length >= 2)),
  )
})
test('Median is numerical. CSV includes raw GPU resident time and sample metadata', () => {
  assert.equal(median([1, 9, 13, 80, 7]), 9)
  const file = csvLog({
    mode: 2,
    workers: 1,
    n: 256,
    logical: 4,
    answer: 3,
    samples: [{ a: 10, b: 1.1, resident: 0.1 }],
    windowSize: 15,
    at: 1,
    adapter: 'demo',
  })
  assert.match(file, /0.1000,15,demo/)
})

import { cases, evaluatePlan } from '../src/estimation.ts'
test('Planner keeps serial costs and uses correct decimal MB and GB transfer units', () => {
  const plan = cases[0],
    r = evaluatePlan(plan)
  assert.equal(r.transfer, 10)
  assert.equal(r.rest, 20)
  assert.equal(r.multi, 48)
  assert.equal(r.graphics, 41)
  assert.equal(r.limit, 272)
  assert.deepEqual(
    cases.map((c) => evaluatePlan(c).winner),
    [2, 0, 1],
  )
  assert.throws(() => evaluatePlan({ ...plan, cores: 1.5 }))
  assert.throws(() => evaluatePlan({ ...plan, hot: 150 }))
  assert.throws(() => evaluatePlan({ ...plan, bw: 0 }))
  assert.throws(() => evaluatePlan({ ...plan, kernel: NaN }))
})

import { parseBackup, boardOK } from '../src/backup.ts'
test('Portable backup accepts the 8 chapters and rejects invalid states, duplicate pins and loops', () => {
  const progress = defaults.map((v) => ({ v, tasks: 0, quiz: 0, miss: [0, 0, 0], tab: 1, visited: true }))
  const snap = { schema: 'bitlab-1', progress, chapter: 0, board: presets[1] }
  for (const board of presets) assert(boardOK(board))
  assert.deepEqual(parseBackup(JSON.stringify(snap)), snap)
  assert.throws(() => parseBackup(JSON.stringify({ ...snap, chapter: 8 })))
  assert.throws(() => parseBackup(JSON.stringify({ ...snap, progress: [] })))
  assert.throws(() =>
    parseBackup(
      JSON.stringify({
        ...snap,
        progress: [...progress.slice(0, 7), { ...progress[7], v: { profile: 55 } }],
      }),
    ),
  )
  assert(!boardOK({ ...presets[0], edges: [...presets[0].edges, presets[0].edges[0]] }))
  assert(!boardOK({ ...presets[0], edges: [{ from: 3, to: 3, pin: 0 }] }))
})
