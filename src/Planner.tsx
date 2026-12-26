import { useState } from 'react'
import { ArrowLeft, Download, Lightbulb } from 'lucide-react'
import { Selector } from './scenes/Labs'
import { cases, engines, evaluatePlan, type Plan } from './estimation'
import { fmt } from './model'
import { key, useSaved } from './state'
import { Art } from './Art'

type Field = Exclude<keyof Plan, 'name'>
const groups: { title: string; detail: string; items: [Field, string, string][] }[] = [
  {
    title: '先定位耗时最多的代码',
    detail: '固定输入，用单线程运行。用计时器把准备、计算和输出分开，挑出想优化的那一段。',
    items: [
      ['total', '全程耗时', 'ms'],
      ['hot', '热点耗时', 'ms'],
    ],
  },
  {
    title: '估算 CPU 多核方案',
    detail: '只拆分热点中的独立工作，计入任务调度、锁等待、合并等新增时间。',
    items: [
      ['p', '热点内可并行比例', '%'],
      ['cores', '有效并行核数', '核'],
      ['cost', '新增开销', 'ms'],
    ],
  },
  {
    title: '估算 GPU 方案',
    detail: '用相同输入测试 GPU 算子。等待设备完成，再停止计时。传输量为输入与输出之和。',
    items: [
      ['kernel', 'GPU 计算', 'ms'],
      ['launch', '启动等额外开销', 'ms'],
      ['traffic', '总传输量', 'MB'],
      ['bw', '有效传输带宽', 'GB/s'],
    ],
  },
]
const format = (n: number) => (n === 0 ? '0' : n < 0.001 ? n.toExponential(2) : fmt(n, 3))
const time = (n: number) => format(n) + ' ms'
function results(plan: Plan) {
  try {
    return { data: evaluatePlan(plan) }
  } catch (e) {
    return { error: (e as Error).message }
  }
}
const strings = (p: Plan) => Object.fromEntries(Object.entries(p).map(([k, n]) => [k, String(n)]))
export function Planner({ close }: { close: () => void }) {
  const [stored, put] = useSaved(key + '.planner', cases[0])
  const [values, update] = useState(strings(stored))
  const plan = { ...stored }
  for (const { items } of groups)
    for (const [k] of items) plan[k] = values[k] === '' ? NaN : Number(values[k])
  const { data: r, error } = results(plan)
  const reset = (i: number) => {
    update(strings(cases[i]))
    put(cases[i])
  }
  const selected = cases.findIndex((c) => groups.every((g) => g.items.every(([k]) => c[k] === plan[k])))
  const change = (k: Field, v: string) => {
    update({ ...values, [k]: v })
    const next = { ...plan, [k]: v === '' ? NaN : Number(v) }
    if (results(next).data) put(next)
  }
  const guidance = !r
    ? ''
    : r.limit <= 0
      ? '即使省去传输，这个 GPU 方案也无法比更快的 CPU 方案更早完成。'
      : '保持其他参数不变，GPU 要胜过较快的 CPU 方案，总传输量需小于 ' + format(r.limit) + ' MB。'
  const report = () => {
    if (!r) return
    const lines = [
      '# 程序性能评估记录',
      '',
      selected < 0 ? '自填参数' : '示例参数 · ' + cases[selected].name,
      '',
      '以下是基于输入值的估算。请用相同的输入、精度和结果校验方式验证。',
      '',
      ...groups.flatMap((g) => [
        '## ' + g.title,
        '',
        ...g.items.map(([k, label, unit]) => '- ' + label + ' ' + plan[k] + ' ' + unit),
        '',
      ]),
      '## 预计端到端耗时',
      '',
      ...engines.map((name, i) => '- ' + name + ' ' + time(r.times[i])),
      '',
      guidance,
      '',
      '## 估算边界',
      '',
      '固定工作量，无阶段重叠。只替换一个热点，假设 CPU 各核心均匀分工，GPU 数据可装入显存。传输量用十进制 MB，带宽用 GB/s。',
      '',
      '## 交给编程助手的验证要求',
      '',
      '请先检查依赖关系与共享写入，说明哪里可以并行。保留原始单线程实现作基准，固定输入规模和随机种子。说明各阶段计时点并校验数值一致性。预热后重复运行至少 5 次，报告中位数、波动、峰值内存、硬件和软件环境。GPU 计时请同步，分别报告纯计算和含传输的全程时间。请保留真实测量数据，未运行的结果标为待测。',
    ]
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'BitLab-性能评估.md'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  return (
    <div className="planner fade">
      <button className="link" onClick={close}>
        <ArrowLeft size={17} />
        返回本机实测
      </button>
      <div className="page-heading">
        <div>
          <h1>评估我的程序</h1>
          <p>从一段耗时的代码入手，代入自己的计时和估算值，比较三种方案的全程用时。</p>
        </div>
        <Selector label="载入示例" list={cases.map((c) => c.name)} value={selected} on={reset} />
      </div>
      <div className="plan-grid">
        <div className="block plan-form">
          {groups.map((g, i) => (
            <section key={i}>
              <h3>
                {i + 1}　{g.title}
              </h3>
              <p>{g.detail}</p>
              <div>
                {g.items.map(([k, label, unit]) => (
                  <label key={k}>
                    {label}
                    <div>
                      <input
                        type="number"
                        aria-label={label}
                        min={0}
                        step={k === 'cores' ? 1 : 'any'}
                        value={values[k]}
                        onChange={(e) => change(k, e.target.value)}
                      />
                      <span>{unit}</span>
                    </div>
                  </label>
                ))}
              </div>
            </section>
          ))}
        </div>
        <div className="block prediction" aria-live="polite">
          <div className="subtop">
            <h2>预计端到端耗时</h2>
            <span className="small-label">{selected === -1 ? '自填参数' : '示例参数'}</span>
          </div>
          {!r ? (
            <div className="tip">{error}</div>
          ) : (
            <>
              <div className="timings">
                {r.times.map((t, i) => (
                  <div key={i}>
                    <div className="subtop">
                      <b>{engines[i]}</b>
                      <strong>{time(t)}</strong>
                    </div>
                    <div className="bar">
                      <i style={{ width: (100 * t) / Math.max(...r.times) + '%' }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="response">
                <div className="row">
                  <Art id={[2, 4, 5][r.winner]} />
                  <strong>
                    {engines.filter((_, i) => r.times[i] === r.fastest).join(' 与 ')} 最快
                    <br />
                    相对基线 {format(r.speed)}×
                  </strong>
                </div>
                {guidance}
              </div>
              <div className="breakdown">
                <b>拆开看耗时</b>
                <p>
                  保留其他阶段 {time(r.rest)}。多核方案另加 {time(r.multi - r.rest - plan.cost)} 的热点计算和{' '}
                  {time(plan.cost)} 的开销。GPU 另加 {time(plan.kernel)} 计算、{time(plan.launch)} 启动和{' '}
                  {time(r.transfer)} 传输。
                </p>
              </div>
              <div className="gate-desc">
                <Lightbulb size={17} />
                假设固定任务、负载均衡、阶段没有重叠，并且数据能放进显存。最终用相同输入和精度实测验证。
              </div>
              <button className="primary" onClick={report}>
                <Download size={17} />
                导出评估与验证清单
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
