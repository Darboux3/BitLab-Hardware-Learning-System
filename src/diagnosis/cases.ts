import { fmtMs, longestGap, newServing, presetJobs, schedule, strategies } from '../serving.ts'

export type Practice = 'timings' | 'scale' | 'matrix' | 'profile' | 'inference'
export interface Probe {
  title: string
  unit: string
  values: [string, number][]
  note: string
  reason: string
}
type Method = [string, string]
export interface File {
  label: string
  question: string
  context: string
  code: string[]
  probes: Probe[]
  key: [number, number]
  verdicts: string[]
  answer: number
  explain: string
  methods: Method[]
  method: number
  practice: Practice
  follow: string
}
const defaultMethod: Method = [
  '固定输入和输出边界，预热后交替计时并校验结果。',
  '同样的起点、终点和输入让端到端耗时可以直接比较。',
]
function microscopy(alt: boolean): File {
  const cpu = 26,
    upload = alt ? 5 : 15,
    readback = alt ? 3 : 11,
    kernel = 6,
    overhead = 2
  const gpu = upload + readback + kernel + overhead
  return {
    label: '显微图去噪',
    question: '怎样最快交付一帧？',
    context:
      '图像从主存读入，去噪后必须交给 CPU 显示。三种实现已通过像素校验。预热后单帧执行，不与前后帧重叠。',
    code: ['frame = read_from_RAM()', 'clean = denoise(frame)', 'display_on_CPU(clean)'],
    probes: [
      {
        title: 'CPU 全程耗时',
        unit: 'ms',
        values: [
          ['单线程', 72],
          ['4 线程', cpu],
        ],
        note: '主存输入就绪到主存结果可用。各交替运行七轮，取中位数，极差均小于 1 ms。',
        reason: '两条 CPU 路径使用相同的交付边界。',
      },
      {
        title: '设备标称峰值',
        unit: 'TFLOP/s',
        values: [
          ['CPU', 1.2],
          ['GPU', 18],
        ],
        note: '硬件规格表给出的单精度理论峰值。',
        reason: '理论峰值没有包含这段程序的传输、调度和实际利用率。',
      },
      {
        title: 'GPU 整帧轨迹',
        unit: 'ms',
        values: [
          ['上传', upload],
          ['调度与同步开销', overhead],
          ['核函数', kernel],
          ['读回', readback],
        ],
        note: '同一帧的四段互不重叠，来自七轮中整帧用时居中的一轮，整帧极差小于 1 ms。',
        reason: '这份记录包含了跨设备传输和等待完成的代价。',
      },
      {
        title: '主线程提交时间',
        unit: 'ms',
        values: [['提交核函数', 0.18]],
        note: '从调用开始，到 GPU 工作进入队列后控制权返回 CPU。',
        reason: '异步提交返回时，图像还可能在设备上计算。',
      },
    ],
    key: [0, 2],
    verdicts: ['用 CPU 单线程处理', '拆给 4 个 CPU 线程', '把整帧交给 GPU'],
    answer: gpu < cpu ? 2 : 1,
    explain: `GPU 完整用时为 ${upload} + ${overhead} + ${kernel} + ${readback} = ${gpu} ms。四线程 CPU 为 ${cpu} ms，单线程为 72 ms。此次 GPU 传输合计 ${upload + readback} ms，分界点为 26 − 6 − 2 = 18 ms。`,
    methods: [
      ['把 GPU 提交时间与 CPU 整帧时间相除。', '两个终点不同，提交完成不能代表主存拿到了像素。'],
      defaultMethod,
      [
        '只保留显存内连续运行的成绩，跳过读回。',
        '结果留在显存适合另一种工作流，这里的显示程序需要主存数据。',
      ],
    ],
    method: 1,
    practice: 'timings',
    follow: '在「复核程序计时」载入样例，核对各组的计时终点，再比较全程中位数。',
  }
}
function histogram(alt: boolean): File {
  const valid = alt ? 7 : 4
  return {
    label: '词频统计',
    question: '这批语料该用几个线程？',
    context:
      '统计一千万个词元。先排除在七轮中出现过一次计数错误的配置，再从剩余档位选全程中位数最短的一档。单线程提供参考答案。',
    code: ['parallel for shard in corpus', '    count_words(shard)', 'return merge_counts()'],
    probes: [
      {
        title: '进程 CPU 占用',
        unit: '%',
        values: [
          ['2 线程', 24],
          ['4 线程', 47],
          ['8 线程', 91],
        ],
        note: '占整机 CPU 时间的比例。',
        reason: '利用率高可能来自计算、自旋或其他开销，不能验证输出。',
      },
      {
        title: '完整输出校验',
        unit: '轮通过',
        values: [
          ['2 线程', 7],
          ['4 线程', 7],
          ['8 线程', valid],
        ],
        note: '每档共七轮。把每个词元的计数逐一与单线程版本比较。',
        reason: '结果一致是比较快慢的前提。七轮通过也无法证明不存在并发缺陷。',
      },
      {
        title: '机器信息',
        unit: '个',
        values: [['逻辑处理器', 8]],
        note: '操作系统向当前进程报告的逻辑处理器数量。',
        reason: '逻辑处理器数无法直接预测这次工作的最短用时。',
      },
      {
        title: '线程扩展记录',
        unit: 'ms',
        values: [
          ['1 线程', 180],
          ['2 线程', 98],
          ['4 线程', 56],
          ['8 线程', 40],
        ],
        note: '固定总输入，含分片和合并。预热后轮换顺序测七轮，各档极差小于 3 ms。',
        reason: '固定工作量、同一范围内的耗时能比较不同档位。',
      },
    ],
    key: [1, 3],
    verdicts: ['选 2 线程', '选 4 线程', '选 8 线程'],
    answer: valid === 7 ? 2 : 1,
    explain:
      valid === 7
        ? '8 线程七轮全部一致，中位数 40 ms，较单线程快 4.5 倍。仍要换输入分布，检查是否有对调度顺序敏感的错误。'
        : '8 线程虽然只用 40 ms，却有三轮输出错误。剩下的最快档是 4 线程，56 ms。错误值得排查，单凭计数差异还不能确定发生了数据竞态。',
    methods: [
      ['换成更短文本，只比较各档的峰值 CPU 占用。', '这会同时改变输入和评价指标。'],
      ['对每档连续运行一百次，只保存最快结果。', '最快的一次会掩盖错误和波动。'],
      [
        alt ? '改变分片顺序与词频分布，逐项复核并重新计时。' : '用线程私有计数再合并，打乱分片顺序逐项复核。',
        '把结果校验和计时分开记录，再判断并发收益。',
      ],
    ],
    method: 2,
    practice: 'scale',
    follow: '用「线程扩展曲线」比较 1、2、4、8 个 Worker，留意结果校验与波动提示。',
  }
}
function spectrum(alt: boolean): File {
  const passes = alt ? 10 : 2,
    original = 27,
    transposed = 10,
    copy = 40
  const direct = original * passes,
    packed = copy + transposed * passes
  return {
    label: '光谱矩阵',
    question: '要先把矩阵转置吗？',
    context: `一份按行连续存放的矩阵保持不变，要按列处理 ${passes} 遍。可以额外保存一份转置。三种方案结果相同，哪种总用时最短？`,
    code: [`repeat ${passes} times`, '    for col in columns', '        scan_column(X, col)'],
    probes: [
      {
        title: '一次性重排',
        unit: 'ms',
        values: [['转置与分配', copy]],
        note: '从请求临时空间到转置完成。完成后同一份副本可反复使用。',
        reason: '这是复用之前必须支付的一次性成本。',
      },
      {
        title: '单遍扫描',
        unit: 'ms',
        values: [
          ['原矩阵逐列', original],
          ['转置后逐行', transposed],
        ],
        note: '仅计算读取与处理，已排除转置。按本题假设每一遍耗时相同。',
        reason: '每遍可节省的时间决定需要复用几遍才划算。',
      },
      {
        title: '缓存命中',
        unit: '%',
        values: [
          ['原矩阵逐列', 47],
          ['转置后逐行', 92],
        ],
        note: '报告的是某级数据缓存命中率。',
        reason: '命中率能帮助解释局部性，却无法给出重排总成本。',
      },
      {
        title: '程序常驻内存',
        unit: 'MiB',
        values: [
          ['原矩阵', 64],
          ['原矩阵和副本', 128],
        ],
        note: '两份矩阵都能放入内存，系统没有换页。',
        reason: '额外内存够用已在题目中给出，这里需要优化用时。',
      },
    ],
    key: [0, 1],
    verdicts: ['每遍直接按列扫描', '先转置一次再复用', '每遍都重新转置'],
    answer: packed < direct ? 1 : 0,
    explain: `直接读为 27 × ${passes} = ${direct} ms。转置一次再复用为 40 + 10 × ${passes} = ${packed} ms，每遍都转置则需 ${50 * passes} ms。每遍省 17 ms，至少三遍才能抵消 40 ms。`,
    methods: [
      [
        '固定矩阵，分别跑 2 遍和 3 遍，把转置计入全程。',
        '跨过估算的临界点复测，可以检验每遍耗时固定的假设。',
      ],
      ['只重复测转置完成之后的连续扫描。', '会漏掉恰好可能改变结论的启动成本。'],
      ['用更小矩阵的命中率直接换算大矩阵总用时。', '缓存容量和访问模式变化后，命中率无法直接外推。'],
    ],
    method: 0,
    practice: 'matrix',
    follow: '去「矩阵与缓存」切换访问顺序，看相邻地址如何影响缓存行复用。',
  }
}
function terrain(alt: boolean): File {
  const a = alt ? 2.5 : 1.25,
    b = alt ? 1.25 : 3
  const saveA = Math.round(60 * (1 - 1 / a)),
    saveB = Math.round(30 * (1 - 1 / b))
  return {
    label: '地形着色',
    question: '只有一天，优先重写哪段？',
    context:
      '串行 CPU 渲染，预算只够改一处。把自身样本占比当作耗时占比粗估。局部优化不改变其他代码，哪个候选能节省最多全程时间？',
    code: ['render(tile)', '    shade(tile)', '    blur(tile)'],
    probes: [
      {
        title: '函数调用次数',
        unit: '次',
        values: [
          ['shade', 400],
          ['blur', 16],
          ['render', 1],
        ],
        note: '一幅图中三个函数的调用次数。',
        reason: '调用频次没有反映每次调用的开销。',
      },
      {
        title: '逐段加速实验',
        unit: '倍',
        values: [
          ['shade', a],
          ['blur', b],
          ['render 自身', 2],
        ],
        note: '单独替换对应实现，输出一致。加速倍数等于原耗时除以新耗时。',
        reason: '局部加速倍数决定该段有多少成本可以省下。',
      },
      {
        title: 'CPU 采样路径',
        unit: '% 自身',
        values: [
          ['shade', 60],
          ['blur', 30],
          ['render', 10],
        ],
        note: '总计 2000 个样本。render 包含两个下游调用，含子调用占比为 100%。',
        reason: '自身份额把重叠的父子调用拆成互斥部分。',
      },
      {
        title: '源代码规模',
        unit: '行',
        values: [
          ['shade', 64],
          ['blur', 88],
          ['render', 124],
        ],
        note: '忽略注释与空行，仅统计源文件行数。',
        reason: '行数不代表运行次数、计算强度或优化收益。',
      },
    ],
    key: [1, 2],
    verdicts: ['优化 shade', '优化 blur', '只改 render 自身'],
    answer: saveA > saveB ? 0 : 1,
    explain: `预计节省占比等于自身占比 ×（1 − 1 ÷ 局部加速倍数）。shade 省 ${saveA}%，blur 省 ${saveB}%，render 自身省 5%。父函数的包含样本不能重复加到子函数上。`,
    methods: [
      ['只按 render 的包含份额估算最终加速比。', '改写父函数本身不一定会让子函数变快。'],
      ['增加采样次数，把样本数差直接写成毫秒数。', '采样频率、实际运行时长与样本份额需要分开看。'],
      [
        '每次替换一个实现，用相同场景复测全程并核对像素。',
        '局部实验只是估计，完整程序验证才能覆盖缓存和调用开销变化。',
      ],
    ],
    method: 2,
    practice: 'profile',
    follow: '打开「CPU 热点分析」，切换自身与包含样本，观察热点排序如何变化。',
  }
}
function assistantService(alt: boolean): File {
  const runs = [false, true].map((continuous) =>
    schedule({ ...newServing(), continuous, jobs: presetJobs(alt ? 1 : 0) }),
  )
  const gaps = runs.map((r) => Math.max(...r.completed.map((j) => longestGap(j) ?? 0)))
  const best = runs.map((r, i) => (gaps[i] <= 10 ? r.throughput! : -1))
  const values = (f: (i: number) => number): [string, number][] =>
    strategies.map((label, i) => [label, Number(f(i).toFixed(2))])
  const name = alt ? '长文到达' : '长短交错'
  return {
    label: '论文问答',
    question: '会话流畅度达标时，怎样提高吞吐？',
    context:
      '固定四条请求、两个槽位，两种策略都能全部完成。要求每位用户相邻输出的最大间隔不超过 10 ms，再从达标者中选总输出吞吐最高的策略。两项指标都需提供依据。',
    code: ['admit(queue, slots=2)', 'prefill_or_decode()', 'stream_tokens()'],
    probes: [
      {
        title: '输出间隔上限',
        unit: 'ms',
        values: values((i) => gaps[i]),
        note: '对每条请求取相邻输出之间的最长间隔，再对全部请求取最大值。',
        reason: '每位用户都需满足限制，必须查看最差情况。',
      },
      {
        title: '平均首个 token 延迟',
        unit: 'ms',
        values: values((i) => runs[i].meanTTFT!),
        note: '从请求到达到首次返回的平均时间，含排队。',
        reason: '首个 token 的延迟与后续输出间隔是不同指标。',
      },
      {
        title: 'KV 预留峰值',
        unit: 'token',
        values: values((i) => runs[i].peak),
        note: '接收请求时按输入加计划输出预留，卡上共能容纳 7876 个 token。',
        reason: '能同时容纳请求不保证生成时每步都及时。',
      },
      {
        title: '总输出吞吐',
        unit: 'token/s',
        values: values((i) => runs[i].throughput!),
        note: '全部输出数除以从最早到达到最后完成的时间。两组使用同一个教学时钟。',
        reason: '目标是在满足间隔要求后尽量多输出 token。',
      },
    ],
    key: [0, 3],
    verdicts: ['固定批次', '连续批处理', '两者都不达标'],
    answer: best[1] > best[0] ? 1 : 0,
    explain: `固定批次最长间隔 ${fmtMs(gaps[0])} ms，吞吐 ${fmtMs(runs[0].throughput)} token/s。连续批处理最长间隔 ${fmtMs(gaps[1])} ms，吞吐 ${fmtMs(runs[1].throughput)} token/s。${alt ? '新增长文预填充让其他会话暂停太久。' : '两个方案都达标，此时才比较吞吐。'}`,
    methods: [
      ['放宽输出间隔要求，只重测总用时。', '会改变原始交付要求。'],
      [
        '回放相同到达序列，记录每次返回，再换更长的输入复测。',
        '逐次返回时间能找出谁在等待，并检查长输入对结论的影响。',
      ],
      ['只统计成功请求数与平均首个 token 延迟。', '会漏掉已经开始输出的用户中途停顿多久。'],
    ],
    method: 1,
    practice: 'inference',
    follow: `在「推理调度实验」恢复示例模型，选两个槽位与「${name}」，跳到 C 的接收时刻。`,
  }
}
export const files = [microscopy, histogram, spectrum, terrain, assistantService].flatMap((build) => [
  build(false),
  build(true),
])
