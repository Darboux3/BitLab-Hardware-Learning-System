import { bits, fmt } from '../model.ts'
import { blankExperiments, register, matrix, counter, warp, budget, type Experiments } from './engine.ts'

export interface Explanation {
  label: string
  code: string[]
  line: number
  detail: string
}
export function explain(id: number, l: Experiments): Explanation {
  switch (id) {
    case 0: {
      const v = l.reg,
        r = register(v)
      return {
        label: '上升沿触发 · 伪代码',
        code: ['on rising_edge(CLK):', '    if WE == 1:', '        Q ← D', '    else: Q ← Q'],
        line: r.high ? (r.last?.write ? 2 : 3) : 0,
        detail:
          '当前 D 是 ' +
          bits(v.data) +
          '，已存 Q 是 ' +
          bits(r.q) +
          '。' +
          (r.high
            ? '下一步是下降沿，只观察，不写入。'
            : v.write
              ? '下一次上升沿可以写入。'
              : '写入已禁用，下一次上升沿会保留原值。'),
      }
    }
    case 1: {
      const m = l.matrix,
        r = matrix(m)
      const code =
        m.order === 2
          ? [
              'for y, x in tiles(8, 4):',
              '    for j in x .. x+3:',
              '        for i in y .. y+3:',
              '            sum += A[i][j]',
            ]
          : [
              m.order ? 'for j in 0 .. 7:' : 'for i in 0 .. 7:',
              m.order ? '    for i in 0 .. 7:' : '    for j in 0 .. 7:',
              '        sum += A[i][j]',
            ]
      return {
        label: '求和 · 伪代码',
        code,
        line: r.last ? code.length - 1 : 0,
        detail: r.last
          ? '已命中 ' +
            fmt(r.rate, 1) +
            '%。' +
            r.misses +
            ' 次未命中 × 16 B = ' +
            r.bytes +
            ' B。图中 B00 是第 0 块，包含 1 到 4。'
          : '从空缓存开始，每一块只占用一行，B00 包含整数 1 到 4。',
      }
    }
    case 2: {
      const v = l.counter,
        s = counter(v)
      const seq = ['tmp = shared', 'tmp = tmp + 1', 'shared = tmp']
      return {
        label: '每条线程 · 伪代码',
        code:
          v.mode === 2
            ? ['atomic_add(shared, 1)']
            : v.mode === 1
              ? ['lock(m)', ...seq.map((t) => '    ' + t), 'unlock(m)']
              : seq,
        line: v.mode === 2 ? 0 : s.last ? ['读', '加', '写'].indexOf(s.last.op) + v.mode : -1,
        detail:
          v.mode === 1
            ? '图里将加锁与读、写与解锁各合成一步。另一条线程要等整段操作结束。'
            : v.mode === 2
              ? '一次原子操作在这个实验中算一步，真实指令可能要等待共享资源。'
              : '尝试让 A 和 B 都先读 0，再先后写回。也可以在时序下方选择一条完整路径。',
      }
    }
    case 3: {
      const v = l.warp,
        r = warp(v)
      return {
        label: '一次全局读取 · 伪代码',
        code: [
          'i = ' + v.offset + ' + lane × ' + v.stride,
          'value = A[i]',
          'byte = i × 4',
          'segment = floor(byte / 32)',
        ],
        line: 1,
        detail:
          '步长和偏移以元素为单位。第 ' +
          v.lane +
          ' 号线程的地址偏移是 ' +
          r.focus.address +
          ' B，除以 32 向下取整得段号 ' +
          r.focus.sector +
          '。高亮只用于追踪，同组一起读取。',
      }
    }
    default: {
      const v = l.budget,
        b = budget(v)
      return {
        label: '每条序列 · 每 token 的 KV',
        code: [
          '2 × 层数 × KV 头数 × 头维度',
          '  × 每元素字节数',
          '2 × ' + v.layers + ' × ' + v.heads + ' × ' + v.dim + ' × ' + v.kvBits / 8,
          '= ' + b.perToken.toLocaleString() + ' B',
        ],
        line: 3,
        detail:
          '2 表示 K 和 V。缓存总量还要乘 ' +
          v.tokens.toLocaleString() +
          ' 个 token 和 ' +
          v.batch +
          ' 条序列。这里 1K 表示 1024 个 token。额外开销由预留估计，无法保证实际可运行。',
      }
    }
  }
}

// Each tutorial changes the same controls as a learner would. No separate animation model.
export function tutorial(id: number): { patch: Partial<Experiments>; caption: string }[] {
  const { reg, warp, budget } = blankExperiments()
  switch (id) {
    case 0:
      return [
        { patch: { reg }, caption: '先把 5 放到输入 D，输出仍为 0。' },
        { patch: { reg: { ...reg, log: [21] } }, caption: '第一个上升沿允许写入，四位一起存入 5。' },
        { patch: { reg: { ...reg, data: 10, log: [21] } }, caption: '只改输入到 10。此刻 Q 仍是 5。' },
        { patch: { reg: { data: 10, write: false, log: [21, 26] } }, caption: '经过下降沿，再关闭写使能。' },
        {
          patch: { reg: { data: 10, write: false, log: [21, 26, 10] } },
          caption: '上升沿被忽略，原值仍然保留。',
        },
        {
          patch: { reg: { data: 10, write: true, log: [21, 26, 10, 10] } },
          caption: '回到低电平，重新打开写使能。',
        },
        {
          patch: { reg: { data: 10, write: true, log: [21, 26, 10, 10, 26] } },
          caption: '等到有效上升沿，Q 终于更新为 10。',
        },
      ]
    case 1:
      return [
        [1, 1, '逐列读。先取回包含 1 的整块。'],
        [1, 4, '四次访问来自四个不同的块，缓存刚好装满。'],
        [1, 5, '再向下读一个数，最早的 B00 被挤走了。'],
        [1, 9, '终于要读 2，可是 B00 已经不在了。'],
        [1, 64, '逐列读完共取 1024 B。试试把两个循环换个顺序。'],
        [0, 4, '逐行读时，第一个数带回的块还能服务接下来三次。'],
        [0, 64, '逐行读完只取 256 B，和仍然等于 2080。'],
        [2, 8, '分块后只走四行就回到起点，B00 还在。'],
        [2, 64, '块内逐列也只取 256 B。真实速度还要计时。'],
      ].map(([order, step, caption]) => ({
        patch: { matrix: { capacity: 4, order: +order, step: +step } },
        caption: String(caption),
      }))
    case 2:
      return [
        'A 读出 0。',
        'B 抢在写回之前，也读出 0。',
        'A 在自己的副本上加 1。',
        'B 同样得到 1。',
        'A 写回后，共享计数是 1。',
        'B 又写回 1，一次更新消失了。',
        '改用原子加。A 已经完成。',
        'B 接着加，最终得到 2。',
      ].map((caption, i) => ({
        patch: {
          counter:
            i < 6 ? { mode: 0, order: 'ABABAB'.slice(0, i + 1) } : { mode: 2, order: i === 6 ? 'A' : 'AB' },
        },
        caption,
      }))
    case 3:
      return [
        { patch: { warp }, caption: '32 个线程连续读取，四段恰好装满。' },
        { patch: { warp: { ...warp, lane: 7 } }, caption: '编号 7 读最后一个属于 0 号段的数。' },
        {
          patch: { warp: { ...warp, lane: 7, offset: 1 } },
          caption: '首项错开 4 B，编号 7 跨到下一段，整组多用一段。',
        },
        {
          patch: { warp: { ...warp, stride: 2, lane: 7 } },
          caption: '步长加倍，同样的 128 B 数据分散在八段里。',
        },
        {
          patch: { warp: { ...warp, stride: 8, lane: 7 } },
          caption: '每个线程都独占一段，只有八分之一的字节被使用。',
        },
      ]
    default:
      return [
        { patch: { budget }, caption: '7B 权重加 4K 上下文和预留，还能放入 16 GiB。' },
        {
          patch: { budget: { ...budget, tokens: 8192 } },
          caption: '长度加倍，KV 从 0.5 增到 1 GiB，超出预算。',
        },
        {
          patch: { budget: { ...budget, tokens: 8192, weightBits: 8 } },
          caption: '权重位宽减半，KV 没有跟着减半。',
        },
        {
          patch: { budget: { ...budget, tokens: 8192, weightBits: 8, batch: 8 } },
          caption: '并发增到 8 条，缓存也变成 8 倍。',
        },
        {
          patch: { budget: { ...budget, tokens: 8192, weightBits: 8, batch: 7 } },
          caption: '减少一条并发可容纳在预算内，部署时还应留余量。',
        },
      ]
  }
}
