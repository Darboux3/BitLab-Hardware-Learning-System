import test from 'node:test'
import assert from 'node:assert/strict'
import {
  blankExperiments,
  budget,
  GiB,
  counter,
  paths,
  edgeLimit,
  experimentsOK,
  halfClock,
  matrix,
  modelKeys,
  orders,
  register,
  warp,
} from '../src/advanced/engine.ts'
import {
  newStudy,
  studyOK,
  bank,
  mixedQuiz,
  recordMiss,
  recordReview,
  reviewList,
  reviewOrder,
  taskStart,
} from '../src/advanced/study.ts'
import { topics } from '../src/advanced/course.ts'
import { tutorial, explain } from '../src/advanced/explain.ts'
import { defaults } from '../src/model.ts'
import { presets } from '../src/circuit.ts'
import { parseBackup } from '../src/backup.ts'

const initial = () => defaults.map((v) => ({ v, visited: false, tasks: 0, quiz: 0, miss: [0, 0, 0], tab: 0 }))

test('4-bit register only samples enabled rising edges and preserves replayable history', () => {
  for (let d = 0; d < 16; d++) {
    let v = halfClock({ data: d, write: true, log: [] })
    assert.equal(register(v).q, d)
    v = halfClock({ ...v, data: d ^ 15 })
    assert.equal(register(v).q, d)
    v = halfClock({ ...v, write: false })
    assert.equal(register(v).q, d)
    v = halfClock(halfClock({ ...v, write: true }))
    assert.equal(register(v).q, d ^ 15)
    assert.equal(register({ ...v, log: v.log.slice(0, -1) }).q, d)
    for (let j = 0; j < 20; j++) v = halfClock(v)
    assert.equal(v.log.length, edgeLimit)
  }
})
test('every matrix traversal preserves work and all LRU prefixes account for every transfer', () => {
  for (const [i, capacity] of [2, 4, 8].entries()) {
    for (const [order, path] of orders.entries()) {
      assert.deepEqual(
        [...path].sort((a, b) => a - b),
        Array.from({ length: 64 }, (_, i) => i),
      )
      for (let step = 0; step <= 64; step++) {
        const r = matrix({ capacity, order, step })
        assert.equal(r.hits + r.misses, step)
        assert.equal(r.bytes, 16 * r.misses)
        const latest = [
          ...new Set(
            path
              .slice(0, step)
              .reverse()
              .map((x) => x >> 2),
          ),
        ]
        assert.deepEqual(r.slots, latest.slice(0, capacity))
        if (step === 64) {
          assert.equal(r.sum, 2080)
          assert.equal(
            r.hits,
            [
              [48, 0, 0],
              [48, 0, 48],
              [48, 48, 48],
            ][i][order],
          )
        }
      }
    }
  }
})
test('every complete schedule is reachable, mutex excludes the other thread, atomic adds are indivisible', () => {
  assert.deepEqual(
    paths.map((group) => new Set(group.map((p) => p.order)).size),
    [20, 2, 2],
  )
  assert.deepEqual(
    paths.map((group) => group.filter((p) => p.result === 1).length),
    [18, 0, 0],
  )
  for (const [mode, group] of paths.entries())
    for (const { order, result } of group) {
      assert.equal(counter({ mode, order }).shared, result)
      for (let i = 0; i <= order.length; i++) {
        const r = counter({ mode, order: order.slice(0, i) })
        assert.equal(r.complete, i === order.length)
        if (i < order.length) assert.ok(r.available.includes(order[i]))
      }
    }
  assert.throws(() => counter({ mode: 1, order: 'AB' }))
  assert.throws(() => counter({ mode: 2, order: 'AA' }))
  assert.equal(counter({ mode: 0, order: 'ABABAB' }).last.lost, true)
})
test('32 B sector coverage, lane mapping and utilization for every selectable warp', () => {
  for (const active of [8, 16, 32])
    for (const stride of [1, 2, 4, 8])
      for (let offset = 0; offset < 8; offset++)
        for (let lane = 0; lane < active; lane++) {
          const r = warp({ active, stride, offset, lane })
          assert.equal(r.focus.address, 4 * (offset + stride * lane))
          assert.equal(r.fetched, 32 * (1 + Math.floor((offset + stride * (active - 1)) / 8)))
          assert.ok(r.peers.includes(r.focus))
          assert.equal(r.sectors.flatMap((s) => s.lanes).length, active)
          assert.ok(r.efficiency <= 100 && r.efficiency >= 12.5)
        }
})
test('7B weights use decimal parameters, KV uses KV heads, token and batch limits are inclusive', () => {
  const v = blankExperiments().budget
  const r = budget(v)
  assert.equal(r.weight, 14e9)
  assert.equal(r.kv, GiB / 2)
  assert.equal(r.perToken, 131072)
  assert.equal(r.maxTokens, 7876)
  assert.equal(budget({ ...v, tokens: r.maxTokens }).fits, true)
  assert.equal(budget({ ...v, tokens: r.maxTokens + 1 }).fits, false)
  const eight = { ...v, tokens: 8192, weightBits: 8 }
  assert.equal(budget(eight).kv, GiB)
  assert.equal(budget({ ...eight, kvBits: 8 }).kv, GiB / 2)
  assert.equal(budget(eight).maxBatch, 7)
  assert.equal(budget({ ...eight, batch: 8 }).fits, false)
  assert.equal(budget({ ...v, card: 1 }).maxTokens, 0)
})
test('all 15 starting states require work and all tutorial frames are valid, explainable snapshots', () => {
  assert.equal(topics.length, 5)
  for (const [i, t] of topics.entries()) {
    assert.equal(t.tasks.length, 3)
    for (const [k, task] of t.tasks.entries()) {
      const start = taskStart(blankExperiments(), i, k)
      assert.ok(experimentsOK(start))
      assert.ok(task.check(start), task.title)
    }
    assert.ok(tutorial(i).length >= 4)
    for (const { caption, patch } of tutorial(i)) {
      assert.deepEqual(Object.keys(patch), [modelKeys[i]])
      const l = { ...blankExperiments(), ...patch }
      assert.ok(experimentsOK(l))
      const info = explain(i, l)
      assert.ok(caption && info.detail && info.code.length)
      assert.doesNotMatch(info.detail, /NaN|undefined/)
    }
  }
})
test('new snapshots round-trip, previous snapshots load, invalid lab and review data are rejected', () => {
  const prev = { schema: 'bitlab-1', chapter: 7, progress: initial(), board: presets[0] }
  const read = (x) => parseBackup(JSON.stringify(x))
  assert.deepEqual(read(prev), prev)
  const current = { ...prev, study: newStudy() }
  assert.deepEqual(read(current), current)
  for (const change of [
    (x) => x.labs.reg.log.push(32),
    (x) => (x.labs.reg.write = 1),
    (x) => (x.labs.matrix.order = 4),
    (x) => (x.labs.matrix.capacity = 0),
    (x) => (x.labs.counter = { mode: 1, order: 'BA' }),
    (x) => (x.labs.warp.lane = 32),
    (x) => (x.labs.budget.heads = 1.5),
    (x) => (x.labs.budget.tokens = -1),
    (x) => (x.labs.budget.reserve = 0.0005),
    (x) => (x.labs.budget.weightBits = 3),
    (x) => (x.labs.warp = null),
    (x) => (x.scores[2].tasks = 4),
    (x) => (x.scores[0].miss = [1]),
    (x) => (x.scores[1].miss[0] = -1),
    (x) => (x.current = 5),
    (x) => (x.cleared.bad = 1),
  ]) {
    const s = newStudy()
    change(s)
    assert.equal(studyOK(s), false)
    assert.throws(() => read({ ...prev, study: s }))
  }
})
test('mixed reviews sample both tracks and require independent answers without changing completion', () => {
  assert.equal(bank.length, 34)
  for (let j = 0; j < 25; j++) {
    const deck = mixedQuiz()
    assert.equal(new Set(deck).size, 5)
    assert.equal(deck.filter((q) => q.track).length, 2)
  }
  let main = initial(),
    s = newStudy()
  for (const q of bank) {
    const order = reviewOrder(q)
    assert.notEqual(order[q.content[2]], q.content[2])
    assert.deepEqual([...order].sort(), [0, 1, 2])
    if (!q.track) main = recordMiss(main, q)
    s = recordReview(s, main, q, false)
    assert.ok(reviewList(main, s).find((row) => row.key === q.key).needs)
    s = recordReview(s, main, q, true)
    assert.ok(!reviewList(main, s).find((row) => row.key === q.key).needs)
    assert.ok(studyOK(s))
  }
  s = recordReview(s, main, bank.at(-1), false)
  assert.equal(reviewList(main, s)[0].count, 2)
  assert.equal(reviewList(main, s).filter((q) => q.needs).length, 1)
  assert.ok([...s.scores, ...main].every((row) => !row.quiz && !row.tasks))
})

import { pinLab, reference, compareLabs, comparisonText } from '../src/advanced/comparison.ts'

test('one independent pinned experiment per topic, reversible swaps and validated optional backup pins', () => {
  let study = newStudy()
  for (let i = 0; i < 5; i++) study = pinLab(study, i, 'save')
  assert.ok(studyOK(study))
  assert.deepEqual(study.pins, study.labs)
  const saved = { ...study, labs: { ...study.labs, warp: { ...study.labs.warp, stride: 8 } } }
  assert.equal(reference(saved, 3).warp.stride, 1)
  assert.equal(pinLab(saved, 3, 'swap').labs.warp.stride, 1)
  assert.deepEqual(pinLab(pinLab(saved, 3, 'swap'), 3, 'swap'), saved)
  assert.equal(reference(pinLab(saved, 3, 'clear'), 3), null)
  assert.deepEqual(reference(saved, 2).counter, study.labs.counter)
  assert.ok(studyOK(JSON.parse(JSON.stringify(saved))))
  assert.equal(studyOK({ ...saved, pins: null }), false)
  assert.equal(studyOK({ ...saved, pins: { counter: { mode: 1, order: 'AB' } } }), false)
  assert.equal(studyOK({ ...saved, pins: { something: 42 } }), false)
})
test('comparisons make workload mismatches visible and real speed is never inferred from bytes', () => {
  const a = blankExperiments()
  const b = blankExperiments()
  a.matrix.step = 64
  b.matrix.order = 0
  assert.match(compareLabs(1, a, b).note, /两边都读完/)
  b.matrix.step = 64
  assert.match(compareLabs(1, a, b).note, /少读 768 B（75%）/)
  assert.match(comparisonText(1, a, b), /不能直接换算为加速比/)
  b.warp.active = 8
  assert.match(compareLabs(3, a, b).note, /线程数不同/)
  b.counter.order = 'ABABAB'
  a.counter.order = 'AAABBB'
  assert.match(compareLabs(2, a, b).note, /结果不同/)
  b.reg = halfClock(b.reg)
  assert.match(compareLabs(0, a, b).note, /0 变到 5/)
  b.budget.tokens = 8192
  assert.match(compareLabs(4, a, b).note, /增加 0.5 GiB/)
  for (let i = 0; i < 5; i++) assert.doesNotMatch(comparisonText(i, a, b), /NaN|undefined|Infinity/)
})
