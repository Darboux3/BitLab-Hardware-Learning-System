import test from 'node:test'
import assert from 'node:assert/strict'
import { parseTimings, analyze, display, exampleCSV, template, timingReport } from '../src/timings.ts'
import { cases, evaluatePlan, planOK } from '../src/estimation.ts'
import { median, recentRuns, runFilename } from '../src/measure.ts'
import { measureProgram } from '../examples/measure-program.mjs'

test('five rounds reverse the fastest estimate, with signed errors and a reproducible report', () => {
  const result = analyze(parseTimings(exampleCSV), cases[0])
  assert.deepEqual(
    result.rows.map((x) => x.comparison.predicted),
    [100, 48, 41],
  )
  assert.deepEqual(
    result.rows.map((x) => x.actual),
    [100, 52, 72],
  )
  assert.deepEqual(
    result.rows.map((x) => x.comparison.diff),
    [0, 4, 31],
  )
  assert.equal(result.rows[2].speed, 100 / 72)
  assert.equal(result.best.engine, 1)
  assert.equal(result.changed, true)
  assert.deepEqual(result.warnings, [])
  const report = timingReport(result, true, '教学示例')
  assert.match(report, /合成数字/)
  assert.match(report, /CPU 多线程的中位数最短/)
  assert.ok(report.includes(exampleCSV))
  assert.match(report, /\+75\.6%/)
})
test('UTF-8 BOM, tabs, reordered columns, blank optional columns and even-sized medians', () => {
  const raw = '\uFEFFmulti_ms\tsingle_ms\tgpu_ms\r\n"3"\t8\t\r\n5\t10\t\r\n7\t1.2e1\t\r\n5.5\t14\t\r\n'
  const data = parseTimings(raw)
  assert.deepEqual(data, {
    rounds: 4,
    series: [
      { engine: 0, values: [8, 10, 12, 14] },
      { engine: 1, values: [3, 5, 7, 5.5] },
    ],
  })
  const r = analyze(data, cases[0])
  assert.equal(r.rows[0].actual, 11)
  assert.equal(r.rows[1].actual, 5.25)
  assert.equal(r.changed, false)
  assert.deepEqual(r.missing, ['GPU 含往返'])
  assert.ok(r.warnings.length >= 2)
  assert.throws(() => median([]))
  assert.equal(median([2, 4]), 3)
  assert.equal(display(1e-9), '1.00e-9')
})
test('parse errors carry row/column context and reject noisy input formats before computing', () => {
  const ok = '1,2,3\n'.repeat(5)
  for (const [raw, pattern] of [
    ['', /先输入/],
    ['轮次,元素数,校验值', /内置实测/],
    ['multi_ms,gpu_ms\n' + ok, /表头/],
    ['single_ms,single_ms\n' + ok, /表头/],
    [template + '\n1,,\n2,,\n3,,', /只有单线程/],
    [template + '\n1,2,3\n', /至少填写 3 轮/],
    [template + '\n' + ok + '1,2', /第 7 行/],
    [template + '\n' + ok + '1,,3', /第 7 行的 multi_ms/],
    [template + '\n1,2,\n' + ok, /gpu_ms 在前/],
    [template + '\n' + ok + ',2,3', /缺少基准/],
    [template + '\n' + '1,2,3\n'.repeat(1001), /最多复核/],
    ['x'.repeat(131073), /文件过大/],
    ...['0', '-1', '0x10', 'Infinity', 'NaN', '1e900', '0.00000001', '1.2ms', '1e10', '=1+1', '+123'].map(
      (cell) => [template + '\n' + ok + '1,2,' + cell, /第 7 行的 gpu_ms/],
    ),
  ])
    assert.throws(() => parseTimings(raw), pattern)
})
test('too close, too short, overlapping ranges, or unstable means hold off ranking', () => {
  const compare = (values) => analyze(parseTimings('single_ms,gpu_ms\n' + values.join('\n')), cases[0])
  for (const lines of [
    ['10,10', '10,10', '10,10', '10,10', '10,10'],
    ['10,9.6', '10,9.6', '10,9.6', '10,9.6', '10,9.6'],
    ['10,8', '10,8', '10,8', '10,8', '10,10.1'],
    ['10,0.65', '10,.6', '10,.6', '10,.6', '10,.6'],
    ['10,1', '10,2', '10,2', '10,2', '10,2'],
    ['10,7', '10,7', '10,7'],
  ]) {
    const result = compare(lines)
    assert.ok(result.warnings.length)
    assert.equal(result.verdict, '暂不判断哪种方案更快')
  }
})
test('invalid plans and damaged run entries cannot break the estimator or displace good records', () => {
  for (const p of [
    null,
    {},
    { ...cases[0], bw: 1e-315 },
    { ...cases[0], hot: '8' },
    { ...cases[0], kernel: undefined },
  ]) {
    assert.equal(planOK(p), false)
    assert.throws(() => evaluatePlan(p))
  }
  const good = {
    mode: 2,
    workers: 1,
    windowSize: 15,
    adapter: 'GPU',
    n: 262144,
    logical: 4,
    at: Date.now(),
    answer: 42,
    samples: Array(5).fill({ a: 1, b: 0.7, resident: 0.2 }),
  }
  assert.deepEqual(
    recentRuns([
      null,
      {},
      good,
      { ...good, workers: 4 },
      { ...good, samples: [null] },
      { ...good, samples: Array(5).fill({ a: 1, b: 1 }) },
    ]),
    [good],
  )
  assert.match(runFilename(good), /BitLab-gpu-/)
})
test('example driver warms up, alternates execution and refuses mismatched results', async () => {
  const seq = []
  const run = (id) => async () => {
    seq.push(id)
    await new Promise((resolve) => setImmediate(resolve))
    return 42
  }
  const csv = await measureProgram({ single: run(1), multi: run(2) }, (answer) => answer === 42, 3)
  assert.equal(parseTimings(csv).rounds, 3)
  assert.deepEqual(seq, [1, 2, 2, 1, 1, 2, 2, 1, 1, 2])
  await assert.rejects(() => measureProgram({ single: run(1), multi: run(2) }, () => false), /校验/)
})
test('measurement-only mode deliberately excludes assumptions and error estimates', () => {
  const r = analyze(parseTimings(exampleCSV))
  const report = timingReport(r, false, '此处不应出现示例参数')
  assert.ok(r.rows.every((x) => x.comparison === undefined))
  assert.equal(r.changed, null)
  assert.match(report, /未对照估算/)
  assert.doesNotMatch(report, /估算条件|此处不应出现|NaN|undefined|Infinity/)
})
