import {
  LockKeyhole,
  ArrowDown,
  ArrowUp,
  UnfoldVertical,
  ChevronRight,
  ShieldCheck,
  Lightbulb,
} from 'lucide-react'
import { counter, paths, counterSteps, workers } from './engine'
import { seq } from '../model'
import { Choices, Message, Previous, type PanelProps } from './widgets'

export const methods = ['普通加一', '互斥锁', '原子加']
export function CounterPanel({ v, update }: PanelProps<'counter'>) {
  const s = counter(v),
    max = counterSteps(v.mode)
  const op = v.mode === 2 ? ['原子加'] : ['读', '加', '写']
  const options = paths[v.mode],
    left = options.filter((p) => p.order.startsWith(v.order))
  const lost = left.filter((p) => p.result === 1).length
  return (
    <>
      <div className="ax-toolbar">
        <Choices
          name="更新方式"
          items={methods}
          value={v.mode}
          change={(mode) => update({ mode, order: '' })}
        />
        <button className="ax-text" disabled={!v.order} onClick={() => update({ order: '' })}>
          清空时序
        </button>
      </div>
      <div className="counter-board">
        {workers.map((who) => {
          const pc = s.pc[who],
            end = pc === op.length,
            can = s.available.includes(who)
          return (
            <div className={'thread-node who-' + who + (can ? ' available' : '')} key={who}>
              <h3>线程 {who}</h3>
              <div className="personal-value">
                <small>{v.mode === 2 ? '操作后读数' : '临时变量'}</small>
                <strong key={s.temp[who] ?? -1}>{s.temp[who] ?? '–'}</strong>
              </div>
              <div className="thread-phases">
                {op.map((p, i) => (
                  <span key={p} className={i < pc ? 'passed' : i === pc && can ? 'ready' : ''}>
                    {p}
                  </span>
                ))}
              </div>
              <button
                disabled={!can}
                aria-label={'推进线程 ' + who}
                onClick={() => update({ order: v.order + who })}
              >
                {end ? (
                  '已完成'
                ) : can ? (
                  <>
                    {who} · {op[pc]}
                    <ChevronRight size={17} />
                  </>
                ) : (
                  <>
                    <LockKeyhole size={14} />
                    等待锁
                  </>
                )}
              </button>
            </div>
          )
        })}
        <div className="shared-node">
          <div className="shared-paths">
            {workers.map((who) => (
              <div key={who} className={'shared-line who-' + who + (s.last?.who === who ? ' selected' : '')}>
                {v.mode === 2 ? <UnfoldVertical /> : s.pc[who] === 3 ? <ArrowUp /> : <ArrowDown />}
              </div>
            ))}
          </div>
          <div className="shared-value">
            <small>共享计数</small>
            <strong key={v.order}>{s.shared}</strong>
            <span>
              {v.mode === 1 ? (s.owner ? s.owner + ' 持锁' : '锁空闲') : v.mode === 2 ? '不可分割' : '无保护'}
            </span>
          </div>
        </div>
      </div>
      <div className="ax-toolbar counter-toolbar">
        <b>
          执行时序　{v.order.length}/{max}
        </b>
        <Previous disabled={!v.order} back={() => update({ order: v.order.slice(0, -1) })} />
      </div>
      <div className="time-path" style={{ gridTemplateColumns: `repeat(${max},1fr)` }}>
        {seq(max).map((i) => {
          const e = s.events[i]
          return (
            <button
              key={i}
              className={e ? 'who-' + e.who + (e.lost ? ' lost' : '') : ''}
              disabled={!e}
              aria-label={'回看第 ' + (i + 1) + ' 步'}
              onClick={() => update({ order: v.order.slice(0, i + 1) })}
            >
              <strong>{e ? e.who + ' ' + e.op : '·'}</strong>
              <span>{e ? '值 ' + e.shared : i + 1}</span>
            </button>
          )
        })}
      </div>
      <Message warn={!!s.last?.lost}>
        {s.complete
          ? s.shared === 2
            ? '两次更新都生效了。检查其他执行顺序，看看是否总是这样。'
            : '两次都写回了 1。第二次写入使用的是旧读数，一次更新丢失了。'
          : s.last
            ? '线程 ' +
              s.last.who +
              ' ' +
              {
                读: '读到共享值 ' + s.last.value + '，先保存在自己手里。',
                加: '只把临时变量加到 ' + s.last.value + '，共享值没变。',
                写: '把 ' + s.last.value + ' 写回共享计数。',
                原子加: '一步完成加一，共享值变成 ' + s.shared + '。',
              }[s.last.op]
            : '共享计数从 0 开始。点 A 或 B 下方的按钮决定下一步由谁执行。'}
      </Message>
      <details className="race-paths">
        <summary>
          {lost ? <Lightbulb size={16} /> : <ShieldCheck size={16} />} 从当前状态出发，{left.length} 条路径中{' '}
          {lost} 条会丢更新
        </summary>
        <p>
          下面是此模式下全部 {options.length}{' '}
          种完整顺序。每个字母走一步，末尾数字是最终计数。点击可回放结果。路径数量不代表发生概率。
        </p>
        <div>
          {options.map(({ order, result }) => (
            <button
              key={order}
              aria-pressed={order === v.order}
              className={result === 1 ? 'bad' : ''}
              onClick={() => update({ order })}
            >
              {order} → {result}
            </button>
          ))}
        </div>
      </details>
    </>
  )
}
