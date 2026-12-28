import { useState, useEffect, useRef } from 'react'
import {
  BookOpen,
  ChevronRight,
  ArrowRight,
  Clock3,
  RotateCcw,
  Maximize,
  Minimize,
  Play,
  Pause,
  SkipForward,
  SkipBack,
  FlaskConical,
  ClipboardCheck,
  Lightbulb,
  Check,
  CheckCircle2,
  Trophy,
  X,
  Info,
  ArrowUpRight,
} from 'lucide-react'
import { course } from './course'
import { defaults, frames, gates, gateOut, pad, seq, type V, type SceneProps } from './model'
import { done, type Progress } from './state'
import { Board } from './scenes/Board'
import { Interactive, Readout } from './scenes/Interactive'
import { Mascot } from './Art'

type LabProps = {
  menu: () => void
  planner: () => void
  pipeline: () => void
  isModal: boolean
  id: number
  p: Progress
  save: (patch: Partial<Progress>) => void
  next: () => void
  book: () => void
  shop: () => void
  bench: () => void
  ring: () => void
}
function Truth({ v, set }: { v: V; set: SceneProps['set'] }) {
  const g = gates[v.gate]
  return (
    <div className="truth">
      <div className="subtop">
        <b>真值表</b>
        <span>
          <i />
          当前输入
        </span>
      </div>
      <div className="matrix">
        <div className="tr head">
          <span>输入 A</span>
          {v.gate !== 3 && <span>输入 B</span>}
          <span>输出 Y</span>
        </div>
        {seq(v.gate === 3 ? 2 : 4).map((i) => {
          const a = v.gate === 3 ? i : i >> 1,
            b = i & 1,
            output = gateOut({ gate: v.gate, a, b })
          const active = a === v.a && (v.gate === 3 || v.b === b)
          return (
            <button
              className={'tr' + (active ? ' marked' : '')}
              key={i}
              aria-pressed={active}
              title={'应用此行 · ' + g.en}
              onClick={() => set(v.gate === 3 ? { a } : { a, b })}
            >
              <span>{a}</span>
              {v.gate !== 3 && <span>{b}</span>}
              <span>{output}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
function Gates({ v, set }: SceneProps) {
  return (
    <div className="gate-select">
      <div className="segment">
        {gates.map(({ name, en }, i) => (
          <button key={en} aria-pressed={i === v.gate} onClick={() => set({ gate: i })}>
            {name}
            <small>{en}</small>
          </button>
        ))}
      </div>
      <div className="gate-desc">
        <Lightbulb size={17} strokeWidth="2.2" />
        <span>{gates[v.gate].desc}</span>
      </div>
    </div>
  )
}
function Quiz({ id, p, save, ring, next, changeTab }: LabProps & { changeTab: (t: number) => void }) {
  const [choice, choose] = useState(-1)
  const [review, reviewAt] = useState(-1)
  const [answered, check] = useState(false)
  const [solved, record] = useState(-1)
  const idx = review >= 0 ? review : solved >= 0 ? solved : p.quiz
  const complete = idx >= 3
  if (complete)
    return (
      <div className="success-page fade">
        <div className="award">
          <Trophy size={40} />
          {seq(12).map((i) => (
            <span key={i} style={{ transform: 'rotate(' + i * 30 + 'deg)' }}>
              <i style={{ animationDelay: (i % 3) * 0.08 + 's' }} />
            </span>
          ))}
        </div>
        <h2>{done(p) ? '本章通关！' : '测验全部答对！'}</h2>
        <p>
          {done(p)
            ? id === 7
              ? '已完成最后一章，打开学习记录查看你的成就。'
              : '带着刚才的发现，继续下一章吧。'
            : '再完成 ' + (3 - p.tasks) + ' 项动手任务，就能点亮这章。'}
        </p>
        <div className="review">
          {course[id].quiz.map(([q], i) => (
            <button key={i} onClick={() => reviewAt(i)}>
              <CheckCircle2 size={16} />
              <span>{q}</span>
              <ChevronRight size={14} />
            </button>
          ))}
        </div>
        <button className="primary" onClick={() => (done(p) ? next() : changeTab(1))}>
          {done(p) ? (id === 7 ? '查看学习记录' : '进入下一章') : '继续动手实验'}
          <ArrowRight size={18} />
        </button>
      </div>
    )
  const [prompt, options, right, explain] = course[id].quiz[idx]
  const hit = choice === right
  const checked = answered || review >= 0
  const submit = () => {
    if (!checked) {
      if (choice < 0) return
      check(true)
      if (hit) {
        record(idx)
        save({ quiz: idx + 1 })
        ring()
      } else save({ miss: p.miss.map((n, i) => (i === idx ? n + 1 : n)) })
    } else if (review >= 0) {
      reviewAt(-1)
    } else {
      if (hit) record(-1)
      choose(-1)
      check(false)
    }
  }
  return (
    <div className="quiz col grow fade" key={idx}>
      <Meter count={idx} label={review >= 0 ? '回顾' : '问题'} />
      <h2>{prompt}</h2>
      <div className="options">
        {options.map((opt, i) => (
          <button
            key={i}
            disabled={checked}
            aria-pressed={choice === i}
            className={
              checked
                ? review >= 0 || hit
                  ? i === right
                    ? 'right'
                    : ''
                  : choice === i
                    ? 'wrong'
                    : ''
                : choice === i
                  ? 'selected'
                  : ''
            }
            onClick={() => choose(i)}
          >
            <b>{'ABC'[i]}</b>
            <span>{opt}</span>
            {checked && i === right && (hit || review >= 0) && <Check size={18} />}
          </button>
        ))}
      </div>
      {checked && (
        <div role="status" className={'response ' + (!hit && review < 0 ? 'caution' : '')}>
          <strong>{review >= 0 ? '解题思路' : hit ? '答对了！' : '再想一想'}</strong>
          {explain}
        </div>
      )}
      <button className="primary push" disabled={!checked && choice === -1} onClick={submit}>
        {review >= 0
          ? '返回测验结果'
          : !checked
            ? '提交答案'
            : !hit
              ? '再试一次'
              : idx === 2
                ? '完成测验'
                : '下一题'}{' '}
        <ArrowRight size={18} />
      </button>
    </div>
  )
}
function Meter({ count, label }: { count: number; label: string }) {
  return (
    <div className="task-meter">
      {label} {pad(count + 1)} / 03{' '}
      <div>
        {seq(3).map((i) => (
          <i className={i <= count ? 'active' : ''} key={i} />
        ))}
      </div>
    </div>
  )
}
function Practice({
  id,
  p,
  save,
  next,
  shop,
  bench,
  ring,
  set,
  changeTab,
  preview,
}: LabProps & { preview: boolean } & Pick<SceneProps, 'set'> & { changeTab: (t: number) => void }) {
  const [hint, give] = useState(false)
  const [feedback, respond] = useState(0)
  const [redo, repeat] = useState(-1)
  const [successAt, record] = useState(-1)
  const idx = redo >= 0 ? redo : successAt >= 0 ? successAt : p.tasks
  const tasks = course[id].tasks
  if (idx === 3)
    return (
      <div className="success-page fade">
        <Mascot size={70} happy />
        <h2>三项实验全部完成！</h2>
        <p>点击下方任意任务可以重新挑战。</p>
        <div className="review">
          {tasks.map(([name], i) => (
            <button key={i} onClick={() => repeat(i)}>
              <CheckCircle2 size={17} />
              {name}
              <ChevronRight size={17} />
            </button>
          ))}
        </div>
        {id < 2 && (
          <button className="link" onClick={shop}>
            去电路工坊自由搭建 <ArrowUpRight size={16} />
          </button>
        )}
        {id >= 4 && (
          <button className="link" onClick={bench}>
            {id === 4 ? '测一条线程扩展曲线' : '进入本机实测'} <ArrowUpRight size={16} />
          </button>
        )}
        <button className="primary" onClick={() => (done(p) ? next() : changeTab(2))}>
          {done(p) ? (id === 7 ? '查看学习记录' : '进入下一章') : '开始随堂测验'}
          <ArrowRight size={18} />
        </button>
      </div>
    )
  const [title, instruction, tip, match, explain] = tasks[idx]
  const ok = match(p.v)
  const submit = () => {
    if (feedback === 1) {
      record(-1)
      repeat(-1)
      respond(0)
      give(false)
    } else {
      respond(ok ? 1 : -1)
      if (ok) {
        if (redo < 0) {
          record(idx)
          save({ tasks: idx + 1 })
        }
        ring()
      }
    }
  }
  return (
    <div className="practice col grow fade" key={idx}>
      <Meter count={idx} label="实验" />
      <h2>{title}</h2>
      <p>{instruction}</p>
      {id === 0 && <Gates v={p.v} set={set} />}
      <div className="practice-info">
        {id === 0 ? (
          <>
            <span>A = {p.v.a}</span>
            <span>B = {p.v.gate === 3 ? '–' : p.v.b}</span>
            <b>输出 Y = {gateOut(p.v)}</b>
          </>
        ) : (
          <Readout v={p.v} id={id} compact />
        )}
      </div>
      {feedback === 1 ? (
        <div role="status" className="response">
          <strong className="success-text">
            <CheckCircle2 size={17} /> 实验成功！
          </strong>
          {explain}
        </div>
      ) : (
        <>
          <button className="link" onClick={() => give(!hint)}>
            <Lightbulb size={17} />
            {hint ? '收起提示' : '需要一点提示？'}
          </button>
          {hint && <p className="tip">{tip}</p>}
          {feedback === -1 && (
            <div role="status" className={'response ' + (ok ? '' : 'caution')}>
              {ok ? '参数已匹配，可以再次验证。' : '还没达到目标。请核对实验条件，再试一次。'}
            </div>
          )}
        </>
      )}
      {preview && <p className="tip">正在预览。点演示说明旁的对号采用这一步，或点叉号恢复原设置。</p>}
      <button className="primary push" disabled={preview} onClick={submit}>
        {feedback === 1 ? (redo >= 0 ? '返回实验结果' : idx === 2 ? '完成实验' : '下一个实验') : '验证结果'}{' '}
        {feedback === 1 ? <ArrowRight size={18} /> : <CheckCircle2 size={18} />}
      </button>
    </div>
  )
}
export function Lab(props: LabProps) {
  const { p, id, save, book } = props
  const { tab } = p
  const l = course[id]
  const [expanded, expand] = useState(false)
  const [index, step] = useState(-1)
  const [running, play] = useState(false)
  const [rate, speed] = useState(1)
  const [resetKey, reset] = useState(0)
  const panel = useRef<HTMLDivElement>(null)
  const demo = frames(id, p.v)
  const v = { ...p.v }
  for (let j = 0; j <= index; j++) Object.assign(v, demo[j].state)
  const [hidden, visibility] = useState(document.hidden)
  useEffect(() => {
    const update = () => visibility(document.hidden)
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  const changeTab = (tab: number) => {
    save({ tab })
    stop()
  }
  useEffect(() => {
    if (panel.current) panel.current.scrollTop = 0
  }, [tab, p.quiz, p.tasks])
  const stop = () => {
    play(false)
    step(-1)
  }
  const set = (patch: V) => {
    stop()
    save({ v: { ...v, ...patch } })
  }
  const resetScene = () => {
    reset((x) => x + 1)
    stop()
    save({ v: { ...defaults[id] } })
  }
  const jump = (to: number) => step(Math.max(0, Math.min(demo.length - 1, to)))
  const toggle = () => {
    if (!running && (index === -1 || index === demo.length - 1)) jump(0)
    play(!running)
  }
  useEffect(() => {
    if (!running || props.isModal || hidden) return
    const timer = window.setTimeout(
      () => (index < demo.length - 1 ? jump(index + 1) : play(false)),
      (id === 3 ? 1550 : 2700) / rate,
    )
    return () => window.clearTimeout(timer)
  })
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') expand(false)
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [])
  return (
    <div className={'lesson-layout' + (expanded ? ' expanded' : '')}>
      <section className="lab" aria-label="交互实验台">
        <div className="paper" />
        <CircuitBorder />
        <div className="lab-top">
          <div>
            <div className="eyebrow">
              <button className="chapter-pill" title="切换章节" onClick={props.menu}>
                第 {pad(id + 1)} 章<ChevronRight size={13} />
              </button>
              <i />
              <Clock3 size={14} />
              {l.time} 分钟
            </div>
            <h1>{l.title}</h1>
            {index !== -1 ? (
              <div className="caption" role="status">
                <span className="mono">
                  {index + 1}/{demo.length}
                </span>
                {demo[index].caption}
                <button
                  className="adopt-preview"
                  title="采用这一步"
                  aria-label="采用这一步"
                  onClick={() => set({})}
                >
                  <Check size={16} />
                </button>
                <button aria-label="关闭演示说明" title="恢复演示前的设置" onClick={stop}>
                  <X size={16} />
                </button>
              </div>
            ) : (
              <p>{l.lead}</p>
            )}
          </div>
          <div className="tools">
            <button className="icon" title="重置实验台" aria-label="重置实验台" onClick={resetScene}>
              <RotateCcw />
            </button>
            <button
              className="icon"
              title={expanded ? '退出专注' : '专注模式'}
              aria-label={expanded ? '退出专注' : '专注模式'}
              onClick={() => expand(!expanded)}
            >
              {expanded ? <Minimize /> : <Maximize />}
            </button>
          </div>
        </div>
        <div className="stage" key={resetKey}>
          {id === 0 ? <Board v={v} set={set} /> : <Interactive id={id} v={v} set={set} />}
        </div>
        <div className="lab-bottom">
          <div className="player">
            <button className="play" onClick={toggle}>
              {running ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
              {running
                ? '暂停演示'
                : index >= 0 && index < demo.length - 1
                  ? '继续演示'
                  : index < 0
                    ? '播放演示'
                    : '重新演示'}
            </button>
            <button
              className="mini"
              aria-label="上一步"
              disabled={index < 1}
              onClick={() => {
                play(false)
                jump(index - 1)
              }}
            >
              <SkipBack size={16} fill="currentColor" />
            </button>
            <div className="ticks" aria-label="演示步骤">
              {demo.map((_, i) => (
                <button
                  key={i}
                  title={'第 ' + (i + 1) + ' 步'}
                  aria-label={'演示步骤 ' + (i + 1)}
                  aria-current={i === index ? 'step' : undefined}
                  className={i <= index ? 'lit' : ''}
                  onClick={() => {
                    play(false)
                    jump(i)
                  }}
                >
                  <i />
                </button>
              ))}
            </div>
            <button
              className="mini"
              aria-label="下一步"
              disabled={index === demo.length - 1}
              onClick={() => {
                play(false)
                jump(index + 1)
              }}
            >
              <SkipForward size={16} fill="currentColor" />
            </button>
            <span className="divider" />
            <button
              className="speed"
              title="切换演示倍速"
              onClick={() => speed(rate === 1 ? 1.5 : rate === 1.5 ? 2 : rate === 2 ? 0.5 : 1)}
            >
              {rate}×
            </button>
          </div>
        </div>
      </section>
      <aside className="sidebar">
        <nav className="tabs" aria-label="本章内容">
          {[BookOpen, FlaskConical, ClipboardCheck].map((Icon, i) => (
            <button
              key={i}
              aria-pressed={tab === i}
              className={tab === i ? 'active' : ''}
              onClick={() => changeTab(i)}
            >
              <Icon size={17} />
              {['概念学习', '动手实验', '随堂测验'][i]}
              {i > 0 && (i === 1 ? p.tasks : p.quiz) === 3 && <Check size={13} />}
            </button>
          ))}
        </nav>
        <div className="pane" ref={panel} key={tab}>
          {tab === 0 ? (
            <div className="concept col grow fade">
              <div className="subtop">
                <h2>{l.question}</h2>
                <button title="本章知识手册" className="info" aria-label="本章知识手册" onClick={book}>
                  <Info size={17} />
                </button>
              </div>
              <p>{l.intro}</p>
              {id === 0 ? (
                <>
                  <Gates v={v} set={set} />
                  <Truth v={v} set={set} />
                </>
              ) : (
                <>
                  <Readout id={id} v={v} />
                  {id === 2 ? (
                    <button className="read-more" onClick={props.pipeline}>
                      <ArrowUpRight size={17} />
                      探索 CPU 流水线
                    </button>
                  ) : id === 7 ? (
                    <button className="read-more" onClick={props.planner}>
                      <ArrowUpRight size={17} />
                      评估我的程序
                    </button>
                  ) : (
                    <button className="read-more" onClick={book}>
                      <BookOpen size={16} />
                      深入了解 · {l.terms[0][0]}
                      <ChevronRight size={15} />
                    </button>
                  )}
                </>
              )}
              <button className="primary push" onClick={() => changeTab(1)}>
                {p.tasks === 3 ? '回顾动手实验' : p.tasks ? '继续动手实验' : '开始动手实验'}
                <ArrowRight size={18} />
              </button>
            </div>
          ) : tab === 1 ? (
            <Practice {...props} preview={index >= 0} p={{ ...p, v }} set={set} changeTab={changeTab} />
          ) : (
            <Quiz {...props} changeTab={changeTab} />
          )}
        </div>
      </aside>
    </div>
  )
}
function CircuitBorder() {
  return (
    <svg className="circuit-border" width="100%" height="100%" aria-hidden>
      <defs>
        <g id="track" fill="none" stroke="currentColor" strokeWidth="1.15">
          <path d="M0 0h47l24 24h66m-126-24 16 16h16l25 25h56m-73-41 18 18h36l14-14h73" />
          <circle cx="137" cy="24" r="3.6" />
          <circle cx="124" cy="41" r="2.7" />
          <circle cx="192" cy="4" r="2.8" />
        </g>
      </defs>
      <use
        href="#track"
        x="0"
        y="0"
        transform="translate(0 0)"
        style={{ transformOrigin: 'center', transform: 'translate(12%,0)' }}
      />
      <g style={{ transformOrigin: 'right bottom', transform: 'rotate(180deg) translate(0, 11px)' }}>
        <use href="#track" x="100%" y="100%" />
      </g>
      <g style={{ transformOrigin: 'left bottom', transform: 'scale(1,-1) translate(0, 14px)' }}>
        <use href="#track" y="100%" />
      </g>
    </svg>
  )
}
