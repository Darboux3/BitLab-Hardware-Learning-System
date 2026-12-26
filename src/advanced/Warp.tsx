import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { warp } from './engine'
import { seq, pad, fmt } from '../model'
import { Values, KPIs, gridKey, useGrid, Message, type PanelProps } from './widgets'

export function WarpPanel({ v, update }: PanelProps<'warp'>) {
  const r = warp(v),
    f = r.focus
  const lane = useGrid(v.lane),
    sector = useGrid(f.sector)
  return (
    <>
      <div className="ax-toolbar warp-controls">
        <Values
          name="线程数"
          values={[8, 16, 32]}
          value={v.active}
          change={(active) => update({ active, lane: Math.min(active - 1, v.lane) })}
        />
        <Values name="步长" values={[1, 2, 4, 8]} value={v.stride} change={(stride) => update({ stride })} />
        <div className="word-offset">
          <span>偏移</span>
          <button aria-label="偏移减一" disabled={!v.offset} onClick={() => update({ offset: v.offset - 1 })}>
            <ChevronLeft size={15} />
          </button>
          <b>{v.offset} 项</b>
          <button
            aria-label="偏移加一"
            disabled={v.offset === 7}
            onClick={() => update({ offset: v.offset + 1 })}
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>
      <div className="warp-die">
        <div className="die-head">
          <strong>线程束　/　WARP 0</strong>
          <small>亮色线程共用一段</small>
        </div>
        <div
          className="lane-group"
          role="group"
          aria-label="线程编号，方向键移动，回车选择"
          onKeyDown={gridKey}
        >
          {seq(32).map((i) => (
            <button
              key={i}
              disabled={i >= v.active}
              {...lane(i)}
              aria-pressed={v.lane === i}
              aria-label={'线程编号 ' + i}
              className={r.lanes[i]?.sector === f.sector ? 'peer' : ''}
              onClick={() => update({ lane: i })}
            >
              {pad(i)}
            </button>
          ))}
        </div>
      </div>
      <div className="lane-map">
        {[
          ['线程', pad(f.id)],
          ['元素', f.word],
          ['字节偏移', f.address + ' B'],
          ['段号', pad(f.sector)],
        ].map(([label, val], i) => (
          <div key={label}>
            {i !== 0 && <ArrowRight size={17} />}
            <span>
              {label}
              <b key={f.id}>{val}</b>
            </span>
          </div>
        ))}
      </div>
      <div className="sector-head">
        <b>覆盖的内存段</b>
        <span>每段 32 B · 每格 4 B</span>
      </div>
      <div className="sector-list" role="group" aria-label="内存段，方向键移动，回车追踪" onKeyDown={gridKey}>
        {r.sectors.map(({ id, lanes }) => (
          <button
            key={id}
            {...sector(id)}
            aria-label={'查看内存段 ' + id}
            aria-pressed={id === f.sector}
            onClick={() => update({ lane: lanes[0].id })}
          >
            <b>{pad(id)}</b>
            <span>
              {seq(8).map((j) => (
                <i
                  key={j}
                  className={
                    f.sector === id && f.within === j
                      ? 'focus'
                      : lanes.some((l) => l.within === j)
                        ? 'filled'
                        : ''
                  }
                />
              ))}
            </span>
          </button>
        ))}
      </div>
      <KPIs
        values={[
          ['有效数据', r.requested + ' B'],
          ['覆盖 ' + r.sectors.length + ' 段', r.fetched + ' B'],
          ['有效占比', fmt(r.efficiency, 1) + '%'],
        ]}
      />
      <Message>
        线程 {f.id} 读第 {f.word} 号元素，地址偏移 {f.address} B。第 {f.sector} 段覆盖 {f.sector * 32}–
        {f.sector * 32 + 31} B，供 {r.peers.length} 个线程共用。
      </Message>
    </>
  )
}
