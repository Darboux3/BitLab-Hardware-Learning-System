import test from 'node:test'
import assert from 'node:assert/strict'
import { newStudy, studyOK } from '../src/advanced/study.ts'
import { files } from '../src/diagnosis/cases.ts'
import { findTools } from '../src/resources.ts'
import {
  newWorkbook,
  passed,
  inspect,
  submit,
  cite,
  scores,
  clearedCount,
  workbookOK,
  retry,
  report,
  nextOpen,
} from '../src/diagnosis/workbook.ts'

test('Ten concrete workloads flip the best implementation at a quantifiable threshold', () => {
  const min = (values) => values.indexOf(Math.min(...values))
  assert.equal(files.length, 10)
  for (let i = 0; i < 10; i += 2) {
    assert.notEqual(files[i].answer, files[i + 1].answer)
    assert.equal(files[i].label, files[i + 1].label)
  }
  for (const [i, file] of files.entries()) {
    const { probes, verdicts, methods, key } = file
    assert.equal(verdicts.length, 3)
    assert.equal(methods.length, 3)
    assert.ok(methods[file.method])
    assert.equal(new Set(probes.map((p) => p.title)).size, 4)
    assert.equal(new Set(key).size, 2)
    assert.ok(key.every((k) => probes[k].reason))
    assert.ok(probes.every((p) => p.values.every(([label, n]) => label && Number.isFinite(n) && n > 0)))
    const data = (k) => probes[k].values.map(([, n]) => n)
    let expected
    switch (Math.floor(i / 2)) {
      case 0:
        expected = min([...data(0), data(2).reduce((s, n) => s + n, 0)])
        break
      case 1:
        expected = min(
          data(3)
            .slice(1)
            .map((ms, n) => (data(1)[n] === 7 ? ms : Infinity)),
        )
        break
      case 2: {
        const k = Number(file.context.match(/处理 (\d+) 遍/)[1])
        const [setup] = data(0),
          [a, b] = data(1)
        expected = min([a * k, setup + b * k, (setup + b) * k])
        break
      }
      case 3:
        expected = min(data(2).map((percent, k) => percent / data(1)[k] - percent))
        break
      case 4:
        expected = min(data(3).map((rate, k) => (data(0)[k] <= 10 ? -rate : Infinity)))
        break
    }
    assert.equal(file.answer, expected)
    let perfect = 0
    for (let a = 0; a < 3; a++)
      for (let b = a + 1; b < 4; b++)
        for (let x = 0; x < 3; x++)
          for (let y = 0; y < 3; y++) {
            const g = scores(file, { prior: 3, opened: [a, b], cited: [a, b], verdict: x, method: y })
            if (g.total === 4) perfect++
          }
    assert.equal(perfect, 1)
  }
})

test('Workbooks retain the best attempt, allow uncertain priors and never leak future solutions', () => {
  const w = newWorkbook()
  assert.ok(workbookOK(w))
  assert.equal(clearedCount(w), 0)
  assert.ok(!report(w).includes(files[0].explain))
  for (const [i, f] of files.entries()) {
    const a = w.rows[i]
    assert.equal(submit(i, a), a)
    assert.equal(inspect(a, 0), a)
    const unlocked = { ...a, prior: 3, locked: true }
    let r = [0, 1, 2, 3].reduce(inspect, unlocked)
    assert.deepEqual(r.cited, [0, 1])
    r = cite(r, 0)
    assert.deepEqual(r.cited, [1])
    r = cite(r, 1)
    for (const k of f.key) r = cite(r, k)
    const pass = submit(i, { ...r, verdict: f.answer, method: f.method })
    assert.ok(passed(i, pass))
    assert.equal(submit(i, pass), pass)
    assert.equal(cite(pass, f.key[0]), pass)
    w.current = i
    w.rows[i] = pass
    assert.ok(workbookOK(w))
    assert.equal(clearedCount(w), i + 1)
    assert.equal(nextOpen(w), i === 9 ? -1 : i + 1)
    const tried = retry(pass)
    assert.ok(passed(i, tried))
    assert.equal(tried.prior, -1)
    const lower = submit(i, {
      ...tried,
      ...r,
      tries: tried.tries,
      best: tried.best,
      verdict: (f.answer + 1) % 3,
      method: f.method,
    })
    assert.equal(lower.tries, 2)
    assert.equal(lower.best, pass.best)
    w.rows[i] = lower
    assert.ok(studyOK({ ...newStudy(), workbook: structuredClone(w) }))
    assert.ok(report(w).includes(f.explain))
    if (i < 9) assert.ok(!report(w).includes(files[i + 1].explain))
  }
  assert.match(report(w), /通过 10 \/ 10/)
  assert.doesNotMatch(report(w), /undefined|NaN/)
})
test('Malformed study imports reject inconsistent diagnosis stages and references', () => {
  for (const mutate of [
    (w) => (w.current = 10),
    (w) => w.rows.pop(),
    (w) => (w.rows[0] = null),
    (w) => (w.rows[0].prior = -3),
    (w) => (w.rows[0].locked = true),
    (w) => (w.rows[0].cited = [0]),
    (w) => (w.rows[0].opened = [1, 1]),
    (w) => (w.rows[0].opened = [2]),
    (w) => (w.rows[0].submitted = true),
    (w) => (w.rows[0].best = null),
    (w) => (w.rows[0].tries = 2),
  ]) {
    const w = newWorkbook()
    mutate(w)
    assert.equal(studyOK({ ...newStudy(), workbook: w }), false)
  }
})
test('Lookup includes monitoring terms, common file extensions and direct tool routes', () => {
  for (const [word, route] of Object.entries({
    '.cpuprofile': 'profile',
    火焰图: 'profile',
    热点函数: 'profile',
    线程扩展: 'scale',
    'Web Worker': 'scale',
    TTFT: 'inference',
    TPOT: 'inference',
    连续批处理: 'inference',
    判断瓶颈: 'diagnosis',
    并发轨迹: 'trace',
    流水线停顿: 'pipeline',
    计时与波动: 'timings',
    真值表: 'workshop',
  }))
    assert.ok(
      findTools(word).some((r) => r.tool === route),
      word,
    )
  assert.equal(findTools('-. ').length, 0)
})
