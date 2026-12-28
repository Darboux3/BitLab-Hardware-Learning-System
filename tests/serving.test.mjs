import test from 'node:test'
import assert from 'node:assert/strict'
import {
  newServing,
  servingOK,
  presetJobs,
  schedule,
  endOf,
  ttft,
  tpot,
  longestGap,
  summarizeStrategies,
  servingReport,
} from '../src/serving.ts'
import { newStudy, studyOK } from '../src/advanced/study.ts'

test('Mixed inference arrivals reproduce full batches, early refill and decode interruption', () => {
  const s = newServing(),
    fixed = schedule({ ...s, continuous: false }),
    flow = schedule(s)
  assert.equal(flow.maxTokens, 7876)
  assert.equal(flow.perToken, 131072)
  assert.deepEqual(
    fixed.jobs.map((j) => j.start),
    [0, 0, 65, 65],
  )
  assert.deepEqual(
    flow.jobs.map((j) => j.start),
    [0, 0, 16, 46],
  )
  assert.deepEqual(flow.jobs.map(ttft), [4, 4, 12, 36])
  assert.equal(flow.meanTTFT, 14)
  assert.equal(fixed.meanTTFT, 31.75)
  assert.equal(fixed.elapsed, 95.5)
  assert.equal(flow.elapsed, 75.5)
  assert.equal(flow.throughput, 35000 / 75.5)
  assert.equal(tpot(flow.jobs[0]), 71.5 / 17)
  assert.equal(longestGap(flow.jobs[0]), 7)
  assert.equal(flow.steps[4].reserved, 794)
  assert.deepEqual(flow.steps[4].emit, [2])
  assert.equal(fixed.steps[4].cause, 'batch')
  assert.equal(flow.steps[4].cause, 'slot')
  assert.match(summarizeStrategies(fixed, flow), /17\.75 ms.+20 ms.+3 ms/)
  const long = { ...s, jobs: presetJobs(1) }
  assert.equal(longestGap(schedule(long).jobs[0]), 29)
  assert.match(servingReport(long), /增加了 25 ms/)
})

test('Admission honors exact KV boundaries, head-of-line blocking and single-token outputs', () => {
  const s = { ...newServing(), slots: 4, jobs: presetJobs(2) }
  const tiny = schedule(s)
  assert.equal(tiny.peak, 4096)
  assert.equal(tiny.steps[0].cause, 'memory')
  assert.equal(tiny.elapsed, schedule({ ...s, slots: 1 }).elapsed)
  assert.equal(schedule({ ...s, memory: { ...s.memory, weightBits: 8 } }).peak, 4 * 4096)
  s.jobs = [
    [0, 4000, 1],
    [0, 4000, 1],
    [0, 10, 1],
    [50, 7876, 1],
  ].map(([arrival, prompt, output]) => ({ arrival, prompt, output }))
  const v = schedule(s)
  assert.deepEqual(v.steps[0].emit, [0])
  assert.deepEqual(v.steps[0].waiting, [1, 2])
  assert.deepEqual(v.steps[1].emit, [1, 2])
  assert.equal(v.completed.length, 3)
  assert.equal(v.time, 50)
  assert.equal(v.throughput, 60)
  assert.equal(tpot(v.jobs[0]), null)
  assert.equal(longestGap(v.jobs[0]), null)
  assert.match(servingReport(s), /容量不足/)
  s.jobs[3].prompt = 7875
  assert.equal(schedule(s).peak, 7876)
  s.memory.card = 1
  const empty = schedule(s)
  assert.equal(empty.completed.length, 0)
  assert.equal(empty.meanTTFT, null)
  assert.equal(empty.throughput, null)
  assert.equal(empty.peak, 0)
  assert.doesNotMatch(servingReport(s), /NaN|Infinity|undefined/)
  s.jobs.forEach((r) => (r.arrival = 50))
  assert.equal(schedule(s).steps.length, 0)
})

test('Scheduling accounts for every token, interval, release and queue over 500 seeded workloads', () => {
  let seed = 8710
  const n = (high) => (seed = (seed * 16807) % 2147483647) % high
  for (let seq = 0; seq < 500; seq++) {
    const s = newServing()
    s.slots = n(4) + 1
    s.memory.weightBits = [4, 8, 16, 32][n(4)]
    s.memory.kvBits = [8, 16, 32][n(3)]
    s.jobs = s.jobs.map(() => ({ arrival: n(501), prompt: 1 + n(14000), output: 1 + n(64) }))
    const copy = structuredClone(s)
    const a = schedule({ ...s, continuous: false }),
      b = schedule(s)
    assert.deepEqual(s, copy)
    assert.deepEqual(
      a.completed.map((j) => j.id),
      b.completed.map((j) => j.id),
    )
    if (s.slots === 1) assert.deepEqual(a, b)
    for (const result of [a, b]) {
      const { jobs, steps, first, time, completed, elapsed } = result
      let now = first,
        total = 0
      const started = completed.slice().sort((x, y) => x.arrival - y.arrival || x.id - y.id)
      assert.deepEqual(
        started.map((j) => j.start),
        started.map((j) => j.start).sort((x, y) => x - y),
      )
      for (const e of steps) {
        assert.equal(e.start, now)
        assert.ok(e.end > e.start)
        assert.ok(e.active.length <= s.slots)
        assert.ok(e.reserved <= result.maxTokens)
        assert.equal(
          e.reserved,
          e.active.reduce((sum, i) => sum + jobs[i].prompt + jobs[i].output, 0),
        )
        assert.deepEqual(
          e.active,
          started.filter((j) => j.start <= now && endOf(j) > now).map((j) => j.id),
        )
        assert.deepEqual(
          e.waiting,
          started.filter((j) => j.arrival <= now && j.start > now).map((j) => j.id),
        )
        if (e.phase === 'prefill') {
          assert.ok(e.emit.every((i) => jobs[i].start === now))
          if (result === a) assert.deepEqual(e.emit, e.active)
        } else assert.deepEqual(e.emit, e.active)
        for (const i of e.emit) assert.ok(jobs[i].generated.includes(e.end))
        if (e.phase === 'idle') assert.equal(e.active.length, 0)
        total += e.emit.length
        now = e.end
      }
      assert.equal(now, time)
      assert.equal(elapsed, time - first)
      assert.equal(total, result.tokens)
      for (const j of jobs) {
        assert.equal(
          j.blocked,
          (j.prompt + j.output) * result.perToken + result.reserve + result.weight > result.capacity,
        )
        assert.equal(j.generated.length, j.blocked ? 0 : j.output)
        if (!j.blocked) {
          assert.ok(j.start >= j.arrival && ttft(j) > 0)
          assert.ok(j.generated.every((t, i) => !i || j.generated[i - 1] < t))
        }
      }
    }
  }
})

test('Old backups omit the scheduler, imported experiments reject impossible jobs', () => {
  const shell = newStudy()
  assert.ok(studyOK(shell))
  for (const mutation of [
    (s) => s.jobs.pop(),
    (s) => (s.jobs[0].arrival = -1),
    (s) => (s.jobs[0].prompt = 1048577),
    (s) => (s.jobs[2].output = 0),
    (s) => (s.jobs[0] = null),
    (s) => (s.slots = 5),
    (s) => (s.continuous = 1),
    (s) => (s.memory = null),
    (s) => (s.memory.weightBits = 24),
  ]) {
    const serving = newServing()
    assert.ok(studyOK({ ...shell, serving }))
    mutation(serving)
    assert.equal(servingOK(serving), false)
    assert.equal(studyOK({ ...shell, serving }), false)
  }
})
