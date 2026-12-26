import { useEffect, useState } from 'react'
import { Activity, Pause, Play, SkipBack, SkipForward, MousePointerClick } from 'lucide-react'
import { type Trace, type Span, spanLength, spanMS, overlap, unit } from './trace'
import { display } from './timings'

const names = { work: '工作', copy: '传输', wait: '等待' }
const tickLabel = (ms: number) => {
  const s = display(ms, 3)
  return s.length > 7 ? ms.toExponential(1) : s
}
const nameOf = (s: Span) => s.lane + ' · ' + s.stage
const labelOf = (s: Span) => nameOf(s) + ' · ' + spanMS(spanLength(s))

export function TracePlayer({ data: t, paused }: { data: Trace; paused: boolean }) {
  const [selected, pick] = useState(t.events.find((s) => s.kind === 'wait') ?? t.events[0])
  const midpoint = (s: Span) => Math.floor((s.start + s.end) / 2)
  const [pos, set] = useState(midpoint(selected))
  const [playing, play] = useState(false)
  const [hidden, hide] = useState(document.hidden)
  const relative = (time: number) => (100 * time) / t.elapsed + '%'
  const at = (time: number) => relative(time - t.origin)
  const band = t.bands.find((b) => b.start <= pos && pos < b.end)
  const { others, covered } = overlap(t, selected)
  const seek = (ns: number) => {
    play(false)
    set(ns)
  }
  const choose = (s: Span) => {
    pick(s)
    seek(midpoint(s))
  }
  const jump = (d: number) => {
    const idx = band ? t.bands.indexOf(band) : t.bands.length
    const next = t.bands[idx + d]
    seek(next ? next.start : d < 0 ? t.origin : t.end)
  }
  useEffect(() => {
    const on = () => hide(document.hidden)
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  useEffect(() => {
    if (!playing || paused || hidden) return
    let remainder = 0
    const timer = window.setInterval(() => {
      remainder += t.elapsed
      const step = Math.floor(remainder / 200)
      remainder -= step * 200
      set((n) => Math.min(t.end, n + step))
    }, 40)
    return () => clearInterval(timer)
  }, [t, playing, paused, hidden])
  useEffect(() => {
    if (pos === t.end) play(false)
  }, [pos, t.end])
  const start = () => {
    if (pos === t.end) set(t.origin)
    play(!playing)
  }
  const current = band?.active.map((s) => s.stage).join('、') ?? ''
  return (
    <section id="tl-chart" className="block tl-board" tabIndex={-1}>
      <div className="subtop">
        <h2>
          <Activity size={20} /> 运行时间线
        </h2>
        <div className="tl-legend">
          {Object.entries(names).map(([key, value]) => (
            <span className={key} key={key}>
              {value}
            </span>
          ))}
        </div>
      </div>
      <div className="tl-scope">
        <div className="tl-axis">
          <span>ms</span>
          <div>
            {[0, 1, 2, 3, 4].map((n) => (
              <span key={n}>{tickLabel((n * t.elapsed) / (4 * unit))}</span>
            ))}
          </div>
        </div>
        <div className="tl-lanes">
          {t.tracks.map(({ lane, list }) => (
            <div key={lane} className="tl-lane">
              <span title={lane}>{lane}</span>
              <div className="tl-track">
                {list.map((s) => {
                  const width = spanLength(s) / t.elapsed
                  const lit = band?.active.includes(s)
                  return (
                    <button
                      key={s.id}
                      title={labelOf(s)}
                      aria-label={labelOf(s)}
                      className={s.kind + (lit ? ' lit' : '')}
                      aria-pressed={s === selected}
                      style={{ left: at(s.start), width: relative(spanLength(s)) }}
                      onClick={() => choose(s)}
                      tabIndex={s === selected ? 0 : -1}
                    >
                      <span>{width > 0.085 ? s.stage : ''}</span>
                      {width > 0.215 && <small>{display(spanLength(s) / unit, 3)} ms</small>}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
          <div className="tl-marker" aria-hidden>
            <i style={{ left: at(pos) }} />
          </div>
        </div>
        <div className="tl-now">
          <strong>{spanMS(pos - t.origin)}</strong>
          <span>{pos === t.end ? '本轮结束' : current || '这个区间没有记录'}</span>
        </div>
      </div>
      <div className="tl-scrub">
        <button className="primary" onClick={start} aria-label={playing ? '暂停时间线' : '播放时间线'}>
          {playing ? <Pause size={16} /> : <Play size={16} />}
          {playing ? '暂停' : '播放'}
        </button>
        <button
          className="secondary"
          aria-label="上一区间"
          disabled={pos === t.origin}
          onClick={() => jump(-1)}
        >
          <SkipBack size={15} />
        </button>
        <input
          aria-label="时间线位置"
          type="range"
          min={t.origin}
          max={t.end}
          step={1}
          value={pos}
          aria-valuetext={spanMS(pos - t.origin) + '，' + (current || '无事件')}
          onKeyDown={(e) => {
            if (['ArrowRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft'].includes(e.key)) {
              e.preventDefault()
              jump(e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1)
            }
          }}
          onChange={(e) => seek(Number(e.target.value))}
        />
        <button className="secondary" aria-label="下一区间" disabled={pos === t.end} onClick={() => jump(1)}>
          <SkipForward size={15} />
        </button>
      </div>
      <div className="tl-focus">
        <label>
          <MousePointerClick size={16} />
          选看阶段
          <select
            aria-label="选看阶段"
            value={selected.id}
            onChange={(e) => choose(t.events[+e.target.value])}
          >
            {t.events.map((s) => (
              <option key={s.id} value={s.id}>
                {labelOf(s)}
              </option>
            ))}
          </select>
        </label>
        <div aria-live="polite">
          <b>
            {nameOf(selected)}　{spanMS(selected.start - t.origin)} – {spanMS(selected.end - t.origin)}
          </b>
          <p>
            {names[selected.kind]}用时 {spanMS(spanLength(selected))}。
            {others.length
              ? '其中 ' +
                spanMS(covered) +
                ' 与其他轨道的工作或传输重叠，涉及' +
                others
                  .slice(0, 4)
                  .map((s) => s.stage)
                  .join('、') +
                (others.length > 4 ? '等' : '') +
                '。'
              : '这一段没有与其他轨道的工作或传输重叠。'}
          </p>
        </div>
      </div>
    </section>
  )
}
