import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Columns3,
  Download,
  MemoryStick,
  ListOrdered,
  RotateCcw,
  Check,
  CircleHelp,
} from 'lucide-react'
import { blankExperiments, intIn, type BudgetInput } from './advanced/engine'
import { ServingTimeline } from './ServingTimeline'
import { downloadText } from './download'
import {
  assumptions,
  fmtMs,
  inputRanges,
  letters,
  newServing,
  presetJobs,
  scenes,
  schedule,
  servingReport,
  strategies,
  summarizeStrategies,
  type RequestSpec,
  type Serving,
} from './serving'
import './serving.css'

const fields = ['arrival', 'prompt', 'output'] as const
const headers = ['到达 ms', '输入', '输出']
function RequestInput({
  id,
  k,
  value,
  update,
}: {
  id: number
  k: keyof RequestSpec
  value: number
  update: (n: number) => void
}) {
  const [draft, edit] = useState<string | null>(null)
  const [min, max] = inputRanges[k]
  const ok = (v: string) => v.length > 0 && intIn(Number(v), min, max)
  const invalid = draft !== null && !ok(draft)
  return (
    <label>
      <input
        type="number"
        aria-invalid={invalid}
        aria-label={'请求 ' + letters[id] + ' 的' + headers[fields.indexOf(k)]}
        min={min}
        max={max}
        step={1}
        value={draft ?? value}
        onChange={(e) => {
          const raw = e.target.value
          edit(raw)
          if (ok(raw)) update(Number(raw))
        }}
        onBlur={() => edit(null)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
        }}
      />
      {invalid && (
        <small role="alert">
          请输入 {min}–{max} 的整数，暂用 {value}
        </small>
      )}
    </label>
  )
}
function memoryEquals(a: BudgetInput, b: BudgetInput) {
  return (['params', 'layers', 'heads', 'dim', 'weightBits', 'kvBits', 'card', 'reserve'] as const).every(
    (k) => a[k] === b[k],
  )
}
type Props = {
  state?: Serving
  save: (s: Serving) => void
  memory: BudgetInput
  back: () => void
  budget: () => void
  paused: boolean
}
export function InferenceLab({ state, save, memory, back, budget, paused }: Props) {
  const s = useMemo(() => state ?? newServing(), [state])
  const patch = (diff: Partial<Serving>) => save({ ...s, ...diff })
  const [selected, pick] = useState(2),
    [notice, say] = useState('')
  const pair = useMemo(() => [false, true].map((continuous) => schedule({ ...s, continuous })), [s])
  const policy = Number(s.continuous),
    sim = pair[policy],
    m = s.memory
  const scene = scenes.findIndex((preset) =>
    preset.rows.every((row, id) => row.every((n, i) => s.jobs[id][fields[i]] === n)),
  )
  const change = (v: number) => patch({ continuous: v === 1 })
  const copy = (source: BudgetInput, note: string) => {
    patch({ memory: { ...source } })
    say(note)
  }
  const blocked = sim.jobs.filter((j) => j.blocked)
  return (
    <div className="fade sv-lab">
      <div className="page-heading">
        <div>
          <button className="link" onClick={back}>
            <ArrowLeft size={15} />
            返回知识手册
          </button>
          <h1>
            推理调度实验 <small>教学模拟</small>
          </h1>
          <p>四个人同时使用一个模型。先看看谁在等，再决定怎样安排下一批请求。</p>
        </div>
        <div className="sv-actions">
          <button
            className="secondary"
            onClick={() => {
              save(newServing())
              pick(2)
              say('已恢复示例模型和初始请求。')
            }}
          >
            <RotateCcw size={15} />
            重置实验
          </button>
          <button
            className="secondary"
            onClick={() => downloadText('BitLab-推理调度.md', servingReport(s), 'text/markdown')}
          >
            <Download size={15} />
            导出调度对照
          </button>
        </div>
      </div>
      <nav className="sv-jump" aria-label="调度实验快捷导航">
        {['时间线', '编排请求', '策略对照'].map((name, i) => (
          <button
            key={name}
            onClick={() => {
              const el = document.getElementById('sv-' + i)
              el?.focus({ preventScroll: true })
              el?.scrollIntoView({ block: 'start' })
            }}
          >
            {name}
          </button>
        ))}
      </nav>
      <div className="sv-grid">
        <section className="block sv-controls" id="sv-1" tabIndex={-1}>
          <h2>
            <ListOrdered size={20} />
            编排请求
          </h2>
          <div role="group" aria-label="请求样例" className="sv-segment">
            {scenes.map(({ name }, i) => (
              <button
                key={name}
                aria-pressed={i === scene}
                onClick={() => {
                  patch({ jobs: presetJobs(i) })
                  pick([2, 0, 1][i])
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <p>{scenes[scene]?.hint ?? '自定义请求。到达时间相同时，按 A 到 D 的顺序接收。'} </p>
          <div className="sv-matrix">
            <div aria-hidden>
              <small>请求</small>
              {headers.map((v) => (
                <small key={v}>{v}</small>
              ))}
            </div>
            {s.jobs.map((j, i) => (
              <div key={i}>
                <button
                  className="sv-key"
                  aria-label={`选中请求 ${letters[i]}`}
                  aria-pressed={selected === i}
                  onClick={() => pick(i)}
                >
                  {letters[i]}
                </button>
                {fields.map((k) => (
                  <RequestInput
                    key={k}
                    id={i}
                    k={k}
                    value={j[k]}
                    update={(n) => {
                      pick(i)
                      patch({ jobs: s.jobs.map((r, x) => (i === x ? { ...r, [k]: n } : r)) })
                    }}
                  />
                ))}
              </div>
            ))}
          </div>
          <small>输入和输出按 token 计。输出含首个 token。</small>
          <hr />
          <h2>
            <MemoryStick size={20} />
            单卡资源
          </h2>
          <div className="sv-options">
            <span>并发槽位</span>
            <div className="sv-segment" role="group" aria-label="并发槽位">
              {[1, 2, 3, 4].map((n) => (
                <button key={n} aria-pressed={n === s.slots} onClick={() => patch({ slots: n })}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div className="sv-options">
            <span>权重位宽</span>
            <div className="sv-segment" role="group" aria-label="模拟权重位宽">
              {[4, 8, 16, 32].map((n) => (
                <button
                  key={n}
                  aria-pressed={n === m.weightBits}
                  onClick={() => copy({ ...m, weightBits: n }, '仅修改模拟权重，原显存实验保持不变。')}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div className="sv-memory">
            <strong>
              {m.params}B · {m.card} GiB　KV 可容纳 {sim.maxTokens} token
            </strong>
            <p>
              {m.layers} 层 × {m.heads} KV 头 × {m.dim} 维 · KV {m.kvBits} bit
              <br />
              预留 {m.reserve} GiB · 每个 token 占 {sim.perToken.toLocaleString()} B
            </p>
            <div className="sv-actions">
              <button
                className="link"
                onClick={() => copy(memory, '已读取显存实验的模型和显卡，沿用这里的请求和槽位。')}
              >
                {memoryEquals(m, memory) && <Check size={14} />}读取显存配置
              </button>
              <button className="link" onClick={budget}>
                改配置
                <ArrowUpRight size={14} />
              </button>
            </div>
            <small role="status">{notice}</small>
          </div>
          {blocked.length > 0 && (
            <button className="sv-alert" onClick={() => pick(blocked[0].id)}>
              请求 {blocked.map((j) => letters[j.id]).join('、')} 超出容量，查看原因{' '}
              <ArrowUpRight size={16} />
            </button>
          )}
          {!memoryEquals(m, blankExperiments().budget) && (
            <button
              className="link"
              onClick={() => copy(blankExperiments().budget, '已恢复示例模型和显卡。')}
            >
              恢复示例显卡与模型
            </button>
          )}
        </section>
        <ServingTimeline
          key={JSON.stringify(s)}
          {...{ sim, selected, pick, paused, policy, change }}
          slots={s.slots}
        />
        <section className="block sv-compare" id="sv-2" tabIndex={-1}>
          <h2>
            <Columns3 size={19} />
            同一批请求，两种策略
          </h2>
          <div role="group" aria-label="对照调度结果">
            {pair.map((data, i) => (
              <button key={i} aria-pressed={i === policy} onClick={() => change(i)}>
                <span>
                  <strong>{strategies[i]}</strong>
                  <small>{i === 0 ? '整批结束后再接收' : '每步结束后可补位'}</small>
                </span>
                <span>
                  <small>平均 TTFT</small>
                  <b>{data.meanTTFT !== null ? fmtMs(data.meanTTFT) + ' ms' : '—'}</b>
                </span>
                <span>
                  <small>输出 token/s</small>
                  <b>{fmtMs(data.throughput)}</b>
                </span>
                <span>
                  <small>完成 / 总用时</small>
                  <b>
                    {data.completed.length}/4 · {fmtMs(data.elapsed)} ms
                  </b>
                </span>
              </button>
            ))}
          </div>
          <p>{summarizeStrategies(pair[0], pair[1])}</p>
        </section>
        <details className="block sv-notes">
          <summary>
            <CircleHelp size={17} />
            这些数值怎样算？
          </summary>
          <p>
            预填充一次读入提示词，得到第一个 token。之后解码每步为参与的请求各生成一个
            token。先到的请求若暂时放不下，后面的请求也会等。单独都放不下的请求在到达时拒绝。时间线按模拟时长绘制，播放则每步停留相同时间。
          </p>
          <p>
            TTFT 是从到达到首个 token 的时间，含排队。TPOT 是后续平均生成间隔，用最后和首个 token
            的返回时刻之差除以（输出数 − 1）。吞吐量用全部成功输出 token
            除以最早到达到所有请求处理完的秒数。均值只统计成功的请求。
          </p>
          <p>{assumptions}</p>
          <p>
            同一份权重只算一次。单 token 的 KV 字节数为 2 × 层数 × KV 头数 × 头维度 × KV 位宽 ÷
            8。读取「显存预算」只复制模型参数、卡容量与预留。这里的时长只演示调度机制，不能用来选购显卡或预测真实服务的速度。
          </p>
        </details>
      </div>
    </div>
  )
}
