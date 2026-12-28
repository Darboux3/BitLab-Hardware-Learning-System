import { useState, useEffect, useRef } from 'react'
import {
  BookOpen,
  Blocks,
  BookMarked,
  Gauge,
  Volume2,
  VolumeX,
  Route,
  ChevronRight,
  X,
  Check,
  ArrowRight,
  Trash2,
  AlertCircle,
  Settings,
  MonitorSmartphone,
  Microscope,
} from 'lucide-react'
import { DataPanel, RepairNotice } from './DataPanel'
import { applyBackup, repairProgress, repairStudy } from './recovery'
import { chapterOK, progressOK } from './backup'
import { Lab } from './Lab'
import { done, useSaved, key, start, type Progress, clickSound } from './state'
import { course } from './course'
import { pad } from './model'
import { Art, Mascot } from './Art'
import { InferenceLab } from './InferenceLab'
import { newServing } from './serving'
import { PipelineLab } from './PipelineLab'
import { goals } from './pipeline'
import { Tour } from './Tour'
import { Diagnosis } from './diagnosis/Diagnosis'
import { clearedCount, groupTitle } from './diagnosis/workbook'
import type { Tool } from './resources'
import { Handbook } from './Handbook'
import { Workshop } from './Workshop'
import { Planner } from './Planner'
import { Profiler } from './Profiler'
import { ScaleLab } from './ScaleLab'
import { Bench } from './Bench'
import { Advanced } from './advanced/Advanced'
import { topics } from './advanced/course'
import { Review } from './Review'
import { newStudy, studyOK, mastered, reviewList } from './advanced/study'
import { createRoot } from 'react-dom/client'
import './style.css'
import './advanced/advanced.css'

const pages = ['学习课堂', '电路工坊', '知识手册', '本机实测', '进阶实验']
function App() {
  const [id, select] = useSaved<number>(key + '.id', 0, chapterOK)
  const [progress, put, invalidProgress] = useSaved<Progress[]>(key, start(), progressOK, repairProgress)
  const [study, setStudy, invalidStudy] = useSaved(key + '.study', newStudy(), studyOK, repairStudy)
  const [sound, mute] = useSaved(key + '.sound', false)
  const [reduced, reduce] = useSaved(key + '.motion', matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [screen, setScreen] = useState(0)
  const [returnPage, setReturnPage] = useState(0)
  const [round, setRound] = useState(0)
  const [planning, plan] = useState<
    'estimate' | 'measure' | 'scale' | 'profile' | 'tone' | 'trace' | 'diagnosis' | null
  >(null)
  const [revisit, setRevisit] = useState(false)
  const [feature, showFeature] = useState<'pipeline' | 'inference' | 'tour' | null>(null)
  const [epoch, bump] = useState(0)
  const [modal, open] = useState('')
  const [clear, ask] = useState(false)
  const [lost, warn] = useState(false)
  const route = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const finished = progress.filter(done).length
  const joined = study.scores.filter(mastered).length
  const save = (patch: Partial<Progress>) =>
    put((prev) => prev.map((s, i) => (i === id ? { ...s, ...patch } : s)))
  const ring = () => {
    if (sound) clickSound(true)
  }
  const goPage = (n: number) => {
    setScreen(n)
    setRevisit(false)
    showFeature(null)
    plan(null)
    window.scrollTo({ top: 0 })
  }
  const tourStart = () => {
    goPage(2)
    showFeature('tour')
  }
  const pipeline = () => {
    goPage(2)
    showFeature('pipeline')
    open('')
  }
  const inference = () => {
    goPage(2)
    showFeature('inference')
    open('')
  }
  const fromBudget = () => {
    setStudy((prev) => ({
      ...prev,
      serving: { ...(prev.serving ?? newServing()), memory: { ...prev.labs.budget } },
    }))
    inference()
  }
  const diagnosis = () => {
    goPage(3)
    plan('diagnosis')
    open('')
  }
  const profiler = () => {
    goPage(3)
    plan('profile')
    open('')
  }
  const scaleLab = () => {
    goPage(3)
    plan('scale')
    open('')
  }
  const planner = () => {
    goPage(3)
    plan('estimate')
  }
  const advanced = (current: number) => {
    setStudy((prev) => ({ ...prev, current }))
    goPage(4)
    open('')
  }
  const launch = (key: Tool) => {
    const actions: Record<Tool, () => void> = {
      scale: scaleLab,
      profile: profiler,
      tone: () => {
        goPage(3)
        plan('tone')
      },
      diagnosis,
      inference,
      pipeline,
      estimate: planner,
      tour: tourStart,
      workshop: () => goPage(1),
      matrix: () => advanced(1),
      timings: () => {
        goPage(3)
        plan('measure')
      },
      trace: () => {
        goPage(3)
        plan('trace')
      },
    }
    actions[key]()
  }
  const go = (i: number) => {
    select(i)
    goPage(0)
    open('')
    put((prev) => prev.map((s, k) => (k === i ? { ...s, visited: true } : s)))
  }
  useEffect(() => {
    const fail = () => warn(true)
    window.addEventListener('unsaved', fail)
    return () => window.removeEventListener('unsaved', fail)
  }, [])
  useEffect(() => {
    const el = dialog.current
    if (!el) return
    if (modal) {
      el.showModal()
      el.scrollTop = 0
    } else {
      el.close()
      ask(false)
    }
  }, [modal])
  useEffect(() => {
    if (!screen) {
      const item = route.current?.children[id] as HTMLElement | undefined
      if (item && route.current)
        route.current.scrollLeft = item.offsetLeft - (route.current.clientWidth - item.offsetWidth) / 2
    }
  }, [id, screen])
  const next = () => (id === 7 ? open('学习记录') : go(id + 1))
  const uncompleted = progress.findIndex((p) => !done(p))
  const all = progress.reduce((n, p) => n + p.tasks + p.quiz, 0)
  const reviews = reviewList(progress, study)
  const pending = reviews.filter((q) => q.needs).length
  const related = topics.findIndex((t) => t.link === id)
  const totalExtra = study.scores.reduce((n, p) => n + p.tasks + p.quiz, 0)
  return (
    <div
      className={'app' + (reduced ? ' reduce' : '')}
      onClickCapture={(e) => {
        if (sound && (e.target as HTMLElement).closest('button,[role=button]')) clickSound()
      }}
    >
      <header>
        <div className="head-inner">
          <button className="brand" aria-label="BitLab 首页" onClick={() => goPage(0)}>
            <Mascot />
            <b>
              Bit<span>Lab</span>
            </b>
            <em>硬件实验室</em>
          </button>
          <nav className="mainnav" aria-label="主导航">
            {(
              [
                [BookOpen, 0],
                [Microscope, 4],
                [Blocks, 1],
                [BookMarked, 2],
                [Gauge, 3],
              ] as const
            ).map(([Icon, i]) => (
              <button
                key={i}
                className={screen === i ? 'active' : ''}
                aria-current={screen === i ? 'page' : undefined}
                onClick={() => goPage(i)}
              >
                <Icon size={19} />
                {pages[i]}
              </button>
            ))}
          </nav>
          <div className="head-right">
            <button className="prog" onClick={() => open('学习记录')} aria-label="学习记录">
              <span
                className="ring"
                style={{
                  background:
                    'conic-gradient(var(--teal) ' +
                    (screen === 4 ? totalExtra / 25 : all / 48) * 360 +
                    'deg, #e7e3d9 0)',
                }}
              />
              <span>{screen === 4 ? '进阶进度' : '主线进度'}</span>
              <b>
                {screen === 4 ? joined : finished}
                <i> / {screen === 4 ? 5 : 8}</i>
              </b>
            </button>
            <span className="divider" />
            <button
              className="bare"
              title={sound ? '关闭操作音效' : '开启操作音效'}
              aria-label={sound ? '关闭音效' : '开启音效'}
              aria-pressed={sound}
              onClick={() => {
                if (!sound) clickSound()
                mute(!sound)
              }}
            >
              {sound ? <Volume2 /> : <VolumeX />}
            </button>
            <button className="bare" title="设置" aria-label="设置" onClick={() => open('学习设置')}>
              <Settings />
            </button>
          </div>
        </div>
      </header>
      {lost && (
        <div className="warning">
          <AlertCircle size={16} />
          当前浏览器无法保存进度，请允许本地存储。
        </div>
      )}
      <RepairNotice progress={invalidProgress} study={invalidStudy} />
      <main className={'wrap view-' + screen}>
        {revisit && study.workbook && (
          <button className="link dx-return" onClick={diagnosis}>
            <ChevronRight size={15} />
            回到诊断复盘 · {groupTitle(study.workbook.current)}
          </button>
        )}
        {screen === 0 ? (
          <>
            <Lab
              key={id + '-' + epoch}
              menu={() => open('全部章节')}
              planner={planner}
              pipeline={pipeline}
              isModal={!!modal}
              id={id}
              p={progress[id]}
              save={save}
              book={() => goPage(2)}
              shop={() => goPage(1)}
              bench={id === 4 ? scaleLab : () => goPage(3)}
              ring={ring}
              next={next}
            />
            <section className="chapters">
              <div className="ch-top">
                <h2>
                  <Route size={21} />
                  章节路线
                </h2>
                <div className="row">
                  {related >= 0 && (
                    <>
                      <button className="all related-lab" onClick={() => advanced(related)}>
                        <Microscope size={16} />
                        {topics[related].name}
                      </button>
                      <span className="divider related-lab" />
                    </>
                  )}
                  <button className="all tour-link" onClick={tourStart}>
                    <MonitorSmartphone size={17} />
                    整机导览
                  </button>
                  <span className="divider" />
                  <button className="all" onClick={() => open('全部章节')}>
                    全部章节
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
              <div ref={route} className="route">
                {course.map(({ name }, i) => (
                  <button
                    key={i}
                    onClick={() => go(i)}
                    aria-label={'第 ' + (i + 1) + ' 章 ' + name}
                    aria-current={id === i ? 'step' : undefined}
                    className={'ch' + (id === i ? ' current' : '') + (done(progress[i]) ? ' done' : '')}
                  >
                    <Art id={i} />
                    <div>
                      <small>{'CH. ' + pad(i + 1)}</small>
                      <strong>{name}</strong>
                    </div>
                    {done(progress[i]) ? (
                      <i>
                        <Check size={12} />
                      </i>
                    ) : (
                      id === i && <i />
                    )}
                    {!!(progress[i].quiz + progress[i].tasks) && (
                      <span
                        className="ch-progress"
                        style={{ width: ((progress[i].quiz + progress[i].tasks) / 6) * 100 + '%' }}
                      />
                    )}
                  </button>
                ))}
              </div>
            </section>
          </>
        ) : screen === 5 ? (
          <Review
            key={round}
            list={reviews}
            save={setStudy}
            progress={progress}
            put={put}
            close={() => goPage(returnPage)}
            ring={ring}
            lesson={(q) => {
              if (q.track) {
                setStudy((prev) => ({
                  ...prev,
                  scores: prev.scores.map((s, i) => (i === q.id ? { ...s, tab: 0 } : s)),
                }))
                advanced(q.id)
              } else {
                put((prev) => prev.map((p, i) => (i === q.id ? { ...p, tab: 0 } : p)))
                go(q.id)
              }
            }}
          />
        ) : screen === 4 ? (
          <Advanced
            study={study}
            save={setStudy}
            choose={advanced}
            inference={fromBudget}
            pipeline={pipeline}
            go={go}
            bench={() => goPage(3)}
            paused={!!modal}
            ring={ring}
          />
        ) : screen === 1 ? (
          <Workshop key={epoch} />
        ) : screen === 2 ? (
          feature === 'inference' ? (
            <InferenceLab
              state={study.serving}
              save={(serving) => setStudy((prev) => ({ ...prev, serving }))}
              paused={!!modal}
              memory={study.labs.budget}
              back={() => showFeature(null)}
              budget={() => advanced(4)}
            />
          ) : feature === 'pipeline' ? (
            <PipelineLab
              state={study.pipe}
              save={(pipe) => setStudy((prev) => ({ ...prev, pipe }))}
              paused={!!modal}
              ring={ring}
              back={() => showFeature(null)}
              register={() => advanced(0)}
              core={() => go(2)}
            />
          ) : feature === 'tour' ? (
            <Tour go={go} back={() => showFeature(null)} />
          ) : (
            <Handbook
              launch={launch}
              inference={inference}
              pipeline={pipeline}
              advanced={advanced}
              initial={id}
              go={go}
              tour={tourStart}
            />
          )
        ) : planning === 'diagnosis' ? (
          <Diagnosis
            state={study.workbook}
            save={(workbook) => setStudy((prev) => ({ ...prev, workbook }))}
            back={() => goPage(3)}
            ring={ring}
            practice={(tool) => {
              launch(tool)
              setRevisit(true)
            }}
          />
        ) : planning === 'profile' || planning === 'tone' ? (
          <Profiler initialTone={planning === 'tone'} back={() => goPage(3)} chapter={() => go(7)} />
        ) : planning === 'scale' ? (
          <ScaleLab close={() => goPage(3)} lesson={() => go(4)} />
        ) : planning ? (
          <Planner paused={!!modal} initial={planning} close={() => goPage(3)} />
        ) : (
          <Bench
            diagnosis={diagnosis}
            passed={clearedCount(study.workbook)}
            profiler={profiler}
            scaleLab={scaleLab}
            planner={planner}
            compare={() => {
              goPage(3)
              plan('measure')
            }}
          />
        )}
      </main>
      <dialog
        ref={dialog}
        onCancel={() => open('')}
        aria-labelledby="modal-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) open('')
        }}
      >
        <article className="dialog-in">
          <div className="subtop">
            <h2 id="modal-title">{modal}</h2>
            <button className="bare" aria-label="关闭" onClick={() => open('')}>
              <X />
            </button>
          </div>
          {modal === '学习设置' ? (
            <div className="settings">
              <label>
                操作音效
                <input type="checkbox" checked={sound} onChange={() => mute(!sound)} />
              </label>
              <label>
                减少动态效果
                <input type="checkbox" checked={reduced} onChange={() => reduce(!reduced)} />
              </label>
              <p>
                课程进度和电路工坊作品自动保存在当前浏览器中。切换浏览器、移动离线文件或清除浏览数据，可能无法恢复记录。
              </p>
              <DataPanel
                id={id}
                progress={progress}
                study={study}
                restore={(s) => {
                  const nextStudy = applyBackup(localStorage, key, s, study)
                  setStudy(nextStudy)
                  bump((e) => e + 1)
                  put(s.progress)
                  select(s.chapter)
                  goPage(0)
                  open('')
                }}
              />
              {clear ? (
                <div className="response caution">
                  确认清空 8
                  章主线、进阶实验、流水线、推理调度、诊断实战和复习记录？此操作无法撤销，电路工坊作品与实测记录会保留。
                  <div className="row">
                    <button className="secondary" onClick={() => ask(false)}>
                      取消
                    </button>
                    <button
                      className="secondary danger"
                      onClick={() => {
                        bump((e) => e + 1)
                        put(start())
                        setStudy(newStudy())
                        select(0)
                        goPage(0)
                        open('')
                      }}
                    >
                      确认清空
                    </button>
                  </div>
                </div>
              ) : (
                <button className="link danger" onClick={() => ask(true)}>
                  <Trash2 size={16} />
                  重置课程进度
                </button>
              )}
            </div>
          ) : (
            <>
              {modal === '学习记录' && (
                <div className="stats">
                  <Mascot size={54} happy />
                  <div>
                    <h3>{finished === 8 ? '主线全部完成！' : '主线 ' + finished + ' / 8 章'}</h3>
                    <p>
                      实验 {progress.reduce((a, p) => a + p.tasks, 0)} / 24　测验{' '}
                      {progress.reduce((a, p) => a + p.quiz, 0)} / 24　进阶 {joined} / 5
                    </p>
                  </div>
                </div>
              )}
              {modal === '学习记录' && (
                <div className="record-actions">
                  <button
                    className="secondary"
                    onClick={() => {
                      if (screen !== 5) setReturnPage(screen === 4 ? 4 : 0)
                      goPage(5)
                      open('')
                      setRound((n) => n + 1)
                    }}
                  >
                    <BookMarked size={16} />
                    复习站 · {pending ? '待重练 ' + pending + ' 题' : '混合自测'}
                  </button>

                  <button
                    className="primary"
                    onClick={() => {
                      if (uncompleted === -1 && joined < 5) {
                        advanced(study.scores.findIndex((s, i) => !mastered(s, i)))
                      } else if (uncompleted === -1) {
                        goPage(3)
                        open('')
                      } else go(uncompleted)
                    }}
                  >
                    {uncompleted === -1 ? (joined < 5 ? '前往进阶实验' : '去本机实测') : '继续未完成的章节'}
                    <ArrowRight size={17} />
                  </button>
                </div>
              )}
              <div className="modal-route">
                {course.map((c, i) => (
                  <button key={i} onClick={() => go(i)} className={id === i ? 'current' : ''}>
                    <Art id={i} />
                    <div>
                      <b>
                        {pad(i + 1)}　{c.title}
                      </b>
                      <small>
                        {modal === '学习记录'
                          ? '实验 ' +
                            progress[i].tasks +
                            '/3　测验 ' +
                            progress[i].quiz +
                            '/3' +
                            (progress[i].miss.some(Boolean)
                              ? '　答错 ' + progress[i].miss.reduce((a, n) => a + n, 0) + ' 次'
                              : '')
                          : (i < 2 ? '电路基础' : i < 4 ? '核心架构' : i < 6 ? '并行计算' : '性能分析') +
                            ' · ' +
                            c.time +
                            ' 分钟'}
                      </small>
                    </div>
                    {done(progress[i]) ? <Check size={19} /> : <ChevronRight size={16} />}
                  </button>
                ))}
              </div>
              <div className="extra-menu">
                <h3>
                  <Microscope size={18} /> 进阶实验　{joined} / 5
                </h3>
                {topics.map((t, i) => (
                  <button key={i} onClick={() => advanced(i)}>
                    <span>{t.name}</span>
                    <small>
                      挑战 {study.scores[i].tasks}/3　小测 {study.scores[i].quiz}/2
                    </small>
                    {mastered(study.scores[i], i) ? <Check size={15} /> : <ChevronRight size={15} />}
                  </button>
                ))}
                <button onClick={diagnosis}>
                  <span>性能诊断实战</span>
                  <small>通过 {clearedCount(study.workbook)}/10</small>
                  <ChevronRight size={15} />
                </button>
                <button onClick={inference}>
                  <span>推理调度实验</span>
                  <small>4 条请求 · 2 种策略</small>
                  <ChevronRight size={15} />
                </button>
                <button onClick={pipeline}>
                  <span>CPU 流水线</span>
                  <small>
                    拓展验证 {goals.filter((_, i) => (study.pipe?.seen ?? 0) & (1 << i)).length}/3
                  </small>
                  {study.pipe?.seen === 7 ? <Check size={15} /> : <ChevronRight size={15} />}
                </button>
              </div>
            </>
          )}
        </article>
      </dialog>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
