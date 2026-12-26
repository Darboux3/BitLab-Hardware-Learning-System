import { Activity, Lightbulb } from 'lucide-react'
import { bits, cache, cpu, estimate, fmt, gpu, roof, threads, type V, type SceneProps } from '../model'
import { Adder, CPU, Cache } from './Labs'
import { Decision, devices, GPU, Roof, Threads } from './Performance'
import './scenes.css'
export function Interactive({ id, ...props }: SceneProps & { id: number }) {
  const Component = [Adder, CPU, Cache, Threads, GPU, Roof, Decision][id - 1]
  return (
    <div className={`interactive scene-${id}`}>
      <Component {...props} />
    </div>
  )
}
type Reading = [string, string, string[][], string]
function readings(id: number, v: V): Reading {
  switch (id) {
    case 1: {
      const sum = v.a + v.b,
        c = v.a + v.b >= 16
      return [
        '完整结果',
        v.a + ' + ' + v.b + ' = ' + sum,
        [
          ['四位结果', bits(sum % 16) + ' ₂'],
          ['最高进位', String(+c)],
          ['低四位的值', String(sum % 16)],
        ],
        c
          ? '结果超出了 4 位无符号数的范围。若只保留低四位，结果会回绕。'
          : '每列把 A、B 和右侧进位相加。逢二进一，和留在本位。点击 A、B 两排数字试试。',
      ]
    }
    case 2: {
      const { inst, phase, reg, mem, pc, done, instructions } = cpu(v)
      return [
        done
          ? '运行结束'
          : phase < 0
            ? '程序就绪'
            : '第 ' + v.tick + ' 拍 · ' + ['取指', '译码', '执行'][phase],
        instructions[inst],
        [
          ['程序计数器 PC', done ? '3 · 结束' : String(pc)],
          ['寄存器 R', String(reg)],
          ['内存 M', String(mem)],
        ],
        phase < 0
          ? '点击「下一拍」推动指令。上方初值是内存 M 的起点，改变参数会重新开始。'
          : phase === 0
            ? '从 PC 给出的编号取出指令。真实 CPU 可能重叠处理多条指令。'
            : phase === 1
              ? '译码器弄清要做什么，以及要用到的操作数在哪里。'
              : [
                  'LOAD 将 M 复制到 R。',
                  'ADD 使用 ALU 做加法。此时只有 R 改变，内存原值还在。',
                  'STORE 将 R 的结果写回 M。',
                ][inst],
      ]
    }
    case 3: {
      const r = cache(v)
      return [
        '已读 ' + v.step + ' / 16',
        r.last ? '[' + r.last.a + '] ' + r.last.kind : '缓存为空',
        [
          ['命中 / 未命中', r.hits + ' / ' + r.miss],
          ['命中率', v.step ? fmt(r.pct, 1) + '%' : '—'],
          ['总耗时', r.cost + ' 拍'],
        ],
        !r.last
          ? '每块 4 项，偶数块放行 0，奇数块放行 1。命中 1 拍，未命中 11 拍。'
          : r.last.hit
            ? '块 ' + r.last.block + ' 还在行 ' + r.last.slot + '，直接取回，只需 1 拍。'
            : r.last.kind === '首次未命中'
              ? '第一次读取块 ' + r.last.block + '，即使要替换旧块也属于首次未命中。共需 11 拍。'
              : r.last.kind === '冲突未命中'
                ? '两个块都只能放第 0 行。若允许任选一行，容量不变也能命中。'
                : '四个块轮流访问。即使允许任选一行，只有两行的 LRU 缓存也留不住这一块。',
      ]
    }
    case 4: {
      const r = threads(v)
      return [
        '加速比',
        fmt(r.speed) + '×',
        [
          ['串行部分', r.serial + ' ms'],
          ['并行部分', fmt(r.part) + ' ms'],
          ['额外开销', fmt(r.overhead) + ' ms'],
          ['合计', fmt(r.time) + ' ms'],
        ],
        v.workers > 8
          ? '只有 8 个核并行工作。多出的线程还可能带来同步和调度成本。'
          : '单线程基准是 100 ms。串行时间 + 可并行时间 ÷ 可用核心数 + 开销，得到模型总耗时。',
      ]
    }
    case 5: {
      const r = gpu(v)
      return [
        '相对 CPU',
        r.speed > 1 ? 'GPU 快 ' + fmt(r.speed) + '×' : 'CPU 快 ' + fmt(1 / r.speed) + '×',
        [
          ['CPU 耗时', fmt(r.host) + ' ms'],
          ['GPU 往返', fmt(r.copy) + ' ms'],
          ['启动 + 计算', '0.6 + ' + fmt(r.kernel) + ' ms'],
          ['GPU 总耗时', fmt(r.total) + ' ms'],
        ],
        v.diverge
          ? '同一组线程走两条等长路径，橙色和绿色通道轮流工作。本例按计算耗时翻倍估算。'
          : '这台模拟 GPU 每组处理 32 项。批量太小时，启动和数据传输可能比计算还费时。',
      ]
    }
    case 6: {
      const r = roof(v)
      return [
        'Roofline 模型',
        r.bottleneck,
        [
          ['分界强度', fmt(r.balance) + ' FLOP/B'],
          ['计算时间', fmt(r.compute, 3) + ' ms'],
          ['搬运时间', fmt(r.load, 3) + ' ms'],
          ['时间下界', fmt(r.time, 3) + ' ms'],
        ],
        '固定 1 GB 读写量，理想下界取两项时间中较大值。图中两轴按倍数刻度显示，斜线看带宽，水平线看算力。',
      ]
    }
    default: {
      const r = estimate(v)
      return [
        '当前方案 · ' + devices[v.device],
        fmt(r.current, 3) + ' ms',
        [
          ['相对单线程', fmt(r.single / r.current) + '×'],
          ['可并行比例', r.w.p * 100 + '%'],
          ['GPU 传输', fmt(r.transfer, 3) + ' ms'],
          ['当前配置最快', devices[r.best]],
        ],
        r.w.text,
      ]
    }
  }
}
export function Readout({ id, v, compact }: { id: number; v: V; compact?: boolean }) {
  const [name, main, table, note] = readings(id, v)
  if (compact)
    return (
      <>
        <span>{name}</span>
        <b>{main}</b>
      </>
    )
  return (
    <div className="readout">
      <div className="telemetry">
        <div className="meter-main">
          <span>
            <Activity size={16} />
            {name}
          </span>
          <strong>{main}</strong>
        </div>
        {table.map(([s, n]) => (
          <div key={s}>
            <span>{s}</span>
            <b>{n}</b>
          </div>
        ))}
      </div>
      <div className="gate-desc">
        <Lightbulb size={17} />
        <span>{note}</span>
      </div>
    </div>
  )
}
