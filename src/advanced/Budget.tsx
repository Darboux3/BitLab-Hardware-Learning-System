import { useState } from 'react'
import { Settings2, ChevronRight } from 'lucide-react'
import { seq, fmt } from '../model'
import { budget, GiB, bounds } from './engine'
import { Values, Message, type PanelProps } from './widgets'

type Field = keyof typeof bounds
const names: Record<Field, string> = {
  params: '参数量 B',
  layers: '层数',
  heads: 'KV 头数',
  dim: '头维度',
  batch: '并发序列',
  tokens: '每条 token 数',
  card: '显卡 GiB',
  reserve: '预留 GiB',
}
function NumberEdit({ field, v, update }: PanelProps<'budget'> & { field: Field }) {
  const [text, edit] = useState<string | null>(null)
  const [min, max] = bounds[field],
    integral = !['params', 'card', 'reserve'].includes(field)
  const bad = (value: string) => {
    const n = Number(value)
    return (
      !value ||
      !Number.isFinite(n) ||
      n < min ||
      n > max ||
      (integral ? !Number.isInteger(n) : Math.abs(n * 1000 - Math.round(n * 1000)) > 1e-7)
    )
  }
  const invalid = text !== null && bad(text)
  return (
    <label className="budget-number">
      <span>{names[field]}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={integral ? 1 : 0.001}
        aria-label={names[field]}
        aria-invalid={invalid}
        value={text ?? v[field]}
        onChange={(e) => {
          const value = e.target.value
          edit(value)
          if (!bad(value)) update({ [field]: Number(value) })
        }}
        onBlur={() => edit(null)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
        }}
      />
      {invalid && (
        <small role="alert">
          {min}–{max}
          {integral ? ' 整数' : ' 至多三位小数'}，保留上次有效值
        </small>
      )}
    </label>
  )
}
function GraphicsCard({ over }: { over: boolean }) {
  return (
    <svg className="budget-gpu" viewBox="0 0 254 132" fill="none" aria-hidden>
      <defs>
        <linearGradient id="ventCase" x2=".9" y2=".5">
          <stop stopColor="#5d7c88" />
          <stop offset=".5" stopColor="#344e65" />
          <stop offset="1" stopColor="#192f44" />
        </linearGradient>
        <linearGradient id="blade" x2="1" y2=".35">
          <stop stopColor="#295163" />
          <stop offset=".65" stopColor="#548692" />
          <stop offset="1" stopColor="#aee5cd" />
        </linearGradient>
      </defs>
      <g transform="translate(3,20) skewY(-4)" stroke="#0e2432" strokeWidth={2} strokeLinejoin="round">
        <path d="M18 11H231V104H18Z" fill="#217a68" />
        <path d="M47 103H168V113H47Z" fill="#ffd374" />
        {seq(21).map((i) => (
          <path key={i} d={`M${51 + i * 5.6} 106v5`} stroke="#b8793c" strokeWidth="1.3" />
        ))}
        <path d="M4 1H15V111H9V8H4Z" fill="#adc7ce" />
        <path d="M19 6H229L244 16V89L231 100H30L19 89Z" fill="#243f50" />
        <path d="M19 6H228L240 15H31Z" fill="#99b5bf" />
        <path d="M27 12H232L244 22V91L234 100H30L19 90V22Z" fill="url(#ventCase)" />
        <path d="M22 38l28-23h42M166 97h54l20-17" stroke="#92b4bc" strokeWidth="2.4" />
        <path
          d="M121 26l21-7-13 25 10-3-20 42 6-30-11 5Z"
          stroke="none"
          fill={over ? '#ff9161' : '#6fe1b4'}
        />
        {[71, 187].map((x, j) => (
          <g key={x} transform={`translate(${x} 56)`}>
            <circle r="40" fill="#1c2c3a" stroke="#779aa2" />
            <circle r="36" fill="#0c1f2d" />
            <g className="gpu-fan" style={{ animationDelay: -0.65 * j + 's' }}>
              {seq(9).map((i) => (
                <path
                  key={i}
                  transform={`rotate(${i * 40})`}
                  d="M-3-7Q-17-15-8-32Q-1-36 9-32Q-5-23 4-8Z"
                  fill="url(#blade)"
                  strokeWidth=".8"
                />
              ))}
            </g>
            <circle r="10" fill="#102938" stroke="#88b4b8" />
            <circle r="6" stroke="none" fill={over ? '#ff9161' : '#ffcf75'} />
          </g>
        ))}
      </g>
    </svg>
  )
}
const gib = (n: number) => fmt(n / GiB, 2)
const volume = (n: number) => (n > 0 && n / GiB < 0.01 ? '< 0.01' : String(gib(n)))
export function BudgetPanel({ v, update }: PanelProps<'budget'>) {
  const b = budget(v),
    over = !b.fits
  const part = [
    ['权重', b.weight],
    ['KV 缓存', b.kv],
    ['预留', b.reserve],
  ] as const
  const scale = Math.max(b.capacity, b.used)
  return (
    <>
      <div className={'budget-face' + (over ? ' over' : '')}>
        <div className="budget-top">
          <GraphicsCard over={over} />
          <div className="budget-result">
            <small>
              {v.params}B · 单卡推理 / {v.card} GiB
            </small>
            <strong>
              {volume(b.used)}
              <span> GiB</span>
            </strong>
            <b>
              {over ? '超出预算' : '可用余量'} {volume(Math.abs(b.remaining))} GiB
            </b>
          </div>
        </div>
        <div className="vram-bar" aria-label={'预计占用 ' + gib(b.used) + ' GiB'}>
          {part.map(([k, n]) => (
            <span key={k} style={{ width: (n / scale) * 100 + '%' }} />
          ))}
          {over && <i style={{ left: (b.capacity / scale) * 100 + '%' }} />}
        </div>
        <div className="vram-key">
          {part.map(([k, n]) => (
            <span key={k}>
              <i />
              {k} <b>{volume(n)}</b>
            </span>
          ))}
        </div>
      </div>
      <div className="budget-select">
        <Values
          name="权重位宽"
          values={[4, 8, 16, 32]}
          value={v.weightBits}
          change={(weightBits) => update({ weightBits })}
        />
        <Values
          name="KV 位宽"
          values={[8, 16, 32]}
          value={v.kvBits}
          change={(kvBits) => update({ kvBits })}
        />
        <div className="token-line">
          <span>上下文</span>
          {[2048, 4096, 8192, 16384, 32768].map((tokens) => (
            <button aria-pressed={v.tokens === tokens} key={tokens} onClick={() => update({ tokens })}>
              {tokens / 1024}K
            </button>
          ))}
        </div>
      </div>
      <div className="budget-fields">
        {(['tokens', 'batch', 'card', 'reserve'] as const).map((field) => (
          <NumberEdit key={field} {...{ field, v, update }} />
        ))}
      </div>
      <details className="arch-settings">
        <summary>
          <Settings2 size={16} />
          调整模型架构{' '}
          <span>
            {v.params}B · {v.layers} 层 · {v.heads} KV 头 · {v.dim} 维
          </span>
          <ChevronRight size={15} />
        </summary>
        <div className="budget-fields">
          {(['params', 'layers', 'heads', 'dim'] as const).map((field) => (
            <NumberEdit key={field} {...{ field, v, update }} />
          ))}
        </div>
      </details>
      <Message warn={over}>
        {b.weight + b.reserve > b.capacity
          ? '权重与预留已经超过显存。缩短上下文也无法装下。'
          : '固定并发时，每条最多 ' +
            b.maxTokens.toLocaleString() +
            ' 个 token。固定当前长度时，最多 ' +
            b.maxBatch.toLocaleString() +
            ' 条并发。仅按容量估算。'}
      </Message>
    </>
  )
}
