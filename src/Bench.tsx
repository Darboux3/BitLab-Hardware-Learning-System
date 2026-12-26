import { useState, useEffect, useRef } from 'react'
import {
  Activity,
  Download,
  CheckCircle2,
  CircleStop,
  Play,
  Lightbulb,
  History,
  BarChart3,
} from 'lucide-react'
import { Art, Mascot } from './Art'
import { key, useSaved } from './state'
import { fmt } from './model'
import {
  measure,
  names,
  titles,
  median,
  testSizes,
  sizeNames,
  csvLog,
  windows,
  workersList,
  recentRuns,
  runFilename,
  type RecordSet,
} from './measure'
import { Selector } from './scenes/Labs'
import { measureGPU } from './gpuTrial'
function date(t: number) {
  return new Date(t).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}
function exportResults(r: RecordSet) {
  const url = URL.createObjectURL(new Blob(['\ufeff' + csvLog(r)], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = runFilename(r)
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
function output(r: RecordSet) {
  const a = median(r.samples.map((s) => s.a)),
    b = median(r.samples.map((s) => s.b))
  return { a, b, ratio: a > 0 && b > 0 ? Math.max(a, b) / Math.min(a, b) : 0 }
}
function Result({ r }: { r: RecordSet }) {
  const { a, b, ratio } = output(r)
  const isGPU = r.mode === 2
  const title = [...names(r.mode, r.workers), 'GPU 已驻留']
  const times = isGPU ? [a, b, median(r.samples.map((s) => s.resident!))] : [a, b]
  const [left, right] = isGPU ? ['CPU 单线程', 'GPU'] : title
  const big = a < b ? left : right,
    other = a < b ? right : left
  const short = Math.min(a, b) < 1
  const spread = (arr: number[]) =>
    median(arr) > 0 ? (Math.max(...arr) - Math.min(...arr)) / median(arr) : 0
  const noisy = [
    r.samples.map((s) => s.a),
    r.samples.map((s) => s.b),
    ...(isGPU ? [r.samples.map((s) => s.resident!)] : []),
  ].some((arr) => spread(arr) > 0.3)
  const insight =
    ratio === 0
      ? '样本短于计时精度，请增大规模再试。'
      : short
        ? '耗时不足 1 ms，计时和通信噪声占比较大，建议提高规模复测。'
        : ratio < 1.05
          ? '两者差距小于 5%，当前测量不宜断定谁更快。'
          : isGPU
            ? a < b
              ? '计入往返后 CPU 先完成。比较驻留时间，看看尽量让中间数据留在 GPU 上是否有帮助。'
              : '本例中，许多独立窗口可同时处理。换个窗口宽度或数据规模，观察收益如何改变。'
            : r.mode
              ? a < b
                ? '顺序读取相邻地址，缓存行更容易复用。真实硬件还有预取等机制，耗时不会只由命中率决定。'
                : '跨步读取本次更快。缓存容量、预取、运行时优化和系统负载都可能改变结果，建议换更大规模复测。'
              : a < b
                ? '任务拆分和消息调度也要花时间。增大规模再测，看看更多计算能否摊薄开销。'
                : '独立的计算可以分给多个 Worker。同步与调度仍会消耗时间，实际加速不一定等于线程数。'
  return (
    <div className="result fade">
      <div className="subtop">
        <h2>
          <Activity size={20} /> 实测结果
        </h2>
        <button className="secondary" onClick={() => exportResults(r)}>
          <Download size={15} />
          导出 CSV
        </button>
      </div>
      <p>
        {date(r.at)}　·　{titles[r.mode]}　·　{r.n.toLocaleString()} 项
        {isGPU && ` · 窗口 ${r.windowSize} · ${r.adapter}`}
      </p>
      <div className="timings">
        {times.map((t, i) => (
          <div key={i}>
            <div className="subtop">
              <b>{title[i]}</b>
              <strong>{fmt(t, 3)} ms</strong>
            </div>
            <div className="bar">
              <i style={{ width: (100 * t) / Math.max(...times, 0.001) + '%' }} />
            </div>
          </div>
        ))}
      </div>
      <div className="response">
        <strong>
          {isGPU ? '计入往返后，' : ''}
          {ratio === 0
            ? '计时精度不足'
            : ratio === 1
              ? '两组中位数相同'
              : big + ' 的速度是 ' + other + ' 的 ' + fmt(ratio, 2) + ' 倍'}
        </strong>
        {insight}
        {isGPU && (
          <p>驻留值单列展示，计入提交与同步，省去上传和读回。它适用于数据已经在显存且下游也用 GPU 的场景。</p>
        )}
      </div>
      <div className="subtop">
        <h3>5 轮原始数据</h3>
        <small>单位 ms，取中位数</small>
      </div>
      <div className="matrix samples">
        <div className="tr head">
          <span>轮次</span>
          <span>{title[0]}</span>
          <span>{title[1]}</span>
          {isGPU && <span>GPU 驻留</span>}
        </div>
        {r.samples.map(({ a, b, resident }, i) => (
          <div key={i} className="tr">
            <span>{i + 1}</span>
            <span>{a.toFixed(3)}</span>
            <span>{b.toFixed(3)}</span>
            {isGPU && <span>{resident?.toFixed(3)}</span>}
          </div>
        ))}
      </div>
      {noisy && (
        <p className="noise">
          这次有一组数据的极差超过中位数的 30%。建议保持页面在前台，再跑一次，比较两次中位数。
        </p>
      )}
      <div className="verified">
        <CheckCircle2 size={16} />
        两组计算结果一致，校验值 {r.answer.toLocaleString()}
      </div>
    </div>
  )
}
export function Bench({ planner, compare }: { planner: () => void; compare: () => void }) {
  const [history, log] = useSaved<RecordSet[]>(key + '.runs', [], Array.isArray)
  const records = recentRuns(history)
  const [current, pick] = useState<RecordSet | undefined>(records[0])
  const [mode, choose] = useState(current?.mode ?? 0)
  const [windowSize, changeWindow] = useState(current?.windowSize ?? 15)
  const [num, change] = useState(current?.mode === 0 ? current.workers : 4)
  const [size, scale] = useState(current ? testSizes.indexOf(current.n) : 1)
  const [stage, tick] = useState(-2)
  const [error, oops] = useState('')
  const controller = useRef<AbortController | null>(null)
  const busy = stage !== -2
  useEffect(
    () => () => {
      controller.current?.abort()
    },
    [],
  )
  const run = async () => {
    const session = new AbortController()
    controller.current = session
    oops('')
    tick(-1)
    try {
      const result =
        mode === 2
          ? await measureGPU(testSizes[size], windowSize, session.signal, tick)
          : await measure(mode, testSizes[size], num, session.signal, tick)
      log((prev) => [result, ...recentRuns(prev).slice(0, 7)])
      pick(result)
    } catch (e) {
      if (!session.signal.aborted) oops((e as Error).message)
    } finally {
      tick(-2)
      controller.current = null
    }
  }
  return (
    <div className="bench fade">
      <div className="page-heading">
        <div>
          <h1>本机实测</h1>
          <p>在浏览器中运行两种实现，用你电脑的真实数据检验猜想。</p>
        </div>
        <div className="row">
          <button disabled={busy} className="secondary" onClick={planner}>
            <BarChart3 size={17} />
            评估我的程序
          </button>
          <button disabled={busy} className="secondary" onClick={compare}>
            <CheckCircle2 size={17} />
            复核程序计时
          </button>
          <div className="logical">
            <Art id={2} />
            <div>
              <strong>{navigator.hardwareConcurrency || '未知'} 个逻辑处理器</strong>
              <small>浏览器报告值，可能受到限制</small>
            </div>
          </div>
        </div>
      </div>
      {history.length !== records.length && (
        <p role="status" className="tip">
          部分实测记录无法读取，已跳过。其余记录仍然可以查看。
        </p>
      )}
      <div className="bench-grid">
        <div className="col bench-left">
          <section className="block config">
            <h2>配置实验</h2>
            <fieldset disabled={busy}>
              <Selector
                label="实验类型"
                list={titles}
                value={mode}
                on={(i) => {
                  choose(i)
                  pick(undefined)
                  oops('')
                }}
              />
              <p>
                {mode === 2
                  ? '用单线程 JavaScript 和 WebGPU 分别做滑动平均。每项对连续的窗口求均值，越过末尾就绕回开头。选更宽的窗口可增加每项计算量。'
                  : mode
                    ? '对一块连续的无符号整数数组求和。先逐个读取，再每隔 256 项读取并补齐其余位置。两组总访问次数相等。'
                    : '计算一批三角函数值，统计超过阈值的项数。把同一批输入平均分给多个 Worker，与单个 Worker 比较。'}
              </p>
              <Selector
                label="元素数量"
                list={sizeNames}
                value={size}
                on={(i) => {
                  scale(i)
                  pick(undefined)
                }}
              />
              {mode === 2 ? (
                <Selector
                  label="窗口宽度"
                  list={windows}
                  value={windows.indexOf(windowSize)}
                  on={(i) => {
                    changeWindow(windows[i])
                    pick(undefined)
                  }}
                />
              ) : !mode ? (
                <Selector
                  label="对照组线程数"
                  list={workersList}
                  value={workersList.indexOf(num)}
                  on={(i) => {
                    change(workersList[i])
                    pick(undefined)
                  }}
                />
              ) : (
                <div className="response">
                  数组占用 {(testSizes[size] * 4) / 1048576} MiB，使用同一个 Worker 完成两组读取。
                </div>
              )}
            </fieldset>
            {busy ? (
              <button className="primary" onClick={() => controller.current?.abort()}>
                <CircleStop size={18} />
                停止测试
              </button>
            ) : (
              <button className="primary" onClick={run}>
                <Play size={15} fill="currentColor" />
                开始实测
              </button>
            )}
            {error && (
              <p role="alert" className="tip">
                {error}
              </p>
            )}
            <p className="method">
              每种方式预热一次，再交替顺序测 5 轮。
              {mode === 2
                ? 'CPU 计入单线程计算和写出，GPU 计入上传、提交、计算与读回。每轮逐项校验，编译与校验时间单独排除。'
                : '计时包含派发任务和回传结果，不含创建线程与初始化。'}
              本机忙碌或浏览器切到后台都会影响测量。
            </p>
          </section>
          {!!records.length && (
            <section className="block history">
              <h3>
                <History size={17} />
                最近实测
              </h3>
              {records.map((r) => (
                <button
                  key={r.at}
                  disabled={busy}
                  className={r.at === current?.at ? 'active' : ''}
                  onClick={() => {
                    pick(r)
                    choose(r.mode)
                    if (!r.mode) change(r.workers)
                    if (r.windowSize) changeWindow(r.windowSize)
                    scale(testSizes.indexOf(r.n))
                    oops('')
                  }}
                >
                  <span>
                    {r.mode === 2 ? 'GPU × ' + r.windowSize : r.mode ? '内存' : r.workers + ' 线程'} ·{' '}
                    {sizeNames[testSizes.indexOf(r.n)]}
                  </span>
                  <small>{date(r.at)}</small>
                </button>
              ))}
            </section>
          )}
        </div>
        <section className="block bench-result" aria-live="polite">
          {busy ? (
            <div className="collecting">
              <Mascot size={72} happy />
              <h2>{stage < 0 ? '初始化与预热…' : '正在测量 ' + stage + ' / ' + (mode === 2 ? 15 : 10)}</h2>
              <progress max={mode === 2 ? 15 : 10} value={Math.max(0, stage)} />
              <p>请保持当前页面在前台。</p>
            </div>
          ) : current ? (
            <Result r={current} />
          ) : (
            <div className="collecting">
              <Art id={mode === 2 ? 5 : mode ? 3 : 4} />
              <h2>先做个预测</h2>
              <p>
                {mode === 2
                  ? '同样的滑动平均计算，GPU 的并行优势能抵消输入和输出的传输成本吗？'
                  : mode
                    ? '一次连着读，一个跨步读。读完相同数量的元素，时间也会相同吗？'
                    : '把工作均分给 ' + num + ' 个线程，就能获得 ' + num + ' 倍加速吗？'}
              </p>
              <div className="gate-desc">
                <Lightbulb size={17} />
                {mode === 2
                  ? '需要浏览器支持 WebGPU。结果反映这两种具体实现的耗时，无法用来直接比较设备的理论算力。'
                  : '这里测的是 CPU。结果只代表当前浏览器和这项任务。'}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
