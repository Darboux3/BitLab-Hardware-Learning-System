import { ChevronsRight, ArrowDown, ArrowRight, Layers3, Play, Pause } from 'lucide-react'
import { matrix } from './engine'
import { seq, pad } from '../model'
import {
  Action,
  Choices,
  gridKey,
  useGrid,
  KPIs,
  Message,
  Previous,
  Values,
  type PanelProps,
} from './widgets'

export const loopOrders = ['逐行', '逐列', '4×4 分块']
export function MatrixPanel({
  v,
  update,
  auto,
  sequence,
}: PanelProps<'matrix'> & { auto: boolean; sequence: () => void }) {
  const r = matrix(v)
  const { last, path, events, slots } = r
  const next = path[v.step]
  const cell = useGrid(last?.index ?? 0)
  return (
    <>
      <div className="ax-toolbar">
        <Choices
          name="访问方式"
          items={loopOrders}
          value={v.order}
          change={(order) => update({ order, step: 0 })}
        />
        <Values
          name="缓存行数"
          values={[2, 4, 8]}
          value={v.capacity}
          change={(capacity) => update({ capacity, step: 0 })}
        />
      </div>
      <div className="matrix-bench">
        <div className="matrix-half">
          <div className="matrix-label">
            <b>{!v.order ? <ArrowRight /> : <ArrowDown />} A[8][8]</b>
            <span>点格子或按方向键、回车</span>
          </div>
          <div
            className="access-map"
            role="group"
            aria-label="矩阵元素 1 至 64，方向键移动，回车读取"
            onKeyDown={gridKey}
          >
            {seq(64).map((i) => {
              const index = path.indexOf(i),
                event = events[index]
              return (
                <button
                  key={i}
                  {...cell(i)}
                  title={`A[${i >> 3}][${i % 8}]  ·  偏移 ${4 * i} B  ·  第 ${index + 1} 次读`}
                  aria-label={`读取元素 ${i + 1}`}
                  aria-pressed={i === last?.index}
                  className={
                    (event ? (event.hit ? 'hit' : 'miss') : i === next ? 'upcoming' : '') +
                    (v.order === 2 ? ' tiled' : '')
                  }
                  onClick={() => update({ step: index + 1 })}
                >
                  {i + 1}
                </button>
              )
            })}
          </div>
          <div className="map-keys">
            <span>未读</span>
            <span>命中</span>
            <span>未命中</span>
          </div>
        </div>
        <div className="cache-half">
          <div className="matrix-label">
            <b>
              <Layers3 />
              全相联缓存
            </b>
            <span>最近使用在上</span>
          </div>
          <div className={'cache-rows rows-' + v.capacity}>
            {seq(v.capacity).map((i) => {
              const block = slots[i]
              return (
                <div
                  className={'cache-slot' + (block === undefined ? ' unused' : '')}
                  key={block === undefined ? 'empty' + i : block}
                >
                  <b>{block === undefined ? '空' : 'B' + pad(block)}</b>
                  {seq(4).map((j) => (
                    <span key={j} className={block * 4 + j === last?.index ? 'accessed' : ''}>
                      {block === undefined ? '·' : block * 4 + j + 1}
                    </span>
                  ))}
                </div>
              )
            })}
          </div>
          <div className="map-note">
            {last ? (
              <>
                偏移 {last.index * 4} B　
                {last.evicted != null ? '淘汰 B' + pad(last.evicted) : '块号 B' + pad(last.line)}
              </>
            ) : (
              '每行可容纳 4 个整数'
            )}
          </div>
        </div>
      </div>
      <div className="ax-toolbar">
        <div className="ax-actions">
          <Previous disabled={v.step === 0} back={() => update({ step: v.step - 1 })} />
          <Action disabled={v.step >= 64} doIt={() => update({ step: v.step + 1 })}>
            读下一个
          </Action>
          <button className="ax-text" onClick={sequence}>
            {auto ? <Pause size={14} /> : <Play size={14} />}
            {auto ? '暂停读取' : '连续读'}
          </button>
          <button className="ax-text" disabled={v.step === 64} onClick={() => update({ step: 64 })}>
            读完 <ChevronsRight size={15} />
          </button>
        </div>
        <div className="step-range">
          <input
            type="range"
            min={0}
            max={64}
            aria-label="读取步数"
            value={v.step}
            onChange={(e) => update({ step: +e.target.value })}
          />
          <b>{pad(v.step)} / 64</b>
        </div>
      </div>
      <KPIs
        values={[
          ['求和', r.sum],
          ['命中 / 未中', r.hits + ' / ' + r.misses],
          ['读取量', r.bytes + ' B'],
        ]}
      />
      <Message>
        {!last
          ? '缓存已清空。每次未命中会读入 16 B，也就是相邻的 4 项。'
          : v.step === 64
            ? '校验和为 2080。命中 ' + r.hits + ' 次，共读取 ' + r.bytes + ' B。换一种顺序再比一次。'
            : 'A[' +
              (last.index >> 3) +
              '][' +
              (last.index % 8) +
              '] = ' +
              (last.index + 1) +
              '。' +
              (last.hit
                ? '命中 B' + pad(last.line) + '，无需再从主存读取。'
                : '未命中，取回 B' +
                  pad(last.line) +
                  ' 的四项。' +
                  (last.evicted == null ? '' : '替换最久未用的 B' + pad(last.evicted) + '。'))}
      </Message>
    </>
  )
}
