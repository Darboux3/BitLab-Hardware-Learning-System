import { useRef, useState, type PointerEvent } from 'react'
import { Undo2, Redo2, Trash2, Lightbulb, Cable, Plus } from 'lucide-react'
import { boardOK } from './backup'
import { key, useSaved } from './state'
import { seq } from './model'
import { GateSymbol, press } from './scenes/Board'
import {
  parts,
  labels,
  numPins,
  point,
  connect,
  evaluate,
  presets,
  truthRows,
  addNode,
  type Circuit,
  type Node,
  type Port,
} from './circuit'
import './extras.css'
type Drag = { start?: Port; node?: Node; x: number; y: number; prev: Circuit; moved: boolean }
function line([x, y]: number[], [u, v]: number[]) {
  const d = Math.max(50, Math.abs(x - u) * 0.44)
  if (u < x) {
    const mid =
      Math.abs(y - v) > 125 ? (y + v) / 2 : Math.min(y, v) > 108 ? Math.min(y, v) - 85 : Math.max(y, v) + 85
    const right = Math.min(x + 40, 873),
      left = Math.max(7, u - 40)
    return `M${x} ${y}C${right} ${y} ${right} ${mid} ${x} ${mid}H${u}C${left} ${mid} ${left} ${v} ${u} ${v}`
  }
  return `M${x} ${y}C${x + d} ${y} ${u - d} ${v} ${u} ${v}`
}
const how = '点击元件添加，拖动元件移动。依次点两个端口接线，点击导线即可拆除。'
const same = (a: Port | null, b: Port) => !!a && a.id === b.id && a.pin === b.pin
export function Workshop() {
  const [c, save] = useSaved<Circuit>(key + '.board', presets[0], boardOK)
  const [undo, back] = useState<Circuit[]>([]),
    [redo, forward] = useState<Circuit[]>([])
  const [port, pick] = useState<Port | null>(null)
  const [chosen, select] = useState(0)
  const [status, say] = useState(how)
  const [preview, draw] = useState<number[] | null>(null)
  const drag = useRef<Drag | null>(null)
  const canvas = useRef<SVGSVGElement>(null)
  const values = evaluate(c),
    { ins, outs, rows } = truthRows(c)
  const get = (id: number) => c.nodes.find((n) => n.id === id)!
  const clear = () => {
    pick(null)
    draw(null)
    say(how)
  }
  const remember = (prev: Circuit) => {
    back((b) => [...b.slice(-49), prev])
    forward([])
  }
  const commit = (newC: Circuit, text = '', selectId = 0) => {
    remember(c)
    save(newC)
    clear()
    select(selectId)
    if (text) say(text)
  }
  const history = (prev: boolean) => {
    const stack = prev ? undo : redo
    if (!stack.length) return
    const move = prev ? back : forward,
      other = prev ? forward : back
    other((s) => [...s, c])
    move(stack.slice(0, -1))
    save(stack.at(-1)!)
    clear()
    select(0)
  }
  const link = (a: Port, b: Port) => {
    if (same(a, b)) {
      clear()
      return
    }
    try {
      commit(connect(c, a, b), '连接完成。一个输出端可以连接多个输入端。')
    } catch (error) {
      clear()
      say((error as Error).message)
    }
  }
  const choose = (next: Port) => {
    if (port) link(port, next)
    else {
      pick(next)
      select(0)
      say(
        next.pin < 0
          ? '已选中输出端。点击目标元件左侧的输入端。'
          : '已选中输入端。点击另一个元件右侧的输出端。',
      )
    }
  }
  const xy = (e: PointerEvent) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(canvas.current!.getScreenCTM()!.inverse())
    return [p.x, p.y]
  }
  const begin = (e: PointerEvent, node?: Node, start?: Port) => {
    if (e.button !== 0 || !e.isPrimary) return
    const [x, y] = xy(e)
    canvas.current!.setPointerCapture(e.pointerId)
    e.stopPropagation()
    drag.current = { x, y, node, start, prev: c, moved: false }
    if (node) {
      select(node.id)
      clear()
    }
  }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d || !e.isPrimary) return
    const [x, y] = xy(e),
      dx = x - d.x,
      dy = y - d.y
    if (!d.moved && Math.hypot(dx, dy) < 5) return
    d.moved = true
    if (d.start) {
      pick(d.start)
      draw([x, y])
      return
    }
    const n = d.node!
    const clamp = (u: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(u / 4) * 4))
    const after = { ...n, x: clamp(n.x + dx, 87, 793), y: clamp(n.y + dy, 63, 407) }
    save({ ...c, nodes: c.nodes.map((t) => (t.id === n.id ? after : t)) })
  }
  const finish = (e: PointerEvent) => {
    const d = drag.current
    if (!d || !e.isPrimary) return
    drag.current = null
    draw(null)
    if (d.start) {
      if (!d.moved) {
        choose(d.start)
        return
      }
      const [x, y] = xy(e)
      for (const n of c.nodes) {
        for (const pin of [...seq(numPins(n.kind)), ...(n.kind === 'LED' ? [] : [-1])]) {
          const [u, v] = point(n, pin)
          if (Math.hypot(u - x, v - y) < 22) {
            link(d.start, { id: n.id, pin })
            return
          }
        }
      }
      clear()
    } else if (d.node && d.moved) {
      const n = get(d.node.id)
      if (c.nodes.some((o) => o.id !== n.id && Math.abs(n.x - o.x) < 150 && Math.abs(n.y - o.y) < 96)) {
        save(d.prev)
        say('元件位置重叠了，请换个空位。')
      } else remember(d.prev)
    } else if (d.node?.kind === 'INPUT') toggle(d.node)
  }
  const toggle = (n: Node) =>
    commit(
      { ...c, nodes: c.nodes.map((o) => (o.id === n.id ? { ...o, bit: 1 - o.bit } : o)) },
      '开关 ' + n.label + ' 已切换到 ' + (1 - n.bit) + '。',
      n.id,
    )
  const remove = () => {
    if (chosen)
      commit(
        {
          nodes: c.nodes.filter((n) => n.id !== chosen),
          edges: c.edges.filter((e) => e.from !== chosen && e.to !== chosen),
        },
        '已移除元件和关联导线，可撤销。',
      )
  }
  const component = (n: Node) => {
    const val = values.get(n.id),
      input = n.kind === 'INPUT',
      led = n.kind === 'LED'
    const active = !!val
    const title = (input ? '开关 ' : led ? '指示灯 ' : '逻辑门 ') + n.label
    return (
      <g key={n.id} className="movable" transform={`translate(${n.x} ${n.y})`}>
        <g
          role="button"
          tabIndex={0}
          aria-label={title}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              if (input) toggle(n)
              else select(n.id)
            }
          }}
          onPointerDown={(e) => begin(e, n)}
        >
          <rect x="-68" y="-39" width="136" height="87" rx={16} fill="#b8ac8f" opacity=".35" />
          <rect
            x="-68"
            y="-41"
            width="136"
            height="85"
            rx={14}
            fill="#132a3a"
            stroke="#132a3a"
            strokeWidth="3"
          />
          <rect
            x="-68"
            y="-45"
            width="136"
            height="85"
            rx={14}
            fill={input ? '#267f73' : led ? '#faf3de' : '#2c455a'}
            stroke="#192f41"
            strokeWidth="2.5"
          />
          <rect
            x="-64"
            y="-41"
            width="128"
            height="77"
            rx={11}
            fill="none"
            stroke={led ? '#c6b893' : '#7e9fa5'}
          />
          <g textAnchor="middle" fill={led ? '#213443' : '#fffdf4'} fontSize="18" fontWeight="bold">
            <text y="-16">
              {n.label} {input || led ? '· ' + (val ?? '?') : ''}
            </text>
            {input ? (
              <g transform="translate(0 11)">
                <rect
                  x="-41"
                  y="-18"
                  width="82"
                  height="36"
                  rx="10"
                  fill="#162f40"
                  stroke="#90b6ac"
                  strokeWidth="1.5"
                />
                <g
                  style={{
                    transform: 'translateX(' + (active ? 19 : -19) + 'px)',
                    transition: 'transform .18s ease',
                  }}
                >
                  <rect x="-18" y="-14" width="36" height="28" rx="7" fill={active ? '#ffc252' : '#edeadf'} />
                  <path d="M-5-6V6M0-6V6M5-6V6" strokeWidth="2" stroke="#a66c36" strokeLinecap="round" />
                </g>
              </g>
            ) : led ? (
              <g>
                {active && <circle cy="11" r="29" fill="#ffbd31" opacity=".32" className="halo" />}
                <circle
                  cy="11"
                  r="18"
                  stroke="#212f3a"
                  strokeWidth="2.5"
                  fill={active ? '#ff7339' : '#aaa79f'}
                />
                <circle cy="10" r="12" fill={active ? '#fff7ac' : '#827d75'} />
                <ellipse cx="-6" cy="4" rx="4" ry="3" fill="white" />
              </g>
            ) : (
              <g transform="translate(0 10) scale(.68)">
                <GateSymbol gate={parts.indexOf(n.kind) - 1} stroke={active ? '#83f7d5' : '#f4f0dd'} />
              </g>
            )}
          </g>
          {chosen === n.id && (
            <rect
              x="-73"
              y="-50"
              width="146"
              height="100"
              rx="18"
              fill="none"
              stroke="#158877"
              strokeWidth="2.5"
              strokeDasharray="5 4"
            />
          )}
        </g>
        {[...seq(numPins(n.kind)), ...(led ? [] : [-1])].map((pin) => {
          const [x, y] = point(n, pin),
            p = { id: n.id, pin }
          const src = pin === -1 ? n.id : c.edges.find((e) => e.to === n.id && e.pin === pin)?.from
          const state = src ? values.get(src) : null
          return (
            <g
              className="terminal"
              key={pin}
              transform={'translate(' + (x - n.x) + ' ' + (y - n.y) + ')'}
              {...press(title + (pin < 0 ? ' 输出端' : ' 输入端 ' + (pin + 1)), () => choose(p))}
              onPointerDown={(e) => begin(e, undefined, p)}
              onClick={undefined}
            >
              <circle r="18" fill="transparent" />
              <circle r="11" fill="#fffbee" stroke={same(port, p) ? '#ec9231' : '#233848'} strokeWidth="3" />
              <circle r={7} fill={state == null ? '#edb551' : state ? '#14b993' : '#657583'} />
            </g>
          )
        })}
      </g>
    )
  }
  const missing = c.nodes.reduce((count, n) => count + numPins(n.kind), 0) - c.edges.length
  const half =
    ins.length === 2 &&
    outs.length === 2 &&
    [0, 1].some((i) =>
      rows.every((r) => r.out[i] === (r.bits[0] ^ r.bits[1]) && r.out[1 - i] === (r.bits[0] & r.bits[1])),
    )
  return (
    <div
      className="workshop fade"
      onKeyDown={(e) => {
        if (e.key === 'Escape') clear()
        if (e.key === 'Delete') remove()
        if (e.ctrlKey && e.key.toLowerCase() === 'z') {
          e.preventDefault()
          history(!e.shiftKey)
        }
      }}
    >
      <div className="page-heading">
        <div>
          <h1>电路工坊</h1>
          <p>把简单的门组合起来，搭建自己的数字电路。</p>
        </div>
        <div className="row presets">
          <span>示例</span>
          {['双开关', '半加器', '三人表决器'].map((s, i) => (
            <button
              className="secondary"
              key={s}
              onClick={() => commit(presets[i], '已载入' + s + '。点击撤销可以找回刚才的电路。')}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      <div className="work-grid">
        <section className="block design">
          <div className="palette">
            <div className="part-list">
              {parts.map((p, i) => (
                <button
                  key={p}
                  onClick={() => {
                    try {
                      const next = addNode(c, p)
                      commit(
                        next,
                        '已添加' + labels[i] + '。拖到合适的位置，再连接端口。',
                        next.nodes.at(-1)!.id,
                      )
                    } catch (error) {
                      say((error as Error).message)
                    }
                  }}
                  title={'添加' + labels[i]}
                >
                  <Plus size={13} />
                  {i === 0 || i === 5 ? labels[i] : p}
                </button>
              ))}
            </div>
            <div className="action-list">
              <button
                className="bare"
                title="撤销"
                aria-label="撤销"
                disabled={!undo.length}
                onClick={() => history(true)}
              >
                <Undo2 />
              </button>
              <button
                className="bare"
                title="重做"
                aria-label="重做"
                disabled={!redo.length}
                onClick={() => history(false)}
              >
                <Redo2 />
              </button>
              <button
                className="bare"
                title="删除选中元件"
                aria-label="删除选中元件"
                disabled={!chosen}
                onClick={remove}
              >
                <Trash2 />
              </button>
              <button
                className="secondary"
                disabled={!c.nodes.length}
                onClick={() => commit(presets[3], '已清空画板，可通过撤销恢复。')}
              >
                清空
              </button>
            </div>
          </div>
          <div className="board-scroll">
            <svg
              ref={canvas}
              viewBox="0 0 880 470"
              className="work-canvas"
              aria-label="电路画板"
              onPointerMove={move}
              onPointerUp={finish}
              onPointerCancel={() => {
                if (drag.current?.moved) save(drag.current.prev)
                drag.current = null
                clear()
              }}
              onPointerDown={(e) => {
                if (e.target === canvas.current) {
                  clear()
                  select(0)
                }
              }}
            >
              {c.nodes.length === 0 && (
                <text x="440" y="228" textAnchor="middle" fill="#7b8376" fontSize="21">
                  从上方添加开关、逻辑门和指示灯
                </text>
              )}
              {c.edges.map((e, i) => {
                const d = line(point(get(e.from), -1), point(get(e.to), e.pin)),
                  val = values.get(e.from)
                return (
                  <g
                    key={i}
                    className="wire tap"
                    {...press('拆除导线 ' + (i + 1), () =>
                      commit(
                        { ...c, edges: c.edges.filter((a) => e !== a) },
                        '已拆线。黄色端口需要连接信号。',
                      ),
                    )}
                  >
                    <path d={d} fill="none" stroke="transparent" strokeWidth="22" />
                    <path d={d} fill="none" stroke="#203443" strokeWidth="9" />
                    <path
                      d={d}
                      fill="none"
                      stroke={val === null ? '#f4bd5a' : val ? '#33b99c' : '#98a8ac'}
                      strokeWidth="5"
                    />
                    {!!val && (
                      <path
                        d={d}
                        fill="none"
                        className="pulse-path"
                        stroke="#eeffdc"
                        strokeDasharray="4 18"
                        strokeWidth="3"
                      />
                    )}
                  </g>
                )
              })}
              {preview && port && (
                <path
                  d={line(point(get(port.id), port.pin), preview)}
                  strokeDasharray="8 6"
                  strokeWidth="4"
                  stroke="#168e80"
                  fill="none"
                  pointerEvents="none"
                />
              )}
              {c.nodes.map(component)}
            </svg>
          </div>
          <div className="work-status" role="status">
            <Cable size={19} />
            {status}
            {port && (
              <button className="link" onClick={clear}>
                取消
              </button>
            )}
          </div>
        </section>
        <aside className="block work-truth">
          <div className="subtop">
            <h2>实时真值表</h2>
            <span className="small-label">{c.nodes.length} 个元件</span>
          </div>
          {!!ins.length && !!outs.length ? (
            <>
              <p>点击任意一行，应用这组输入。</p>
              <div className="table-holder">
                <div className="matrix">
                  <div className="tr head">
                    {[...ins, ...outs].map((n) => (
                      <span key={n.id}>{n.label}</span>
                    ))}
                  </div>
                  {rows.map(({ bits, active, out }, i) => (
                    <button
                      key={i}
                      className={'tr' + (active ? ' marked' : '')}
                      onClick={() =>
                        commit({
                          ...c,
                          nodes: c.nodes.map((n) =>
                            n.kind === 'INPUT' ? { ...n, bit: bits[ins.indexOf(n)] } : n,
                          ),
                        })
                      }
                    >
                      {bits.map((n, i) => (
                        <span key={i}>{n}</span>
                      ))}
                      {out.map((n, i) => (
                        <span className="output-cell" key={i}>
                          {n ?? '?'}
                        </span>
                      ))}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="tip">至少添加一个开关和一个指示灯，才会生成真值表。</div>
          )}
          <div className="legend">
            <span>低电平</span>
            <span>高电平</span>
            <span>信号未定</span>
          </div>
          <div className="response">
            {missing ? (
              <>还有 {missing} 个输入端没有接线。问号表示信号不完整。</>
            ) : half ? (
              <>
                <strong>半加器已验证</strong>4 组输入都符合加法规则。一个灯表示和，另一个灯表示进位。
              </>
            ) : (
              <>右端发出信号，左端接收。接到已有连线的输入端会替换原线。</>
            )}
          </div>
          <div className="gate-desc">
            <Lightbulb size={18} />
            试一试，用两个开关、一个异或门、一个与门和两盏灯搭出半加器。
          </div>
        </aside>
      </div>
    </div>
  )
}
