export type V = Record<string, number>
export type SceneProps = { v: V; set: (patch: V) => void }
export const gates = [
  { name: '与门', en: 'AND', op: '∧', desc: 'A 和 B 都是 1 时，输出才是 1。', code: 'a && b' },
  { name: '或门', en: 'OR', op: '∨', desc: '只要有一个输入是 1，输出就是 1。', code: 'a || b' },
  { name: '异或门', en: 'XOR', op: '⊕', desc: '两个输入不同时输出 1，相同时输出 0。', code: 'a ^ b' },
  { name: '非门', en: 'NOT', op: '¬', desc: '只看 A，把 0 翻为 1、1 翻为 0。B 已断开。', code: '!a' },
]
export const defaults: V[] = [
  { a: 1, b: 1, gate: 0 },
  { a: 5, b: 3 },
  { base: 4, add: 3, tick: 0 },
  { pattern: 0, step: 4 },
  { workers: 2, parallel: 80, tax: 0 },
  { batch: 32, resident: 0, diverge: 0 },
  { ai: 16, peak: 8, bw: 400 },
  { profile: 0, size: 16, workers: 4, resident: 0, device: 1 },
]
export const pad = (i: number) => String(i).padStart(2, '0')
export const seq = (n: number) => Array.from({ length: n }, (_, i) => i)
export const fmt = (n: number, d = 2) => Number(n.toFixed(d)).toString()
export const bits = (n: number, k = 4) => n.toString(2).padStart(k, '0')
export const gateOut = ({ a, b, gate }: V) => [a & b, a | b, a ^ b, 1 - a][gate]
export function addBits({ a, b }: V) {
  let c = 0
  return seq(4).map((i) => {
    const left = (a >> i) & 1,
      right = (b >> i) & 1,
      cin = c,
      t = left + right + cin
    c = t >> 1
    return { i, left, right, cin, sum: t & 1, cout: c }
  })
}
export function cpu({ base, add, tick }: V) {
  const reg = tick >= 6 ? base + add : tick >= 3 ? base : 0
  const mem = tick >= 9 ? base + add : base
  const instructions = ['LOAD R, [M]', 'ADD R, ' + add, 'STORE [M], R']
  return {
    reg,
    mem,
    inst: Math.min(2, Math.floor(Math.max(0, tick - 1) / 3)),
    pc: Math.floor(tick / 3),
    phase: tick ? (tick - 1) % 3 : -1,
    instructions,
    done: tick === 9,
  }
}
export const streams = [
  seq(16),
  seq(16).map((i) => (i % 4) * 4 + Math.floor(i / 4)),
  seq(16).map((i) => i % 8),
  seq(16).map((i) => (i % 2) * 8 + (Math.floor(i / 2) % 4)),
]
export const patterns = ['顺序读', '跨步读', '重复读', '同槽读']
export function cache({ pattern, step }: V) {
  const addresses = streams[pattern],
    slots = [-1, -1]
  // Classify misses against a fully associative LRU cache of equal capacity.
  const seen = new Set<number>(),
    lru: number[] = []
  const counts = { 首次未命中: 0, 容量未命中: 0, 冲突未命中: 0, 命中: 0 }
  const events = addresses.slice(0, step).map((a) => {
    const block = a >> 2,
      slot = block % 2,
      before = slots[slot],
      hit = block === before
    const found = lru.indexOf(block)
    const kind = hit ? '命中' : !seen.has(block) ? '首次未命中' : found === -1 ? '容量未命中' : '冲突未命中'
    counts[kind]++
    seen.add(block)
    if (found !== -1) lru.splice(found, 1)
    lru.unshift(block)
    if (lru.length > slots.length) lru.pop()
    slots[slot] = block
    return { a, block, slot, before, hit, kind, associativeHit: found >= 0 }
  })
  const hits = events.filter((e) => e.hit).length,
    miss = step - hits
  return {
    slots,
    counts,
    events,
    addresses,
    hits,
    miss,
    last: events.at(-1),
    pct: step ? (100 * hits) / step : 0,
    cost: hits + miss * 11,
  }
}
export function threads({ workers, parallel, tax }: V) {
  const serial = 100 - parallel,
    lanes = Math.min(8, workers),
    part = parallel / lanes,
    overhead = (workers - 1) * tax
  const time = serial + part + overhead
  return { serial, part, lanes, overhead, time, speed: 100 / time }
}
export function gpu({ batch, resident, diverge }: V) {
  const host = batch * 0.12,
    copy = resident ? 0 : 0.04 * batch,
    launch = 0.6,
    waves = Math.ceil(batch / 32)
  const kernel = waves * 0.32 * (1 + diverge),
    total = copy + launch + kernel
  return {
    host,
    copy,
    launch,
    kernel,
    total,
    waves,
    speed: host / total,
    util: (100 * batch) / (waves * 32 * (1 + diverge)),
  }
}
export function roof({ ai, peak, bw }: V) {
  const balance = (peak * 1000) / bw,
    compute = ai / peak,
    load = 1000 / bw
  return {
    balance,
    compute,
    load,
    time: Math.max(compute, load),
    ceiling: Math.min(peak, (bw * ai) / 1000),
    bottleneck: compute === load ? '平衡点' : compute > load ? '算力受限' : '带宽受限',
  }
}
// Illustrative per-MB cost model, ms. Each row describes a fixed implementation and input distribution.
export const workloads = [
  {
    name: '数组相加',
    code: 'y[i] = a[i] + b[i]',
    text: '每个元素互不依赖。计算少，内存读写多，CPU 用 2 个线程就达到模型带宽上限。',
    p: 0.98,
    one: 0.07,
    cap: 2,
    kernel: 0.008,
    io: 0.12,
  },
  {
    name: '批量图像卷积',
    code: 'y[i] = conv2d(x[i], w)',
    text: '每张图可独立处理，同一块像素会参与多次乘加。适合批量交给 GPU。',
    p: 0.96,
    one: 1.8,
    cap: 8,
    kernel: 0.035,
    io: 0.1,
  },
  {
    name: '递推计算',
    code: 'x[i] = f(x[i-1])',
    text: '下一步依赖上一步。本例限定按原顺序计算，不能把同一条链拆给更多核心。',
    p: 0,
    one: 0.42,
    cap: 1,
    kernel: 0.74,
    io: 0.08,
  },
]
export function estimate({ profile, size, workers, resident, device }: V) {
  const w = workloads[profile],
    single = w.one * size
  const mt = (n: number) => single * (1 - w.p + w.p / Math.min(w.cap, n)) + 0.18 * (n - 1)
  const multi = mt(workers),
    transfer = resident ? 0 : w.io * size,
    launch = 0.6,
    kernel = w.kernel * size,
    graphics = transfer + launch + kernel
  const times = [single, multi, graphics],
    fastest = Math.min(...times),
    best = times.indexOf(fastest)
  const solutions = [single, mt(2), mt(4), mt(8), graphics]
  return {
    single,
    multi,
    graphics,
    transfer,
    launch,
    kernel,
    times,
    fastest,
    best,
    optimal: Math.min(...solutions),
    current: times[device],
    w,
  }
}
export type Frame = { state: V; caption: string }
export function frames(id: number, v: V): Frame[] {
  const f = (state: V, caption: string) => ({ state, caption })
  switch (id) {
    case 0: {
      const { gate } = v
      return (
        gate === 3
          ? [
              [0, 0],
              [1, 0],
            ]
          : [
              [0, 0],
              [0, 1],
              [1, 0],
              [1, 1],
            ]
      ).map(([a, b]) => {
        const y = gateOut({ a, b, gate })
        return f(
          { a, b, gate },
          `A = ${a}${gate === 3 ? '' : '，B = ' + b}。${gates[gate].name}输出 ${y}，指示灯${y ? '亮起' : '熄灭'}。`,
        )
      })
    }
    case 1:
      return [
        f({ a: 1, b: 0 }, '从最右边的个位开始。1 加 0，无需进位。'),
        f({ a: 1, b: 1 }, '1 加 1 等于二进制 10，个位写 0，向左进 1。'),
        f({ a: 3, b: 1 }, '进位遇到另一个 1，继续向左传，得到 0100。'),
        f({ a: 7, b: 1 }, '三个连续的 1 加上 1，变成 1000，也就是 8。'),
        f({ a: 15, b: 1 }, '4 位已经放不下 16。最高位进位为 1，低四位全是 0。'),
      ]
    case 2:
      return [
        '取出 LOAD 指令。PC 指向第 0 条指令。',
        '译码器识别地址 M，准备读内存。',
        '执行 LOAD，寄存器 R 收到 ' + v.base + '。',
        '取出下一条 ADD 指令。',
        '译码得到立即数 ' + v.add + '，它直接写在指令里。',
        'ALU 做加法，结果 ' + (v.base + v.add) + ' 写回寄存器。',
        '取出 STORE 指令。',
        '定位要写入的内存单元 M。',
        '把 R 的值写回 M，程序结束。',
      ].map((t, i) => f({ tick: i + 1 }, t))
    case 3:
      return seq(16).map((i) => {
        const s = { pattern: v.pattern, step: i + 1 },
          e = cache(s).last!
        return f(
          s,
          `读 [${e.a}] ${e.hit ? '命中，直接从缓存返回。' : e.kind + '，' + '把 ' + e.block * 4 + '～' + (e.block * 4 + 3) + ' 装入行 ' + e.slot + '。'}`,
        )
      })
    case 4:
      return [1, 2, 4, 8, 16].map((workers) => {
        const t = threads({ ...v, workers })
        return f(
          { workers },
          `${workers} 个线程，${fmt(t.time)} ms。${workers > 8 ? '只有 8 个物理核可用，多出的线程不能提速。' : '串行部分始终占用 ' + t.serial + ' ms。'}`,
        )
      })
    case 5:
      return [
        f({ batch: 1, diverge: 0, resident: 0 }, '单个任务也要付启动成本，CPU 先完成。'),
        f({ batch: 8 }, '批量扩到 8，仍有很多计算通道空闲。'),
        f({ batch: 32 }, '32 个任务填满一组，一起执行。'),
        f({ batch: 32, diverge: 1 }, '同组分支各走一半，两条路径分开执行，计算耗时翻倍。'),
        f({ batch: 128, diverge: 0, resident: 1 }, '数据留在显存，连续处理 4 组，省掉本次往返。'),
      ]
    case 6:
      return [1, 4, 16, 32, 64, 128].map((ai) => {
        const r = roof({ ...v, ai })
        return f({ ai }, `每字节做 ${ai} 次浮点运算，${r.bottleneck}。吞吐上限为 ${fmt(r.ceiling)} TFLOP/s。`)
      })
    default:
      return [
        f(
          { profile: 0, size: 1, workers: 8, device: 0, resident: 0 },
          '小数组的计算很短，启动和调度成本占主导。',
        ),
        f({ size: 128, workers: 2, device: 1 }, '放大到 128 MB，两个线程已跑满模型中的 CPU 内存带宽。'),
        f({ device: 2, resident: 1 }, '上游和下游都在 GPU 上，单次计算无需额外搬运。'),
        f({ profile: 1, resident: 0 }, '换成批量卷积，计算量大到足够抵消传输成本。'),
        f({ profile: 2, device: 0 }, '递推链各步依赖，原算法更适合低延迟的单线程。'),
      ]
  }
}
