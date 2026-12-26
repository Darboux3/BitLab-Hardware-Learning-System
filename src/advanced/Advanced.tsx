import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Check, BookOpen, X } from 'lucide-react'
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
import { Guide, Reading } from './Guide'

export const icons = [2, 3, 4, 5, 7]
type Props = {
  study: Study
  save: Dispatch<SetStateAction<Study>>
  choose: (i: number) => void
  go: (i: number) => void
  bench: () => void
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
      <Reading id={id} />
    </div>
  )
}
function Experiment({ study, save, choose, go, bench, paused, ring }: Props) {
  const { current: id, labs } = study,
    t = topics[id],
    progress = study.scores[id]
  const [frame, seek] = useState(-1)
  const [running, run] = useState(false)
  const [epoch, bump] = useState(0)
  const frames = useMemo(() => tutorial(id), [id])
  const patch = (values: Partial<ExtraProgress>) =>
    save((prev) => ({
      ...prev,
      scores: prev.scores.map((old, i) => (i === id ? { ...old, ...values } : old)),
    }))
  const stop = () => {
    run(false)
    seek(-1)
  }
  const jump = (n: number) => {
    seek(n)
    save((prev) => ({ ...prev, labs: { ...prev.labs, ...frames[n].patch } }))
  }
  useEffect(() => {
    if (!running || paused) return
    const timer = setTimeout(() => {
      if (frame >= frames.length - 1) run(false)
      else {
        seek(frame + 1)
        save((prev) => ({ ...prev, labs: { ...prev.labs, ...frames[frame + 1].patch } }))
      }
    }, 2850)
    return () => clearTimeout(timer)
  }, [frame, running, paused, frames, save])
  function bind<K extends keyof Experiments>(k: K) {
    return {
      v: labs[k],
      update: (patch: Partial<Experiments[K]>) => {
        stop()
        save((prev) => ({ ...prev, labs: { ...prev.labs, [k]: { ...prev.labs[k], ...patch } } }))
      },
    }
  }
  function reset(task?: number) {
    stop()
    bump((n) => n + 1)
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
      <section className={'block ax-lab ax-lab-' + id} aria-label={t.name + '实验台'}>
        <div className="ax-head">
          <div className="subtop">
            <button className="link" onClick={() => go(t.link)}>
              <BookOpen size={14} />
              关联主线 · 第 {pad(t.link + 1)} 章
            </button>
            <div className="ax-actions">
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
                <button aria-label="关闭演示说明" onClick={stop}>
                  <X size={15} />
                </button>
              </div>
            </div>
          )}
        </div>
        <div key={epoch} className="ax-machine">
          {id === 0 ? (
            <RegisterPanel {...bind('reg')} />
          ) : id === 1 ? (
            <MatrixPanel {...bind('matrix')} />
          ) : id === 2 ? (
            <CounterPanel {...bind('counter')} />
          ) : id === 3 ? (
            <WarpPanel {...bind('warp')} />
          ) : (
            <BudgetPanel {...bind('budget')} />
          )}
        </div>
      </section>
      <Guide {...{ id, progress, patch, labs, change, next, ring }} reset={reset} />
    </div>
  )
}
