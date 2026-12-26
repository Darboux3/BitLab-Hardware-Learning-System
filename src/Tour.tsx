import { useEffect, useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, BookOpen } from 'lucide-react'
import { Art } from './Art'
import { Selector } from './scenes/Labs'
import { fmt, pad, seq } from './model'
import { course } from './course'
import './tour.css'

type Step = {
  title: string
  code: string
  explain: string
  question: string
  link: number
  from: number
  to: number
  via?: number
  ms: number
}
const load: Step = {
  title: '把照片读入内存',
  code: 'bytes = read("photo.jpg")',
  from: 0,
  to: 1,
  ms: 6,
  link: 3,
  explain:
    'SSD 断电也能保留文件。程序发起读取后，操作系统把需要的文件数据放进主内存 RAM。这个例子假设照片还没被缓存。',
  question: '下次读取若命中了系统的文件缓存，就可能跳过实际的磁盘读取。',
}
const decode: Step = {
  title: 'CPU 把文件还原成像素',
  code: 'pixels = decode(bytes)',
  from: 1,
  to: 2,
  ms: 5,
  link: 2,
  explain:
    'CPU 执行解码指令。从主内存取来的数据先进入缓存，再由核心中的寄存器和运算单元处理。解码后的像素数组仍存放在主内存里。',
  question: '一张 4000 × 3000 的 RGB 照片，每个通道占 1 B。解码后约占 36 MB，往往比压缩文件大。',
}
const save: Step = {
  title: '编码并保存新图片',
  code: 'write("blur.jpg", encode(out))',
  from: 1,
  to: 0,
  via: 2,
  ms: 11,
  link: 7,
  explain:
    'CPU 负责把处理后的像素编码成新文件，再由系统写入 SSD。写入可能先经过缓冲，这里把编码和文件输出合并计算。',
  question: '这两条路径都要读取、解码和保存。即使把滤镜算得极快，这些共同耗时仍然存在。',
}
const host: Step[] = [
  load,
  decode,
  {
    title: 'CPU 对相邻像素求平均',
    code: 'out = blur_cpu(pixels)',
    from: 2,
    to: 1,
    ms: 18,
    link: 4,
    explain:
      '把照片按行切成若干块，分给 CPU 核心。每个输出像素只读取原图邻域，写到独立的新数组，所以各块可以并行。',
    question: '如果改成一边读一边覆盖原图，相邻任务可能读到刚改过的像素，先后顺序就可能改变结果。',
  },
  save,
]
const card: Step[] = [
  load,
  decode,
  {
    title: '把像素复制到显存',
    code: 'src = upload(pixels)',
    from: 1,
    to: 3,
    ms: 4,
    link: 5,
    explain:
      '这里使用独立显卡。程序请求把主内存里的像素经 PCIe 传到显存 VRAM。GPU 随后可以从本地显存读取数据。',
    question: '若上游已经在 GPU 上处理照片，直接复用显存中的数组，就能省下这次传输。',
  },
  {
    title: 'CPU 提交计算任务',
    code: 'job = launch(blur_gpu, src)',
    from: 2,
    to: 4,
    ms: 0.6,
    link: 5,
    explain:
      'CPU 通过驱动提交命令，告诉 GPU 运行哪段程序、输入在哪儿，怎样分配线程。图中的橙色线代表控制命令。',
    question: '提交命令后，CPU 可能立即返回。要测量真实完成时间，还要等 GPU 执行结束。',
  },
  {
    title: '许多 GPU 线程一起计算',
    code: 'dst = blur_gpu(src)',
    from: 3,
    to: 4,
    ms: 2,
    link: 6,
    explain:
      'GPU 把相同的滤镜程序分给大量线程。每个线程从显存读取邻近的像素，计算平均值，再将结果写入另一片显存。',
    question: '如果每个像素只做极少的计算，内存带宽和往返传输可能比运算速度更重要。',
  },
  {
    title: '把结果带回主内存',
    code: 'out = download(dst)',
    from: 3,
    to: 1,
    ms: 4,
    link: 7,
    explain:
      '因为下一步在 CPU 上编码文件，所以要等待滤镜完成，再把结果传回主内存。这里把传回的时间单独列出。',
    question: '若后面还有第二个 GPU 滤镜，通常先让结果留在显存，全部做完再传回。',
  },
  save,
]
const names = ['固态硬盘', '主内存', '中央处理器', '显存', '图形处理器']
const abbrev = ['SSD', 'RAM', 'CPU', 'VRAM', 'GPU']
const coords = [
  [17, 28],
  [50, 28],
  [83, 28],
  [50, 73],
  [83, 73],
]
function Drive() {
  return (
    <svg
      viewBox="0 0 80 70"
      className="art"
      fill="none"
      stroke="#213344"
      strokeWidth="2"
      strokeLinejoin="round"
    >
      <path d="M9 33v9l38 16 24-16V32" fill="#45506e" />
      <path d="M9 33l24-16 38 15-24 16Z" fill="#7989a0" />
      <path d="M17 30l15-10 31 12-15 10Z" fill="#f7f0d8" />
      <path d="M13 39l30 12v5L13 44Z" fill="#ffcd56" />
      <path d="M20 42v5m7-3v5" strokeWidth="1.1" />
      <text
        transform="matrix(.96 .36 -.75 .52 24 29)"
        fontSize="15"
        fill="#213344"
        strokeWidth=".7"
        fontWeight="700"
      >
        SSD
      </text>
    </svg>
  )
}
function Connector({ from, to, selected }: { from: number; to: number; selected: Step }) {
  const live =
    (selected.from === from && selected.to === to) || (selected.to === from && selected.from === to)
  const [x, y] = coords[from],
    [u, v] = coords[to]
  const reverse = live && selected.from === to
  const vertical = x === u
  const path = vertical
    ? `M${x * 10} ${y * 6 + 92}V${v * 6 - 92}`
    : `M${x * 10 + 112} ${y * 6}H${u * 10 - 112}`
  const on = from === 2 ? '#cc7c1d' : '#0a866d'
  return (
    <g fill="none" strokeLinecap="round">
      <path d={path} stroke={live ? on : '#adbfaf'} strokeWidth="10" />
      {live && (
        <>
          <path
            d={path}
            className="pulse-path"
            strokeWidth="4.5"
            strokeDasharray="6 16"
            stroke="#fff8ce"
            style={{ animationDirection: reverse ? 'reverse' : 'normal' }}
          />
          <path
            d="M-12-13L3 0l-15 13"
            transform={`translate(${(x + u) * 5} ${(y + v) * 3}) rotate(${(vertical ? 90 : 0) + (reverse ? 180 : 0)})`}
            stroke={on}
            strokeWidth="8"
          />
        </>
      )}
    </g>
  )
}
export function Tour({ go, back }: { go: (i: number) => void; back: () => void }) {
  const [mode, choose] = useState(1)
  const [i, jump] = useState(0)
  const [playing, play] = useState(false)
  const steps = mode ? card : host
  const current = steps[i]
  const end = steps.length - 1
  const elapsed = steps.slice(0, i + 1).reduce((sum, s) => sum + s.ms, 0)
  const manual = (j: number) => {
    jump(j)
    play(false)
  }
  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      if (i === end) play(false)
      else jump(i + 1)
    }, 4500)
    return () => clearTimeout(timer)
  }, [i, playing, end])
  return (
    <div className="tour fade">
      <button className="link" onClick={back}>
        <ChevronLeft size={16} />
        知识手册
      </button>
      <div className="page-heading">
        <div>
          <h1>整机导览 · 一张照片的旅程</h1>
          <p>给照片加一个模糊滤镜。选条路线，跟着数据看看每个部件的工作。</p>
        </div>
        <Selector
          label="滤镜在哪儿跑"
          list={['CPU', '独立 GPU']}
          value={mode}
          on={(n) => {
            choose(n)
            manual(0)
          }}
        />
      </div>
      <div className="tour-layout">
        <section className="block tour-board">
          <div className="map">
            <svg className="links" viewBox="0 0 1000 600" preserveAspectRatio="none">
              {[
                [0, 1],
                [1, 2],
                [1, 3],
                [2, 4],
                [3, 4],
              ].map(([from, to]) => (
                <Connector key={from + '-' + to} from={from} to={to} selected={current} />
              ))}
            </svg>
            <span className="pci">PCIe</span>
            <span className="device-card">独立显卡</span>
            <div className="tour-clock">
              <small>累计用时</small>
              <strong>{fmt(elapsed)} ms</strong>
              <small>模拟值</small>
            </div>
            {coords.map(([x, y], k) => (
              <button
                key={k}
                style={{ left: x + '%', top: y + '%' }}
                disabled={!mode && k >= 3}
                className={[current.from, current.to, current.via].includes(k) ? 'signal-on' : ''}
                onClick={() => manual(steps.findIndex((step) => step.from === k || step.to === k))}
              >
                {k === 0 ? <Drive /> : <Art id={[0, 3, 2, 3, 5][k]} />}
                <strong>{abbrev[k]}</strong>
                <small>{names[k]}</small>
              </button>
            ))}
          </div>
          <div className="tour-play">
            <button
              className="secondary"
              aria-label="导览上一步"
              disabled={i === 0}
              onClick={() => manual(i - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              className="primary"
              onClick={() => {
                if (i === end && !playing) jump(0)
                play(!playing)
              }}
            >
              {playing ? (
                <Pause size={16} />
              ) : i === end ? (
                <RotateCcw size={16} />
              ) : (
                <Play size={16} fill="currentColor" />
              )}
              {playing ? '暂停' : i === end ? '重播' : '播放导览'}
            </button>
            <button
              className="secondary"
              aria-label="导览下一步"
              disabled={i === end}
              onClick={() => manual(i + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </section>
        <section className="block tour-guide">
          <div className="subtop">
            <span className="small-label">
              步骤 {pad(i + 1)} / {pad(steps.length)}
            </span>
            <b>本步 {current.ms} ms</b>
          </div>
          <div className="tour-ticks">
            {seq(steps.length).map((j) => (
              <button
                key={j}
                aria-label={steps[j].title}
                onClick={() => manual(j)}
                aria-current={i === j ? 'step' : undefined}
                className={i >= j ? 'active' : ''}
              >
                {j + 1}
              </button>
            ))}
          </div>
          <div key={i} className="fade">
            <h2>{current.title}</h2>
            <div className="code-line">
              <code>{current.code}</code>
              <small>伪代码</small>
            </div>
            <p>{current.explain}</p>
            <div className="tip">{current.question}</div>
          </div>
          <button className="link" onClick={() => go(current.link)}>
            <BookOpen size={17} />第 {pad(current.link + 1)} 章 · {course[current.link].name}
            <ArrowRight size={15} />
          </button>
        </section>
      </div>
      <section className="block tour-summary">
        <div>
          <h2>把全程时间放在一起看</h2>
          <p>
            只把滤镜从 18 ms 降到 2 ms，看似快了 9 倍。计入传输、启动和前后处理，整条流程只加速了约 1.23
            倍。这里用假设时间按顺序相加，省略了缓存细节与流水线重叠。
          </p>
        </div>
        <div className="tour-compare">
          {[host, card].map((path, idx) => (
            <div key={idx}>
              <b>{idx ? 'GPU' : 'CPU'}</b>
              <div>
                {path.map((s, j) => (
                  <button
                    key={j}
                    title={s.title + ' · ' + s.ms + ' ms'}
                    aria-label={(idx ? 'GPU ' : 'CPU ') + s.title}
                    style={{ flex: s.ms }}
                    onClick={() => {
                      choose(idx)
                      manual(j)
                    }}
                  />
                ))}
              </div>
              <b>{fmt(path.reduce((sum, s) => sum + s.ms, 0))} ms</b>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
