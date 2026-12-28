export type Tool =
  | 'diagnosis'
  | 'scale'
  | 'profile'
  | 'tone'
  | 'estimate'
  | 'timings'
  | 'trace'
  | 'inference'
  | 'pipeline'
  | 'tour'
  | 'matrix'
  | 'workshop'
export const toolNames: Record<Tool, string> = {
  diagnosis: '性能诊断实战',
  scale: '线程扩展曲线',
  profile: 'CPU 热点分析',
  tone: '验证查表优化',
  estimate: '评估我的程序',
  timings: '复核程序计时',
  trace: '分段时间线',
  inference: '推理调度实验',
  pipeline: 'CPU 流水线',
  tour: '整机导览',
  matrix: '矩阵与缓存',
  workshop: '电路工坊',
}
const terms: [Tool, string, string, string][] = [
  [
    'tone',
    '查找表 · LUT',
    '输入只取少数值时，可以提前计算结果再按下标读取。仍需计入准备成本并验证每个输出。',
    '像素调色 gamma 查表优化 lookup table',
  ],
  [
    'scale',
    '线程扩展与并行效率',
    '保持总工作量相同。加速比等于单 Worker 耗时除以并行耗时，再除以 Worker 数得到并行效率。',
    '线程数 扩展性 强扩展 strong scaling speedup web worker',
  ],
  [
    'profile',
    '热点函数与火焰图',
    '图中横向宽度表示采样份额，纵向表示调用层次。自身样本落在这个函数里，包含样本还算入它调用的其他函数。',
    '火焰图 自身耗时 总耗时 调用栈 self time CPU profile .cpuprofile V8 Node 采样分析 flame graph',
  ],
  [
    'estimate',
    '端到端性能估算',
    '先找可缩短的部分，再把串行工作、调度、传输和等待放回总时间中，比较单线程、多线程与 GPU。',
    'Amdahl 性能评估 加速上限 盈亏平衡 CPU GPU',
  ],
  [
    'timings',
    '重复计时与波动',
    '固定工作量、输出和起止点，预热后交替运行。先看中位数、极差和原始样本，再判断是否值得换实现。',
    'benchmark 基准测试 中位数 噪声 抖动 CSV',
  ],
  [
    'trace',
    '并发轨迹与重叠耗时',
    '把多个线程、拷贝与计算画在同一时钟上。重叠的片段不能直接相加为端到端耗时。',
    'trace timeline 时间轴 时间线 分段计时 阻塞 CSV',
  ],
  [
    'inference',
    '首个 token 延迟 · TTFT',
    '从请求到达到收到第一个 token 的时间。本实验包含排队和预填充，真实服务还可能包括网络时间。',
    '首字延迟 首 token 等待 首次响应 time to first token prefill LLM',
  ],
  [
    'inference',
    '生成间隔 · TPOT',
    '首个 token 之后的平均输出间隔。只有一个输出时不定义。还要观察最长间隔，避免平均值掩盖中途停顿。',
    '解码 decode 出字速度 time per output token LLM',
  ],
  [
    'inference',
    '连续批处理',
    '在每步结束后让新请求补入可用槽位。提前接收能减少部分排队，也可能让正在生成的请求等待新输入的预填充。',
    'continuous batching 固定批次 吞吐量 调度策略 排队 KV 缓存 LLM',
  ],
  [
    'diagnosis',
    '如何判断瓶颈',
    '先定义交付目标，保留相同输入与可验证的输出。用两份互补的记录检查假设，改变一个条件复测。',
    '性能瓶颈 判断瓶颈 性能诊断 选型 实战 案例 证据',
  ],
  [
    'pipeline',
    '指令相关与流水线停顿',
    '如果后一条指令要读的结果还没准备好，流水线可能需要等待。重排独立工作或转发结果可以减少等待。',
    '数据冒险 指令重排 结果转发 气泡 forwarding',
  ],
  [
    'tour',
    '整机的数据路径',
    '从输入、内存到计算和显示，跟着一份数据经过 CPU 与 GPU。',
    '硬件结构 整机导览 硬件计算',
  ],
  [
    'matrix',
    '矩阵与空间局部性',
    '按连续地址访问时，一条缓存行带来的相邻元素更容易被后续访问复用。',
    '行优先 列优先 矩阵转置 cache locality',
  ],
  [
    'workshop',
    '门电路与连线',
    '从输入端连接逻辑门和输出灯，再用真值表检查每一种输入组合。',
    '逻辑门 门电路 真值表 半加器 电路搭建',
  ],
]
export const normalizeTerm = (v: string) => v.toLowerCase().replace(/[\s·.-]/g, '')
export const resources = terms.map(([tool, title, description, keywords]) => ({
  tool,
  title,
  description,
  search: normalizeTerm([toolNames[tool], title, description, keywords].join(' ')),
}))
export const findTools = (q: string) =>
  normalizeTerm(q) ? resources.filter((r) => r.search.includes(normalizeTerm(q))) : []
