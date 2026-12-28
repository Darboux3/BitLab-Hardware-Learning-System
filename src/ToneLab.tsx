import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, CheckCircle2, CircleStop, Download, FlaskConical, Play, Table2 } from 'lucide-react'
import { makeImage, makeLut, makeTile } from './tone'
import {
  launchTone,
  powers,
  sequences,
  sizes,
  toneCSV,
  toneStats,
  variants,
  type ToneResult,
} from './toneTrial'
import { downloadText } from './download'
import { useTrial } from './useTrial'
import './tone.css'

const tile = makeTile()
function Preview({ power }: { power: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [cut, split] = useState(48)
  const [value, pick] = useState(64)
  const lut = useMemo(() => makeLut(power), [power])
  const pixels = useMemo(() => makeImage(tile.length, power, tile)(true), [power])
  useEffect(() => {
    const c = canvas.current?.getContext('2d')
    if (!c) return
    const img = c.createImageData(128, 128)
    for (let i = 0; i < tile.length; i++) {
      const v = i % 128 < (128 * cut) / 100 ? tile[i] : pixels[i >> 1]
      img.data[4 * i] = img.data[4 * i + 1] = img.data[4 * i + 2] = v
      img.data[4 * i + 3] = 255
    }
    c.putImageData(img, 0, 0)
  }, [cut, pixels])
  const point = `${value},${255 - lut[value]}`
  return (
    <section className="block tn-preview">
      <h2>
        <Table2 size={20} />
        一张表替代重复计算
      </h2>
      <p>每个灰度字节只有 256 种可能。指数固定时，先算好所有答案，同一张表就能反复用。</p>
      <div className="tn-visual">
        <div className="tn-image">
          <canvas
            width="128"
            height="128"
            aria-label="灰度测试图，左侧为输入，右侧为调色并水平缩小后的输出"
            ref={canvas}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              const pos = (v: number) => Math.min(127, Math.max(0, Math.floor(v * 128)))
              pick(tile[pos((e.clientY - r.top) / r.height) * 128 + pos((e.clientX - r.left) / r.width)])
            }}
          />
          <span className="tn-split" style={{ left: cut + '%' }} />
          <b style={{ visibility: cut < 22 ? 'hidden' : 'visible' }}>输入</b>
          <b style={{ visibility: cut > 78 ? 'hidden' : 'visible' }}>输出</b>
        </div>
        <input
          type="range"
          min="0"
          max="100"
          aria-label="对比输入输出"
          value={cut}
          onChange={(e) => split(Number(e.target.value))}
        />
      </div>
      <p>
        拖动分界或点图取样。这张 128 × 128 测试图用于说明算法。实际计时按选定的像素数取图案的前缀或重复拼接。
      </p>
      <div className="tn-demo">
        <span>
          输入 <b>{value}</b>
          <i style={{ background: `rgb(${value} ${value} ${value})` }} />
        </span>
        <ArrowRight size={16} />
        <span>
          表中结果 <b>{lut[value]}</b>
          <i style={{ background: `rgb(${lut[value]} ${lut[value]} ${lut[value]})` }} />
        </span>
      </div>
      <div className="tn-curve">
        <svg
          viewBox="-7 -10 270 275"
          role="img"
          aria-label="调色曲线，横轴为原灰度，纵轴为新灰度，虚线为不作调整"
        >
          <path d="M0 0V255H255" stroke="#859691" strokeWidth="2" fill="none" />
          <path d="M0 255L255 0" stroke="#86958b" strokeDasharray="7 5" strokeWidth="2" />
          <polyline
            points={Array.from(lut, (n, i) => i + ',' + (255 - n)).join(' ')}
            stroke="#0b8877"
            strokeWidth="5"
            fill="none"
          />
          <polyline
            points={`0,${255 - lut[value]} ${point} ${value},255`}
            fill="none"
            stroke="#be7329"
            strokeWidth="3"
          />
          <circle cx={value} cy={255 - lut[value]} r="7" fill="#eeaa42" stroke="#80411a" strokeWidth="2" />
        </svg>
        <div>
          <code>
            table[{value}] = {lut[value]}
          </code>
          <p>
            255 × ({value} ÷ 255) 的 {power} 次方，四舍五入得到上面的值。
            {power < 1 ? '指数小于 1 时，中间灰度会变亮。' : '指数大于 1 时，中间灰度会变暗。'}
          </p>
        </div>
      </div>
      <label className="tn-slider">
        输入灰度
        <input type="range" min="0" max="255" value={value} onChange={(e) => pick(Number(e.target.value))} />
      </label>
    </section>
  )
}

const micro = (ms: number) => (ms > 0 && ms < 0.00001 ? '<0.01' : Number((ms * 1000).toFixed(2)).toString())
function Results({ r }: { r: ToneResult }) {
  const { rows, verdict, warnings } = toneStats(r)
  const max = Math.max(...rows.map((row) => row.actual), Number.EPSILON)
  return (
    <section className="tn-results" aria-label="调色实测结果">
      <div className="subtop">
        <h3>每帧中位数 · 微秒</h3>
        <button
          className="secondary"
          onClick={() => downloadText('BitLab-查表对照.csv', '\ufeff' + toneCSV(r), 'text/csv')}
        >
          <Download size={15} />
          导出调色 CSV
        </button>
      </div>
      {rows.map(({ name, actual }) => (
        <div className="tn-bar" key={name}>
          <strong>{name}</strong>
          <span>
            <i style={{ width: (100 * actual) / max + '%' }} />
          </span>
          <b>{micro(actual)} μs</b>
        </div>
      ))}
      <div className="tn-checked" role="status">
        <strong>
          <CheckCircle2 size={16} />
          六轮组末输出逐字节一致
        </strong>
        <p>
          {verdict}。{warnings.join(' ')}
        </p>
      </div>
      <p>
        每组连续处理 {r.repeats.toLocaleString()} 帧，再按帧折算。比较后两行，可观察重复建表的成本。尝试换成
        {r.n > 4096 ? ' 64' : ' 1,048,576'} 像素，留意相同的准备工作还能占多少时间。
      </p>
      <details>
        <summary>六轮原始数据 · 整组毫秒</summary>
        <div className="tn-table">
          <div>
            <span>轮次</span>
            {variants.map((v) => (
              <b key={v}>{v}</b>
            ))}
          </div>
          {r.samples.map((sample, i) => (
            <div key={i}>
              <span>{i + 1}</span>
              {sample.map((v, k) => (
                <span key={k}>{Number(v.toFixed(3))}</span>
              ))}
            </div>
          ))}
        </div>
      </details>
    </section>
  )
}

export function ToneLab() {
  const [power, setPower] = useState(0.8),
    [n, setN] = useState(sizes[2])
  const [result, setResult] = useState<ToneResult | null>(null)
  const [done, step] = useState(0)
  const { busy, start, stop, error, clear } = useTrial()
  const launch = () => {
    setResult(null)
    step(0)
    void start((signal) => launchTone(n, power, signal, step), setResult)
  }
  const options = (label: string, values: number[], v: number, change: (x: number) => void) => (
    <div>
      <strong>{label}</strong>
      <div className="hp-toggle" role="group" aria-label={label}>
        {values.map((x) => (
          <button
            key={x}
            disabled={busy}
            aria-pressed={x === v}
            onClick={() => {
              if (x !== v) {
                clear()
                setResult(null)
                change(x)
              }
            }}
          >
            {x.toLocaleString('en-US')}
          </button>
        ))}
      </div>
    </div>
  )
  return (
    <div className="tn-grid">
      <Preview power={power} />
      <section className="block tn-test">
        <h2>
          <FlaskConical size={20} />
          验证查表优化
        </h2>
        <p>
          浏览器会在一个 Worker
          中运行三种实现。这里测的是内置的灰度程序，耗时与导入的采样文件或合成示例相互独立。
        </p>
        <div className="tn-choices">
          {options('调色指数', powers, power, setPower)}
          {options('每帧像素数', sizes, n, setN)}
        </div>
        <div className="tn-code">
          <div>
            <span>直接计算</span>
            <code>out[i] = gamma(src[i])</code>
          </div>
          <div>
            <span>每帧建表</span>
            <code>
              fill(table) <b>→</b> out[i] = table[src[i]]
            </code>
          </div>
          <div>
            <span>复用查表</span>
            <code>out[i] = table[src[i]]</code>
          </div>
        </div>
        <div className="tn-run">
          {busy ? (
            <>
              <span role="status">
                {done ? `已计时 ${done}/${sequences.length} 轮` : '预热并校准重复次数…'}
              </span>
              <button className="secondary" onClick={stop}>
                <CircleStop size={16} />
                停止调色实测
              </button>
            </>
          ) : (
            <button className="primary" onClick={launch}>
              <Play size={15} />
              实测三种实现
            </button>
          )}
        </div>
        {error && (
          <p role="status" className="tip">
            {error}
          </p>
        )}
        {result && <Results r={result} />}
        <details className="tn-notes">
          <summary>怎样保证比较公平？</summary>
          <p>
            先分配相同的输入和缓冲区。每帧都做调色和相邻像素两两平均，输出宽度减半，图示拉伸回原宽方便比较。「每帧建表」把
            256 次计算放进计时，「复用查表」提前算好，假定多帧共用同一指数。
          </p>
          <p>
            先预热两轮再校准，每种实现各跑六组，涵盖三种方案的全部排列。每组结束后将完整输出与直接计算的基准逐字节比较。计时不含
            Worker 创建、数据生成、界面渲染和校验。
          </p>
          <p>
            结果只代表当前浏览器和任务。切换面板后数据不保留，需要复查时先导出
            CSV。不要把这些数值代入上一页的合成采样。
          </p>
        </details>
      </section>
    </div>
  )
}
