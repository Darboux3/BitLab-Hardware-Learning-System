import { testSizes, withCpuPool } from './measure.ts'
import { assess, summarize } from './evidence.ts'
export const counts = [1, 2, 4, 8]
export const workloads = ['三角函数', '数组求和']
// A balanced Latin square followed by its rows in reverse order.
// Each variant occupies each position twice across eight rounds.
const square = counts.map((_, i) => [0, 1, 3, 2].map((j) => (i + j) % 4))
export const orders = [...square, ...square.slice().reverse()]
export const totalSteps = orders.length * counts.length
export type ScaleRun = {
  workload: number
  n: number
  repeats: number
  samples: number[][]
  answer: number
  logical: number
  at: number
}
const positive = (v: number) => Number.isSafeInteger(v) && v > 0
export function scaleOK(r: ScaleRun) {
  return (
    !!r &&
    [0, 1].includes(r.workload) &&
    testSizes.includes(r.n) &&
    positive(r.at) &&
    r.at < 8.64e15 &&
    Number.isSafeInteger(r.logical) &&
    r.logical >= 0 &&
    positive(r.repeats) &&
    r.repeats <= 32 &&
    Number.isSafeInteger(r.answer) &&
    r.answer >= 0 &&
    (r.workload ? r.answer === r.n * 127.5 : r.answer <= r.n) &&
    Array.isArray(r.samples) &&
    r.samples.length === orders.length &&
    r.samples.every(
      (a) =>
        Array.isArray(a) &&
        a.length === 4 &&
        a.every((t) => Number.isFinite(t) && (t === 0 || t >= 1e-6) && t <= 1e9),
    )
  )
}
export function dataFor(r: ScaleRun) {
  const series = counts.map((count, i) => ({
    ...summarize(
      count + ' 个 Worker',
      r.samples.map((row) => row[i] / r.repeats),
    ),
    count,
  }))
  const base = series[0].actual
  const rows = series.map((s, i) => {
    const speed = base > 0 && s.actual > 0 ? base / s.actual : null
    const gain = i && series[i - 1].actual > 0 && s.actual > 0 ? 1 - s.actual / series[i - 1].actual : null
    return { ...s, speed, efficiency: speed === null ? null : speed / s.count, gain }
  })
  return { rows, ...assess(rows, r.repeats) }
}
export function simulated(workload: number): ScaleRun {
  const times = workload ? [12, 7.2, 6.8, 7.8] : [40, 21.5, 12, 8]
  const noise = [1, 0.99, 1.01, 0.98, 1.02, 1, 1.015, 0.985]
  return {
    workload,
    n: testSizes[1],
    repeats: 1,
    logical: 0,
    answer: 0,
    at: 0,
    samples: orders.map((_, i) => times.map((ms, j) => Number((ms * noise[(i + 3 * j) % 8]).toFixed(4)))),
  }
}
export function scaleCSV(r: ScaleRun) {
  const labels = counts.map((n) => n + ' Worker 整组 ms')
  return [
    [
      '来源',
      '任务',
      '元素数',
      '轮次',
      '先后顺序',
      '每组重复次数',
      ...labels,
      '校验值',
      '逻辑处理器',
      '完成时间',
    ].join(','),
    ...r.samples.map((row, i) =>
      [
        r.at ? '本机实测' : '合成示例',
        workloads[r.workload],
        r.n,
        i + 1,
        orders[i].map((j) => counts[j]).join(' → '),
        r.repeats,
        ...row,
        r.at ? r.answer : '未运行',
        r.logical || '未知',
        r.at ? new Date(r.at).toISOString() : '未运行',
      ].join(','),
    ),
  ].join('\r\n')
}
// Each Worker owns a private buffer sized for its largest possible partition.
// Every supported chunk is a multiple of 256, so the periodic sequence is
// identical to the corresponding slice of the one-worker array.
export const capacityFor = (i: number, n: number) => n / 2 ** Math.ceil(Math.log2(i + 1))
export async function runScaling(
  workload: number,
  n: number,
  signal: AbortSignal,
  on: (done: number, workers: number) => void,
): Promise<ScaleRun> {
  if (!testSizes.includes(n) || ![0, 1].includes(workload)) throw Error('工作量无效。')
  return withCpuPool(8, signal, async (pool, message) => {
    await Promise.all(
      pool.map((w, i) => message(w, { kind: 'init', step: workload, cycle: true, end: capacityFor(i, n) })),
    )
    const jobs = counts.map((num) =>
      pool
        .slice(0, num)
        .map((w, i) => ({
          w,
          msg: workload
            ? { kind: 'read', step: 1, start: 0, end: n / num }
            : { kind: 'compute', start: (i * n) / num, end: ((i + 1) * n) / num },
        })),
    )
    let expected: number | undefined = workload ? n * 127.5 : undefined
    async function batch(idx: number, repeats: number) {
      const t = performance.now()
      for (let k = 0; k < repeats; k++) {
        const parts = await Promise.all(jobs[idx].map(({ w, msg }) => message(w, msg)))
        const sum = parts.reduce((a, b) => a + b, 0)
        expected ??= sum
        if (!Number.isSafeInteger(sum) || sum !== expected)
          throw Error('不同分工的结果不一致，已丢弃本次记录。')
      }
      return performance.now() - t
    }
    let shortest = Infinity
    for (let warm = 0; warm < 2; warm++) {
      for (const idx of orders[warm]) {
        const duration = await batch(idx, 1)
        if (warm === 1) shortest = Math.min(shortest, duration)
      }
    }
    const repeats = Math.min(32, Math.ceil(4 / Math.max(0.001, shortest)))
    const samples: number[][] = []
    let done = 0
    for (const order of orders) {
      const row: number[] = []
      for (const idx of order) {
        on(done, counts[idx])
        row[idx] = await batch(idx, repeats)
        done++
      }
      samples.push(row)
    }
    signal.throwIfAborted()
    return {
      workload,
      n,
      repeats,
      samples,
      answer: expected!,
      logical: navigator.hardwareConcurrency || 0,
      at: Date.now(),
    }
  })
}
