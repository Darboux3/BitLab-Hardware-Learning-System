import { profileHint } from './profile'
import { useMemo, useState, useRef } from 'react'
import { Download, FileInput, Timer, Lightbulb, X, Upload, ArrowRight } from 'lucide-react'
import { TracePlayer } from './TracePlayer'
import {
  parseTrace,
  traceLimit,
  spanMS,
  teachingTrace,
  scenarios,
  traceHeader,
  traceNote,
  traceReport,
  unit,
  type Trace,
} from './trace'
import { downloadText } from './download'
import './trace.css'

const sources = [...scenarios.map((s) => s.name), '我的时间线']
function readText(raw: string) {
  try {
    return { data: parseTrace(raw) }
  } catch (error) {
    return { error: (error as Error).message }
  }
}

function TraceSummary({
  t,
  source,
  variant,
  set,
  raw,
}: {
  t: Trace
  source: number
  variant: number
  set: (n: number) => void
  raw: string
}) {
  const demo = scenarios[source]
  const saved = demo ? demo.base * unit - t.elapsed : 0
  const items = [
    ['工作与传输合计', spanMS(t.work + t.copy)],
    ['等待合计', spanMS(t.wait)],
    ['同时工作 ≥ 2 轨', spanMS(t.parallel)],
    ['并发峰值', t.peak + ' 轨'],
  ]
  return (
    <section id="tl-analysis" className="block tl-summary" tabIndex={-1}>
      <div className="subtop">
        <h2>
          <Timer size={19} /> 全程用时
        </h2>
        <strong>{spanMS(t.elapsed)}</strong>
      </div>
      {demo && (
        <div className="tl-estimate">
          预计 {demo.target} ms <span>原始 {demo.base} ms</span>
          <b>{saved ? '少用 ' + spanMS(saved) : variant ? '全程不变' : '第 3 轮'}</b>
        </div>
      )}
      <div className="tl-metrics">
        {items.map(([label, val]) => (
          <div key={label}>
            {label}
            <b>{val}</b>
          </div>
        ))}
      </div>
      {demo ? (
        <div className="tl-try">
          <h3>
            <Lightbulb size={16} /> {source === 0 ? '如果只优化计算呢？' : '先加速哪个线程？'}
          </h3>
          <div role="group" aria-label="改变运行条件">
            {demo.options.map((s, i) => (
              <button key={s} aria-pressed={i === variant} onClick={() => set(i)}>
                {s}
              </button>
            ))}
          </div>
          <p role="status">{traceNote[source][variant]}</p>
        </div>
      ) : (
        <p>
          有工作或传输的区间合并后共 {spanMS(t.busy)}。其余 {spanMS(t.elapsed - t.busy)}{' '}
          可能在等待，也可能缺少记录。时间重叠本身不能证明谁在等谁。
        </p>
      )}
      <details>
        <summary>为什么合计不等于全程？</summary>
        <p>
          全程从第一段开始到最后一段结束。横轴已把最早的起点设为
          0。工作和传输按轨道累加，等待单列。并发只统计同一时刻在工作或传输的轨道，不能当作核心占用率。
        </p>
        <p>
          示例将阶段排在同一时间轴。实际 CPU 和 GPU
          时钟需先对齐。只有知道依赖和资源限制，才能预测改变一个阶段后全程如何变化。
        </p>
      </details>
      <button
        className="secondary"
        onClick={() =>
          downloadText('BitLab-运行时间线.md', traceReport(t, source, variant, raw), 'text/markdown')
        }
      >
        <Download size={16} />
        导出时间线笔记
      </button>
    </section>
  )
}

export function TraceLab({
  source,
  change,
  paused,
  visit,
}: {
  source: number
  change: (n: number) => void
  paused: boolean
  visit: number
}) {
  const [choice, choose] = useState({ source, visit, n: 0 })
  const variant = source === choice.source && visit === choice.visit ? choice.n : 0
  const [text, set] = useState('')
  const [warn, error] = useState('')
  const [reading, wait] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const ticket = useRef(0)
  const demo = scenarios[source]
  const raw = demo ? teachingTrace(source, variant) : text
  const { data, error: message } = useMemo(() => readText(raw), [raw])
  const select = (i: number) => {
    if (i !== source) {
      choose({ source: i, visit, n: 0 })
      change(i)
    }
  }
  const show = demo || (!reading && !warn)
  const jump = (index: number) => {
    const target = document.getElementById(index ? 'tl-analysis' : 'tl-chart')
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'start' })
  }
  const update = (s: string) => {
    ticket.current++
    wait(false)
    error('')
    set(s)
  }
  async function load(blob: File) {
    const id = ++ticket.current
    if (blob.name.toLowerCase().endsWith('.cpuprofile')) {
      wait(false)
      error(profileHint)
      return
    }
    wait(true)
    error('')
    try {
      if (blob.size > traceLimit) throw Error('文件超过 64 KiB，请截取与问题相关的轨道。')
      const value = await blob.text()
      if (ticket.current === id) set(value)
    } catch {
      if (ticket.current === id)
        error(
          blob.size > traceLimit
            ? '文件超过 64 KiB，请截取与问题相关的轨道。'
            : '读取失败，请用 UTF-8 重新保存。',
        )
    } finally {
      if (ticket.current === id) wait(false)
    }
  }
  return (
    <div className="tl-lab fade">
      <div className="tl-intro">
        <div className="tl-source" role="group" aria-label="时间线来源">
          {sources.map((s, i) => (
            <button key={s} aria-pressed={i === source} onClick={() => select(i)}>
              {s}
            </button>
          ))}
        </div>
        <span>
          {demo
            ? '教学模拟 · 为第 3 轮补充的一种可能情形，无法从总时间反推。'
            : '只读一次运行，时间需基于同一时钟。数据在本地处理，离开评估页后清空。'}
        </span>
      </div>
      {!demo && (
        <section className="block tl-input">
          <div>
            <div className="subtop">
              <h2>
                <FileInput size={18} /> 阶段记录
              </h2>
              <button className="link" onClick={() => update('')}>
                <X size={15} />
                清空记录
              </button>
            </div>
            <textarea
              aria-label="阶段记录表"
              spellCheck={false}
              rows={5}
              value={text}
              placeholder={traceHeader + '\n主线程,准备,0,2,work\n主线程,等待,2,7,wait\n线程 A,计算,2,7,work'}
              onChange={(e) => update(e.target.value)}
            />
            <div className="tl-files">
              <input
                type="file"
                hidden
                ref={file}
                aria-label="时间线文件"
                accept=".csv,.tsv,.txt"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void load(f)
                  e.target.value = ''
                }}
              />
              <button className="secondary" onClick={() => file.current?.click()}>
                <Upload size={15} />
                导入时间线
              </button>
              <button
                className="link"
                onClick={() => downloadText('BitLab-阶段记录.csv', traceHeader + '\n', 'text/csv')}
              >
                <Download size={15} />
                下载阶段模板
              </button>
            </div>
            {reading ? (
              <p role="status">读取中…</p>
            ) : warn || (!data && text.trim()) ? (
              <p role="alert">{warn || message}</p>
            ) : data ? (
              <p role="status">
                已载入 {data.tracks.length} 条轨道，共 {data.events.length} 个阶段。
              </p>
            ) : null}
          </div>
          <div className="tl-recipe">
            <h3>从自己的程序开始</h3>
            <p>
              一行一个阶段，依次写轨道名、阶段名、开始与结束的相对毫秒数、类别。类别用 work 表示工作，copy
              表示传输，wait 表示等待。
            </p>
            <p>
              支持逗号与制表符，最多 8 轨、128 段、64
              KiB。并行任务分轨，同一轨道不能重叠。只保留一层计时，避免父子事件重复。
            </p>
            <details>
              <summary>用本机四个线程采一次</summary>
              <p>
                使用 Node.js 24，在项目根目录运行下方命令，把生成的 CSV
                导入这里。它会先预热两轮，再记录一次图像处理任务并校验输出。
              </p>
              <code>node examples/measure-program.mjs --trace trace.csv</code>
            </details>
          </div>
        </section>
      )}
      {show && data ? (
        <div className="tl-layout">
          <div className="tl-mobile">
            <b>全程 {spanMS(data.elapsed)}</b>
            <button className="link" onClick={() => jump(1)}>
              查看分析 <ArrowRight size={16} />
            </button>
          </div>
          <TracePlayer key={raw} data={data} paused={paused} />
          <TraceSummary
            t={data}
            source={source}
            variant={variant}
            set={(n) => choose({ source, visit, n })}
            raw={raw}
          />
          <div className="tl-mobile">
            <button className="link" onClick={() => jump(0)}>
              回看时间线 <ArrowRight size={16} />
            </button>
          </div>
        </div>
      ) : (
        !demo &&
        !text.trim() &&
        !warn && (
          <button className="link" onClick={() => select(1)}>
            还没采样？先试试 CPU 分工 <ArrowRight size={16} />
          </button>
        )
      )}
    </div>
  )
}
