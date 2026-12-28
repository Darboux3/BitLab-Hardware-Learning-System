import { useState, useEffect, useRef } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  History,
  CircleStop,
  Play,
  FlaskConical,
  Cpu,
  ChevronsRight,
} from 'lucide-react'
import { Selector } from './scenes/Labs'
import { key, useSaved } from './state'
import { sizeNames, testSizes } from './measure'
import { runScaling, simulated, counts, workloads, scaleOK, totalSteps, type ScaleRun } from './scaling'
import { ScalingChart } from './ScalingChart'
import { useTrial } from './useTrial'
import './scaling.css'

export function ScaleLab({ close, lesson }: { close: () => void; lesson: () => void }) {
  const [history, log] = useSaved<ScaleRun[]>(key + '.scaling', [], Array.isArray)
  const records = history.filter(scaleOK).slice(0, 6)
  const [current, show] = useState<ScaleRun | undefined>(() => records[0] ?? simulated(0))
  const [task, set] = useState(current?.workload ?? 0)
  const [size, scale] = useState(current ? testSizes.indexOf(current.n) : 1)
  const [predict, guess] = useState(-1)
  const [made, remember] = useState<number>()
  const target = useRef<HTMLDivElement>(null)
  const [progress, update] = useState({ done: -1, workers: 1 })
  const { busy, error, start, stop, clear } = useTrial()
  useEffect(() => {
    if (!busy && progress.done === totalSteps && matchMedia('(max-width:890px)').matches) {
      target.current?.focus({ preventScroll: true })
      target.current?.scrollIntoView({ block: 'start' })
    }
  }, [busy, progress.done])
  const change = (r: ScaleRun | undefined) => {
    show(r)
    clear()
    remember(undefined)
    guess(-1)
    if (r) {
      set(r.workload)
      scale(testSizes.indexOf(r.n))
    }
  }
  function run() {
    update({ done: -1, workers: 1 })
    void start(
      (signal) => runScaling(task, testSizes[size], signal, (done, workers) => update({ done, workers })),
      (r) => {
        log((prev) => [r, ...prev.filter(scaleOK).slice(0, 5)])
        show(r)
        update({ done: totalSteps, workers: 1 })
        remember(counts[predict])
      },
    )
  }
  return (
    <div className="planner sc-lab fade">
      <div className="subtop">
        <button className="link" onClick={close}>
          <ArrowLeft size={16} />
          返回本机实测
        </button>
        <button className="link" onClick={lesson}>
          第 05 章 · 多核与线程 <ArrowRight size={16} />
        </button>
      </div>
      <div className="page-heading">
        <div>
          <h1>线程翻倍，时间减半吗？</h1>
          <p>保持总工作量不变。先猜哪一档用时最短，再用自己的电脑测一条曲线。</p>
        </div>
      </div>
      <div className="sc-layout">
        <div className="sc-aside">
          <section className="block config">
            <h2>
              <Cpu size={19} />
              配置实验
            </h2>
            <fieldset disabled={busy}>
              <Selector
                label="任务类型"
                list={workloads}
                value={task}
                on={(n) => {
                  if (n !== task) {
                    set(n)
                    change(current?.at === 0 ? simulated(n) : undefined)
                  }
                }}
              />
              <p>
                {task
                  ? '分段累加 32 位无符号整数。每个 Worker 读自己的连续区间，再合并局部和。'
                  : '分段计算正弦和余弦的乘积，统计超过阈值的项数。每个元素可独立计算。'}
              </p>
              <Selector
                label="总工作量"
                list={sizeNames}
                value={size}
                on={(n) => {
                  if (n !== size) {
                    scale(n)
                    change(undefined)
                  }
                }}
              />
              <Selector
                label="预测用时最短的 Worker 数（可选）"
                list={counts}
                value={predict}
                on={(n) => guess(n === predict ? -1 : n)}
              />
            </fieldset>
            {busy ? (
              <button className="primary" onClick={stop}>
                <CircleStop size={16} />
                停止测量
              </button>
            ) : (
              <button className="primary" onClick={run}>
                <Play size={15} />
                实测 4 档线程
              </button>
            )}
            {error && (
              <p role="alert" className="tip">
                {error}
              </p>
            )}
            <div className="subtop sc-guide">
              <button className="link" disabled={busy} onClick={() => change(simulated(task))}>
                <FlaskConical size={15} />
                载入教学样例
              </button>
              <span>{navigator.hardwareConcurrency || '未知'} 个逻辑处理器</span>
            </div>
            <p className="method">
              每档预热两次，轮换次序测 8 轮。派发、计算和结果合并都计时。保持页面在前台，切走将停止测试。
            </p>
            <details>
              <summary>怎样读曲线？</summary>
              <p>
                加速比 = 单 Worker 中位数 ÷ 当前中位数。并行效率 = 加速比 ÷ Worker 数。理想情况下，4 个 Worker
                把全程缩到四分之一，效率为 100%。这是参照线，缓存变化和测量噪声可能使实测超过它。
              </p>
              <p>
                各档使用同一批输入、同样的重复次数。较短的任务会整组重复以改善计时分辨率。数组按相同周期在各线程私有内存中初始化，线程创建、数组准备和预热不计时。
              </p>
              <p>
                Worker
                是浏览器调度的工作线程，不能按数量推断物理核心数。测试只比较这两种任务各自在当前浏览器中的表现。
              </p>
              <p>
                整组中位数低于 1 ms、极差超过中位数的 30%、前两档差距不足 5%
                或最短档与其他样本范围重叠时，先复测。阈值仅用于教学。
              </p>
            </details>
          </section>
          {!!records.length && (
            <section className="block history">
              <h3>
                <History size={16} />
                最近的曲线
              </h3>
              {records.map((r) => (
                <button
                  key={r.at}
                  className={r.at === current?.at ? 'active' : ''}
                  disabled={busy}
                  onClick={() => change(r)}
                >
                  <span>
                    {workloads[r.workload]} · {sizeNames[testSizes.indexOf(r.n)]}
                  </span>
                  <small>{new Date(r.at).toLocaleTimeString('zh-CN')}</small>
                </button>
              ))}
            </section>
          )}
        </div>
        <div className="sc-target" ref={target} tabIndex={-1} aria-label="曲线与测量结果">
          {busy ? (
            <div className="block sc-stage" role="status">
              <div className="sc-process">
                {counts.map((n) => (
                  <div key={n} className={progress.workers === n ? 'testing' : ''}>
                    <span>{n}</span>
                    {Array.from({ length: n }, (_, i) => (
                      <i key={i} style={{ animationDelay: i * -0.17 + 's' }} />
                    ))}
                  </div>
                ))}
              </div>
              <h2>{progress.done < 0 ? '初始化与预热…' : '正在测 ' + progress.workers + ' 个 Worker'}</h2>
              <progress max={totalSteps} value={Math.max(0, progress.done)} />
              <p>
                已完成 {Math.max(0, progress.done)} / {totalSteps} 组，结果一致才保留。
              </p>
            </div>
          ) : current ? (
            <ScalingChart key={current.at + '-' + task} run={current} prediction={made} />
          ) : (
            <div className="block sc-stage">
              <Cpu size={64} />
              <h2>换个规模，再测一次</h2>
              <p>先确定工作量和预测，再点击「实测 4 档线程」。</p>
              <button className="link" onClick={run}>
                开始这组测量 <ChevronsRight size={16} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
