// Shared descriptive statistics for built-in trials and imported measurements.
export function median(values: number[]) {
  if (!values.length) throw Error('需要至少一个样本。')
  const sorted = [...values].sort((x, y) => x - y)
  const i = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[i] : (sorted[i - 1] + sorted[i]) / 2
}

export function summarize(name: string, values: number[]) {
  const actual = median(values)
  const min = Math.min(...values),
    max = Math.max(...values)
  return { name, values, actual, min, max, spread: actual > 0 ? (max - min) / actual : 0 }
}

export type Summary = ReturnType<typeof summarize>
// Conservative teaching heuristics, not a significance test. A batched trial is
// judged by its full timed interval, not by the shorter normalized per-job time.
export function assess<T extends Summary>(rows: T[], repeats = 1) {
  if (rows.length < 2 || rows.some((row) => row.values.length !== rows[0].values.length))
    throw Error('至少需要两组轮数相同的计时。')
  const [best, second] = rows.slice().sort((a, b) => a.actual - b.actual)
  const warnings: string[] = []
  if (rows[0].values.length < 5) warnings.push('不足 5 轮，建议增加重复次数。')
  if (rows.some((r) => r.min <= 0)) warnings.push('有样本短于计时精度，请增大工作量再测。')
  else if (rows.some((x) => x.actual * repeats < 1))
    warnings.push('有中位数低于 1 ms，请扩大任务或将多次执行一起计时。')
  const noisy = rows.filter((x) => x.spread > 0.3)
  if (noisy.length)
    warnings.push(noisy.map((x) => x.name).join('、') + ' 的极差超过中位数的 30%，请检查后台负载与预热。')
  if (best.actual === second.actual) warnings.push('最短中位数并列。')
  else if (second.actual < best.actual * 1.05) warnings.push('前两名中位数差距小于 5%。')
  else if (rows.some((x) => x !== best && x.min <= best.max))
    warnings.push('最快方案与其他方案的样本范围有重叠。')
  return { best, warnings, verdict: warnings.length ? '暂不判断哪种方案更快' : best.name + '的中位数最短' }
}
