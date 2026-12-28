import { blankExperiments, budget, budgetOK, intIn, objectLike, type BudgetInput } from './advanced/engine.ts'

export const strategies = ['固定批次', '连续批处理']
export const letters = 'ABCD'
export interface RequestSpec {
  arrival: number
  prompt: number
  output: number
}
export const inputRanges = { arrival: [0, 500], prompt: [1, 1048576], output: [1, 64] } as const
export interface Serving {
  memory: BudgetInput
  slots: number
  continuous: boolean
  jobs: RequestSpec[]
}
export const scenes = [
  {
    name: '长短交错',
    hint: 'B 只有 4 个输出。它提前结束时，C 能马上用空出的槽位吗？',
    rows: [
      [0, 512, 18],
      [0, 256, 4],
      [6, 256, 8],
      [13, 512, 5],
    ],
  },
  {
    name: '长文到达',
    hint: 'C 带来一段长文。对照 A 的最慢出字间隔，看看提前接收 C 的代价。',
    rows: [
      [0, 128, 18],
      [0, 128, 3],
      [4, 6144, 4],
      [8, 256, 5],
    ],
  },
  {
    name: '显存紧张',
    hint: '每条请求总长 4096。先增加槽位，再降低权重位宽，哪一步能让两个请求同时运行？',
    rows: [
      [0, 4080, 16],
      [0, 4092, 4],
      [0, 4088, 8],
      [0, 4090, 6],
    ],
  },
]
export const presetJobs = (index: number): RequestSpec[] =>
  scenes[index].rows.map(([arrival, prompt, output]) => ({ arrival, prompt, output }))
export const newServing = (): Serving => ({
  memory: blankExperiments().budget,
  slots: 2,
  continuous: true,
  jobs: presetJobs(0),
})
const within = (r: RequestSpec, k: keyof RequestSpec) =>
  intIn(r[k], ...(inputRanges[k] as readonly [number, number]))
export function servingOK(s: Serving) {
  return (
    objectLike(s) &&
    objectLike(s.memory) &&
    budgetOK(s.memory) &&
    intIn(s.slots, 1, 4) &&
    typeof s.continuous === 'boolean' &&
    Array.isArray(s.jobs) &&
    s.jobs.length === 4 &&
    s.jobs.every((r) => objectLike(r) && within(r, 'arrival') && within(r, 'prompt') && within(r, 'output'))
  )
}

export interface Run extends RequestSpec {
  id: number
  demand: number
  blocked: boolean
  start: number
  generated: number[]
}
export interface Step {
  start: number
  end: number
  phase: 'prefill' | 'decode' | 'idle'
  // Index sets refer to ABCD. During prefill active includes previously running requests.
  active: number[]
  emit: number[]
  waiting: number[]
  cause: 'memory' | 'batch' | 'slot' | null
  reserved: number
}
export const endOf = (j: Run) => j.generated.at(-1)!
export const ttft = (j: Run) => j.generated[0] - j.arrival
export const tpot = (j: Run) => (j.output > 1 ? (endOf(j) - j.generated[0]) / (j.output - 1) : null)
export const longestGap = (j: Run) =>
  j.output > 1 ? Math.max(...j.generated.slice(1).map((t, i) => t - j.generated[i])) : null
export const phaseNames = { idle: '等待到达', prefill: '预填充', decode: '逐步解码' }
export const assumptions =
  '教学时钟（ms）按每批 1 + 新输入 token 总数 ÷ 256 计算预填充并产出首个 token，按每步 3 + 0.5 × 活跃数计算解码。接收时为整段输入与计划输出预留 KV，完成即释放。单卡串行执行两阶段，严格先来先服务，整段预填充优先。省略分块、抢占、前缀共享、网络和设备差异。'
export function schedule(s: Serving) {
  const { maxTokens, perToken, capacity, weight, reserve } = budget({ ...s.memory, batch: 1, tokens: 1 })
  const jobs: Run[] = s.jobs.map((job, id) => {
    const demand = job.prompt + job.output
    return { ...job, id, demand, blocked: demand > maxTokens, start: -1, generated: [] }
  })
  const pending = jobs.filter((j) => !j.blocked).sort((a, b) => a.arrival - b.arrival || a.id - b.id)
  const first = Math.min(...jobs.map((j) => j.arrival)),
    last = Math.max(...jobs.map((j) => j.arrival))
  let time = first,
    active: Run[] = []
  const steps: Step[] = []
  const ids = (rows: Run[]) => rows.map((j) => j.id)
  // A request that cannot fit alone is refused on arrival, so it cannot block the rest.
  // Each pass advances to the next arrival or emits at least one token.
  while (pending.length || active.length || time < last) {
    let reserved = active.reduce((n, j) => n + j.demand, 0)
    const group: Run[] = []
    const locked = active.length > 0 && !s.continuous
    while (
      !locked &&
      pending.length &&
      pending[0].arrival <= time &&
      active.length < s.slots &&
      pending[0].demand + reserved <= maxTokens
    ) {
      const j = pending.shift()!
      j.start = time
      group.push(j)
      active.push(j)
      reserved += j.demand
    }
    const waiting = ids(pending.filter((j) => j.arrival <= time))
    const cause = !waiting.length ? null : active.length >= s.slots ? 'slot' : locked ? 'batch' : 'memory'
    const emit = group.length ? group : active
    const phase = group.length ? 'prefill' : active.length ? 'decode' : 'idle'
    const end = group.length
      ? time + 1 + group.reduce((n, j) => n + j.prompt, 0) / 256
      : active.length
        ? time + 3 + active.length / 2
        : (pending[0]?.arrival ?? last)
    steps.push({ start: time, end, phase, active: ids(active), emit: ids(emit), reserved, waiting, cause })
    time = end
    for (const job of emit) job.generated.push(time)
    active = active.filter((j) => j.generated.length < j.output)
  }
  const completed = jobs.filter((j) => !j.blocked)
  const tokens = completed.reduce((n, j) => n + j.output, 0)
  const elapsed = time - first
  const meanTTFT = completed.length ? completed.reduce((n, j) => n + ttft(j), 0) / completed.length : null
  const throughput = completed.length ? (tokens * 1000) / elapsed : null
  return {
    jobs,
    steps,
    first,
    time,
    elapsed,
    completed,
    tokens,
    meanTTFT,
    throughput,
    capacity,
    weight,
    reserve,
    maxTokens,
    perToken,
    peak: Math.max(0, ...steps.map((e) => e.reserved)),
  }
}
export type Schedule = ReturnType<typeof schedule>
export const fmtMs = (n: number | null) =>
  n === null ? '—' : n > 0 && n < 0.01 ? '<0.01' : String(Number(n.toFixed(2)))
export function summarizeStrategies(a: Schedule, b: Schedule) {
  if (!a.completed.length) return '所有请求都放不下。先检查权重和 KV 预算，再比较调度。'
  const scope = a.completed.length === 4 ? '' : '有请求被拒绝。以下只比较可完成的相同请求。'
  const diff = a.meanTTFT! - b.meanTTFT!
  const gaps = a.completed
    .map((j) => ({ id: j.id, extra: (longestGap(b.jobs[j.id]) ?? 0) - (longestGap(j) ?? 0) }))
    .sort((x, y) => y.extra - x.extra)
  const downside =
    gaps[0].extra > 0 ? `但 ${letters[gaps[0].id]} 最长的相邻输出间隔增加了 ${fmtMs(gaps[0].extra)} ms。` : ''
  if (!diff && a.elapsed === b.elapsed && !downside)
    return scope + '两种策略的平均首个 token 等待和总用时相同。检查有没有空位、排队请求和剩余 KV 同时出现。'
  return (
    scope +
    `连续批处理让平均首个 token 等待时间${diff === 0 ? '保持不变' : (diff > 0 ? '缩短 ' : '延长 ') + fmtMs(Math.abs(diff)) + ' ms'}，总用时${a.elapsed === b.elapsed ? '相同' : (a.elapsed > b.elapsed ? '少 ' : '多 ') + fmtMs(Math.abs(a.elapsed - b.elapsed)) + ' ms'}。` +
    downside
  )
}
export function servingReport(s: Serving) {
  const m = s.memory,
    pair = [false, true].map((continuous) => schedule({ ...s, continuous }))
  const lines = [
    '# BitLab · 推理调度对照（模拟）',
    '',
    assumptions,
    '',
    `${m.params}B / 权重 ${m.weightBits} bit / KV ${m.kvBits} bit / ${m.layers} 层 × ${m.heads} 个 KV 头 × ${m.dim} 维 / ${m.card} GiB / 预留 ${m.reserve} GiB / ${s.slots} 个槽位 / KV 可用 ${pair[0].maxTokens} token`,
    '',
    summarizeStrategies(pair[0], pair[1]),
    '',
    'TTFT 从到达到收到第一个 token，TPOT 取之后相邻 token 的平均间隔。总吞吐为完成的输出 token 数除以从最早到达到全部处理完毕的时长。横线表示不适用。时间单位均为 ms。',
  ]
  pair.forEach((result, i) => {
    lines.push(
      '',
      '## ' + strategies[i],
      '',
      `完成 ${result.completed.length}/4，经过 ${fmtMs(result.elapsed)} ms，平均 TTFT ${fmtMs(result.meanTTFT)} ms，吞吐 ${fmtMs(result.throughput)} token/s，峰值预留 ${result.peak} token。`,
      '',
      '| 请求 | 到达 | 输入 | 输出目标 | 等待 | 预填充 | TTFT | TPOT | 最大间隔 | 完成时刻 |',
      '|---|---|---|---|---|---|---|---|---|---|',
    )
    for (const j of result.jobs) {
      const metrics = j.blocked
        ? ['容量不足', '—', '—', '—', '—', '—']
        : [j.start - j.arrival, j.generated[0] - j.start, ttft(j), tpot(j), longestGap(j), endOf(j)].map(
            fmtMs,
          )
      lines.push('| ' + [letters[j.id], j.arrival, j.prompt, j.output, ...metrics].join(' | ') + ' |')
    }
  })
  return lines.join('\n') + '\n'
}
