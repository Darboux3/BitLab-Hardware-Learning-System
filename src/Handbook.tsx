import { useState } from 'react'
import { ArrowRight, Search, X, ArrowUpRight, BookMarked, Copy, Check } from 'lucide-react'
import { findTools, toolNames, type Tool } from './resources'
import { topics } from './advanced/course'
import { course } from './course'
import { pad, workloads } from './model'
import { Art } from './Art'
export function Handbook({
  launch,
  initial,
  go,
  tour,
  pipeline,
  inference,
  advanced,
}: {
  launch: (key: Tool) => void
  pipeline: () => void
  inference: () => void
  advanced: (i: number) => void
  initial: number
  go: (i: number) => void
  tour: () => void
}) {
  const [id, pick] = useState(initial)
  const [text, query] = useState('')
  const [copied, mark] = useState(false)
  const l = course[id]
  const choose = (i: number) => {
    pick(i)
    query('')
    mark(false)
    window.scrollTo({ top: 0 })
  }
  const filter = text.trim().toLowerCase()
  const hits = findTools(filter)
  const related = topics.findIndex((t) => t.link === id)
  const extra = topics.flatMap((c, i) =>
    [...c.terms, [c.title, c.intuition]].flatMap(([s, p], k) =>
      (s + p + c.name).toLowerCase().includes(filter) ? [{ i, s, p, k }] : [],
    ),
  )
  const results = course.flatMap((c, i) =>
    [...c.terms, [c.title, c.explain + ' ' + c.example]].flatMap(([s, p], k) =>
      (s + p + c.name).toLowerCase().includes(filter) ? [{ i, s, p, k }] : [],
    ),
  )
  return (
    <div className="fade handbook">
      <div className="page-heading">
        <div>
          <h1>知识手册</h1>
          <p>从常用术语、程序片段到估算公式，随时查阅。</p>
        </div>
        <label className="search">
          <Search size={19} />
          <input
            type="search"
            aria-label="搜索知识"
            placeholder="搜索术语，如缓存、GIL、带宽…"
            value={text}
            onChange={(e) => query(e.target.value)}
          />
          {text && (
            <button aria-label="清除搜索" onClick={() => query('')}>
              <X size={16} />
            </button>
          )}
        </label>
      </div>
      <div className="book-grid">
        <div className="block index">
          <button onClick={tour}>
            <Art id={7} />
            整机导览
          </button>
          <button onClick={pipeline}>
            <Art id={2} />
            CPU 流水线
          </button>
          <button onClick={inference}>
            <Art id={7} />
            推理调度实验
          </button>
          {course.map((c, i) => (
            <button className={id === i && !filter ? 'active' : ''} key={i} onClick={() => choose(i)}>
              <Art id={i} />
              <span>{pad(i + 1)}</span>
              {c.name}
            </button>
          ))}
        </div>
        {filter ? (
          <section className="block book-body">
            <h2>找到 {results.length + extra.length + hits.length} 条相关内容</h2>
            {hits.map(({ tool, title, description }) => (
              <button className="search-result" key={title} onClick={() => launch(tool)}>
                <b>
                  {title}
                  <small>打开 · {toolNames[tool]}</small>
                </b>
                <span>{description}</span>
              </button>
            ))}
            {results.map(({ i, s, p, k }) => (
              <button className="search-result" key={i + '-' + k} onClick={() => choose(i)}>
                <b>
                  {s}
                  <small>
                    第 {pad(i + 1)} 章 · {course[i].name}
                  </small>
                </b>
                <span>{p}</span>
              </button>
            ))}
            {extra.map(({ i, s, p, k }) => (
              <button className="search-result" key={'ax-' + i + '-' + k} onClick={() => advanced(i)}>
                <b>
                  {s}
                  <small>
                    进阶实验 {pad(i + 1)} · {topics[i].name}
                  </small>
                </b>
                <span>{p}</span>
              </button>
            ))}
            {!hits.length && !results.length && !extra.length && (
              <p>换个词试试。也可以在章节目录里直接选择感兴趣的内容。</p>
            )}
          </section>
        ) : (
          <section className="block book-body fade" key={id}>
            <div className="book-heading">
              <Art id={id} />
              <div>
                <span className="small-label">第 {pad(id + 1)} 章</span>
                <h2>{l.title}</h2>
              </div>
              <button className="primary" onClick={() => go(id)}>
                进入课堂 <ArrowRight size={16} />
              </button>
            </div>
            <div className="book-text">
              {l.terms.map(([q, a]) => (
                <div key={q}>
                  <h3>{q}</h3>
                  <p>{a}</p>
                </div>
              ))}
            </div>
            <div className="snippet">
              <div className="subtop">
                <strong>{id < 4 ? '代码示例' : '计算与验证'}</strong>
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(l.example)
                      mark(true)
                      setTimeout(() => mark(false), 2000)
                    } catch {
                      const r = document.createRange()
                      r.selectNodeContents(document.getElementById('example')!)
                      window.getSelection()?.removeAllRanges()
                      window.getSelection()?.addRange(r)
                    }
                  }}
                >
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                  {copied ? '已复制' : '复制'}
                </button>
              </div>
              <pre id="example">{l.example}</pre>
            </div>
            <p>{l.explain}</p>
            {id === 7 && (
              <div className="model-table">
                <h3>实战模拟参数</h3>
                <p>下表耗时以 ms/MB 为单位，计算假设见「模型参数」。</p>
                <div className="matrix">
                  <div className="tr head">
                    <span>任务</span>
                    <span>单线程</span>
                    <span>并行比例</span>
                    <span>并行上限</span>
                    <span>GPU 计算</span>
                    <span>往返</span>
                  </div>
                  {workloads.map((w) => (
                    <div className="tr" key={w.name}>
                      <span>{w.name}</span>
                      <span>{w.one}</span>
                      <span>{w.p * 100}%</span>
                      <span>{w.cap} 核</span>
                      <span>{w.kernel}</span>
                      <span>{w.io}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {id === 7 && (
              <button className="book-extra" onClick={() => launch('diagnosis')}>
                <Art id={6} />
                <span>
                  <small>性能诊断实战 · 5 组案例</small>先做猜想，再用证据决定下一步
                </span>
                <ArrowRight size={18} />
              </button>
            )}
            {id === 2 && (
              <button className="book-extra" onClick={pipeline}>
                <Art id={2} />
                <span>
                  <small>CPU 流水线 · 重排指令</small>四条指令能从 12 拍缩到 8 拍吗？
                </span>
                <ArrowRight size={18} />
              </button>
            )}
            {related >= 0 && (
              <button className="book-extra" onClick={() => advanced(related)}>
                <Art id={id} />
                <span>
                  <small>进阶实验 · {topics[related].name}</small>
                  {topics[related].title}
                </span>
                <ArrowRight size={18} />
              </button>
            )}
            <div className="references">
              <h3>
                <BookMarked size={17} />
                延伸阅读
              </h3>
              {l.reference.map(([s, url]) => (
                <a href={url} target="_blank" rel="noopener noreferrer" key={s}>
                  {s}
                  <ArrowUpRight size={14} />
                </a>
              ))}
            </div>
            <div className="subtop footer-nav">
              <button className="secondary" onClick={() => go(id)}>
                回到本章实验
              </button>
              <button className="link" onClick={() => choose((id + 1) % 8)}>
                {id === 7 ? '回到第一章' : '下一章 · ' + course[id + 1].name}
                <ArrowRight size={16} />
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
