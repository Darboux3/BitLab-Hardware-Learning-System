import { useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ChevronsUp,
  CircleHelp,
  Download,
  Flame,
  FlaskConical,
  Focus,
  Search,
  Upload,
  X,
} from 'lucide-react'
import {
  ancestors,
  demoProfile,
  flameLayout,
  maxProfileBytes,
  parseProfile,
  percentOf,
  projectedShare,
  rank,
  type Profile,
  type Frame,
} from './profile'
import { downloadText } from './download'
import { display } from './timings'
import { ToneLab } from './ToneLab'
import './profiler.css'

const position = (f: Frame) =>
  f.file ? f.file + (f.line ? ' · 第 ' + f.line + ' 行' : '') : '未提供源码位置'
function layoutOrigin(p: Profile, id: number) {
  const path = ancestors(p, id),
    count = path.at(-1)!.total
  return (path.slice(-5).find((n) => n.total <= count * 6) ?? path.at(-1)!).id
}
const sizes = [2, 4, 8, 16]
const perPage = 6

function Analyzer({ p }: { p: Profile }) {
  const sample = p === demoProfile
  const [query, search] = useState('')
  const [sort, order] = useState<'self' | 'total'>('self')
  const [page, go] = useState(0)
  const items = useMemo(() => rank(p, sort, query), [p, sort, query])
  const [selected, select] = useState(() => items[0]?.paths[0] ?? p.root)
  const [root, zoom] = useState(() => layoutOrigin(p, selected))
  const [factor, setFactor] = useState(4)
  const chart = useRef<HTMLElement>(null)
  const layout = useMemo(() => flameLayout(p, root), [p, root])
  const origin = p.nodes.get(root)!,
    node = p.nodes.get(selected)!,
    g = p.groups[node.group]
  const path = useMemo(() => ancestors(p, selected), [p, selected])
  const route = useMemo(() => g.paths.filter((i) => p.nodes.get(i)!.total), [p, g])
  const at = route.indexOf(selected)
  const { speed, saved } = projectedShare(g, p, factor)
  const pick = (id: number, follow = false) => {
    select(id)
    if (!layout.layers.some((layer) => layer.some((r) => r.node.id === id))) zoom(layoutOrigin(p, id))
    if (follow && matchMedia('(max-width:945px)').matches) {
      chart.current?.focus({ preventScroll: true })
      chart.current?.scrollIntoView({ block: 'start' })
    }
  }
  const scope = (id: number) => {
    zoom(id)
    select(id)
  }
  const pages = Math.ceil(items.length / perPage)
  const report = () => {
    const content = [
      '# CPU 采样笔记',
      '',
      sample ? '教学样例 · 合成数据' : '本地 V8 采样 · 匿名函数编号',
      '',
      '总样本 ' +
        p.count +
        '，依据 ' +
        (p.method === 'samples' ? 'samples 序列' : 'hitCount 节点计数') +
        '。包含空闲与运行时记录。',
      '',
      '选中 F' + (g.key + 1) + (sample ? ' · ' + g.name : ''),
      '',
      '- 自身 ' + g.self + ' / ' + p.count + '（' + percentOf(g.self, p.count) + '）',
      '- 含子调用 ' + g.total + ' / ' + p.count + '（' + percentOf(g.total, p.count) + '）',
      '- 选中路径 ' + path.map((f) => 'F' + (f.group + 1)).join(' → '),
      '- 本路径自身 ' + node.self + '，含子调用 ' + node.total,
      '',
      '假设自身样本占比等于可优化的串行耗时占比，只把该函数自身加速 ' +
        factor +
        ' 倍，全程理论加速 ' +
        display(speed, 3) +
        ' 倍。',
      '',
      '样本占比只用于定位候选热点，不等于精确毫秒数。复查结果一致性和多轮端到端计时。',
    ]
    downloadText('BitLab-CPU采样笔记.md', content.join('\n'), 'text/markdown')
  }
  const rootSelected = selected === p.root
  return (
    <>
      <div className="hp-meta">
        <b className={sample ? 'example' : ''}>{sample ? '教学样例 · 合成数据' : '本地文件 · V8'}</b>
        <span>{p.count.toLocaleString()} 个样本</span>
        <span>{p.nodes.size.toLocaleString()} 个调用节点</span>
        <span>
          {sample ? '示例图像程序' : p.method === 'samples' ? '按 samples 序列计数' : '按 hitCount 汇总'}
        </span>
      </div>
      {p.count < 100 && (
        <div className="tip" role="status">
          本次只有 {p.count} 个样本，短函数很容易漏掉。请延长代表性工作负载的运行时间再测。
        </div>
      )}
      <div className="hp-layout">
        <section ref={chart} className="block hp-view" tabIndex={-1}>
          <div className="subtop">
            <h2>
              <Flame size={21} />
              调用火焰图
            </h2>
            <div className="hp-tools">
              <button
                className="link"
                onClick={() => scope(origin.parent!)}
                disabled={origin.parent === null}
              >
                <ChevronsUp size={16} />
                上一级
              </button>
              <button className="link" onClick={() => scope(p.root)} disabled={root === p.root}>
                查看全图
              </button>
            </div>
          </div>
          <p>从上往下追踪调用。色块越宽，函数及其子调用占的样本越多。横向位置表示调用树分组。</p>
          <button
            className="hp-skip link"
            onClick={() => {
              const el = document.getElementById('hp-query')
              el?.focus({ preventScroll: true })
              el?.scrollIntoView({ block: 'center' })
            }}
          >
            跳到函数榜
          </button>
          <div className="hp-flame">
            <div className="subtop">
              <span>{root === p.root ? '完整调用树' : '局部放大'}</span>
              <span>{origin.total.toLocaleString()} 个样本 · 宽度 100%</span>
            </div>
            <div className="hp-stack">
              {layout.layers.map((row, i) => (
                <div className="hp-glow" key={i}>
                  {row.map(({ node: n, left, width }) => {
                    const own = n.self / n.total
                    const caption = n.name + ' · ' + n.total + ' 个样本'
                    return (
                      <button
                        key={n.id}
                        aria-pressed={n.id === selected}
                        aria-label={'选取调用 ' + n.id + ' ' + n.name}
                        title={caption}
                        style={{ left: left * 100 + '%', width: width * 100 + '%' }}
                        className={
                          n.id === p.root ? 'root' : own > 0.65 ? 'own' : own > 0.15 ? 'mix' : 'child'
                        }
                        onClick={() => pick(n.id)}
                      >
                        <span>{width < 0.065 ? '' : n.name}</span>
                        {width > 0.25 && <small>{percentOf(n.total, origin.total)}</small>}
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
            <div className="hp-key">
              <span>子调用为主</span>
              <span>混合</span>
              <span>自身为主</span>
            </div>
          </div>
          {layout.folded && (
            <p className="hp-fold">
              极窄或较深的分支已折叠。点函数榜定位，或选一段放大查看。浅色块下的空白也可能是自身样本。
            </p>
          )}
          <div className="hp-selected">
            <div className="subtop">
              <b>当前调用路径</b>
              <button className="link" disabled={selected === root} onClick={() => zoom(selected)}>
                <Focus size={16} />
                放大此分支
              </button>
            </div>
            <div className="hp-path">
              {path.length > 5 && (
                <button onClick={() => pick(path[path.length - 6].id)}>前 {path.length - 5} 层</button>
              )}
              {path.slice(-5).map((n) => (
                <button
                  key={n.id}
                  title={n.name}
                  onClick={() => pick(n.id)}
                  aria-current={n.id === selected ? 'step' : undefined}
                >
                  <ChevronRight size={12} />
                  <span>{n.name}</span>
                </button>
              ))}
            </div>
            <div className="hp-where">
              {position(node)} · 本路径自身 {node.self}，含子调用 {node.total}
            </div>
            {route.length > 1 && (
              <div className="hp-route">
                <button
                  aria-label="上一条调用路径"
                  disabled={at === 0}
                  className="secondary"
                  onClick={() => pick(route[at - 1])}
                >
                  <ChevronLeft size={15} />
                </button>
                该函数的路径 {at + 1} / {route.length}
                <button
                  aria-label="下一条调用路径"
                  disabled={at === route.length - 1}
                  className="secondary"
                  onClick={() => pick(route[at + 1])}
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            )}
          </div>
        </section>
        <section className="block hp-list">
          <div className="subtop">
            <h2>全局函数榜</h2>
            <small>共 {items.length} 个</small>
          </div>
          <div className="hp-toggle" role="group" aria-label="样本排序">
            {(['self', 'total'] as const).map((s, i) => (
              <button
                key={s}
                aria-pressed={s === sort}
                onClick={() => {
                  order(s)
                  go(0)
                }}
              >
                {i ? '含子调用' : '自身样本'}
              </button>
            ))}
          </div>
          <label className="hp-search">
            <Search size={16} />
            <input
              id="hp-query"
              type="search"
              aria-label="搜索热点函数"
              placeholder="搜索函数名或文件名"
              value={query}
              onChange={(e) => {
                search(e.target.value)
                go(0)
              }}
            />
          </label>
          <div className="hp-items">
            {items.slice(page * perPage, (page + 1) * perPage).map((item) => (
              <button
                key={item.key}
                aria-label={'定位函数 F' + (item.key + 1) + ' ' + item.name}
                aria-pressed={item.key === node.group}
                onClick={() => pick(item.paths[0], true)}
              >
                <span>
                  <b title={item.name}>{item.name}</b>
                  <strong>{percentOf(item[sort], p.count)}</strong>
                </span>
                <i>
                  <i style={{ width: (item[sort] * 100) / p.count + '%' }} />
                </i>
                <small>
                  F{item.key + 1} · {item[sort]} 样本
                  {item.file ? ' · ' + item.file + (item.line ? ':' + item.line : '') : ''}
                </small>
              </button>
            ))}
            {!items.length && <p>没有匹配的函数。可清空搜索，或查看上方调用树。</p>}
          </div>
          {pages > 1 && (
            <div className="subtop">
              <button className="link" onClick={() => go(page - 1)} disabled={page === 0}>
                上一页
              </button>
              <small>
                {page + 1} / {pages}
              </small>
              <button className="link" disabled={page === pages - 1} onClick={() => go(page + 1)}>
                下一页
              </button>
            </div>
          )}
          <p>全局按源码位置合并同名函数，递归样本只计一次。上下级的「含子调用」占比不能相加。</p>
        </section>
        <section className="block hp-estimate">
          <div className="subtop">
            <h2>
              优化 <code>{g.name}</code> 会怎样？
            </h2>
            <button className="secondary" onClick={report}>
              <Download size={15} />
              {sample ? '导出样例笔记' : '导出匿名笔记'}
            </button>
          </div>
          <div className="hp-numbers">
            <div>
              <small>全局自身占比</small>
              <strong>{percentOf(g.self, p.count)}</strong>
            </div>
            <div>
              <small>含子调用占比</small>
              <strong>{percentOf(g.total, p.count)}</strong>
            </div>
            <div>
              <small>假设自身加速</small>
              <div className="hp-toggle" role="group" aria-label="自身加速倍数">
                {sizes.map((k) => (
                  <button key={k} aria-pressed={factor === k} onClick={() => setFactor(k)}>
                    {k}×
                  </button>
                ))}
              </div>
            </div>
            <div aria-live="polite">
              <small>假设下的全程加速</small>
              <strong>{display(speed, 3)}×</strong>
            </div>
          </div>
          <div className="hp-saving">
            <i style={{ width: saved * 100 + '%' }} />
          </div>
          <p>
            {rootSelected
              ? '根节点代表整棵调用树。点击一项具体工作试试。'
              : g.name.startsWith('(') && !g.file
                ? '这是运行时或未归属记录。请先了解来源，不能把它当成一个能直接优化的业务函数。'
                : g.self * 2 < g.total
                  ? '大部分样本落在它的子调用上。试着下钻一层，比较真正执行计算的函数。'
                  : '这个函数自身占该函数样本的一半以上。先确认计算结果，再考虑替换算法。'}{' '}
          </p>
          <p>
            只把这个函数的自身样本按 {factor} 倍缩短，其他工作不变。若样本占比恰好等于串行耗时占比，预计可省{' '}
            {percentOf(saved, 1)}。这是假设练习，实际收益需另测。
          </p>
        </section>
      </div>
    </>
  )
}

export function Profiler({
  back,
  chapter,
  initialTone = false,
}: {
  back: () => void
  chapter: () => void
  initialTone?: boolean
}) {
  const [trial, setTrial] = useState(initialTone)
  const file = useRef<HTMLInputElement>(null)
  const request = useRef(0)
  const [value, load] = useState<Profile | null>(demoProfile)
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  const [help, toggle] = useState(false)
  const [revision, refresh] = useState(0)
  async function read(f: File) {
    const ticket = ++request.current
    load(null)
    warn('')
    wait(true)
    try {
      if (f.size > maxProfileBytes) throw Error('文件超过 8 MiB，请缩短采样后重试。')
      const text = await f.text()
      if (ticket === request.current) load(parseProfile(text))
    } catch (e) {
      if (ticket === request.current) warn(e instanceof Error ? e.message : '文件读取失败，请重新选择。')
    } finally {
      if (ticket === request.current) wait(false)
    }
  }
  function reset() {
    request.current++
    refresh((n) => n + 1)
    load(demoProfile)
    warn('')
    wait(false)
  }
  return (
    <div className="planner hp-page fade">
      <div className="subtop">
        <button className="link" onClick={back}>
          <ArrowLeft size={16} />
          返回本机实测
        </button>
        <button className="link" onClick={chapter}>
          第 08 章 · 性能实战 <ArrowRight size={16} />
        </button>
      </div>
      <div className="page-heading">
        <div>
          <h1>CPU 热点分析</h1>
          <p>
            {trial
              ? '把幂运算换成查找表，处理一帧会快多少？换一次输入规模，看看结论是否改变。'
              : '谁在做计算，谁只是调用了它？选中函数，顺着调用路径寻找优化位置。'}
          </p>
        </div>
        {!trial && (
          <div className="row">
            <button className="secondary" onClick={reset}>
              {value === demoProfile ? <FlaskConical size={15} /> : <X size={15} />}
              {value === demoProfile ? '重置样例' : '回到教学样例'}
            </button>
            <input
              type="file"
              ref={file}
              hidden
              accept=".cpuprofile,.json"
              aria-label="CPU 采样文件"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void read(f)
                e.target.value = ''
              }}
            />
            <button className="primary" onClick={() => file.current?.click()}>
              <Upload size={16} />
              导入 .cpuprofile
            </button>
          </div>
        )}
      </div>
      <div className="hp-info">
        <div className="hp-toggle" role="group" aria-label="热点实验步骤">
          <button aria-pressed={!trial} onClick={() => setTrial(false)}>
            采样与火焰图
          </button>
          <button
            aria-pressed={trial}
            disabled={busy}
            onClick={() => {
              toggle(false)
              setTrial(true)
            }}
          >
            验证查表优化
          </button>
        </div>
        {!trial && (
          <>
            <button className="link" onClick={() => toggle(!help)} aria-expanded={help}>
              <CircleHelp size={16} />
              如何采样与读图？
            </button>
            <span>文件只在本页内存中处理，不上传、不写入学习备份。上限 8 MiB。</span>
          </>
        )}
      </div>
      {trial && <ToneLab />}
      <div hidden={trial}>
        {help && (
          <section className="block hp-help">
            <p>
              <b>先读教学样例。</b> 找到 applyFilter，看它的自身占比，再切到 gamma。两者都加速 4
              倍，哪项对全程影响更大？再找到 clamp，切换它的两条路径。
            </p>
            <p>
              <b>自己采一次。</b> 在装有 Node.js 24 的项目根目录运行{' '}
              <code>node --cpu-prof examples/profile-image.mjs</code>。选取新生成的
              CPU.*.cpuprofile。把文件名换为自己的入口脚本也可以。
            </p>
            <p>
              <b>解释结果。</b>{' '}
              采样器定期记录调用栈。自身样本数看栈顶，含子调用看栈上出现的函数。一份文件通常只描述一个执行线程，包含运行时和可能的空闲记录。采样间隔会变，百分比不能直接当作精确毫秒数。文件中的绝对路径和查询参数不会写进笔记。
            </p>
            <p>
              <b>验证优化。</b> 切到「验证查表优化」直接运行三种实现。命令行也可运行{' '}
              <code>node examples/profile-image.mjs --compare</code>
              ，单独比较逐像素计算和查表的结果与全程耗时。缩短某阶段后，其他函数占比可能上升，即使它们没有变慢。
            </p>
          </section>
        )}
        {busy ? (
          <p role="status">正在统计采样…</p>
        ) : error ? (
          <p className="tip" role="alert">
            {error}
          </p>
        ) : (
          value && <Analyzer p={value} key={revision} />
        )}
      </div>
    </div>
  )
}
