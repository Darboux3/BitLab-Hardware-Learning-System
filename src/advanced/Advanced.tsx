import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Check,
  BookOpen,
  X,
  Pin,
  Monitor,
  FlaskConical,
  ClipboardCheck,
} from 'lucide-react'
import { Art } from '../Art'
import { pad } from '../model'
import { topics } from './course'
import { mastered, taskStart, resetLab, type Study, type ExtraProgress } from './study'
import type { Experiments } from './engine'
import { tutorial } from './explain'
import { RegisterPanel } from './Register'
import { MatrixPanel } from './Matrix'
import { CounterPanel } from './Counter'
import { WarpPanel } from './Warp'
import { BudgetPanel } from './Budget'
import { reference, pinLab } from './comparison'
import { Comparison } from './ComparisonPanel'
import { Guide, Reading } from './Guide'

export const icons = [2, 3, 4, 5, 7]
type Props = {
  study: Study
  save: Dispatch<SetStateAction<Study>>
  choose: (i: number) => void
  go: (i: number) => void
  bench: () => void
  pipeline: () => void
  inference: () => void
  paused: boolean
  ring: () => void
}
export function Advanced(props: Props) {
  const { study, choose } = props,
    id = study.current
  const row = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = row.current,
      btn = el?.children[id] as HTMLElement | undefined
    if (el && btn) el.scrollLeft = btn.offsetLeft - (el.clientWidth - btn.offsetWidth) / 2
  }, [id])
  return (
    <div className="advanced">
      <nav className="ax-list" aria-label="进阶实验路线" ref={row}>
        {topics.map((t, i) => (
          <button key={i} aria-current={i === id ? 'step' : undefined} onClick={() => choose(i)}>
            <Art id={icons[i]} />
            <span>
              <small>
                LAB {pad(i + 1)}　·　{study.scores[i].quiz + study.scores[i].tasks}/5
              </small>
              <b>{t.name}</b>
            </span>
            {mastered(study.scores[i], i) && <Check size={16} />}
          </button>
        ))}
      </nav>
      <Experiment {...props} key={id} />
      <Reading id={id} pipeline={props.pipeline} />
    </div>
  )
}
function Experiment({ inference, study, save, choose, go, bench, paused, ring }: Props) {
  const { current: id } = study,
    t = topics[id],
    progress = study.scores[id]
  const [frame, seek] = useState(-1)
  const [auto, animate] = useState(false)
  const [challenge, onChallenge] = useState<number | null>(null)
  const [hidden, visibility] = useState(document.hidden)
  useEffect(() => {
    const onChange = () => visibility(document.hidden)
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])
  const blocked = paused || hidden
  const jumpTo = (guide: boolean) => {
    requestAnimationFrame(() => {
      const target = document.getElementById(guide ? 'lab-guide' : 'lab-panel')
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'start' })
    })
  }
  const [running, run] = useState(false)
  const [epoch, bump] = useState(0)
  const frames = useMemo(() => tutorial(id), [id])
  // Playback is a preview. Only an explicit adoption or changing a control writes the frame.
  const preview = frame >= 0
  const labs = preview ? { ...study.labs, ...frames[frame].patch } : study.labs
  const fixed = reference(study, id)
  const patch = (values: Partial<ExtraProgress>) =>
    save((prev) => ({
      ...prev,
      scores: prev.scores.map((old, i) => (i === id ? { ...old, ...values } : old)),
    }))
  const stop = () => {
    run(false)
    seek(-1)
    animate(false)
  }
  const jump = (n: number) => {
    animate(false)
    seek(n)
  }
  const adopt = () => {
    stop()
    save((prev) => ({ ...prev, labs }))
  }
  useEffect(() => {
    if (!running || blocked) return
    if (frame >= frames.length - 1) {
      run(false)
      return
    }
    const timer = setTimeout(() => seek((k) => k + 1), 2850)
    return () => clearTimeout(timer)
  }, [frame, running, blocked, frames.length])
  const currentStep = labs.matrix.step
  useEffect(() => {
    if (!auto || blocked) return
    if (currentStep >= 64) {
      animate(false)
      return
    }
    const timer = setTimeout(
      () =>
        save((prev) => ({
          ...prev,
          labs: { ...prev.labs, matrix: { ...prev.labs.matrix, step: currentStep + 1 } },
        })),
      240,
    )
    return () => clearTimeout(timer)
  }, [auto, blocked, currentStep, save])
  const sequence = () => {
    if (auto) {
      animate(false)
      return
    }
    stop()
    save((prev) => ({
      ...prev,
      labs: { ...labs, matrix: { ...labs.matrix, step: currentStep >= 64 ? 0 : currentStep } },
    }))
    animate(true)
  }
  function bind<K extends keyof Experiments>(k: K) {
    return {
      v: labs[k],
      update: (patch: Partial<Experiments[K]>) => {
        stop()
        save((prev) => ({ ...prev, labs: { ...labs, [k]: { ...labs[k], ...patch } } }))
      },
    }
  }
  function reset(task?: number) {
    stop()
    bump((n) => n + 1)
    if (task !== undefined && window.matchMedia('(max-width:900px)').matches) jumpTo(false)
    save((prev) => ({
      ...prev,
      labs: task === undefined ? resetLab(prev.labs, id) : taskStart(prev.labs, id, task),
    }))
  }
  const change = (tab: number) => {
    if (tab === progress.tab) return
    stop()
    patch({ tab })
  }
  const next = () => (id < topics.length - 1 ? choose(id + 1) : bench())
  return (
    <div className="ax-layout">
      <div className="ax-quick">
        <nav aria-label="实验快捷导航">
          <button onClick={() => jumpTo(false)}>
            <Monitor size={15} />
            操作台
          </button>
          {[BookOpen, FlaskConical, ClipboardCheck].map((Icon, i) => (
            <button
              key={i}
              aria-pressed={progress.tab === i}
              onClick={() => {
                change(i)
                jumpTo(true)
              }}
            >
              <Icon size={15} />
              {['原理', '挑战', '小测'][i]}
            </button>
          ))}
        </nav>
        {challenge !== null && progress.tab === 1 && !preview && (
          <button className="ax-goal" onClick={() => jumpTo(true)}>
            <b>{t.tasks[challenge].check(labs) ? '目标' : '可验证'}</b>
            <span>{t.tasks[challenge].goal}</span>
            <ChevronRight size={16} />
          </button>
        )}
      </div>
      <section
        id="lab-panel"
        tabIndex={-1}
        className={'block ax-lab ax-lab-' + id}
        aria-label={t.name + '实验台'}
      >
        <button className="ax-skip" onClick={() => jumpTo(true)}>
          跳到讲解和挑战
        </button>
        <div className="ax-head">
          <div className="subtop">
            <button
              className="link"
              onClick={() => go(t.link)}
              aria-label={'关联主线 · 第 ' + pad(t.link + 1) + ' 章'}
            >
              <BookOpen size={14} />
              <span className="ax-main-word">关联主线 · </span>第 {pad(t.link + 1)} 章
            </button>
            <div className="ax-actions">
              {!preview && (
                <button
                  className="ax-pin"
                  title="保存一组输入，改动后比较结果"
                  onClick={() => {
                    animate(false)
                    save((prev) => pinLab(prev, id, 'save'))
                  }}
                >
                  <Pin size={14} />
                  {fixed ? '更新对照' : '固定对照'}
                </button>
              )}
              <button
                className="ax-play"
                onClick={() => {
                  if (!running && (frame < 0 || frame === frames.length - 1)) jump(0)
                  run(!running)
                }}
              >
                {running ? <Pause size={13} /> : <Play size={13} />}
                {running
                  ? '暂停演示'
                  : frame < 0
                    ? '播放演示'
                    : frame === frames.length - 1
                      ? '重新演示'
                      : '继续演示'}
              </button>
              <button className="icon" title="重置实验台" aria-label="重置进阶实验台" onClick={() => reset()}>
                <RotateCcw size={15} />
              </button>
            </div>
          </div>
          <h1>{t.title}</h1>
          {frame < 0 ? (
            <p>{t.intro}</p>
          ) : (
            <>
              <div className="ax-caption">
                <span role="status">
                  {frame + 1}/{frames.length}　{frames[frame].caption}
                </span>
                <div>
                  <button
                    aria-label="上一步"
                    disabled={frame === 0}
                    onClick={() => {
                      run(false)
                      jump(frame - 1)
                    }}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    aria-label="下一步"
                    disabled={frame === frames.length - 1}
                    onClick={() => {
                      run(false)
                      jump(frame + 1)
                    }}
                  >
                    <ChevronRight size={16} />
                  </button>
                  <button aria-label="关闭演示说明" title="恢复演示前的设置" onClick={stop}>
                    <X size={15} />
                  </button>
                </div>
              </div>
              <div className="ax-adopt">
                <span>演示预览 · 手动操作会接着这一步</span>
                <div>
                  <button onClick={adopt}>采用这一步</button>
                  <button onClick={stop}>恢复我的设置</button>
                </div>
              </div>
            </>
          )}
          {fixed && !preview && (
            <Comparison
              id={id}
              before={fixed}
              now={labs}
              swap={() => {
                stop()
                bump((n) => n + 1)
                save((prev) => pinLab(prev, id, 'swap'))
              }}
              clear={() => save((prev) => pinLab(prev, id, 'clear'))}
            />
          )}
        </div>
        <div key={epoch} className="ax-machine">
          {id === 0 ? (
            <RegisterPanel {...bind('reg')} />
          ) : id === 1 ? (
            <MatrixPanel {...bind('matrix')} auto={auto} sequence={sequence} />
          ) : id === 2 ? (
            <CounterPanel {...bind('counter')} />
          ) : id === 3 ? (
            <WarpPanel {...bind('warp')} />
          ) : (
            <>
              <BudgetPanel {...bind('budget')} />
              {!preview && (
                <button className="sv-launch" onClick={inference}>
                  用这张卡模拟推理调度 <ChevronRight size={16} />
                </button>
              )}
            </>
          )}
        </div>
      </section>
      <Guide
        {...{ id, progress, patch, labs, change, next, ring, preview, onChallenge }}
        reset={reset}
        back={() => jumpTo(false)}
      />
    </div>
  )
}
