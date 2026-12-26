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
} from 'lucide-react'
import { DataPanel } from './DataPanel'
import { chapterOK, progressOK } from './backup'
import { Lab } from './Lab'
import { done, useSaved, key, start, type Progress, clickSound } from './state'
import { course } from './course'
import { pad } from './model'
import { Art, Mascot } from './Art'
import { Tour } from './Tour'
import { Handbook } from './Handbook'
import { Workshop } from './Workshop'
import { Planner } from './Planner'
import { Bench } from './Bench'
import { createRoot } from 'react-dom/client'
import './style.css'

const pages = ['学习课堂', '电路工坊', '知识手册', '本机实测']
function App() {
  const [id, select] = useSaved<number>(key + '.id', 0, chapterOK)
  const [progress, put] = useSaved<Progress[]>(key, start(), progressOK)
  const [sound, mute] = useSaved(key + '.sound', false)
  const [reduced, reduce] = useSaved(key + '.motion', matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [screen, setScreen] = useState(0)
  const [planning, plan] = useState(false)
  const [tour, showTour] = useState(false)
  const [epoch, bump] = useState(0)
  const [modal, open] = useState('')
  const [clear, ask] = useState(false)
  const [lost, warn] = useState(false)
  const route = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const finished = progress.filter(done).length
  const save = (patch: Partial<Progress>) =>
    put((prev) => prev.map((s, i) => (i === id ? { ...s, ...patch } : s)))
  const ring = () => {
    if (sound) clickSound(true)
  }
  const goPage = (n: number) => {
    setScreen(n)
    showTour(false)
    plan(false)
    window.scrollTo({ top: 0 })
  }
  const tourStart = () => {
    goPage(2)
    showTour(true)
  }
  const planner = () => {
    goPage(3)
    plan(true)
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
            {[BookOpen, Blocks, BookMarked, Gauge].map((Icon, i) => (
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
                style={{ background: 'conic-gradient(var(--teal) ' + (all / 48) * 360 + 'deg, #e7e3d9 0)' }}
              />
              <span>学习进度</span>
              <b>
                {finished}
                <i> / 8</i>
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
      <main className={'wrap view-' + screen}>
        {screen === 0 ? (
          <>
            <Lab
              key={id + '-' + epoch}
              menu={() => open('全部章节')}
              planner={planner}
              isModal={!!modal}
              id={id}
              p={progress[id]}
              save={save}
              book={() => goPage(2)}
              shop={() => goPage(1)}
              bench={() => goPage(3)}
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
        ) : screen === 1 ? (
          <Workshop key={epoch} />
        ) : screen === 2 ? (
          tour ? (
            <Tour go={go} back={() => showTour(false)} />
          ) : (
            <Handbook initial={id} go={go} tour={tourStart} />
          )
        ) : planning ? (
          <Planner close={() => goPage(3)} />
        ) : (
          <Bench planner={planner} />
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
                restore={(s) => {
                  localStorage.setItem(key + '.board', JSON.stringify(s.board))
                  bump((e) => e + 1)
                  put(s.progress)
                  select(s.chapter)
                  goPage(0)
                  open('')
                }}
              />
              {clear ? (
                <div className="response caution">
                  确认清空 8 章的学习记录？此操作无法撤销，电路工坊作品会保留。
                  <div className="row">
                    <button className="secondary" onClick={() => ask(false)}>
                      取消
                    </button>
                    <button
                      className="secondary danger"
                      onClick={() => {
                        bump((e) => e + 1)
                        put(start())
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
                    <h3>{finished === 8 ? '完成全部课程！' : finished + ' / 8 章节已完成'}</h3>
                    <p>
                      实验 {progress.reduce((a, p) => a + p.tasks, 0)} / 24　测验{' '}
                      {progress.reduce((a, p) => a + p.quiz, 0)} / 24
                    </p>
                  </div>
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
                              ? '　重试 ' + progress[i].miss.reduce((a, n) => a + n, 0) + ' 次'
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
              {modal === '学习记录' && (
                <button
                  className="primary"
                  onClick={() => {
                    if (uncompleted === -1) {
                      goPage(3)
                      open('')
                    } else go(uncompleted)
                  }}
                >
                  {uncompleted === -1 ? '去本机实测' : '继续未完成的章节'}
                  <ArrowRight size={17} />
                </button>
              )}
            </>
          )}
        </article>
      </dialog>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
