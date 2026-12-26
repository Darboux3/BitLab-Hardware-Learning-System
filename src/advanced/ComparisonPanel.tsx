import { ArrowRightLeft, Download, PinOff } from 'lucide-react'
import { downloadText } from '../download'
import { topics } from './course'
import { compareLabs, comparisonText } from './comparison'
import type { Experiments } from './engine'

export function Comparison({
  id,
  before,
  now,
  swap,
  clear,
}: {
  id: number
  before: Experiments
  now: Experiments
  swap: () => void
  clear: () => void
}) {
  const { left, right, note } = compareLabs(id, before, now)
  return (
    <section className="ax-compare" aria-label="对照实验">
      <div className="ax-both">
        {[left, right].map((item, i) => (
          <div key={i}>
            <b>{i ? '当前' : '对照'}</b>
            <strong>{item.metric}</strong>
            <small>{item.label}</small>
          </div>
        ))}
      </div>
      <p>{note}</p>
      <div className="ax-compare-ctl">
        <button onClick={swap}>
          <ArrowRightLeft size={14} />
          交换两组
        </button>
        <button
          onClick={() =>
            downloadText(
              'BitLab-' + topics[id].name + '-对照笔记.md',
              comparisonText(id, before, now),
              'text/markdown',
            )
          }
        >
          <Download size={14} />
          导出对照笔记
        </button>
        <button onClick={clear}>
          <PinOff size={14} />
          取消固定
        </button>
      </div>
    </section>
  )
}
