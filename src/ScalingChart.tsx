import { useState } from 'react'
import { ChartSpline, CheckCircle2, TriangleAlert, Download } from 'lucide-react'
import { dataFor, counts, workloads, scaleCSV, type ScaleRun } from './scaling'
import { display, timeMS } from './timings'
import { downloadText } from './download'
const ratio = (n: number | null) => (n === null ? '—' : display(n) + '×')
const percent = (n: number | null) => (n === null ? '—' : display(100 * n, 1) + '%')
const x = (i: number) => (100 * i) / 3
const metrics = ['加速比', '耗时', '并行效率']
export function ScalingChart({ run: r, prediction }: { run: ScaleRun; prediction?: number }) {
  const { rows, best, warnings, verdict } = dataFor(r)
  const [focus, select] = useState(2)
  const [metric, choose] = useState(0)
  const points = rows.map((s) => (metric === 0 ? s.speed : metric === 1 ? s.actual : s.efficiency))
  const positive = points.every((n) => n !== null)
  const high = Math.max(...points.map((n) => n ?? 0), metric === 0 ? 8 : metric === 1 ? 0.001 : 1)
  const top = metric === 1 ? high * 1.12 : high
  const y = (n: number) => 100 - (100 * n) / top
  const path = (a: (number | null)[]) => a.map((n, i) => x(i) + ',' + y(n ?? 0)).join(' ')
  const ideal = counts.map((n) => (metric === 0 ? n : metric === 1 ? rows[0].actual / n : 1))
  const show = (n: number | null) => (metric === 0 ? ratio(n) : metric === 1 ? timeMS(n!) : percent(n))
  const selected = rows[focus]
  const prev = rows[focus - 1]
  const note =
    selected.gain === null
      ? focus
        ? '低于计时精度。'
        : '这是所有方案共用的基线。'
      : '从 ' +
        prev.count +
        ' 增至 ' +
        selected.count +
        ' 个 Worker，单次耗时' +
        (Math.abs(selected.gain) < 0.0001
          ? '基本不变'
          : (selected.gain > 0 ? '减少 ' : '增加 ') + percent(Math.abs(selected.gain))) +
        '。'
  return (
    <section className="block sc-board">
      <div className="subtop">
        <h2>
          <ChartSpline size={20} />
          线程扩展曲线
        </h2>
        <span className={'sc-label' + (r.at ? '' : ' demo')}>
          {r.at ? '本机实测' : '教学样例 · 合成数据'}
        </span>
      </div>
      <p>
        {workloads[r.workload]} · {r.n.toLocaleString()} 项 ·{' '}
        {r.at ? new Date(r.at).toLocaleString('zh-CN') : '用于练习读图，不反映本机性能'}
      </p>
      <div className="sc-chart">
        <div className="subtop">
          <div className="sc-switch" role="group" aria-label="图表指标">
            {metrics.map((name, i) => (
              <button key={name} onClick={() => choose(i)} aria-pressed={i === metric}>
                {name}
              </button>
            ))}
          </div>
          <small>
            <i />
            {r.at ? '实测' : '样例'}
            <i /> 理想线性
          </small>
        </div>
        <div className="sc-axes">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="sc-line" style={{ top: i * 25 + '%' }}>
              <span>{metric === 1 ? display(top * (1 - i / 4), 2) : show(top * (1 - i / 4))}</span>
            </div>
          ))}
          <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none">
            <polyline
              points={path(ideal)}
              stroke="#f5ca80"
              strokeWidth={2}
              strokeDasharray="6 6"
              fill="none"
              vectorEffect="non-scaling-stroke"
            />
            {positive && (
              <>
                <polygon fill="#40d1b624" points={'0,100 ' + path(points) + ' 100,100'} />
                <polyline
                  points={path(points)}
                  stroke="#63e1c6"
                  strokeWidth={3}
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                />
              </>
            )}
          </svg>
          {points.map((v, i) => (
            <div key={i} className={'sc-axis' + (focus === i ? ' picked' : '')} style={{ left: x(i) + '%' }}>
              {v !== null && (
                <button
                  type="button"
                  className="sc-dot"
                  style={{ top: y(v) + '%' }}
                  aria-label={counts[i] + ' 个 Worker，' + metrics[metric] + ' ' + show(v)}
                  aria-pressed={focus === i}
                  onClick={() => select(i)}
                >
                  <span />
                </button>
              )}
              <b>{counts[i]}</b>
            </div>
          ))}
        </div>
        <div className="sc-unit">{metric === 1 ? '每次耗时（ms） · ' : ''}Worker 数量，每档翻倍</div>
      </div>
      <div className="sc-cards" role="group" aria-label="查看各档详情">
        {rows.map((s, i) => (
          <button
            key={s.count}
            aria-label={'查看 ' + s.count + ' 个 Worker'}
            aria-pressed={i === focus}
            onClick={() => select(i)}
          >
            <small>
              {s.count} <span>Worker</span>
            </small>
            <strong>{show(points[i])}</strong>
          </button>
        ))}
      </div>
      <div className="sc-detail" aria-live="polite">
        <div>
          <b>{selected.count} 个 Worker</b>
          <span>中位数 {timeMS(selected.actual)}</span>
          <span>加速 {ratio(selected.speed)}</span>
          <span>并行效率 {percent(selected.efficiency)}</span>
        </div>
        <p>
          {note}折算范围 {timeMS(selected.min)} 到 {timeMS(selected.max)}。
        </p>
      </div>
      <div className={warnings.length ? 'tip' : 'response'}>
        <strong>
          {warnings.length ? <TriangleAlert size={16} /> : <CheckCircle2 size={16} />} {verdict}
        </strong>
        {warnings.length
          ? warnings.join(' ')
          : (prediction
              ? '你预测 ' +
                prediction +
                ' 个 Worker，' +
                (prediction === best.count ? '与本次结果相符。' : '可以对照最短的一档，再试不同规模。')
              : '') +
            (r.workload
              ? '检查读带宽、缓存和调度开销。仅凭曲线无法确定瓶颈。'
              : '任务分得更细时，派发和同步的占比也可能变大。')}
      </div>
      <div className="sc-raw">
        <details>
          <summary>查看 8 轮数据</summary>
          <p>
            每组重复 {r.repeats} 次，表中为整组毫秒数。图表使用整组时间除以重复次数。
            {r.at ? '每次结果均一致，校验值 ' + r.answer.toLocaleString() + '。' : '样例未经实机测量。'}
          </p>
          <table>
            <thead>
              <tr>
                <th>轮</th>
                {counts.map((n) => (
                  <th key={n}>×{n}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.samples.map((row, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  {row.map((t, j) => (
                    <td key={j}>{display(t, 3)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
        <button
          className="secondary"
          onClick={() =>
            downloadText(
              'BitLab-线程扩展-' + (r.at || '教学样例') + '.csv',
              '\ufeff' + scaleCSV(r),
              'text/csv',
            )
          }
        >
          <Download size={15} />
          导出曲线 CSV
        </button>
      </div>
    </section>
  )
}
