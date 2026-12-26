import { seq, threads, gpu, roof, workloads, estimate, fmt, type SceneProps } from '../model'
import { Chart, Selector, Slider, Block } from './Labs'
import { Art } from '../Art'
const counts = [1, 2, 4, 8, 16]
const batches = [1, 8, 32, 128, 512]
export const devices = ['单线程 CPU', '多线程 CPU', 'GPU']
export function Threads({ v, set }: SceneProps) {
  const { time, serial, overhead, part, lanes } = threads(v)
  const k = 581 / Math.max(100, time)
  const bar = (x: number, w: number, y: number, c: string) => (
    <rect x={x} y={y} width={Math.max(0, w)} height={22} fill={c} rx={Math.min(4, w / 2)} className="tween" />
  )
  return (
    <>
      <div className="control-row controls3">
        <Selector
          label="线程"
          value={counts.indexOf(v.workers)}
          list={counts}
          on={(i) => set({ workers: counts[i] })}
        />
        <Slider
          label="可并行"
          value={v.parallel}
          min={0}
          max={100}
          step={5}
          on={(parallel) => set({ parallel })}
          unit="%"
        />
        <Slider label="每加一线程" value={v.tax} min={0} max={4} on={(tax) => set({ tax })} unit=" ms" />
      </div>
      <Chart label="八核任务时间线">
        <Block x={24} y={14} w={752} h={295} fill="url(#cream)" edge="#445d69" screws />
        {['串行部分', '并行部分', '新增开销'].map((s, i) => (
          <g key={i} transform={`translate(${98 + i * 134} 35)`}>
            <rect width="19" height="16" rx="4" fill={['#e7a32f', '#189882', '#8881c6'][i]} />
            <text textAnchor="start" x="26" y="14" fontSize="16">
              {s}
            </text>
          </g>
        ))}
        <text x="710" y="50" textAnchor="end">
          总用时 {fmt(time)} ms
        </text>
        {seq(8).map((i) => (
          <g key={i} transform={'translate(0 ' + (65 + 28 * i) + ')'}>
            <text x="96" y="17" fontSize="16" fill={i < lanes ? '#1d3546' : '#798281'}>
              核 {i + 1}
            </text>
            <rect x="145" width={581} height="22" rx="5" fill="#d9dfd7" />
            {i === 0 && bar(145, serial * k, 0, 'url(#gold)')}
            {i < lanes && bar(145 + serial * k, part * k, 0, 'url(#body)')}
            {i === 0 && bar(145 + (part + serial) * k, overhead * k, 0, '#8a83c8')}
            {i < lanes && part > 0 && (
              <path
                d={`M${146 + serial * k} 11h${Math.max(0, part * k - 2)}`}
                stroke="#8df5d1"
                strokeWidth="3"
                strokeDasharray="7 15"
                className="pulse-path"
              />
            )}
          </g>
        ))}
        <path d={`M${145 + 100 * k} 61V288`} strokeDasharray="4 5" strokeWidth="2" stroke="#a96e26" />
        <path d={`M${145 + time * k} 63V288`} stroke="#19364a" strokeWidth="2.7" />
        <text x={145 + 100 * k} y="302" textAnchor="end" fontSize="14">
          单线程基准 100 ms
        </text>
      </Chart>
    </>
  )
}
export function GPU({ v, set }: SceneProps) {
  const r = gpu(v)
  const max = Math.max(r.host, r.total)
  return (
    <>
      <div className="control-row controls3">
        <Selector
          label="批量"
          list={batches}
          value={batches.indexOf(v.batch)}
          on={(i) => set({ batch: batches[i] })}
        />
        <Selector
          label="数据"
          list={['往返', '驻留']}
          value={v.resident}
          on={(resident) => set({ resident })}
        />
        <Selector label="分支" list={['统一', '分歧']} value={v.diverge} on={(diverge) => set({ diverge })} />
      </div>
      <Chart label="一组 32 个 GPU 计算通道和 CPU、GPU 耗时对比">
        {seq(15).map((i) => (
          <rect
            key={i}
            x={54 + i * 21}
            y={28}
            width={11}
            height={259}
            rx="3"
            fill="url(#gold)"
            stroke="#20354a"
            strokeWidth="2"
          />
        ))}
        <Block x={29} y={42} w={347} h={228} screws />
        <text x="201" y="81" className="white">
          GPU · 32 路计算通道
        </text>
        {seq(32).map((i) => {
          const active = v.batch > i
          return (
            <g key={i} transform={`translate(${55 + (i % 8) * 38} ${103 + Math.floor(i / 8) * 37})`}>
              <rect width="30" height="30" y="3" fill="#112334" rx={6} />
              <rect
                width="30"
                height="29"
                fill={active ? (v.diverge && i % 2 ? 'url(#gold)' : 'url(#glow)') : '#485e70'}
                rx={6}
              />
              {active && (
                <rect
                  className="pulse-core"
                  style={{ animationDelay: (i % 2) * v.diverge * 0.8 + 's' }}
                  x={6}
                  y={6}
                  width={18}
                  height={17}
                  rx={4}
                  fill="#ffffd9"
                />
              )}
            </g>
          )
        })}
        <text x="201" y="315" fontSize="17">
          {r.waves} 组任务　·　{v.diverge ? '两条路径' : '统一路径'}
        </text>
        <Block x={405} y={20} w={370} h={276} fill="url(#cream)" edge="#475c69" screws />
        {[r.host, r.total].map((n, i) => (
          <g key={i} transform={`translate(433 ${82 + i * 88})`}>
            <text textAnchor="start">{i ? 'GPU' : 'CPU'}</text>
            <text x="305" textAnchor="end" className="silk">
              {fmt(n)} ms
            </text>
            <rect y="16" width="305" height="34" rx="5" fill="#d7dad3" />
            {i ? (
              [r.copy, r.launch, r.kernel].map((value, j) => (
                <rect
                  key={j}
                  className="tween"
                  y="16"
                  x={(305 * [0, r.copy, r.copy + r.launch][j]) / max}
                  width={(305 * value) / max}
                  height="34"
                  fill={['#f2ac37', '#9b96d3', '#128675'][j]}
                  rx="3"
                />
              ))
            ) : (
              <rect y="16" width={(305 * n) / max} height="34" rx="4" className="tween" fill="url(#base)" />
            )}
          </g>
        ))}
        {['传输', '启动', '计算'].map((s, i) => (
          <g key={s}>
            <rect
              x={442 + i * 107}
              y="248"
              width="16"
              height="16"
              rx="4"
              fill={['#f2ac37', '#9b96d3', '#128675'][i]}
            />
            <text x={487 + i * 107} y="262" fontSize="16">
              {s}
            </text>
          </g>
        ))}
      </Chart>
    </>
  )
}
export function Roof({ v, set }: SceneProps) {
  const r = roof(v)
  const x = (value: number) => 118 + Math.log2(value) * 88
  const y = (value: number) => 251 - (Math.log2(value) + 4) * 24
  const px = x(v.ai),
    py = y(r.ceiling)
  return (
    <>
      <div className="control-row controls3">
        <Slider label="算术强度" value={v.ai} min={1} max={128} unit=" FLOP/B" on={(ai) => set({ ai })} />
        <Slider
          label="峰值"
          value={v.peak}
          min={4}
          max={16}
          step={4}
          unit=" TFLOP/s"
          on={(peak) => set({ peak })}
        />
        <Slider
          label="带宽"
          value={v.bw}
          min={200}
          max={800}
          step={100}
          unit=" GB/s"
          on={(bw) => set({ bw })}
        />
      </div>
      <Chart label="Roofline 双对数坐标图，点击图中位置修改算术强度">
        <Block x={15} y={9} w={770} h={302} fill="#fffdf6" edge="#455d68" />
        <text x={50} textAnchor="start" y="39" fontSize="16">
          吞吐上限 (TFLOP/s)
        </text>
        <text x={743} textAnchor="end" y="39" fontSize="16">
          算术强度 (FLOP/B)
        </text>
        {[0.125, 0.5, 2, 8, 16].map((n) => (
          <g key={n}>
            <path d={'M113 ' + y(n) + 'h626'} stroke="#d0d6cf" strokeWidth="1.4" strokeDasharray="4 5" />
            <text x="97" y={y(n) + 5} textAnchor="end" fontSize="16">
              {n}
            </text>
          </g>
        ))}
        {seq(8).map((i) => (
          <g key={i}>
            <path d={'M' + x(2 ** i) + ' 48v210'} stroke="#d0d6cf" strokeWidth="1.4" strokeDasharray="4 5" />
            <text x={x(2 ** i)} y="284" fontSize="16">
              {2 ** i}
            </text>
          </g>
        ))}
        <path d="M118 45v208h626" stroke="#4a5d63" strokeWidth="2.6" fill="none" />
        <path
          d={`M118 252V${y(v.bw / 1000)} L${x(r.balance)} ${y(v.peak)}H734V252Z`}
          fill="#32c396"
          opacity=".09"
        />
        <path
          d={`M118 ${y(v.bw / 1000)} L${x(r.balance)} ${y(v.peak)}`}
          stroke="#118371"
          strokeWidth="5"
          fill="none"
        />
        <path d={`M${x(r.balance)} ${y(v.peak)}H734`} stroke="#d58e1b" strokeWidth="5" />
        <path d={`M118 ${py}H${px}V252`} stroke="#146b82" strokeWidth="2" strokeDasharray="6 5" fill="none" />
        <circle cx={px} cy={py} r="15" fill="#118371" opacity=".26" className="pulse-core" />
        <circle cx={px} cy={py} r="8" fill="#fcce5b" stroke="#1c3448" strokeWidth="3.5" />
        <text
          x={px > 570 ? px - 22 : px + 22}
          y={py + 40}
          textAnchor={px > 570 ? 'end' : 'start'}
          fill="#096757"
        >
          {fmt(r.ceiling)} TFLOP/s
        </text>
        <rect
          x="108"
          y="45"
          width="638"
          height="221"
          fill="transparent"
          cursor="crosshair"
          onClick={(e) => {
            const bounds = e.currentTarget.getBoundingClientRect()
            set({
              ai: Math.min(
                128,
                Math.max(1, Math.round(2 ** ((((e.clientX - bounds.left) / bounds.width) * 638 - 10) / 88))),
              ),
            })
          }}
        />
      </Chart>
    </>
  )
}
const sizes = [1, 16, 128],
  cpuCounts = [2, 4, 8]
export function Decision({ v, set }: SceneProps) {
  const r = estimate(v)
  return (
    <div className="decision">
      <Selector
        label="工作负载"
        value={v.profile}
        list={workloads.map((w) => w.name)}
        on={(profile) => set({ profile })}
      />
      <div className="code-line">
        <code>{r.w.code}</code>
        <small>教学模型</small>
      </div>
      <div className="control-row controls3">
        <Selector
          label="输入 MB"
          value={sizes.indexOf(v.size)}
          list={sizes}
          on={(i) => set({ size: sizes[i] })}
        />
        <Selector
          label="线程"
          list={cpuCounts}
          value={cpuCounts.indexOf(v.workers)}
          on={(i) => set({ workers: cpuCounts[i] })}
        />
        <Selector
          label="数据"
          value={v.resident}
          list={['往返', '驻留']}
          on={(resident) => set({ resident })}
        />
      </div>
      <div className="candidates">
        {devices.map((d, i) => (
          <button key={d} aria-pressed={v.device === i} onClick={() => set({ device: i })}>
            <Art id={[2, 4, 5][i]} />
            <b>{d}</b>
            <div className="bar">
              <i style={{ width: (r.times[i] / Math.max(...r.times)) * 100 + '%' }} />
            </div>
            <span>{fmt(r.times[i], 3)} ms</span>
          </button>
        ))}
      </div>
    </div>
  )
}
