import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  ChevronUp,
  ChevronDown,
  Lightbulb,
  Play,
  Pause,
  StepBack,
  StepForward,
  ChevronsRight,
  RotateCcw,
  ArrowUpRight,
  Cpu,
  Activity,
} from 'lucide-react'
import {
  initialPipe,
  schedule,
  stageNames,
  stages,
  observe,
  phase,
  stalling,
  advance,
  dependencyError,
  move,
  goals,
  type PipeState,
  type PlanTrace,
} from './pipeline'
import { fmt, pad, seq } from './model'
import './pipeline.css'

type Props = {
  state?: PipeState
  save: (s: PipeState) => void
  back: () => void
  register: () => void
  core: () => void
  paused: boolean
  ring: () => void
}
const stageDetail = [
  '取指 IF　从指令存储器读下一条指令。',
  '译码 ID　辨认操作并读取寄存器。发现数据还没准备好时先等待。',
  '执行 EX　用 ALU 计算结果或访存地址。前一拍已有的结果可以转发到这里。',
  '访存 MEM　A 在这里拿到内存中的值。加法不读内存，也经过这个位置。',
  '写回 WB　结果进入目标寄存器。这里约定先写回再译码读取。',
]
const badges = ['12 拍', '9 拍', '8 拍']

function Timeline({ plan, cycle, seek }: { plan: PlanTrace; cycle: number; seek: (n: number) => void }) {
  const ticks = seq(plan.cycles).map((i) => i + 1)
  return (
    <div className="pipe-time">
      <div className="subtop">
        <h3>指令时序</h3>
        <span>点拍号回看　·　橙色格正在等待</span>
      </div>
      <table aria-label="每拍的指令阶段">
        <thead>
          <tr>
            <th scope="col">拍</th>
            {ticks.map((c) => (
              <th key={c} scope="col">
                <button
                  aria-label={'查看第 ' + c + ' 拍'}
                  aria-current={c === cycle ? 'step' : undefined}
                  onClick={() => seek(c)}
                >
                  {c}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {plan.rows.map((r) => (
            <tr key={r.id}>
              <th scope="row">
                <b className={'pipe-id i-' + r.id}>{r.id}</b>
              </th>
              {ticks.map((c) => {
                const i = phase(r, c),
                  waiting = stalling(r, c),
                  held = i === 0 && c > r.fetch
                const label = waiting ? '译码等待' : held ? '取指保持' : i === -1 ? '空' : stages[i]
                return (
                  <td
                    key={c}
                    data-current={c === cycle}
                    className={i === -1 ? '' : waiting ? 'waiting' : held ? 'held' : 'advancing'}
                    title={r.id + ' · 第 ' + c + ' 拍 · ' + label}
                  >
                    {i !== -1 && (
                      <>
                        <span>{waiting ? '等待' : held ? '保持' : stageNames[i]}</span>
                        <small>{waiting ? '等' : held ? '留' : stages[i][0]}</small>
                      </>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
export function PipelineLab({ state = initialPipe, save, back, register, core, paused, ring }: Props) {
  const { order, cycle, forward, seen } = state
  const plan = schedule(order, forward),
    moment = observe(plan, cycle, forward),
    done = cycle === plan.cycles
  const [playing, run] = useState(false)
  const [message, notify] = useState('')
  const [hint, tip] = useState(false)
  const [focus, inspect] = useState(-1)
  const [hidden, visibility] = useState(document.hidden)
  const completed = goals.filter((_, i) => seen & (1 << i)).length
  useEffect(() => {
    const update = () => visibility(document.hidden)
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  function go(c: number, keepRunning = false) {
    const next = advance(state, { cycle: c })
    if (next.seen !== seen) ring()
    if (!keepRunning || c === plan.cycles) run(false)
    notify('')
    inspect(-1)
    save(next)
  }
  useEffect(() => {
    if (!playing || paused || hidden || done) return
    const timer = setTimeout(() => go(cycle + 1, true), 1100)
    return () => clearTimeout(timer)
  })
  function change(patch: Partial<Pick<PipeState, 'order' | 'forward'>>) {
    run(false)
    const error = dependencyError(patch.order ?? order)
    notify(error)
    if (error) return
    inspect(-1)
    save(advance(state, { ...patch, cycle: 1 }))
  }
  const jump = (key: string) => {
    const target = document.getElementById(key)
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'start' })
  }
  const others = seq(4).map((i) => moment.retired.find((r) => r.dst === i + 1))
  return (
    <div className="pipe-page fade">
      <div className="subtop">
        <button className="link" onClick={back}>
          <ArrowLeft size={15} />
          返回知识手册
        </button>
        <button className="link" onClick={core}>
          第 03 章 · CPU 指令
          <ArrowRight size={15} />
        </button>
      </div>
      <div className="page-heading">
        <div>
          <h1>CPU 流水线</h1>
          <p>同一个核心可以让多条指令的不同阶段重叠。试着消除等待，让四条指令更早算出同一个结果。</p>
        </div>
        <button className="secondary" onClick={() => change({ forward: false, order: 'ABCD' })}>
          <RotateCcw size={15} />
          恢复原始配置
        </button>
      </div>
      <div className="pipe-layout">
        <nav className="pipe-quick" aria-label="流水线快捷导航">
          <button onClick={() => jump('pipe-board')}>
            <Activity size={16} />
            查看时序
          </button>
          <b>
            {plan.cycles} 拍 · {plan.stalls} 停顿
          </b>
          <button onClick={() => jump('pipe-console')}>
            <Cpu size={16} />
            调度指令
          </button>
        </nav>
        <section id="pipe-board" tabIndex={-1} className="block pipe-board" aria-label="五级流水线实验台">
          <div className="subtop">
            <h2>
              <Cpu size={19} />第 {pad(cycle)} / {pad(plan.cycles)} 拍
            </h2>
            <div className="pipe-totals">
              <span>
                总停顿 <b>{plan.stalls} 拍</b>
              </span>
              <span>
                全程 IPC <b>{fmt(plan.ipc)}</b>
              </span>
            </div>
          </div>
          <div className="pipe-chip">
            <div className="pipe-belt">
              {stages.map((name, i) => {
                const row = moment.active[i]
                const waiting = i === 1 && moment.stalled
                const bubble = i === 2 && moment.bubble
                return (
                  <button
                    className={waiting ? 'stalled' : bubble ? 'bubble' : ''}
                    key={i}
                    aria-label={'查看阶段 ' + name}
                    aria-pressed={focus === i}
                    onClick={() => {
                      run(false)
                      inspect(focus === i ? -1 : i)
                    }}
                  >
                    <span>
                      {name} <small>{stageNames[i]}</small>
                    </span>
                    {row ? (
                      <b className={'pipe-id i-' + row.id} key={row.id}>
                        {row.id}
                      </b>
                    ) : (
                      <b key="idle" className="pipe-empty">
                        {bubble ? '空泡' : '·'}
                      </b>
                    )}
                    <small>
                      {waiting
                        ? '等数据'
                        : i === 0 && row && cycle > row.fetch
                          ? '保持'
                          : row
                            ? i === 4
                              ? 'R' + row.dst + '=' + row.value
                              : i === 2 && moment.passed.length
                                ? '转发'
                                : row.id === 'A'
                                  ? 'LOAD'
                                  : 'ADD'
                            : bubble
                              ? '停顿'
                              : '空闲'}
                    </small>
                  </button>
                )
              })}
            </div>
            <div className="pipe-registers">
              <span>寄存器</span>
              {others.map((r, i) => (
                <div key={i} className={r?.write === cycle ? 'updated' : ''}>
                  R{i + 1} <b>{r?.value ?? '–'}</b>
                </div>
              ))}
            </div>
          </div>
          <div className={'pipe-say' + (moment.stalled && focus === -1 ? ' wait' : '')} role="status">
            <Activity size={18} />
            {focus >= 0 ? stageDetail[focus] : moment.message}
          </div>
          <div className="pipe-controls">
            <button
              className="ax-play"
              onClick={() => {
                if (playing) {
                  run(false)
                  return
                }
                if (done) go(1, true)
                notify('')
                inspect(-1)
                run(true)
              }}
            >
              {playing ? <Pause size={14} /> : <Play size={14} />}
              {playing ? '暂停播放' : done ? '重新播放' : '播放时序'}
            </button>
            <button
              className="ax-prev"
              aria-label="上一拍"
              disabled={cycle <= 1}
              onClick={() => go(cycle - 1)}
            >
              <StepBack size={17} />
            </button>
            <button className="ax-prev" aria-label="下一拍" disabled={done} onClick={() => go(cycle + 1)}>
              <StepForward size={17} />
            </button>
            <input
              type="range"
              min={1}
              max={plan.cycles}
              aria-label="当前拍号"
              value={cycle}
              onChange={(e) => go(+e.target.value)}
            />
            <button className="ax-text" disabled={done} onClick={() => go(plan.cycles)}>
              运行到底
              <ChevronsRight size={16} />
            </button>
          </div>
          <Timeline plan={plan} cycle={cycle} seek={go} />
          <p className="pipe-key">
            横向看一条指令走过哪些阶段，竖向看同一拍有哪些工作。点击上方任一阶段，可暂停并查看解释。
          </p>
        </section>
        <aside id="pipe-console" tabIndex={-1} className="block pipe-console">
          <div className="subtop">
            <h2>调度四条指令</h2>
            <span className="ax-counter">单核 · 单发射</span>
          </div>
          <p>初始内存 M[x] 为 7，寄存器 R5 为 4。上下移动指令，注意先产生数据才能使用。</p>
          <div className="pipe-program">
            {plan.rows.map((op, i) => (
              <div key={op.id} className={moment.stalled?.id === op.id ? 'waiting' : ''}>
                <b className={'pipe-id i-' + op.id}>{op.id}</b>
                <span>
                  <code>{op.code}</code>
                  <small>
                    {op.label}　·　{op.wait ? '等 ' + op.wait + ' 拍' : '不等待'}
                  </small>
                </span>
                <button
                  aria-label={'上移指令 ' + op.id}
                  disabled={i === 0}
                  onClick={() => change({ order: move(order, i, -1) })}
                >
                  <ChevronUp size={18} />
                </button>
                <button
                  aria-label={'下移指令 ' + op.id}
                  disabled={i === 3}
                  onClick={() => change({ order: move(order, i, 1) })}
                >
                  <ChevronDown size={18} />
                </button>
              </div>
            ))}
          </div>
          {message && (
            <div className="tip" role="alert">
              {message}
            </div>
          )}
          <div className="pipe-switch">
            <div>
              <b>结果转发</b>
              <small>让数据直接送到需要它的执行单元</small>
            </div>
            <button
              role="switch"
              aria-label="结果转发"
              aria-checked={forward}
              onClick={() => change({ forward: !forward })}
            >
              <i />
              {forward ? '开' : '关'}
            </button>
          </div>
          <div className="pipe-goals">
            <div className="subtop">
              <h3>验证同一结果</h3>
              <span>
                {completed} / {goals.length}
              </span>
            </div>
            {goals.map((goal, i) => (
              <div key={i} className={seen & (1 << i) ? 'completed' : ''}>
                {seen & (1 << i) ? <CheckCircle2 size={16} /> : <Circle size={16} />}
                <span>{goal}</span>
                <b>{seen & (1 << i) ? badges[i] : '—'}</b>
              </div>
            ))}
            {completed === 3 ? (
              <div role="status" className="response">
                三次写回 R4 都是 16。时钟周期相同的前提下，这段程序从 12 拍变为 8 拍，加速 1.5 倍。
              </div>
            ) : (
              <>
                <button className="link" onClick={() => tip(!hint)}>
                  <Lightbulb size={15} />
                  {hint ? '收起提示' : '为什么打开转发还要等？'}
                </button>
                {hint && (
                  <p className="tip">
                    A 到访存结束才能拿到 7。紧跟着的 B 需要等一拍。试着让独立的 C 移到 A 与 B
                    之间，在等待期间做有用的计算。
                  </p>
                )}
              </>
            )}
          </div>
        </aside>
      </div>
      <section className="block pipe-reading">
        <h2>从指令走回程序</h2>
        <div>
          <section>
            <h3>延迟与吞吐</h3>
            <p>
              每条指令仍要经过五个阶段。理想情况下，四条按序发出的指令共用 5 + 3 = 8 拍。IPC
              为完成的指令数除以总拍数，短程序还包含填充和排空流水线的时间。
            </p>
          </section>
          <section>
            <h3>写后读依赖</h3>
            <p>
              B 要读 A 生成的
              R1，这是写后读依赖（RAW）。关闭转发时，本模型允许同一拍先写回再读取。开启转发时，运算结果在执行结束后可用，读取的数据在访存结束后才可用。
            </p>
          </section>
          <section>
            <h3>这是单核内的重叠</h3>
            <p>
              这里假设顺序执行、访存一拍、指令与数据分开访问。只演示数据依赖，忽略分支和资源冲突。真实 CPU
              可能乱序执行或每拍发出多条指令。重排真实程序还应检查内存依赖和副作用。
            </p>
          </section>
        </div>
        <div className="row">
          <button className="link" onClick={register}>
            回看时钟与寄存器
            <ArrowRight size={16} />
          </button>
          <a
            href="https://browncs1952y.github.io/notes/pipelined_cpu_3.html"
            target="_blank"
            rel="noreferrer"
          >
            Brown · 数据冒险与转发
            <ArrowUpRight size={15} />
          </a>
        </div>
      </section>
    </div>
  )
}
