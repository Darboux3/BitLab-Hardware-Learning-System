import { engines, evaluatePlan, sameTime, type Plan } from './estimation.ts'
import { median } from './measure.ts'

export const header = ['single_ms', 'multi_ms', 'gpu_ms']
export const template = header.join(',')
export const exampleCSV = [template, '102,54,74', '99,51,70', '100,52,72', '103,50,75', '98,53,71'].join('\n')
export const maxBytes = 128 * 1024
export const maxRounds = 1000
export type Series = { engine: number; values: number[] }
export type Measurements = { rounds: number; series: Series[] }

// A deliberately narrow table format: only column names and positive decimal timings.
// The built-in experiments use different workloads and must never be compared to this program.
export function parseTimings(text: string): Measurements {
  if (new TextEncoder().encode(text).length > maxBytes)
    throw Error('文件过大。请截取不超过 128 KiB 的完整记录。')
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/)
  const first = lines.findIndex((line) => line.trim())
  if (first < 0) throw Error('请先输入计时表。')
  const names = lines[first]
  if (names.includes('轮次') && names.includes('校验值'))
    throw Error('这是内置实测的 CSV。请在「本机实测」查看它，复核程序需要同一份任务的端到端时间。')
  const sep = names.includes('\t') ? '\t' : ','
  const split = (line: string) =>
    line.split(sep).map((x) =>
      x
        .trim()
        .replace(/^"([^"]*)"$/, '$1')
        .trim(),
    )
  const columns = split(names)
  const ids = columns.map((k) => header.indexOf(k))
  if (!ids.includes(0) || ids.length < 2 || ids.includes(-1) || new Set(ids).size !== ids.length)
    throw Error('表头需含 single_ms 和至少一列 multi_ms 或 gpu_ms。请用英文逗号或制表符分隔。')
  const data: Series[] = ids.map((engine) => ({ engine, values: [] }))
  let rounds = 0
  for (let i = first + 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue
    const cells = split(lines[i])
    const row = '第 ' + (i + 1) + ' 行'
    if (cells.length !== ids.length)
      throw Error(row + '有 ' + cells.length + ' 列，表头是 ' + ids.length + ' 列。缺测方案请整列留空。')
    if (++rounds > maxRounds) throw Error('一次最多复核 ' + maxRounds + ' 轮。')
    for (const [j, s] of cells.entries()) {
      const column = data[j],
        label = row + '的 ' + header[column.engine]
      if (!s) {
        if (column.engine === 0) throw Error(label + ' 缺少基准时间。')
        if (column.values.length) throw Error(label + ' 缺少样本。请补齐每一轮或整列留空。')
        continue
      }
      if (column.values.length !== rounds - 1)
        throw Error(label + ' 在前几轮有空值。请补齐每一轮或整列留空。')
      const value = Number(s)
      if (
        !/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s) ||
        !Number.isFinite(value) ||
        value < 1e-6 ||
        value > 1e9
      )
        throw Error(label + ' 需填 0.000001 到 10 亿之间的毫秒数，只填数字。')
      column.values.push(value)
    }
  }
  if (rounds < 3) throw Error('目前只有 ' + rounds + ' 轮。请至少填写 3 轮，建议预热后测 5 轮以上。')
  const series = data.filter((s) => s.values.length).sort((a, b) => a.engine - b.engine)
  if (series.length < 2) throw Error('只有单线程基准。请再填入多线程或 GPU 耗时。')
  return { rounds, series }
}

export function display(n: number, d = 2) {
  return n === 0
    ? '0'
    : Math.abs(n) < 10 ** -d || Math.abs(n) >= 1e7
      ? n.toExponential(2)
      : String(+n.toFixed(d))
}
export const signed = (n: number, d = 2) => (n > 0 ? '+' : '') + display(n, d)
export const timeMS = (n: number) => display(n, 3) + ' ms'

export function analyze(data: Measurements, plan?: Plan) {
  const estimate = plan ? evaluatePlan(plan) : undefined
  const base = median(data.series[0].values)
  const rows = data.series.map(({ engine, values }) => {
    const predicted = estimate?.times[engine],
      actual = median(values)
    const min = Math.min(...values),
      max = Math.max(...values)
    const diff = predicted === undefined || sameTime(actual, predicted) ? 0 : actual - predicted
    const comparison =
      predicted === undefined ? undefined : { predicted, diff, delta: (100 * diff) / predicted }
    return {
      engine,
      name: engines[engine],
      comparison,
      actual,
      min,
      max,
      speed: base / actual,
      spread: (max - min) / actual,
      values,
    }
  })
  const [best, second] = rows.slice().sort((a, b) => a.actual - b.actual)
  const threshold = Math.min(...rows.map((x) => x.comparison?.predicted ?? Infinity))
  const expected = rows.filter((x) => x.comparison && sameTime(x.comparison.predicted, threshold))
  const warnings: string[] = []
  if (data.rounds < 5) warnings.push('不足 5 轮，建议增加重复次数。')
  if (rows.some((x) => x.actual < 1)) warnings.push('有中位数低于 1 ms，请扩大任务或将多次执行一起计时。')
  const noisy = rows.filter((x) => x.spread > 0.3)
  if (noisy.length)
    warnings.push(noisy.map((x) => x.name).join('、') + ' 的极差超过中位数的 30%，请检查后台负载与预热。')
  if (second.actual / best.actual < 1.05)
    warnings.push(best.actual === second.actual ? '最短中位数并列。' : '前两名中位数差距小于 5%。')
  else if (rows.some((x) => x !== best && x.min <= best.max))
    warnings.push('最快方案与其他方案的样本范围有重叠。')
  const missing = engines.filter((_, i) => !rows.some((r) => r.engine === i))
  const changed = estimate ? !expected.includes(best) : null
  const verdict = warnings.length ? '暂不判断哪种方案更快' : best.name + '的中位数最短'
  const note =
    '只比较已测方案。' +
    (estimate
      ? '按估算，' +
        expected.map((x) => x.name).join(' 与 ') +
        '用时最短。' +
        (warnings.length
          ? '建议复测后再做决定。'
          : changed
            ? '本次计时改变了排序。'
            : expected.length > 1
              ? '本次计时区分了估算中的并列方案。'
              : '本次计时与预计的最快方案一致。')
      : '未对照估算。') +
    (missing.length ? '未测 ' + missing.join('、') + '。' : '')
  const largest = rows.reduce((a, b) =>
    Math.abs(a.comparison?.delta ?? 0) >= Math.abs(b.comparison?.delta ?? 0) ? a : b,
  )
  const diagnosis = !largest.comparison
    ? warnings.length
      ? '保持输入不变，先复测这几组数据，确认波动来自哪里。'
      : '换一个输入规模，重复计时与校验。观察多线程调度或 GPU 传输的开销何时能被摊薄。'
    : largest.comparison.delta === 0
      ? '各方案的计时中位数都与估算一致。可以改变输入规模，再检查排序是否稳定。'
      : largest.name +
        '的相对偏差最大，计时比预计' +
        (largest.comparison.diff > 0 ? '多 ' : '少 ') +
        timeMS(Math.abs(largest.comparison.diff)) +
        '。' +
        [
          '先复查基准的输入规模、预热与计时范围。',
          '分开记录串行段、并行段和等待时间，检查实际分工和调度成本。',
          '分别记录上传、计算、等待与读回时间，检查数据是否重复搬运。',
        ][largest.engine]
  return {
    rounds: data.rounds,
    plan,
    rows,
    best,
    expected,
    missing,
    warnings,
    verdict,
    note,
    diagnosis,
    changed,
  }
}
export type Analysis = ReturnType<typeof analyze>

export function timingReport(result: Analysis, demo: boolean, selected: string) {
  const plan = result.plan
  return [
    '# BitLab · 程序计时复核',
    '',
    demo
      ? '教学示例 · 合成数字，不是本机测量。'
      : '用户提供的计时 · 已自行确认输入与计时范围一致、输出校验通过。',
    '每轮单位均为毫秒，共 ' + result.rounds + ' 轮。',
    '',
    ...(plan
      ? [
          '## 估算条件',
          '',
          '估算参数来自' + selected + '。',
          '',
          '全程 ' +
            plan.total +
            ' ms，热点 ' +
            plan.hot +
            ' ms，热点内可并行 ' +
            plan.p +
            '%，有效并行核数 ' +
            plan.cores +
            '，额外开销 ' +
            plan.cost +
            ' ms。',
          'GPU 计算 ' +
            plan.kernel +
            ' ms，启动 ' +
            plan.launch +
            ' ms，往返 ' +
            plan.traffic +
            ' MB，有效带宽 ' +
            plan.bw +
            ' GB/s。假设主要阶段没有重叠。',
          '',
        ]
      : []),
    '## ' + result.verdict,
    '',
    result.note,
    ...result.warnings.map((s) => '- ' + s),
    '',
    result.diagnosis,
    '',
    '| 已测方案 | 预计 ms | 中位数 ms | 范围 ms | 差值 ms | 相对偏差 | 相对单线程 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...result.rows.map((r) =>
      [
        '',
        r.name,
        r.comparison ? display(r.comparison.predicted, 3) : '—',
        display(r.actual, 3),
        display(r.min, 3) + ' – ' + display(r.max, 3),
        r.comparison ? signed(r.comparison.diff, 3) : '—',
        r.comparison ? signed(r.comparison.delta, 1) + '%' : '—',
        display(r.speed) + '×',
        '',
      ].join(' | '),
    ),
    '',
    (plan ? '相对偏差 =（计时中位数 − 预计）/ 预计。' : '') + '加速比 = 单线程中位数 / 该方案中位数。',
    '少于 5 轮、中位数低于 1 ms、极差超过中位数的 30%、前两名相差不足 5% 或最快方案样本范围与其他组重叠时，先复测。上述为教学提示阈值，不能代替统计检验。',
    '',
    '## 原始计时（毫秒）',
    '',
    '```csv',
    result.rows.map((r) => header[r.engine]).join(','),
    ...Array.from({ length: result.rounds }, (_, i) => result.rows.map((r) => r.values[i]).join(',')),
    '```',
    '',
    '## 复现实验前请补充',
    '',
    '- 硬件型号、线程数、软件版本和精度',
    '- 输入规模、随机种子和预热方式',
    '- 计时起止点、GPU 同步位置和数值误差容限',
    '',
  ].join('\n')
}
