import { profileHint } from './profile'
import { useMemo, useRef, useState, useEffect } from 'react'
import {
  FileSpreadsheet,
  Upload,
  Download,
  ArrowRight,
  TriangleAlert,
  FlaskConical,
  X,
  ClipboardCheck,
  ChevronsRight,
} from 'lucide-react'
import { cases, type Plan } from './estimation'
import {
  analyze,
  display,
  exampleCSV,
  maxBytes,
  parseTimings,
  signed,
  template,
  timeMS,
  timingReport,
  type Analysis,
} from './timings'
import { Art } from './Art'
import './timings.css'

import { downloadText } from './download'

function score(text: string, plan?: Plan) {
  try {
    return { result: analyze(parseTimings(text), plan) }
  } catch (e) {
    return { error: (e as Error).message }
  }
}

function Results({
  r,
  demo,
  save,
  trace,
}: {
  r: Analysis
  demo: boolean
  save: () => void
  trace: () => void
}) {
  const peak = Math.max(...r.rows.map((x) => Math.max(x.comparison?.predicted ?? 0, x.max)))
  const scale = (n: number) => (100 * n) / peak + '%'
  return (
    <div className="tc-scores fade">
      <div className="subtop">
        <h2>{r.plan ? '预计与计时' : '计时对比'}</h2>
        <span className="tc-tag">
          {demo ? '合成示例' : '自行计时'} · {r.rounds} 轮
        </span>
      </div>
      <div className="tc-legend">
        <span hidden={!r.plan}>预计</span>
        <span>计时中位数</span>
        <span>最小到最大</span>
      </div>
      {r.rows.map((x) => (
        <section key={x.engine} className="tc-series">
          <div className="subtop">
            <h3>
              <Art id={[2, 4, 5][x.engine]} />
              {x.name}
            </h3>
            <strong>{timeMS(x.actual)}</strong>
          </div>
          <div className="tc-plot" aria-hidden>
            <div hidden={!x.comparison} style={{ width: scale(x.comparison?.predicted ?? 0) }} />
            <div style={{ width: scale(x.actual) }} />
            <i style={{ left: scale(x.min), width: scale(x.max - x.min) }} />
          </div>
          <div className="tc-summary">
            {x.comparison && (
              <>
                <span>
                  预计 <b>{timeMS(x.comparison.predicted)}</b>
                </span>
                <span>
                  差值 <b>{signed(x.comparison.diff, 3)} ms</b>
                </span>
                <span>
                  偏差 <b>{signed(x.comparison.delta, 1)}%</b>
                </span>
              </>
            )}
            <span>
              加速 <b>{display(x.speed)}×</b>
            </span>
          </div>
          <div className="tc-range">
            范围 {display(x.min, 3)} – {timeMS(x.max)}　·　极差 / 中位数 {display(x.spread * 100, 1)}%
          </div>
        </section>
      ))}
      <section role="status" className={'tc-finding' + (r.warnings.length ? ' noisy' : '')}>
        <h3>
          {r.warnings.length ? <TriangleAlert size={18} /> : <ClipboardCheck size={18} />}
          {r.verdict}
        </h3>
        <p>{r.note}</p>
        {!!r.warnings.length && (
          <ul>
            {r.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
      </section>
      <div className="tc-diagnosis">
        <b>下一次测什么</b>
        <p>{r.diagnosis}</p>
        <button className="link" onClick={trace}>
          {demo ? '拆解多出的 31 ms' : '导入分阶段记录'}
          <ArrowRight size={16} />
        </button>
      </div>
      <details>
        <summary>读懂偏差和波动</summary>
        <p>
          每列独立排序取中位数。偶数轮取中间两个数的均值。差值 = 计时中位数 − 预计，偏差 = 差值 /
          预计。正值表示比预计更慢。加速比以实测单线程中位数为基线。
        </p>
        <p>
          少于 5 轮、用时低于 1 ms、波动超过 30%、前两名相差不足 5%
          或最快方案的样本范围与其他组重叠时，暂缓排序。这里用极差 /
          中位数描述波动。这些是教学提示阈值，不能代替统计检验。
        </p>
      </details>
      <button className="primary" onClick={save}>
        <Download size={16} />
        导出复核报告
      </button>
    </div>
  )
}

export function TimingCheck({
  plan,
  selected,
  edit,
  trace,
}: {
  plan: Plan
  selected: number
  edit: () => void
  trace: (demo: boolean) => void
}) {
  const [raw, set] = useState('')
  const [demo, example] = useState(false)
  const [compare, tie] = useState(false)
  const [fileError, fail] = useState('')
  const [consistent, confirm] = useState(false)
  const [equal, verify] = useState(false)
  const [reading, wait] = useState(false)
  const request = useRef(0)
  const ref = useRef<HTMLInputElement>(null)
  const text = demo ? exampleCSV : raw
  const used = demo ? cases[0] : compare ? plan : undefined
  const name = demo
    ? '教学示例 · ' + cases[0].name
    : selected < 0
      ? '自填参数'
      : '示例参数 · ' + cases[selected].name
  const signature = JSON.stringify(plan)
  const { result, error } = useMemo(() => score(text, used), [text, used])
  const ready = demo || (consistent && equal)
  const clear = () => {
    confirm(false)
    verify(false)
  }
  useEffect(() => {
    clear()
  }, [signature])
  const update = (val: string) => {
    request.current++
    wait(false)
    clear()
    fail('')
    set(val)
  }
  const read = async (file: File) => {
    const n = ++request.current
    clear()
    if (file.name.toLowerCase().endsWith('.cpuprofile')) {
      wait(false)
      fail(profileHint)
      return
    }
    fail('')
    wait(true)
    try {
      if (file.size > maxBytes) throw Error('文件过大。请选择不超过 128 KiB 的 CSV。')
      const contents = await file.text()
      if (n === request.current) set(contents)
    } catch (e) {
      if (n === request.current)
        fail(file.size > maxBytes ? (e as Error).message : '无法读取这个文件，请另存为 UTF-8 CSV 再试。')
    } finally {
      if (n === request.current) wait(false)
    }
  }
  const toggle = () => {
    example(!demo)
    fail('')
    clear()
  }
  const report = () => {
    if (result && ready)
      downloadText(
        'BitLab-' + (demo ? '示例-' : '') + '计时复核.md',
        timingReport(result, demo, name),
        'text/markdown',
      )
  }
  return (
    <div className="tc-layout">
      <section className="block tc-import">
        <div className="subtop">
          <h2>
            <FileSpreadsheet size={20} />
            逐轮计时
          </h2>
          <button className="link" disabled={reading} onClick={toggle}>
            {demo ? <X size={15} /> : <FlaskConical size={15} />}
            {demo ? '退出示例' : '载入教学计时'}
          </button>
        </div>
        {demo ? (
          <p className="tc-demo">
            合成示例 · 只用于练习。这里固定使用「批量图像处理」的估算，退出后恢复你的参数和表格。
          </p>
        ) : (
          <>
            <p>用相同输入，预热后交替测各方案的全程时间。每行一轮，单位为毫秒。至少 3 轮，建议 5 轮以上。</p>
            <div className="row">
              <button className="secondary" disabled={reading} onClick={() => ref.current?.click()}>
                <Upload size={16} />
                {reading ? '读取中…' : '导入 CSV'}
              </button>
              <input
                hidden
                type="file"
                accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
                ref={ref}
                aria-label="程序计时文件"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) void read(file)
                }}
              />
              <button
                className="link"
                onClick={() => downloadText('BitLab-计时模板.csv', '\uFEFF' + template + '\r\n', 'text/csv')}
              >
                <Download size={15} />
                下载空模板
              </button>
            </div>
          </>
        )}
        <label className="tc-input">
          <span>{demo ? '示例原始计时' : '或粘贴表格，包含表头'}</span>
          <textarea
            aria-label="逐轮计时表"
            spellCheck={false}
            value={text}
            readOnly={demo}
            placeholder={template + '\n'}
            rows={7}
            wrap="off"
            onChange={(e) => update(e.target.value)}
          />
        </label>
        {!demo && (
          <div className="subtop tc-meta">
            <small>只在本页处理。离开评估页即清空。</small>
            <button className="link" disabled={!raw && !fileError && !reading} onClick={() => update('')}>
              清空
            </button>
          </div>
        )}
        {fileError && (
          <div role="alert" className="tip">
            {fileError}
            {raw && '已保留原表格。请重新选择文件，或编辑表格继续。'}
          </div>
        )}
        {!fileError && text.trim() && error && (
          <div role="alert" className="tip">
            {error}
          </div>
        )}
        {!demo && (
          <div className="tc-check">
            <label>
              <input type="checkbox" checked={consistent} onChange={(e) => confirm(e.target.checked)} />
              我已统一输入、精度与计时范围。GPU 时间含传输和等待完成的时间。
            </label>
            <label>
              <input type="checkbox" checked={equal} onChange={(e) => verify(e.target.checked)} />
              我已核对输出，结果一致或在预定误差范围内。
            </label>
          </div>
        )}
        <div className="tc-source">
          {demo ? (
            <b>{name}</b>
          ) : (
            <>
              <label>
                <input type="checkbox" checked={compare} onChange={(e) => tie(e.target.checked)} />
                同时对照估算
              </label>
              <b>{name}</b>
              <button className="link" onClick={edit}>
                修改估算
                <ArrowRight size={14} />
              </button>
              {compare && selected !== -1 && <small>正在对照预设案例。请先确认这些参数对应同一任务。</small>}
            </>
          )}
        </div>
        <details open={!demo && !raw}>
          <summary>表格格式与计时口径</summary>
          <p>
            <code>single_ms</code> 为 CPU 单线程全程。<code>multi_ms</code> 为多线程全程。<code>gpu_ms</code>{' '}
            为 GPU 方案全程，含未替换的 CPU 阶段和往返。
          </p>
          <p>
            单线程必填。没测的多线程或 GPU 可删除整列或整列留空。支持逗号和制表符，UTF-8，最多 1000 轮、128
            KiB。请勿混入内置实验的跑分或纯算子计时。
          </p>
        </details>
      </section>
      <section className="block tc-output">
        {result && ready && !fileError && !reading ? (
          <Results r={result} demo={demo} save={report} trace={() => trace(demo)} />
        ) : (
          <div className="tc-wait">
            <Art id={7} />
            <h2>
              {reading
                ? '正在读取计时表'
                : fileError
                  ? '文件未载入'
                  : result
                    ? '已读入 ' + result.rounds + ' 轮计时'
                    : raw.trim()
                      ? '需要检查输入'
                      : '把估算和运行结果放在一起'}
            </h2>
            <p>
              {fileError || reading
                ? '读取成功后再确认计时条件。'
                : result
                  ? '先核对计时范围和输出正确性，勾选两项确认后再比较。'
                  : raw.trim()
                    ? '按提示修正表格或估算参数后，系统会重新计算。'
                    : '先估算，再用同一组任务的计时检查误差。还没有数据时，可以从完整的教学示例开始。'}
            </p>
            {!reading && !demo && !raw && !fileError && (
              <button className="secondary" onClick={toggle}>
                看看为什么排序变了
                <ChevronsRight size={16} />
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
