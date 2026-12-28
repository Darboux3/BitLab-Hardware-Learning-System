import { useEffect, useRef, useMemo } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  CircleHelp,
  Clock3,
  Download,
  Eye,
  FileChartColumn,
  FlaskConical,
  Lightbulb,
  LockKeyhole,
  Pin,
  RotateCcw,
  ScanSearch,
  Target,
} from 'lucide-react'
import { Art } from '../Art'
import { pad } from '../model'
import { downloadText } from '../download'
import { files, type File, type Practice, type Probe } from './cases'
import {
  cite,
  clearedCount,
  groupTitle,
  inspect,
  newWorkbook,
  nextOpen,
  passed,
  priors,
  report,
  retry,
  scores,
  submit,
  ready,
  type Attempt,
  type Workbook,
} from './workbook'
import './diagnosis.css'

type Props = {
  state?: Workbook
  save: (next: Workbook) => void
  back: () => void
  practice: (tool: Practice) => void
  ring: () => void
}
const titles = files.filter((_, i) => i % 2 === 0).map((f) => f.label)
const chapters = [5, 4, 3, 2, 7]
const tools = {
  timings: '复核程序计时',
  scale: '线程扩展曲线',
  matrix: '矩阵与缓存',
  profile: 'CPU 热点分析',
  inference: '推理调度实验',
}
function focusArea(id: string, mobile = false) {
  if (mobile && !window.matchMedia('(max-width: 870px)').matches) return
  requestAnimationFrame(() => {
    const el = document.getElementById('dx-' + id)
    el?.focus({ preventScroll: true })
    el?.scrollIntoView({ block: 'start' })
  })
}
function Choices({
  label,
  options,
  pick,
  value,
}: {
  label: string
  options: string[]
  pick: (i: number) => void
  value: number
}) {
  return (
    <div role="group" aria-label={label} className="dx-options">
      {options.map((name, i) => (
        <button key={i} aria-pressed={i === value} onClick={() => pick(i)}>
          {i === value ? <CircleDot size={17} /> : <i />}
          {name}
        </button>
      ))}
    </div>
  )
}

function RecordChart({ p }: { p: Probe }) {
  const max = Math.max(...p.values.map(([, n]) => n))
  return (
    <div className="dx-data">
      <span>{p.unit}</span>
      {p.values.map(([name, n]) => (
        <div key={name} className="dx-row">
          <span>{name}</span>
          <span>
            <i style={{ width: (100 * n) / max + '%' }} />
          </span>
          <b>{n}</b>
        </div>
      ))}
      <p>{p.note}</p>
    </div>
  )
}
function Evidence({ a, f, change }: { a: Attempt; f: File; change: (a: Attempt) => void }) {
  return (
    <section className="block dx-evidence" id="dx-evidence" tabIndex={-1}>
      <div className="dx-heading">
        <h2>
          <ScanSearch size={21} />
          调查证据
        </h2>
        <span>
          {a.opened.length}/4 已查看　·　{a.cited.length}/2 已引用
        </span>
      </div>
      <p role="status">
        {a.submitted
          ? '已解锁全部记录，核对每份证据能回答什么问题。'
          : !a.locked
            ? '选好初步猜想，再查看记录。猜想不计分。'
            : '查看任意记录，引用最关键的两份。前两份自动引用，引用第三份时会替换最早的一份。'}
      </p>
      <div className="dx-probes">
        {f.probes.map((p, k) => {
          const open = a.opened.includes(k) || a.submitted,
            chosen = a.cited.includes(k)
          const order = a.opened.indexOf(k)
          return (
            <div key={p.title} className={'dx-probe' + (chosen ? ' dx-pinned' : '')}>
              {open ? (
                <div className="dx-entry">
                  <div className="dx-heading">
                    <h3>{p.title}</h3>
                    {a.submitted ? (
                      <span>{chosen ? '已引用' : order < 0 ? '提交后解锁' : '看过'}</span>
                    ) : (
                      <button
                        aria-label={(chosen ? '取消引用' : '引用') + p.title}
                        aria-pressed={chosen}
                        onClick={() => change(cite(a, k))}
                      >
                        <Pin size={14} />
                        {chosen ? '已引用' : '引用'}
                      </button>
                    )}
                  </div>
                  <RecordChart p={p} />
                  {a.submitted && (
                    <p className="dx-reason">
                      <strong>{f.key.includes(k) ? '关键依据' : '补充信息'}</strong>　{p.reason}
                    </p>
                  )}
                </div>
              ) : (
                <button
                  className="dx-cover"
                  aria-label={'查看' + p.title}
                  disabled={!a.locked}
                  onClick={() => change(inspect(a, k))}
                >
                  <span className="dx-id">LOG {pad(k + 1)}</span>
                  <FileChartColumn size={33} strokeWidth={1.6} />
                  <strong>{p.title}</strong>
                  <span>
                    {a.locked ? (
                      <>
                        <Eye size={14} />
                        查看记录
                      </>
                    ) : (
                      <>
                        <LockKeyhole size={13} />
                        待解锁
                      </>
                    )}
                  </span>
                </button>
              )}
            </div>
          )
        })}
      </div>
      {a.locked && !a.submitted && (
        <div className="dx-cited">
          <span>已引用　{a.cited.map((k) => f.probes[k].title).join('、') || '尚未选取'}</span>
          <button className="secondary" disabled={a.cited.length !== 2} onClick={() => focusArea('decide')}>
            做出判断 <ArrowRight size={15} />
          </button>
        </div>
      )}
    </section>
  )
}
function Review({
  a,
  index,
  another,
  redo,
  practice,
}: {
  a: Attempt
  index: number
  another?: () => void
  redo: () => void
  practice: Props['practice']
}) {
  const f = files[index],
    s = scores(f, a)
  const missing = f.key.filter((i) => !a.cited.includes(i))
  return (
    <section className="block dx-review" id="dx-review" tabIndex={-1}>
      <div className="dx-heading">
        <h2>
          <CheckCircle2 size={21} />
          {s.total === 4 ? '诊断通过' : '诊断复盘'}　{s.total} / 4
        </h2>
        <span>第 {a.tries} 次提交</span>
      </div>
      <div className="dx-marks">
        <span>
          证据 <b>{s.evidence}/2</b>
        </span>
        <span>
          决策 <b>{s.conclusion}/1</b>
        </span>
        <span>
          验证 <b>{s.validation}/1</b>
        </span>
      </div>
      <p>
        你选择了「{f.verdicts[a.verdict]}」。
        {!s.conclusion
          ? '根据这份记录，建议「' + f.verdicts[f.answer] + '」。'
          : a.prior !== a.verdict
            ? '你根据新证据调整了判断。'
            : '两次判断一致。'}
      </p>
      <div className="dx-why">
        <strong>
          {missing.length
            ? '还需引用 ' + missing.map((i) => f.probes[i].title).join('、')
            : '两份关键依据齐全'}
        </strong>
        <p>{f.explain}</p>
      </div>
      <strong>你的验证方案</strong>
      <p>
        {f.methods[a.method][0]}
        {f.methods[a.method][1]}
      </p>
      {!s.validation && (
        <p>
          <b>建议改为</b>　{f.methods[f.method][0]}
        </p>
      )}
      <div className="dx-follow">
        <p>{f.follow}</p>
        <button className="link" onClick={() => practice(f.practice)}>
          <BookOpen size={16} />
          {tools[f.practice]}
          <ChevronRight size={15} />
        </button>
      </div>
      <div className="dx-actions">
        <button className="secondary" onClick={redo}>
          <RotateCcw size={15} />
          重新诊断
        </button>
        {another && (
          <button className="primary" onClick={another}>
            下一情形 <ArrowRight size={16} />
          </button>
        )}
      </div>
    </section>
  )
}

export function Diagnosis({ state, save, back, practice, ring }: Props) {
  const book = useMemo(() => state ?? newWorkbook(), [state])
  const { current: index, rows } = book
  const f = files[index],
    a = rows[index],
    count = clearedCount(book)
  const pair = index - (index % 2)
  const nav = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = nav.current,
      item = el?.children[pair / 2] as HTMLElement | undefined
    if (el && item) el.scrollLeft = item.offsetLeft - (el.clientWidth - item.offsetWidth) / 2
  }, [pair])
  const next = nextOpen(book)
  const change = (v: Attempt) => save({ ...book, rows: rows.map((r, i) => (i === index ? v : r)) })
  const patch = (diff: Partial<Attempt>) => change({ ...a, ...diff })
  const navigate = (current: number) => {
    save({ ...book, current })
    focusArea('file')
  }
  const finish = () => {
    const v = submit(index, a)
    if (v === a) return
    change(v)
    if (scores(f, v).total === 4) ring()
    focusArea('review')
  }
  const redo = () => {
    change(retry(a))
    focusArea('file')
  }
  return (
    <div className="fade dx-lab">
      <div className="page-heading">
        <div>
          <button className="link" onClick={back}>
            <ArrowLeft size={15} />
            返回本机实测
          </button>
          <h1>性能诊断实战</h1>
          <p>五段研究程序，每段两种情形。用记录检验直觉，选出能验证结论的下一步实验。</p>
        </div>
        <div className="dx-actions">
          <span className="dx-tally">
            <Target size={18} />
            {count} / {files.length} 通过
          </span>
          <button
            className="secondary"
            disabled={!rows.some((r) => r.best)}
            onClick={() => downloadText('BitLab-性能诊断.md', report(book), 'text/markdown')}
          >
            <Download size={15} />
            导出复盘
          </button>
        </div>
      </div>
      <nav ref={nav} className="dx-tabs" aria-label="选择诊断案例">
        {titles.map((t, i) => {
          const start = i * 2,
            passedCount = [start, start + 1].filter((k) => passed(k, rows[k])).length
          return (
            <button
              className="block"
              key={t}
              aria-pressed={pair === start}
              aria-label={t}
              onClick={() =>
                navigate(
                  pair === start
                    ? index
                    : passed(start, rows[start]) && !passed(start + 1, rows[start + 1])
                      ? start + 1
                      : start,
                )
              }
            >
              <Art id={chapters[i]} />
              <span>
                <small>
                  CASE {pad(i + 1)} · {passedCount}/2
                </small>
                <b>{t}</b>
              </span>
              {passedCount === 2 && <Check size={16} />}
            </button>
          )
        })}
      </nav>
      <div className="dx-layout">
        <div className={'dx-left' + (a.locked ? ' dx-locked' : '')}>
          <section className="block dx-file" id="dx-file" tabIndex={-1} aria-label={groupTitle(index)}>
            <div className="dx-heading">
              <span className="dx-case">
                <FlaskConical size={16} />
                教学数据
              </span>
              <div className="dx-pair" role="group" aria-label="切换情形">
                {[0, 1].map((i) => (
                  <button key={i} aria-pressed={i === index % 2} onClick={() => navigate(pair + i)}>
                    情形 {i + 1}
                    {passed(pair + i, rows[pair + i]) && <Check aria-hidden size={13} />}
                  </button>
                ))}
              </div>
            </div>
            <h2>{f.question}</h2>
            <p>{f.context}</p>
            <div className="dx-code">
              <small>{f.label}　/　伪代码</small>
              {f.code.map((line, i) => (
                <code key={i}>
                  <i>{i + 1}</i>
                  {line}
                </code>
              ))}
            </div>
            {a.locked ? (
              <p className="dx-first">
                <Lightbulb size={16} />
                初步猜想　{priors(f)[a.prior]}
              </p>
            ) : (
              <>
                <h3>
                  <Lightbulb size={17} />
                  你的初步猜想
                </h3>
                <Choices
                  label="初步猜想"
                  options={priors(f)}
                  value={a.prior}
                  pick={(prior) => patch({ prior })}
                />
                <button
                  className="primary"
                  disabled={a.prior < 0}
                  onClick={() => {
                    patch({ locked: true })
                    focusArea('evidence', true)
                  }}
                >
                  记录猜想，查看证据 <ArrowRight size={16} />
                </button>
              </>
            )}
          </section>
          {a.locked && !a.submitted && (
            <button className="link dx-restart" onClick={redo}>
              <RotateCcw size={15} />
              重新开始当前情形
            </button>
          )}
        </div>
        <div className="dx-right">
          {a.submitted && (
            <Review
              {...{ a, index, redo, practice }}
              another={next !== -1 && next !== index ? () => navigate(next) : undefined}
            />
          )}
          <Evidence {...{ a, f, change }} />
          {!a.locked && (
            <div className="dx-tip">
              <CircleHelp size={20} />
              <p>
                先读问题和伪代码。可以从「暂时无法判断」开始。提交后按两份证据、最终决策与验证方法评分，切换案例时保留进度。
              </p>
            </div>
          )}
          {a.locked && !a.submitted && a.opened.length >= 2 && (
            <section className="block dx-decide" id="dx-decide" tabIndex={-1}>
              <h2>
                <Target size={20} />
                做出判断
              </h2>
              <div>
                <div>
                  <h3>最后选哪一个？</h3>
                  <Choices
                    label="最终决策"
                    value={a.verdict}
                    pick={(verdict) => patch({ verdict })}
                    options={f.verdicts}
                  />
                </div>
                <div>
                  <h3>下一步如何验证？</h3>
                  <Choices
                    label="验证方法"
                    value={a.method}
                    pick={(method) => patch({ method })}
                    options={f.methods.map((m) => m[0])}
                  />
                </div>
              </div>
              <div className="dx-cited">
                <span>
                  <Clock3 size={15} />
                  {a.cited.length < 2
                    ? '再引用一份记录'
                    : a.verdict < 0
                      ? '选择最终决策'
                      : a.method < 0
                        ? '选择验证方法'
                        : '已准备好复盘'}
                </span>
                <button className="primary" disabled={!ready(a)} onClick={finish}>
                  提交诊断 <ArrowRight size={15} />
                </button>
              </div>
            </section>
          )}
        </div>
      </div>
      {count === files.length && (
        <div className="dx-all">
          <CheckCircle2 size={19} />
          十个情形均已通过。导出复盘时，每个情形保留最高分的一次。
        </div>
      )}
    </div>
  )
}
