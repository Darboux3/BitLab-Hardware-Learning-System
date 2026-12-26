import test from 'node:test'
import assert from 'node:assert/strict'
import { pictureExample } from '../examples/measure-program.mjs'
import { cases, evaluatePlan, sameTime } from '../src/estimation.ts'
import { analyze, exampleCSV, parseTimings } from '../src/timings.ts'
import {
  parseTrace,
  unit,
  traceHeader,
  overlap,
  scenarios,
  teachingTrace,
  traceReport,
} from '../src/trace.ts'

test('0.1 + 0.2 matches 0.3 in both forecast and timing verification, actual differences survive', () => {
  const plan = { ...cases[0], total: 0.3, hot: 0.3, p: 0, cost: 0, kernel: 0.1, launch: 0.2, traffic: 0 }
  const r = evaluatePlan(plan)
  assert.deepEqual(r.winners, [0, 1, 2])
  assert.equal(r.limit, 0)
  assert.ok(sameTime(0.1 + 0.2, 0.3))
  assert.ok(!sameTime(0.3, 0.30000000001))
  assert.deepEqual(evaluatePlan({ ...plan, kernel: 0.100001 }).winners, [0, 1])
  const result = analyze(parseTimings('single_ms,multi_ms,gpu_ms\n' + '.3,.3,.3\n'.repeat(5)), plan)
  assert.equal(result.rows[2].comparison.diff, 0)
  assert.match(result.note, /CPU 单线程 与 CPU 多线程 与 GPU 含往返/)
})

test('synthetic stage records agree with their matching third round, elapsed spans never sum waiting twice', () => {
  const samples = parseTimings(exampleCSV)
  const estimated = evaluatePlan(cases[0])
  for (const [i, s] of scenarios.entries()) {
    const engine = 2 - i
    assert.equal(s.base, samples.series[engine].values[2])
    assert.equal(s.target, estimated.times[engine])
    const trials = s.options.map((_, k) => parseTrace(teachingTrace(i, k)))
    assert.deepEqual(
      trials.map((t) => t.elapsed / unit),
      i ? [52, 52, 50, 48] : [72, 67, 41],
    )
    const t = trials[0],
      wait = t.events.find((e) => e.kind === 'wait')
    assert.equal(overlap(t, wait).covered / unit, i ? 22 : 51)
    assert.equal(t.wait / unit, i ? 22 : 51)
    assert.equal(t.work / unit, i ? 102 : 31)
    assert.equal(t.copy / unit, i ? 0 : 41)
    assert.equal(t.parallel / unit, i ? 20 : 0)
    assert.equal(t.peak, i ? 4 : 1)
    for (const v of trials) assert.equal(v.busy, v.elapsed)
    assert.match(traceReport(t, i, 0, teachingTrace(i, 0)), /合成教学数据/)
  }
})

test('handoffs, gaps, nonzero time origins and exact nanosecond precision', () => {
  const rows = [
    'L,后,1.000002,1.000006,work',
    'L,前,1.000001,1.000002,work',
    'Q,等待,1,1.000007,wait',
    'R,尾,1.000006,1.000007,copy',
  ]
  const t = parseTrace(('\uFEFF' + [traceHeader, ...rows].join('\r\n')).replaceAll(',', '\t'))
  assert.equal(t.origin, unit)
  assert.equal(t.elapsed, 7)
  assert.equal(t.work, 5)
  assert.equal(t.busy, 6)
  assert.equal(t.peak, 1)
  assert.equal(t.parallel, 0)
  assert.equal(t.tracks[0].list[0].stage, '前')
  assert.equal(overlap(t, t.events[2]).covered, 6)
  assert.equal(overlap(t, t.events[3]).others.length, 0)
})

test('sweep matches independent millisecond occupancy counts on 300 multitrack timelines', () => {
  let x = 13579
  const next = (n) => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0
    return x % n
  }
  for (let trial = 0; trial < 300; trial++) {
    const occupancy = Array.from({ length: 64 }, () => [])
    const rows = []
    const tracks = 1 + next(8)
    for (let j = 0; j < tracks; j++) {
      let start = next(8)
      for (let k = 0; k < 6 && start < 64; k++) {
        const kind = ['work', 'wait', 'copy'][next(3)]
        const end = Math.min(start + 1 + next(13), 64)
        if (kind !== 'wait') for (let ms = start; ms < end; ms++) occupancy[ms].push(rows.length)
        rows.push(['L' + j, 'T' + k, start, end, kind].join(','))
        start = end + next(4)
      }
    }
    const t = parseTrace([traceHeader, ...rows].join('\n'))
    assert.equal(t.peak, Math.max(...occupancy.map((a) => a.length)))
    assert.equal(t.parallel / unit, occupancy.filter((a) => a.length >= 2).length)
    assert.equal(t.busy / unit, occupancy.filter((a) => a.length).length)
    assert.equal((t.work + t.copy) / unit, occupancy.flat().length)
    for (const e of t.events) {
      const hits = occupancy
        .slice(e.start / unit, e.end / unit)
        .filter((ids) => ids.some((id) => id !== e.id))
      assert.equal(overlap(t, e).covered / unit, hits.length)
    }
  }
})

test('invalid timelines explain malformed rows, mixed scopes and input bounds', () => {
  for (const [raw, pattern] of [
    ['single_ms,multi_ms\n10,20', /多轮/],
    ['x'.repeat(65537), /64 KiB/],
    ['A,x,0,1,work', /表头/],
    [traceHeader, /补充/],
    [traceHeader + '\nA,s,1,5,work\nA,s,4,5,wait', /第 3 行与第 2 行/],
    [traceHeader + '\nA,s,5,5,work', /晚于/],
    [traceHeader + '\nA,s,1,4,cpu', /kind/],
    [traceHeader + '\nA,s,1,4', /5 列/],
    [traceHeader + '\n,执行,1,4,work', /阶段名/],
    [traceHeader + '\nA,准备,0.0000001,4,work', /6 位/],
    [traceHeader + '\nA,准备,-1,4,wait', /相对毫秒/],
    [traceHeader + '\nA,s,0,Infinity,copy', /相对毫秒/],
    [traceHeader + Array.from({ length: 9 }, (_, i) => '\nT' + i + ',s,0,3,work').join(''), /8 条/],
    [traceHeader + '\nA,s,0,1,work'.repeat(129), /128/],
  ])
    assert.throws(() => parseTrace(raw), pattern)
})

test('actual worker capture checks outputs on a shared process clock without assuming a speedup', async () => {
  const raw = await pictureExample(true)
  const t = parseTrace(raw)
  assert.equal(t.tracks.length, 5)
  assert.equal(t.events.length, 6)
  assert.equal(t.events[0].start, 0)
  assert.equal(t.events[1].end, t.elapsed)
  assert.equal(t.events[1].kind, 'wait')
  assert.ok(t.busy > 0 && t.busy <= t.elapsed)
  const report = traceReport(t, 2, 0, raw)
  assert.ok(report.includes(raw.trim()))
  assert.match(report, /用户提供的单次记录/)
  assert.doesNotMatch(report, /合成教学数据/)
})
