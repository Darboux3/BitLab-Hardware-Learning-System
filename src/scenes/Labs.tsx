import { useId, type ReactNode } from 'react'
import { Minus, Plus, ChevronRight, ChevronsRight, ChevronLeft } from 'lucide-react'
import { seq, addBits, cpu, cache, patterns, type SceneProps } from '../model'
import { press } from './Board'

export function Chart({ label, children }: { label: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 800 330" className="diagram" aria-label={label}>
      <defs>
        {[
          ['base', '#385467', '#182d3e'],
          ['body', '#328c80', '#1f5c66'],
          ['gold', '#ffe18a', '#ffad38'],
          ['cream', '#fffdf1', '#ede6d5'],
          ['glow', '#85ebcb', '#39ba9b'],
          ['violet', '#c1c4ff', '#9a9dee'],
        ].map(([id, c, d]) => (
          <linearGradient key={id} id={id} x2=".3" y2="1">
            <stop stopColor={c} />
            <stop offset="1" stopColor={d} />
          </linearGradient>
        ))}
        <marker
          id="arr"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="4.3"
          markerHeight="4.3"
          orient="auto-start-reverse"
        >
          <path d="M0 0L10 5L0 10Z" fill="#138c75" />
        </marker>
      </defs>
      {children}
    </svg>
  )
}
export function Block({
  x,
  y,
  w,
  h,
  r = 13,
  fill = 'url(#base)',
  edge = '#142a3a',
  screws = false,
}: {
  x: number
  y: number
  w: number
  h: number
  r?: number
  fill?: string
  edge?: string
  screws?: boolean
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect y="10" width={w} height={h} rx={r} fill="#876b3b" opacity=".15" />
      <rect y="5" width={w} height={h} rx={r} fill={edge} stroke={edge} strokeWidth="2" />
      <rect width={w} height={h} rx={r} fill={fill} stroke={edge} strokeWidth="2.5" />
      <rect
        x="4"
        y="4"
        width={w - 8}
        height={h - 8}
        rx={Math.max(2, r - 4)}
        fill="none"
        stroke="white"
        opacity=".34"
        strokeWidth="1.4"
      />
      {screws &&
        [14, w - 14].map((u) =>
          [14, h - 14].map((t) => (
            <g key={t + u * 10000} transform={`translate(${u} ${t})`}>
              <circle r="5" fill="url(#cream)" stroke={edge} strokeWidth="1.5" />
              <path d="M-2 -2L2 2" stroke={edge} strokeWidth="1.5" />
            </g>
          )),
        )}
    </g>
  )
}
export function Selector({
  label,
  list,
  value,
  on,
}: {
  label: string
  list: (string | number)[]
  value: number
  on: (i: number) => void
}) {
  return (
    <div className="selector" role="group" aria-label={label}>
      <span>{label}</span>
      <div>
        {list.map((n, i) => (
          <button key={i} aria-pressed={value === i} onClick={() => on(i)}>
            {n}
          </button>
        ))}
      </div>
    </div>
  )
}
export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  on,
  unit = '',
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  on: (i: number) => void
  unit?: string
}) {
  const id = useId()
  return (
    <label className="slider" htmlFor={id}>
      <span>
        {label}{' '}
        <b>
          {value}
          {unit}
        </b>
      </span>
      <input
        type="range"
        id={id}
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => on(+e.target.value)}
      />
    </label>
  )
}
function Adjust({ label, value, on }: { label: string; value: number; on: (i: number) => void }) {
  return (
    <div className="adjust">
      <span>{label}</span>
      <button aria-label={label + '减一'} disabled={value <= 0} onClick={() => on(value - 1)}>
        <Minus size={15} />
      </button>
      <b>{value}</b>
      <button aria-label={label + '加一'} disabled={value >= 15} onClick={() => on(value + 1)}>
        <Plus size={15} />
      </button>
    </div>
  )
}
function Steps({
  value,
  max,
  on,
  end,
}: {
  value: number
  max: number
  on: (n: number) => void
  end: string
}) {
  return (
    <div className="steps">
      <button className="secondary" aria-label="退回一步" onClick={() => on(value - 1)} disabled={value <= 0}>
        <ChevronLeft size={16} />
      </button>
      <button className="secondary primary-step" onClick={() => on(value === max ? 0 : value + 1)}>
        {value === max ? '回到起点' : end}
        <ChevronRight size={16} />
      </button>
      <button className="secondary" disabled={value === max} onClick={() => on(max)}>
        {max === 16 ? '读完' : '运行到底'}
        <ChevronsRight size={16} />
      </button>
    </div>
  )
}
export function Adder({ v, set }: SceneProps) {
  const bits = addBits(v)
  return (
    <>
      <Chart label="四位二进制全加器，点击输入位切换">
        <Block x={55} y={15} w={690} h={295} fill="url(#body)" screws />
        <path d="M79 214H720M79 217H720" stroke="#a5d4b8" strokeWidth="1.4" />
        <g className="white">
          <text x="137" y="52">
            权重
          </text>
          <text x="134" y="106" className="big">
            A
          </text>
          <text x="134" y="168" className="big">
            B
          </text>
          <text x="134" y="273" className="big">
            Σ
          </text>
          <text x="152" y="206" fontSize="15">
            进位
          </text>
          <text x="646" y="52">
            十进制
          </text>
        </g>
        {[v.a, v.b, v.a + v.b].map((n, j) => (
          <g key={j}>
            <rect
              x="601"
              y={[65, 127, 230][j]}
              width="89"
              height="55"
              rx="9"
              fill="#162c3a"
              stroke="#749b90"
              strokeWidth="2"
            />
            <text x="645" y={[103, 165, 268][j]} fill={j < 2 ? '#fff1d0' : '#81ffcd'} className="big">
              {n}
            </text>
          </g>
        ))}
        {bits.map(({ i, left, right, sum, cout }) => (
          <g key={i} transform={'translate(' + (526 - i * 92) + ' 0)'}>
            <text y="52" className="white">
              {1 << i}
            </text>
            {[left, right].map((n, j) => {
              const field = j ? 'b' : 'a'
              return (
                <g
                  className="tap"
                  key={j}
                  transform={`translate(0 ${67 + j * 62})`}
                  {...press(`${field.toUpperCase()} 权重 ${1 << i}`, () =>
                    set({ [field]: v[field] ^ (1 << i) }),
                  )}
                  aria-pressed={!!n}
                >
                  <Block x={-33} y={0} w={66} h={44} fill={n ? 'url(#gold)' : 'url(#cream)'} r={9} />
                  <text y={32} className="big" key={n}>
                    {n}
                  </text>
                  <rect className="focus-halo" x="-36" y="-3" width="72" height="51" rx="10" />
                </g>
              )
            })}
            <g key={'carry' + cout} opacity={cout ? 1 : 0.45}>
              <path
                d="M-2 199H-65m8-7-9 7 9 7"
                fill="none"
                stroke={cout ? '#ffda69' : '#b6dac8'}
                strokeWidth="3.5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {cout === 1 && (
                <path
                  d="M-2 199H-60"
                  className="pulse-path"
                  stroke="white"
                  strokeDasharray="5 17"
                  strokeWidth="4"
                />
              )}
              <text x="14" y="205" fontSize="17" fill={cout ? '#ffe38e' : '#d0e6d5'}>
                {cout}
              </text>
            </g>
            <rect
              x="-33"
              y="230"
              width="66"
              height="55"
              rx="9"
              fill="#172e40"
              stroke={sum ? '#8ff4d3' : '#6f9e98'}
              strokeWidth="2"
            />
            <text y="269" key={'sum' + sum} fill={sum ? '#83fcd1' : '#b3c8cf'} className="light-pop big">
              {sum}
            </text>
          </g>
        ))}
        <text x="188" y="274" fontSize="16" fill={v.a + v.b >= 16 ? '#ffe085' : '#a0cbbf'}>
          C = {(v.a + v.b) >> 4}
        </text>
      </Chart>
    </>
  )
}
const stages = ['取指', '译码', '执行']
export function CPU({ v, set }: SceneProps) {
  const m = cpu(v)
  const active = m.phase
  const plus = (n: number) => set({ tick: n })
  const light = (n: number) => (active === n ? 'url(#gold)' : '#385567')
  const wires = ['M232 112H296', 'M232 168H296', 'M232 224H296']
  return (
    <>
      <div className="control-row">
        <Adjust label="初值" value={v.base} on={(base) => set({ base, tick: 0 })} />
        <Adjust label="加数" value={v.add} on={(add) => set({ add, tick: 0 })} />
        <Steps value={v.tick} max={9} end="下一拍" on={plus} />
      </div>
      <Chart label="三条指令依次进入 CPU，寄存器与内存读写">
        <Block x={12} y={38} w={220} h={240} fill="url(#cream)" edge="#516371" screws />
        <text x="122" y="71">
          指令存储区
        </text>
        {m.instructions.map((text, i) => (
          <g key={i}>
            <rect
              x={27}
              y={89 + i * 56}
              width="190"
              height="45"
              rx="7"
              fill={m.inst === i ? '#ffd579' : '#fffcf4'}
              stroke={m.inst === i ? '#d49024' : '#d0ccbc'}
              strokeWidth="1.5"
            />
            <text x="42" y={118 + i * 56} textAnchor="start" fontSize="17" className="silk">
              {i} {text}
            </text>
            <path d={wires[i]} stroke={m.inst === i ? '#158b79' : '#b7b6a4'} strokeWidth="4" />
            {active === 0 && i === m.inst && (
              <path
                d={wires[i]}
                className="pulse-path"
                stroke="#74ffdb"
                strokeWidth="5"
                strokeDasharray="5 17"
              />
            )}
          </g>
        ))}
        {seq(10).map((i) => (
          <g key={i}>
            <rect
              x={306 + i * 29}
              y="20"
              width="14"
              height="286"
              rx="4"
              stroke="#1d3445"
              strokeWidth="1.7"
              fill="url(#gold)"
            />
          </g>
        ))}
        <Block x={280} y={34} w={324} h={250} screws />
        <text x="442" y="67" className="white">
          CPU · 第 {v.tick} / 9 拍
        </text>
        {stages.map((s, i) => (
          <g key={i} transform={'translate(' + (307 + i * 95) + ' 88)'}>
            <rect width="80" height="44" rx="8" fill={light(i)} stroke="#79949e" strokeWidth="1.5" />
            <text x="40" y="29" fill={active === i ? '#233849' : '#d6e7e9'}>
              {s}
            </text>
          </g>
        ))}
        <rect
          x="306"
          y="149"
          width="268"
          height="101"
          rx="12"
          fill="#102835"
          stroke="#506878"
          strokeWidth="1.5"
        />
        <g className="white">
          <text x="381" y="183">
            寄存器 R
          </text>
          <text x="381" y="225" key={m.reg} fill="#83fedd" className="big light-pop">
            {m.reg}
          </text>
          <path
            d="M454 166h36l14 12 14-12h35l-18 62h-62Z"
            fill={m.inst === 1 && active >= 1 ? 'url(#gold)' : 'url(#body)'}
            stroke="#82beb4"
            strokeWidth="2"
          />
          <text x="503" y="211" fill={m.inst === 1 && active >= 1 ? '#1c3041' : 'white'}>
            ALU
          </text>
        </g>
        <Block x={661} y={84} w={123} h={161} fill="url(#body)" screws />
        <text x="722" y="126" className="white">
          内存 M
        </text>
        <rect x="678" y="148" width="89" height="62" rx="7" fill="#152e3f" />
        <text x="723" y="191" fill="#ffd577" className="big light-pop" key={m.mem}>
          {m.mem}
        </text>
        {['M661 141H606', 'M606 191h55'].map((d, i) => (
          <g key={i} opacity={m.inst === 2 * i && active === 2 ? 1 : 0.32}>
            <path d={d} stroke="#138c75" strokeWidth="4" markerEnd="url(#arr)" />
            {m.inst === 2 * i && active === 2 && (
              <path d={d} className="pulse-path" stroke="#ffc24e" strokeDasharray="5 17" strokeWidth="5" />
            )}
          </g>
        ))}
      </Chart>
    </>
  )
}
export function Cache({ v, set }: SceneProps) {
  const { slots, events, addresses, last, counts } = cache(v)
  return (
    <>
      <div className="control-row">
        <Selector
          label="顺序"
          list={patterns}
          value={v.pattern}
          on={(pattern) => set({ pattern, step: 0 })}
        />
        <Steps value={v.step} max={16} on={(step) => set({ step })} end="读下一个" />
      </div>
      <Chart label="主内存、两行缓存和读取轨迹">
        <Block x={16} y={17} w={768} h={70} fill="url(#cream)" edge="#506471" />
        <text x="86" y="60">
          主内存
        </text>
        {seq(4).map((i) => (
          <g key={i} transform={`translate(${145 + 156 * i} 30)`}>
            <rect
              width="144"
              height="44"
              rx="8"
              fill={last?.block === i ? 'url(#gold)' : '#e2e5da'}
              stroke={last?.block === i ? '#c28418' : '#aeb7ad'}
              strokeWidth="1.6"
            />
            {seq(4).map((j) => (
              <text key={j} x={18 + j * 36} y={30} className="silk" fontSize="22">
                {i * 4 + j}
              </text>
            ))}
            <path
              d={`M72 62V78L${(i % 2 ? 441 : 150) - i * 156} 98v16`}
              stroke="#819785"
              strokeWidth="3"
              fill="none"
              opacity=".42"
            />
            {last?.block === i && !last.hit && (
              <path
                d={`M72 62V78L${(i % 2 ? 441 : 150) - i * 156} 98v16`}
                className="pulse-path"
                stroke="#d18919"
                strokeWidth="5"
                strokeDasharray="9 13"
                fill="none"
              />
            )}
          </g>
        ))}
        <text x="81" y="181">
          缓存
        </text>
        {slots.map((s, i) => (
          <g key={i}>
            <Block
              x={161 + i * 291}
              y={140}
              w={268}
              h={69}
              fill={last?.slot === i ? 'url(#body)' : 'url(#base)'}
            />
            <text x={201 + i * 291} y="181" className="white" fontSize="16">
              行 {i}
            </text>
            {seq(4).map((j) => (
              <g key={j}>
                <rect
                  x={233 + i * 291 + 46 * j}
                  y="153"
                  width="41"
                  height="43"
                  rx="7"
                  fill={s >= 0 && last?.a === 4 * s + j ? 'url(#gold)' : '#fdf8e5'}
                />
                <text x={254 + i * 291 + 46 * j} y="182" className="silk" fontSize="22">
                  {s < 0 ? '–' : s * 4 + j}
                </text>
              </g>
            ))}
          </g>
        ))}
        <text x="81" y="279">
          轨迹
        </text>
        {addresses.map((a, i) => (
          <g
            key={i}
            transform={'translate(' + (139 + 40 * i) + ' 244)'}
            className="tap"
            {...press('读到第 ' + (i + 1) + ' 次', () => set({ step: i + 1 }))}
          >
            <rect
              width="36"
              height="49"
              rx="6"
              stroke={v.step === i + 1 ? '#1e3348' : '#c4c2b0'}
              strokeWidth={v.step === i + 1 ? 3 : 1.4}
              fill={!events[i] ? '#faf8ef' : events[i].hit ? '#9be5ca' : '#ffd887'}
            />
            <text x="18" y="30" className="silk">
              {a}
            </text>
            {v.step === i + 1 && <path d="M18 54l-7 10h14Z" fill="#1d3445" />}
          </g>
        ))}
        <text x="172" y="319" textAnchor="start" fontSize="15" fill="#326655">
          绿色命中
        </text>
        <text x="262" y="319" textAnchor="start" fontSize="15" fill="#995e0e">
          黄色未命中
        </text>
        <text x="765" y="319" textAnchor="end" fontSize="16" fill="#506471">
          首次 {counts.首次未命中}　容量 {counts.容量未命中}　冲突 {counts.冲突未命中}
        </text>
      </Chart>
    </>
  )
}
