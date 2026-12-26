import { useId } from 'react'
import { Activity, Power } from 'lucide-react'
import { bits, seq } from '../model'
import { register, halfClock, edgeLimit } from './engine'
import { Action, Message, Previous, type PanelProps } from './widgets'

function Waveform({ r }: { r: ReturnType<typeof register> }) {
  const visible = r.samples.slice(-8),
    start = r.samples.length - visible.length
  const arrow = useId()
  const w = visible.length > 6 ? 66 : 86,
    x = (i: number) => 66 + i * w
  const end = x(Math.max(6, visible.length))
  const line = (kind: 'high' | 'write', y: number) => {
    const prior = r.samples[start - 1]?.[kind] ?? false
    return (
      'M48 ' +
      (prior ? y - 13 : y + 13) +
      visible.map((s, i) => 'H' + x(i) + 'V' + (s[kind] ? y - 13 : y + 13) + 'H' + x(i + 1)).join('')
    )
  }
  return (
    <div className="wave-case">
      <div>
        <b>
          <Activity size={15} />
          时序记录
        </b>
        <small>
          最近 8 个半拍　·　{r.samples.length}/{edgeLimit}
        </small>
      </div>
      <svg
        viewBox={`0 0 ${end + 6} 152`}
        role="img"
        aria-label={
          visible.length
            ? '最近半拍的时钟、写使能、输入与输出。' +
              visible
                .map(
                  (s, i) =>
                    '第' +
                    (start + i + 1) +
                    '步 ' +
                    (s.high ? '升' : '降') +
                    '，WE ' +
                    Number(s.write) +
                    '，D ' +
                    s.data +
                    '，Q ' +
                    s.q,
                )
                .join('。')
            : '点击走半拍开始记录波形'
        }
      >
        <defs>
          <marker id={arrow} orient="auto" refX="4" refY="3" markerWidth="6" markerHeight="6">
            <path d="M0 0L5 3L0 6Z" fill="#f8bc52" />
          </marker>
        </defs>
        {['CLK', 'WE', 'D', 'Q'].map((s, i) => (
          <g key={s}>
            <text x="8" y={[30, 68, 105, 139][i]} fill={i === 3 ? '#7be8c5' : '#ebf2eb'}>
              {s}
            </text>
            <path
              d={`M48 ${[25, 63, 100, 134][i]}H${end}`}
              stroke="#77919b"
              strokeDasharray="3 5"
              opacity=".45"
            />
          </g>
        ))}
        {seq(Math.max(6, visible.length) + 1).map((i) => (
          <path key={i} d={`M${x(i)} 4V148`} stroke="#607887" opacity=".5" />
        ))}
        {visible.map((s, i) => (
          <g key={start + i} className="log-sample">
            {s.high && s.write && (
              <rect x={x(i) + 2} y="5" width={w - 4} height="142" rx={5} fill="#65e3bd" opacity=".08" />
            )}
            {[s.data, s.q].map((word, j) => (
              <g key={j}>
                <rect
                  x={x(i) + 3}
                  y={86 + j * 34}
                  width={w - 6}
                  height="27"
                  rx="5"
                  fill={j ? '#265a5c' : '#324d61'}
                />
                <text x={x(i) + w / 2} y={105 + j * 34} fill={j ? '#8af7ce' : '#fff7db'} textAnchor="middle">
                  {bits(word)}
                </text>
              </g>
            ))}
          </g>
        ))}
        <path d={line('high', 25)} stroke="#68e4c2" strokeWidth="3" fill="none" strokeLinejoin="round" />
        <path d={line('write', 63)} stroke="#c4bcff" strokeWidth="3" fill="none" strokeLinejoin="round" />
        {visible.map((s, i) =>
          s.high ? (
            <path
              key={i}
              d={`M${x(i)} 42v-30`}
              markerEnd={`url(#${arrow})`}
              stroke="#f8bc52"
              strokeWidth="2"
            />
          ) : null,
        )}
        {!visible.length && (
          <text x={(end + 45) / 2} y={81} textAnchor="middle" fill="#ffd796">
            走半拍，在这里观察波形
          </text>
        )}
      </svg>
    </div>
  )
}
export function RegisterPanel({ v, update }: PanelProps<'reg'>) {
  const r = register(v),
    last = r.last
  const full = v.log.length === edgeLimit
  return (
    <>
      <div className="reg-board">
        <div className="reg-side">
          <b>
            输入 D <em>{v.data}</em>
          </b>
          <div className="binary-pins">
            {[8, 4, 2, 1].map((n) => (
              <button
                key={n}
                aria-pressed={!!(n & v.data)}
                aria-label={'D 权重 ' + n}
                onClick={() => update({ data: v.data ^ n })}
              >
                <span>{n & v.data ? 1 : 0}</span>
                <small>{n}</small>
              </button>
            ))}
          </div>
        </div>
        <div className="reg-core">
          <div className="reg-tracks">
            {seq(4).map((i) => (
              <i key={i} className={v.data & (8 >> i) ? 'live' : ''} />
            ))}
          </div>
          <div className={'reg-silicon' + (r.high && last?.write ? ' sampling' : '')}>
            <small>4 BIT</small>
            <strong>REG</strong>
            <span>{r.high ? 'CLK ↑' : 'CLK 0'}</span>
          </div>
          <div className="reg-tracks">
            {seq(4).map((i) => (
              <i key={i} className={r.q & (8 >> i) ? 'live' : ''} />
            ))}
          </div>
        </div>
        <div className="reg-side">
          <b>
            输出 Q <em>{r.q}</em>
          </b>
          <div className="binary-pins reg-lights" aria-label={'寄存器输出 ' + bits(r.q)}>
            {[...bits(r.q)].map((digit, i) => (
              <div key={i}>
                <i className={digit === '1' ? 'on' : ''} />
                <small>{digit}</small>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="ax-toolbar reg-controls">
        <button
          className="reg-enable"
          aria-label="写使能"
          aria-pressed={v.write}
          onClick={() => update({ write: !v.write })}
        >
          <Power size={15} />
          写使能 WE <b>{v.write ? '1 · 开' : '0 · 关'}</b>
        </button>
        <div className="ax-actions">
          <Previous disabled={!v.log.length} back={() => update({ log: v.log.slice(0, -1) })} />
          <Action disabled={full} doIt={() => update(halfClock(v))}>
            走半拍
          </Action>
          <span className="ax-tag">{full ? '已满' : r.high ? '下次 ↓ 下降沿' : '下次 ↑ 上升沿'}</span>
        </div>
      </div>
      <Waveform r={r} />
      <Message warn={full}>
        {full
          ? '已记录 16 个半拍。可撤回一步，或重置后重新记录。'
          : !last
            ? '从 Q = 0000 开始。点左侧数字设定输入，再走半拍。'
            : (last.high
                ? last.write
                  ? '上升沿采样，Q ← ' + bits(last.data) + '。'
                  : 'WE 为 0，忽略这次上升沿。Q 仍为 ' + bits(last.q) + '。'
                : '下降沿不写入，Q 保持 ' + bits(last.q) + '。') +
              (v.data !== last.data || v.write !== last.write ? ' 输入刚改变，记录要等下一步才更新。' : '')}
      </Message>
    </>
  )
}
