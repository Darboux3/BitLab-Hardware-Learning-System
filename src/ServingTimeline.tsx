import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Activity, ArrowRightToLine } from 'lucide-react'
import {
  letters,
  phaseNames,
  fmtMs,
  endOf,
  longestGap,
  ttft,
  tpot,
  strategies,
  type Schedule,
  type Step,
  type Run,
} from './serving'

const names = (ids: number[]) => ids.map((i) => letters[i]).join('、')
const reasons = { memory: '队首所需的 KV 放不下', batch: '固定批次要等本批全部结束', slot: '槽位已满' }
function explain(e: Step | undefined, sim: Schedule) {
  if (!e)
    return sim.completed.length
      ? `处理结束，输出 ${sim.tokens} 个 token。点击任意一行检查等待与生成间隔。`
      : '没有请求能单独放入显存。先检查模型、预留和请求长度。'
  if (e.phase === 'idle') return '当前没有可处理的请求，时钟前进到下一个到达时刻。'
  const paused = e.active.filter((i) => !e.emit.includes(i))
  const first =
    e.phase === 'prefill'
      ? `读取 ${names(e.emit)} 的输入，步末各给出第一个 token。`
      : `${names(e.emit)} 各生成一个 token。`
  const held = paused.length ? `${names(paused)} 暂停生成。` : ''
  const queue = e.cause ? `${reasons[e.cause]}，${names(e.waiting)} 等待。` : ''
  return first + held + queue
}
const scale = (v: number, start: number, duration: number) =>
  (duration ? (100 * (v - start)) / duration : 0) + '%'
function Lane({
  r,
  sim,
  time,
  selected,
  onClick,
}: {
  r: Run
  sim: Schedule
  time: number
  selected: boolean
  onClick: () => void
}) {
  const pos = (v: number) => scale(v, sim.first, sim.elapsed)
  const count = r.generated.filter((t) => t <= time).length
  const received = r.arrival <= time
  const status = !received
    ? '未到达'
    : r.blocked
      ? '超出容量'
      : r.start > time
        ? '排队中'
        : !count
          ? '读入中'
          : count === r.output
            ? '已完成'
            : '生成中'
  const bars = sim.steps.filter((e) => e.active.includes(r.id))
  return (
    <button
      className="sv-lane"
      onClick={onClick}
      aria-label={`查看请求 ${letters[r.id]}`}
      aria-pressed={selected}
    >
      <span className="sv-key">{letters[r.id]}</span>
      <span className="sv-strip" aria-hidden>
        {r.blocked ? (
          <i className="sv-rejected" style={{ left: `clamp(0%, ${pos(r.arrival)}, 100% - 18px)` }}>
            ×
          </i>
        ) : (
          <>
            <i
              className="sv-queue"
              style={{ left: pos(r.arrival), right: scale(sim.time - r.start, 0, sim.elapsed) }}
            />
            {bars.map((e) => (
              <i
                key={e.start}
                className={e.emit.includes(r.id) ? 'sv-' + e.phase : 'sv-hold'}
                style={{ left: pos(e.start), right: scale(sim.time - e.end, 0, sim.elapsed) }}
              />
            ))}
            {r.generated.map((t) => (
              <i key={t} className={'sv-pip' + (t === time ? ' now' : '')} style={{ left: pos(t) }} />
            ))}
          </>
        )}
        <span className="sv-future" style={{ left: pos(time) }} />
        <span className="sv-now" style={{ left: pos(time) }} />
      </span>
      <span className="sv-out" title={status}>
        <b>{r.blocked ? '—' : count + '/' + r.output}</b>
        <small>{status}</small>
      </span>
    </button>
  )
}
function Detail({ r, sim, jump }: { r: Run; sim: Schedule; jump: (n: number) => void }) {
  const shortage = sim.weight + sim.reserve > sim.capacity
  return (
    <div className="sv-detail">
      <div className="subtop">
        <strong>
          请求 {letters[r.id]} · {r.blocked ? '无法接收' : '整段回看'}
        </strong>
        {!r.blocked && (
          <button className="link" onClick={() => jump(sim.steps.findIndex((e) => e.start === r.start))}>
            <ArrowRightToLine size={15} />
            跳到接收时刻
          </button>
        )}
      </div>
      {r.blocked ? (
        <p role="status">
          {shortage
            ? '权重和预留已超过显存。先改用更低位宽的权重或更大的显卡。'
            : `需要 ${r.demand} 个 KV 位置，整张卡只能提供 ${sim.maxTokens} 个。该请求在到达时被拒绝，不会堵住后续任务。`}
        </p>
      ) : (
        <>
          <div className="sv-readings">
            <div>
              <small>首个 token · TTFT</small>
              <b>{fmtMs(ttft(r))} ms</b>
            </div>
            <div>
              <small>平均间隔 · TPOT</small>
              <b>{r.output > 1 ? fmtMs(tpot(r)) + ' ms' : '—'}</b>
            </div>
            <div>
              <small>最长输出间隔</small>
              <b>{r.output > 1 ? fmtMs(longestGap(r)) + ' ms' : '—'}</b>
            </div>
            <div>
              <small>端到端耗时</small>
              <b>{fmtMs(endOf(r) - r.arrival)} ms</b>
            </div>
          </div>
          <p>
            从 {fmtMs(r.arrival)} ms 到达算起，排队 {fmtMs(r.start - r.arrival)} ms，再用{' '}
            {fmtMs(r.generated[0] - r.start)} ms 预填充，首个 token 在 {fmtMs(r.generated[0])} ms 返回。
            {r.output === 1 ? '只生成一次，没有相邻间隔。' : ''}
          </p>
        </>
      )}
    </div>
  )
}

type TimelineProps = {
  sim: Schedule
  slots: number
  policy: number
  change: (v: number) => void
  paused: boolean
  selected: number
  pick: (id: number) => void
}
export function ServingTimeline({ sim, slots, policy, change, paused, selected, pick }: TimelineProps) {
  const [frame, setFrame] = useState(0),
    [running, run] = useState(false),
    [fast, speed] = useState(false)
  const [hidden, setHidden] = useState(document.hidden)
  const last = sim.steps.length
  const step: Step | undefined = sim.steps[frame]
  const now = step?.start ?? sim.time
  const jump = (v: number) => {
    run(false)
    setFrame(v)
  }
  useEffect(() => {
    const changed = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', changed)
    return () => document.removeEventListener('visibilitychange', changed)
  }, [])
  useEffect(() => {
    if (!running || paused || hidden) return
    if (frame >= last) {
      run(false)
      return
    }
    const timer = setTimeout(() => setFrame((n) => n + 1), fast ? 270 : 900)
    return () => clearTimeout(timer)
  }, [running, frame, fast, hidden, last, paused])
  return (
    <section className="block sv-board" id="sv-0" tabIndex={-1} aria-label="推理请求时间线">
      <div className="sv-head">
        <h2>
          <Activity size={20} />
          推理时间线
        </h2>
        <div role="group" aria-label="调度策略" className="sv-segment">
          {strategies.map((name, i) => (
            <button
              key={name}
              aria-pressed={i === policy}
              onClick={() => {
                if (i !== policy) change(i)
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <div className="sv-legend">
        <span>
          <i className="sv-queue" />
          排队
        </span>
        <span>
          <i className="sv-prefill" />
          预填充
        </span>
        <span>
          <i className="sv-decode" />
          解码
        </span>
        <span>
          <i className="sv-hold" />
          让出计算
        </span>
        <span>◆ 返回 token</span>
      </div>
      <div className="sv-track">
        <div className="sv-ticks" aria-hidden>
          {[0, 0.25, 0.5, 0.75, 1].map((k) => (
            <span key={k}>
              {fmtMs(sim.first + sim.elapsed * k)}
              {k === 1 ? ' ms' : ''}
            </span>
          ))}
        </div>
        {sim.jobs.map((r) => (
          <Lane
            key={r.id}
            {...{ r, sim }}
            time={now}
            selected={selected === r.id}
            onClick={() => pick(r.id)}
          />
        ))}
      </div>
      <div className="sv-rail">
        <button className="secondary" aria-label="回到调度起点" onClick={() => jump(0)}>
          <RotateCcw size={15} />
        </button>
        <button
          className="secondary"
          disabled={!frame}
          aria-label="上一个调度步骤"
          onClick={() => jump(frame - 1)}
        >
          <ChevronLeft size={17} />
        </button>
        <button
          className="primary"
          disabled={!last}
          onClick={() => {
            if (!step) setFrame(0)
            run(!running)
          }}
        >
          {running ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
          {running ? '暂停调度' : !step && last ? '重播调度' : '播放调度'}
        </button>
        <button
          className="secondary"
          disabled={!step}
          aria-label="下一个调度步骤"
          onClick={() => jump(frame + 1)}
        >
          <ChevronRight size={17} />
        </button>
        <input
          type="range"
          aria-label="调度进度"
          aria-valuetext={`已执行 ${frame} 步，当前 ${fmtMs(now)} 毫秒`}
          min={0}
          max={last}
          value={frame}
          disabled={!last}
          onChange={(ev) => jump(Number(ev.target.value))}
        />
        <button className="secondary" aria-label="快速播放" aria-pressed={fast} onClick={() => speed(!fast)}>
          {fast ? '快放' : '常速'}
        </button>
      </div>
      <div className="sv-event">
        <div>
          <b>{step ? `${frame + 1} / ${last}　${phaseNames[step.phase]}` : '已结束'}</b>
          <strong>
            {fmtMs(now)}
            {step ? ' → ' + fmtMs(step.end) : ''} ms
          </strong>
        </div>
        <p role="status" aria-live={running ? 'off' : 'polite'}>
          {explain(step, sim)}
        </p>
        <div className="sv-reserve">
          <span>
            槽位 {step?.active.length ?? 0}/{slots}
          </span>
          <span className="sv-meter">
            <i style={{ width: scale(step?.reserved ?? 0, 0, sim.maxTokens) }} />
          </span>
          <span>
            KV 预留 {step?.reserved ?? 0} / {sim.maxTokens}
          </span>
        </div>
      </div>
      <Detail r={sim.jobs[selected]} jump={jump} sim={sim} />
    </section>
  )
}
