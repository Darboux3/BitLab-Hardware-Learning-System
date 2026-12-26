import { useState, useEffect } from 'react'
import {
  BookOpen,
  FlaskConical,
  ClipboardCheck,
  ArrowRight,
  RotateCcw,
  Lightbulb,
  Check,
  Code2,
  ArrowUpRight,
  ChevronRight,
  CheckCircle2,
} from 'lucide-react'
import { topics } from './course'
import { explain } from './explain'
import { Mascot } from '../Art'
import { QuestionCard } from '../QuestionCard'
import { pad } from '../model'
import type { Experiments } from './engine'
import type { ExtraProgress } from './study'

type GuideProps = {
  id: number
  preview: boolean
  onChallenge: (n: number | null) => void
  back: () => void
  labs: Experiments
  progress: ExtraProgress
  patch: (v: Partial<ExtraProgress>) => void
  change: (tab: number) => void
  reset: (task: number) => void
  next: () => void
  ring: () => void
}
function Tasks({ id, labs, progress: p, patch, reset, ring, change, preview, onChallenge }: GuideProps) {
  const { tasks } = topics[id]
  const [replay, select] = useState<number | null>(null)
  const [solved, solvedAt] = useState<number | null>(null)
  const [checking, check] = useState(false)
  const [hint, tip] = useState(false)
  const idx = solved ?? replay ?? p.tasks
  const task = tasks[idx]
  useEffect(() => {
    onChallenge(task && solved === null ? idx : null)
    return () => onChallenge(null)
  }, [task, idx, solved, onChallenge])
  const begin = (n: number) => {
    check(false)
    tip(false)
    solvedAt(null)
    if (n < tasks.length) reset(n)
  }
  if (!task)
    return (
      <div className="ax-stack grow">
        <Mascot happy size={62} />
        <h2>三项挑战全部完成</h2>
        <p>可以回到任务起点，换一种操作再试一次。</p>
        <div className="review">
          {tasks.map((t, i) => (
            <button
              key={i}
              onClick={() => {
                select(i)
                begin(i)
              }}
            >
              <CheckCircle2 size={17} />
              {t.title}
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
        <button className="primary push" onClick={() => change(2)}>
          {p.quiz === topics[id].quiz.length ? '查看小测结果' : '开始小测'}
          <ArrowRight size={17} />
        </button>
      </div>
    )
  const reason = task.check(labs)
  return (
    <div className="ax-stack grow">
      <div className="subtop">
        <span className="ax-counter">
          {replay === null ? '挑战' : '重做'} {pad(idx + 1)} / {pad(tasks.length)}
        </span>
        {solved === null && (
          <button className="link" onClick={() => begin(idx)}>
            <RotateCcw size={14} />
            回到任务起点
          </button>
        )}
      </div>
      <h2>{task.title}</h2>
      <p>{task.goal}</p>
      {solved === null ? (
        <>
          <button className="link" onClick={() => tip(!hint)}>
            <Lightbulb size={16} />
            {hint ? '收起提示' : '给我一点提示'}
          </button>
          {hint && <p className="tip">{task.hint}</p>}
          {preview && <p className="tip">请先退出演示，或采用当前步骤后再验证。</p>}
          {!preview && checking && (
            <div role="status" className={'response' + (reason ? ' caution' : '')}>
              {reason || '已满足条件，可以再次验证。'}
            </div>
          )}
          <button
            className="primary push"
            disabled={preview}
            onClick={() => {
              if (reason) {
                check(true)
                return
              }
              solvedAt(idx)
              ring()
              if (replay === null) patch({ tasks: idx + 1 })
            }}
          >
            验证挑战 <CheckCircle2 size={18} />
          </button>
        </>
      ) : (
        <>
          <div className="response" role="status">
            <strong>挑战成功！</strong>
            {task.success}
          </div>
          <button
            className="primary push"
            onClick={() => {
              if (replay !== null) {
                select(null)
                begin(tasks.length)
              } else begin(idx + 1)
            }}
          >
            {replay !== null ? '返回挑战记录' : idx === tasks.length - 1 ? '完成挑战' : '下一项挑战'}
            <ArrowRight size={17} />
          </button>
        </>
      )}
    </div>
  )
}
function Test({ id, progress: p, patch, change, next, ring }: GuideProps) {
  const t = topics[id]
  const [at, advance] = useState(p.quiz)
  const allTasks = p.tasks === t.tasks.length
  const [replay, again] = useState(false)
  if (at >= t.quiz.length)
    return (
      <div className="ax-stack grow">
        <Mascot happy size={64} />
        <h2>{allTasks ? '进阶实验完成！' : '两题都答对了！'}</h2>
        <p>
          {allTasks
            ? '动手操作和随堂小测已全部通过。'
            : '再完成 ' + (t.tasks.length - p.tasks) + ' 个挑战，就能完成这一站。'}
        </p>
        <button
          className="link"
          onClick={() => {
            again(true)
            advance(0)
          }}
        >
          <RotateCcw size={15} />
          重新练习两题
        </button>
        <button className="primary push" onClick={allTasks ? next : () => change(1)}>
          {!allTasks ? '继续挑战' : id === topics.length - 1 ? '去本机实测' : '下一个进阶实验'}
          <ArrowRight size={17} />
        </button>
      </div>
    )
  return (
    <>
      <span className="ax-counter">
        {replay ? '重练' : '小测'} {pad(at + 1)} / {pad(t.quiz.length)}
      </span>
      <QuestionCard
        key={at}
        item={t.quiz[at]}
        onGrade={(ok) => {
          if (ok) {
            ring()
            if (!replay) patch({ quiz: at + 1 })
          } else patch({ miss: p.miss.map((n, i) => (i === at ? n + 1 : n)) })
        }}
        onNext={() => advance(at + 1)}
        nextLabel={at === t.quiz.length - 1 ? '完成小测' : '下一题'}
      />
    </>
  )
}
export function Guide(props: GuideProps) {
  const { id, progress: p, labs, change } = props,
    t = topics[id]
  const help = explain(id, labs)
  return (
    <aside id="lab-guide" tabIndex={-1} aria-label="进阶讲解与挑战" className="block ax-guide">
      <button className="ax-skip" onClick={props.back}>
        返回实验操作
      </button>
      <nav className="tabs" aria-label="进阶学习步骤">
        {[BookOpen, FlaskConical, ClipboardCheck].map((Icon, i) => (
          <button
            key={i}
            onClick={() => change(i)}
            aria-pressed={p.tab === i}
            className={i === p.tab ? 'active' : ''}
          >
            <Icon size={16} />
            {['原理', '挑战', '小测'][i]}
            {!!i &&
              ((i === 1 ? p.tasks === t.tasks.length : p.quiz === t.quiz.length) ? (
                <Check size={14} />
              ) : (
                <small>{i === 1 ? p.tasks + '/3' : p.quiz + '/2'}</small>
              ))}
          </button>
        ))}
      </nav>
      <div className="ax-stack ax-content fade" key={p.tab}>
        {p.tab === 0 ? (
          <>
            <h2>
              {
                [
                  '寄存器如何保存数据？',
                  '为什么相邻的数据更快？',
                  '为什么会少加一次？',
                  '什么是合并访存？',
                  '除了权重，还要装什么？',
                ][id]
              }
            </h2>
            <p>{t.intuition}</p>
            <div className="ax-code">
              <div>
                <Code2 size={16} />
                {help.label}
              </div>
              {help.code.map((line, k) => (
                <code key={k} className={help.line === k ? 'run-line' : ''}>
                  <i>{k + 1}</i>
                  {line}
                </code>
              ))}
            </div>
            <div className="ax-detail">{help.detail}</div>
            <button className="primary push" onClick={() => change(1)}>
              {p.tasks === 3 ? '回顾挑战' : p.tasks ? '继续挑战' : '开始挑战'}
              <ArrowRight size={17} />
            </button>
          </>
        ) : p.tab === 1 ? (
          <Tasks {...props} />
        ) : (
          <Test {...props} />
        )}
      </div>
    </aside>
  )
}
export function Reading({ id, pipeline }: { id: number; pipeline: () => void }) {
  const t = topics[id]
  return (
    <section className="block ax-reading">
      <div className="subtop">
        <h2>
          <BookOpen size={18} />
          实验笔记
        </h2>
        <span>教学模型 · 适用范围</span>
      </div>
      <div>
        {t.terms.map(([term, note]) => (
          <div key={term}>
            <h3>{term}</h3>
            <p>{note}</p>
          </div>
        ))}
      </div>
      <div className="ax-sources">
        {id === 0 && (
          <button className="link" onClick={pipeline}>
            进 CPU 流水线，看谁在等寄存器
            <ArrowRight size={15} />
          </button>
        )}
        {t.source.map(([title, url]) => (
          <a key={title} target="_blank" rel="noopener noreferrer" href={url}>
            {title} <ArrowUpRight size={14} />
          </a>
        ))}
      </div>
    </section>
  )
}
