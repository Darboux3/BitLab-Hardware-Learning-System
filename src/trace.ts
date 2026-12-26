import { display } from './timings.ts'

// Input times are milliseconds relative to one clock. All sweep boundaries use integer ns.
// Intervals are half-open [start, end); a handoff at t creates no overlap.
export const traceHeader = 'lane,stage,start_ms,end_ms,kind'
export const traceLimit = 65536
export const unit = 1e6
export const spanMS = (ns: number) => display(ns / unit, 3) + ' ms'
export type Span = {
  id: number
  lane: string
  stage: string
  start: number
  end: number
  kind: 'work' | 'copy' | 'wait'
}
export const spanLength = (s: Span) => s.end - s.start
const invalid = (row: number, message: string): never => {
  throw Error('第 ' + row + ' 行' + message)
}

export function parseTrace(text: string) {
  if (new TextEncoder().encode(text).length > traceLimit)
    throw Error('时间线最多 64 KiB，请截取一次运行的关键区间。')
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/)
  const first = lines.findIndex((s) => s.trim())
  if (first < 0) throw Error('请先粘贴一次运行的阶段记录。')
  const sep = lines[first].includes('\t') ? '\t' : ','
  const split = (s: string) =>
    s.split(sep).map((x) =>
      x
        .trim()
        .replace(/^"([^"]*)"$/, '$1')
        .trim(),
    )
  const names = split(lines[first])
  if (names.includes('single_ms'))
    throw Error('这是多轮计时表。请在「复核计时」里导入。时间线需要一轮中的各段起止时间。')
  if (names.length !== 5 || names.join(',') !== traceHeader)
    throw Error('请使用模板中的五列表头，按顺序记录轨道、阶段、起止时间与类别。')
  const events: Span[] = []
  const lanes: string[] = []
  const rows: number[] = []
  for (let i = first + 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue
    if (events.length === 128) throw Error('每次最多放入 128 个阶段。')
    const parts = split(lines[i])
    if (parts.length !== 5) invalid(i + 1, '应有 5 列，请勿在名称中插入逗号。')
    const [lane, stage, begin, finish, kind] = parts
    if (![lane, stage].every((s) => /^[\p{L}\p{N}][\p{L}\p{N} ._()（）/-]{0,23}$/u.test(s)))
      invalid(
        i + 1,
        '的轨道与阶段名需以文字或数字开头，限 24 字符，可用空格、点、括号、斜杠、下划线与短横线。',
      )
    if (!lanes.includes(lane)) lanes.push(lane)
    if (lanes.length > 8) throw Error('每次最多查看 8 条轨道。请先筛选相关线程或设备。')
    if (kind !== 'copy' && kind !== 'work' && kind !== 'wait')
      return invalid(i + 1, '的 kind 只能是 work、copy 或 wait。')
    const asNs = (s: string) => {
      if (!/^\d+(?:\.\d{1,6})?$/.test(s) || Number(s) > 1e8)
        invalid(i + 1, '的时间请用 0 到 1 亿之间的相对毫秒数，最多 6 位小数。')
      const [ms, fraction = ''] = s.split('.')
      return Number(ms) * unit + Number(fraction.padEnd(6, '0'))
    }
    const start = asNs(begin),
      end = asNs(finish)
    if (end <= start) invalid(i + 1, '的结束时间必须晚于起始时间。')
    rows.push(i + 1)
    events.push({ id: events.length, lane, stage, start, end, kind })
  }
  if (!events.length) throw Error('请在表头下补充阶段记录。')
  const tracks = lanes.map((lane) => {
    const list = events.filter((e) => e.lane === lane).sort((a, b) => a.start - b.start)
    list.forEach((e, i) => {
      if (i > 0 && e.start < list[i - 1].end)
        invalid(
          rows[e.id],
          '与第 ' +
            rows[list[i - 1].id] +
            ' 行在「' +
            lane +
            '」重叠。并行事件请用不同轨道，嵌套计时只保留一层。',
        )
    })
    return { lane, list }
  })
  const ticks = [...new Set(events.flatMap((e) => [e.start, e.end]))].sort((a, b) => a - b)
  const origin = ticks[0],
    end = ticks.at(-1)!,
    elapsed = end - origin
  let busy = 0,
    peak = 0,
    parallel = 0
  const bands = ticks.slice(0, -1).map((start, i) => {
    const finish = ticks[i + 1]
    const active = events.filter((e) => e.start <= start && start < e.end)
    const working = active.filter((e) => e.kind !== 'wait').length
    if (working) busy += finish - start
    if (working > 1) parallel += finish - start
    peak = Math.max(peak, working)
    return { start, end: finish, active, working }
  })
  const sum = (kind: Span['kind']) =>
    events.filter((e) => e.kind === kind).reduce((s, e) => s + spanLength(e), 0)
  const work = sum('work'),
    copy = sum('copy'),
    wait = sum('wait')
  return { events, tracks, bands, origin, end, elapsed, work, copy, wait, busy, peak, parallel }
}
export type Trace = ReturnType<typeof parseTrace>
export function overlap(t: Trace, s: Span) {
  const others = t.events.filter((e) => e !== s && e.start < s.end && e.end > s.start && e.kind !== 'wait')
  const covered = t.bands
    .filter((b) => b.active.includes(s) && b.working > Number(s.kind !== 'wait'))
    .reduce((n, b) => n + b.end - b.start, 0)
  return { others, covered }
}
export const scenarios = [
  { name: 'GPU 往返', options: ['原始记录', '计算用时减半', '恢复预计传输'], target: 41, base: 72 },
  { name: 'CPU 分工', options: ['原始记录', 'A 用时减半', 'D 用时减半', '重新均分'], target: 48, base: 52 },
]
// Hypothetical additional observations consistent with the third sample, never inferred from totals.
export function teachingTrace(which: number, variant: number) {
  const rows: (string | number)[][] = []
  const add = (lane: string, stage: string, start: number, end: number, kind: Span['kind'] = 'work') =>
    rows.push([lane, stage, start, end, kind])
  add('主线程', '准备', 0, 12)
  if (which === 0) {
    const up = variant === 2 ? 5 : 18,
      kernel = variant === 1 ? 5 : 10,
      down = variant === 2 ? 5 : 23
    const a = 13 + up,
      b = a + kernel,
      c = b + down
    add('主线程', '提交', 12, 13)
    add('主线程', '等待设备', 13, c, 'wait')
    add('主线程', '输出', c, c + 8)
    add('传输', '上传', 13, a, 'copy')
    add('传输', '读回', b, c, 'copy')
    add('GPU', '计算', a, b)
  } else {
    const tasks = variant === 3 ? [18, 18, 18, 18] : [variant === 1 ? 7 : 14, 16, 20, variant === 2 ? 11 : 22]
    const last = 22 + Math.max(...tasks)
    add('主线程', '串行段', 12, 20)
    add('主线程', '派发', 20, 22)
    add('主线程', '等待汇合', 22, last, 'wait')
    add('主线程', '输出', last, last + 8)
    tasks.forEach((ms, i) => add('线程 ' + 'ABCD'[i], '分块 ' + 'ABCD'[i], 22, 22 + ms))
  }
  return [traceHeader, ...rows.map((r) => r.join(','))].join('\n')
}
export const traceNote = [
  [
    '传输预计 10 ms，记录里上传 18 ms、读回 23 ms。差距正好是 31 ms。主线程等待的 51 ms 已与设备工作重叠。',
    '把计算从 10 ms 降到 5 ms，全程只省 5 ms，仍长于多线程的 52 ms。还有 41 ms 在搬运数据。',
    '假设上下行各 80 MB，恢复到 16 GB/s 时各用 5 ms。全程回到 41 ms。这是待验证的目标，先检查带宽和重复复制。',
  ],
  [
    '四个分块合计 72 ms，同时开工要等最慢的 D 完成。D 比均分时多用 4 ms，主线程才能继续输出。',
    'A 提前 7 ms 完成，D 仍要 22 ms。所有分块都完成之后才能输出，所以全程没变。',
    'D 缩短了 11 ms，但现在要等 C 的 20 ms。全程只省 2 ms。接着试试改变分工。',
    '总工作量仍为 72 ms。假设可均分、没有额外开销，四块各需 18 ms，全程回到预计的 48 ms。',
  ],
]

export function traceReport(t: Trace, source: number, variant: number, raw: string) {
  const example = scenarios[source]
  return [
    '# 单次运行时间线',
    '',
    example ? '合成教学数据 · ' + example.name + ' · ' + example.options[variant] : '用户提供的单次记录',
    '',
    '- 首段到末段 ' + spanMS(t.elapsed),
    '- 跨轨工作与传输合计 ' + spanMS(t.work + t.copy),
    '- 等待合计 ' + spanMS(t.wait),
    '- 至少一条轨道在工作或传输 ' + spanMS(t.busy),
    '- 至少两条轨道在工作或传输 ' + spanMS(t.parallel),
    '- 同时工作或传输的轨道峰值 ' + t.peak,
    '',
    example
      ? traceNote[source][variant]
      : '请核实事件的时钟、范围和结果，改变一个条件后重复运行。时间重叠不能证明依赖关系。',
    '',
    '不同轨道可能重叠，不能直接用累计时长推算全程。未覆盖区间不能判定为空闲。单次轨迹不代表统计结论。',
    '',
    '## 起止记录（毫秒）',
    '',
    '```csv',
    raw.trim(),
    '```',
    '',
  ].join('\n')
}
