import type { Question } from '../course.ts'
import { blankExperiments, register, matrix, counter, warp, budget, type Experiments } from './engine.ts'

export interface Challenge {
  title: string
  goal: string
  hint: string
  success: string
  start?: Partial<Experiments>
  check: (x: Experiments) => string
}
export interface Topic {
  name: string
  title: string
  intro: string
  link: number
  intuition: string
  terms: [string, string][]
  source: [string, string][]
  tasks: Challenge[]
  quiz: Question[]
}

const basic = { ...blankExperiments().budget, tokens: 8192 }
export const topics: Topic[] = [
  {
    name: '时钟与寄存器',
    title: '信号变了，数据为何没变？',
    link: 2,
    intro: '拨动四位输入 D，走半拍。盯住右边的 Q，找出真正写入的时刻。',
    intuition:
      '把寄存器想成一台按节拍拍照的相机。时钟从 0 到 1 的瞬间叫上升沿。此时若允许写入，四位输入会一起变成新的输出。其他时候它保留上次的值。',
    terms: [
      [
        '触发器与寄存器',
        '与门等组合逻辑只看当前输入。D 触发器能保存一位，多个触发器共用时钟，就能同时存下一个多位数。这里四位从高到低的权重是 8、4、2、1。',
      ],
      [
        '写使能 WE',
        'WE 等于 1 才允许在上升沿写入。阻止写入不会把数据清零。即使 CPU 每拍都在运行，也只有被选中的寄存器需要更新。',
      ],
      [
        '时序与时钟 CLK',
        '一拍由两个半拍组成。这里先设输入、再改变时钟，假定信号在边沿前后足够稳定。真实芯片还要满足建立时间、保持时间，并留出信号传播时间。',
      ],
    ],
    source: [
      ['Nand2Tetris · 从一位到内存', 'https://www.nand2tetris.org/project03'],
      [
        'AMD · 带使能的 D 触发器',
        'https://docs.amd.com/r/2023.2-English/ug953-vivado-7series-libraries/FDRE',
      ],
    ],
    tasks: [
      {
        title: '把 5 写进寄存器',
        goal: '打开写使能，令 D = 0101。停在一次写入 5 的上升沿。',
        hint: '点亮权重 4 和 1。让时钟由低变高，若已经为高，先走一次下降沿。',
        success: '四位一起采样。输入 0101 代表十进制 5，Q 会一直保留它，直到下一次有效写入。',
        check: ({ reg }) => {
          const r = register(reg)
          if (!r.high) return '当前是低电平，还没有停在上升沿。'
          if (!r.last?.write) return '刚才的上升沿没有允许写入。'
          return r.q === 5 ? '' : '上升沿采到的是 ' + r.q + '。先把 D 调到 5，再走到下一个上升沿。'
        },
      },
      {
        title: '让输入先走一步',
        goal: 'Q 已经是 5。保持允许写入，把 D 改成 1010，走到下降沿，让 Q 仍为 5。',
        hint: '从任务起点翻转四个输入位，点一次「走半拍」。下降沿不会采样。',
        success: 'D 已变成 10，Q 仍是 5。即使允许写入，下降沿也不会更新这个寄存器。',
        start: { reg: { log: [21], data: 5, write: true } },
        check: ({ reg }) => {
          const r = register(reg)
          if (r.high || !r.last) return '需要停在从高到低的下降沿。'
          if (r.last.data !== 10 || !r.last.write) return '到达下降沿之前要把 D 设为 10，并保持允许写入。'
          return r.q === 5 ? '' : '需要先存入 5。可以用「回到任务起点」恢复初始值。'
        },
      },
      {
        title: '拒绝一次写入',
        goal: '让 D = 1010，在上升沿阻止写入，保住 Q 中的 5。',
        hint: '在低电平时先关闭 WE，再走半拍。',
        success: 'WE 把“何时采样”和“是否写入”分开。以后看到 CPU 写回寄存器时，想想它的写使能信号。',
        start: { reg: { data: 10, write: true, log: [21, 26] } },
        check: ({ reg }) => {
          const r = register(reg)
          if (!r.high || !r.last) return '需要一次上升沿来检验写入是否被阻止。'
          if (r.last.write) return '这个上升沿允许了写入。请在下一次上升沿前关掉 WE。'
          return r.last.data === 10 && r.q === 5 ? '' : '采样时需要 D 为 10、原来的 Q 为 5。'
        },
      },
    ],
    quiz: [
      [
        'Q 原为 3，D 变为 7。上升沿到来时 WE 为 0，Q 是多少？',
        ['0', '3', '7'],
        1,
        'WE 为 0 会保留原值 3。它没有清零的作用。',
      ],
      [
        '存储一个 8 位值，不计控制电路，最少需要几个一位触发器？',
        ['8 个', '2 个', '256 个'],
        0,
        '每个触发器保存一位。8 个可以组成一个字节，共表示 256 种取值。',
      ],
    ],
  },
  {
    name: '矩阵与缓存',
    title: '交换两层循环，能少搬多少数据？',
    link: 3,
    intro: '把 1 到 64 全部相加。切换行、列或分块，观察访问顺序、缓存和最终的和。',
    intuition:
      '矩阵按行连续存放。一次未命中会取回相邻的四个整数。下次要的数还在缓存里，就是命中。逐列读时，隔得太远的数据块可能在重用前就被挤走。',
    terms: [
      [
        '行主序与步长 stride',
        '元素 A[i][j] 对应线性位置 8i+j，每一项 4 B。往右一步地址加 4 B，往下一步地址加 32 B。真实数组可能是转置视图或列主序，要先看实际步长。',
      ],
      [
        '全相联缓存与 LRU',
        '本例的 16 B 数据块可放在任意缓存行。用过的块移到最前，放不下时淘汰最久未用的块。这个规则称为 LRU。第 4 章则按块号直接映射。',
      ],
      [
        '分块 blocking',
        '按列遍历一个 4×4 小块，连续四列可以重用这四行数据。若容量小于四行，重用前仍可能被淘汰。这里只计读取流量，忽略预取、写回、多级缓存及循环开销。',
      ],
    ],
    source: [
      ['Cornell · 缓存组织', 'https://www.cs.cornell.edu/courses/cs3410/2026sp/notes/caches.html'],
      [
        'Cornell · 循环与分块',
        'https://www.cs.cornell.edu/courses/cs3410/2025sp/assignments/cacheblock/instructions.html',
      ],
    ],
    tasks: [
      {
        title: '重现一次抖动',
        goal: '用 4 行缓存逐列读完矩阵，找到 64 次未命中。',
        hint: '选择「逐列」和 4 行，点「读完」。看最初 8 步，再找第一次返回第 0 行的位置。',
        success: '每列要触及 8 个不同的块。只有 4 行缓存，第 9 次读取时最早的块已经被淘汰。',
        check: ({ matrix: m }) =>
          m.capacity !== 4 || m.order !== 1
            ? '请先设为 4 行缓存、逐列访问。'
            : m.step !== 64
              ? '还有 ' + (64 - m.step) + ' 个元素没读。'
              : matrix(m).misses === 64
                ? ''
                : '检查访问顺序。',
      },
      {
        title: '只交换两层循环',
        goal: '保持 4 行缓存，改为逐行读完。把读取流量从 1024 B 降到 256 B。',
        hint: '让内层循环的列号 j 连续增加，不要改变容量。',
        success: '首个元素取来整个块，后面三个命中。总和仍为 2080。读取量降到四分之一，执行时间还需要另测。',
        check: ({ matrix: m }) =>
          m.capacity !== 4
            ? '容量必须保持为 4 行。'
            : m.order !== 0
              ? '把访问方式换成逐行。'
              : m.step < 64
                ? '要读完才能比较总量。'
                : matrix(m).bytes === 256
                  ? ''
                  : '还未达到目标。',
      },
      {
        title: '保留列方向',
        goal: '在块内仍按列走。用最少的可选缓存行数，让 4×4 分块遍历有 48 次命中。',
        hint: '依次试 2、4、8 行。一个小块只需要同时保留 4 行。',
        success: '容量从 2 行到 4 行，四个块都留下来了。再加容量仍需首次读入各块，命中数不会更高。',
        start: { matrix: { order: 2, capacity: 2, step: 64 } },
        check: ({ matrix: m }) =>
          m.order !== 2
            ? '需要使用 4×4 分块。'
            : m.step < 64
              ? '请读完整个矩阵。'
              : matrix(m).hits !== 48
                ? '当前只有 ' + matrix(m).hits + ' 次命中，试试增大容量。'
                : m.capacity !== 4
                  ? '命中数对了，还能减少缓存行数。'
                  : '',
      },
    ],
    quiz: [
      [
        '逐列访问 8×8 行主序矩阵，每个整数占 4 B，同一列相邻两项相距多少字节？',
        ['4 B', '8 B', '32 B'],
        2,
        '跨一整行就是 8 × 4 = 32 B。',
      ],
      [
        '模型中的读取量降低 75%，可以直接认定程序快了 4 倍吗？',
        ['一定快 4 倍', '还需测量整个程序', '命中后不再需要计算'],
        1,
        '流量只反映一种成本。执行还可能受计算、缓存层级、预取和其他阶段限制。',
      ],
    ],
  },
  {
    name: '线程竞态',
    title: '两个线程各加 1，结果一定是 2 吗？',
    link: 4,
    intro: '你来当调度器。分别推进 A 和 B，看看一次更新如何在另一条线程写回时消失。',
    intuition:
      '普通加一拆成读、加、写。线程先把共享值读进自己的临时变量，算完再写回。两个线程若读到相同的旧值，后写的一次就可能覆盖前一次的成果。',
    terms: [
      [
        '交错与竞态条件 race condition',
        '这里是顺序一致的教学伪代码，每步不可再分。只改变交错顺序就能改变答案。给定步骤的排列数不代表调度概率。请勿把模型当成未同步 C/C++ 程序的语义。',
      ],
      [
        '互斥锁 mutex',
        '线程从读取前一直持锁到写回后。另一个线程要等锁释放后才能进入这个临界区。只给最后的写入加锁，仍可能用到过期的读数。',
      ],
      [
        '原子加与开销',
        '原子加把一次读改写合为不可分割的操作。真实机器要协调对同一地址的更新。一个热点计数器可能限制吞吐，可以试试局部计数、最后合并。',
      ],
    ],
    source: [
      ['Oracle · 线程交错', 'https://docs.oracle.com/javase/tutorial/essential/concurrency/interfere.html'],
      [
        'Oracle · 原子计数器',
        'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/atomic/AtomicInteger.html',
      ],
    ],
    tasks: [
      {
        title: '亲手丢掉一次更新',
        goal: '普通加一模式，两条线程都完成，但计数器最后只等于 1。',
        hint: '先各读一次。按 A、B、A、B、A、B 顺序走完。',
        success: 'A、B 都在旧值 0 上加了 1。第二条写回仍写入 1，覆盖了前一条更新。',
        check: ({ counter: v }) =>
          v.mode !== 0
            ? '先选「普通加一」。'
            : !counter(v).complete
              ? '两条线程都要走完。'
              : counter(v).shared === 1
                ? ''
                : '这次碰巧算对了。让两次读都发生在第一次写回之前。',
      },
      {
        title: '让临界区互斥',
        goal: '给整段读改写上锁。先由 B 拿锁，完成两次自增。',
        hint: '切换到「互斥锁」，先点 B，观察 A 等待，再完成 B 和 A。',
        success: 'B 释放锁后，A 才能读出 1。锁保护了整个读改写过程。',
        check: ({ counter: v }) =>
          v.mode !== 1
            ? '请选择互斥锁。'
            : !v.order.startsWith('B')
              ? '先由 B 获取锁，必要时点「清空时序」。'
              : counter(v).complete
                ? ''
                : '继续执行持锁线程，直到两次写回都完成。',
      },
      {
        title: '把更新变成一步',
        goal: '不用显式互斥锁，在两个不可分割的步骤内得到 2。',
        hint: '选择「原子加」，A 和 B 各执行一次。',
        success: '两种先后顺序都得到 2。动画里的步数表示逻辑操作数，不等于 CPU 周期数。',
        check: ({ counter: v }) =>
          v.mode !== 2 ? '请用原子操作完成。' : counter(v).complete ? '' : '每个线程都需要执行一次原子加。',
      },
    ],
    quiz: [
      [
        '只保护最后的写回，两个线程能保证都加上 1 吗？',
        ['能，写入已串行', '不能，之前可能读到相同旧值', '只要线程够多就能'],
        1,
        '锁需要覆盖读取、修改和写回的全过程，或用合适的原子读改写。',
      ],
      [
        '有 18 条交错得到 1，共 20 条。真实程序出错概率就等于 90% 吗？',
        ['一定等于', '至少为 90%', '不能据此推断'],
        2,
        '这只说明有多少条可达路径。真实调度未必等概率，还取决于语言、硬件和工作负载。',
      ],
    ],
  },
  {
    name: 'GPU 合并访存',
    title: '32 个线程要搬几段数据？',
    link: 5,
    intro: '选一个线程追踪它的读取地址。改变步长和起点，让更多线程共用一次内存访问。',
    intuition:
      '同一组线程同时发出读取请求。硬件按对齐的段取数。相邻线程读相邻的数，往往能用更少的段覆盖所有请求。点击任一线程，看它和谁共用一段。',
    terms: [
      [
        '线程束 warp 与通道 lane',
        '这个模型参考计算能力 6.0 及以上的 NVIDIA GPU。一个线程束有 32 个通道，展示一次全局内存读指令。亮起的是参与本次读取的线程。',
      ],
      [
        '合并访存 coalescing',
        '起始缓冲区按 32 B 对齐。每个线程读取一个 4 B 的数。字节地址除以 32 向下取整，得到所属段号。不同段号的个数就是本次需要覆盖的段数。',
      ],
      [
        '有效字节占比',
        '每段 32 B。把本组需要的不同字节数除以覆盖的段总字节数，得到此处的利用率。没有计算缓存跨组复用、物理总线流量、其他指令或实际运行时间。',
      ],
    ],
    source: [
      [
        'NVIDIA · 全局内存合并访问',
        'https://docs.nvidia.com/cuda/cuda-c-best-practices-guide/index.html#coalesced-access-to-global-memory',
      ],
    ],
    tasks: [
      {
        title: '让地址散开',
        goal: '32 个线程从第 0 项开始读，让每个线程单独占一段。',
        hint: '每段有 8 个四字节数。把步长设为 8 项。',
        success: '32 个线程只想读 128 B，却覆盖了 32 个段，共 1024 B。每段仅用了八分之一。',
        check: ({ warp: w }) =>
          w.active !== 32 || w.offset
            ? '请用 32 个线程，从偏移 0 开始。'
            : warp(w).sectors.length === 32
              ? ''
              : '目前只用了 ' + warp(w).sectors.length + ' 段。再拉大步长。',
      },
      {
        title: '只错开一个数',
        goal: '让 32 个线程连续读，从第 1 项开始，观察第 7 号线程落在哪一段。',
        hint: '选步长 1、偏移 1，点击标为 07 的线程。',
        success: '第 7 号线程读第 8 项，地址为 32 B，已进入下一个段。整组从 4 段跨到了 5 段。',
        check: ({ warp: w }) =>
          w.active !== 32 || w.stride !== 1 || w.offset !== 1
            ? '需要 32 个线程连续读，偏移 1 项。'
            : w.lane === 7
              ? ''
              : '点一下编号为 07 的线程。',
      },
      {
        title: '装满四个段',
        start: { warp: { stride: 1, offset: 1, active: 32, lane: 7 } },
        goal: '保持 32 个线程，让有效字节占比达到 100%，总共只覆盖 4 段。',
        hint: '步长 1，从第 0 项开始对齐读取。',
        success: '同样读取 128 B，只覆盖四个段。把这种对照方法带到自己的数组布局中，再用计时确认收益。',
        check: ({ warp: w }) =>
          w.active !== 32
            ? '请让全部 32 个线程参与。'
            : warp(w).sectors.length === 4
              ? ''
              : '要让相邻线程读相邻项，还需让首项对齐。',
      },
    ],
    quiz: [
      [
        '从对齐地址连续读 8 个互不相同的 float32，最少需要覆盖几个 32 B 的段？',
        ['1 段', '4 段', '8 段'],
        0,
        '8 × 4 B 刚好是一段，且起点已对齐。',
      ],
      [
        '线程之间交换读取地址，整组读取的地址集合保持不变。这个模型中的段数怎样变？',
        ['一定增加', '不变', '一定减少'],
        1,
        '段数取决于地址落在哪些段，和线程的编号顺序无关。',
      ],
    ],
  },
  {
    name: '大模型显存',
    title: '7B 模型能放进 16 GiB 显卡吗？',
    link: 6,
    intro: '改变权重位宽、上下文和并发数，看看显存留给新 token 的空间还剩多少。',
    intuition:
      '权重装入后常驻显存。生成下一个 token 时，注意力层还要读取前文保存的键和值，也就是 KV 缓存。序列越长、并发越多，这部分空间通常越大。',
    terms: [
      [
        '参数与量化',
        '模型参数量的 B 表示十亿。理论权重字节数等于参数个数乘每个权重的位数再除以 8。这里用 GiB 展示，1 GiB = 2³⁰ 字节。低位宽的量化元数据与对齐开销要另外预留。',
      ],
      [
        '预填充与解码',
        '先处理提示词建立 KV，再逐个生成新 token。这里的上下文长度包含提示词和已生成内容。一个 token 是分词器切出的单位，不固定等于一个汉字。',
      ],
      [
        'KV 缓存与 GQA',
        '普通全长注意力下，每条序列每个 token 的缓存字节数为 2 × 层数 × KV 头数 × 头维度 × 每元素字节数。2 代表 K 和 V。分组查询注意力 GQA 让多个查询头共用 KV 头，计算时要用 KV 头数。',
      ],
      [
        '估算范围',
        '只估算单卡推理，假设各序列等长、独立、全量缓存。额外预留覆盖运行时、激活和临时空间。模型长度限制、分页、滑窗、前缀共享、训练梯度与多卡切分未计入。容量够用也不保证速度。',
      ],
    ],
    source: [
      ['NVIDIA · KV 字节数与 token', 'https://docs.nvidia.com/dynamo/v1.3.0/user-guides/dynosim/mocker'],
      ['Hugging Face · KV 缓存与量化', 'https://huggingface.co/blog/kv-cache-quantization'],
    ],
    tasks: [
      {
        title: '复现长上下文超额',
        goal: '7B 示例保持 16 位权重和 16 位 KV。用 16 GiB 单卡、预留 2 GiB，单条序列增长到 8192 个 token。',
        hint: '从任务起点把上下文切换到 8K。留意 14 GB 权重和 14 GiB 的区别。',
        success:
          '权重约 13.04 GiB，KV 占 1 GiB，再预留 2 GiB 就略超 16 GiB。这里的预留是输入假设，不代表实测。',
        check: ({ budget: v }) =>
          !standard(v) || v.batch !== 1 || v.weightBits !== 16
            ? '请恢复 7B 任务起点，保留默认架构和单条序列。'
            : v.tokens === 8192 && !budget(v).fits
              ? ''
              : '把上下文调到 8192 个 token。',
      },
      {
        title: '只改变权重位宽',
        start: { budget: basic },
        goal: '保持上述单条 8192 token 输入。改用 8 位权重，让显存有结余，并保持 KV 为 1 GiB。',
        hint: '选择权重 8 bit，保持 KV 为 16 bit。',
        success:
          '权重减半，KV 并没有减半。这两个位宽可以分别改变，实际方案还要评估精度、算子支持和额外存储。',
        check: ({ budget: v }) =>
          !standard(v) || v.batch !== 1 || v.tokens !== 8192
            ? '需要单条 8192 token、7B 示例、16 位 KV 与原有预算。'
            : v.weightBits === 8
              ? ''
              : '只把权重切换到 8 位。',
      },
      {
        title: '算出并发边界',
        start: { budget: { ...basic, weightBits: 8 } },
        goal: '维持 8 位权重、16 位 KV 和 8192 token。把并发设为在当前预算内能容纳的最大整数。',
        hint: '显存扣掉权重和预留，剩下的空间每 1 GiB 可以再放一条序列，向下取整。',
        success: '7 条能放入，8 条会超额。实际部署还要为动态开销和输入长度波动留出余地。',
        check: ({ budget: v }) =>
          !standard(v) || v.weightBits !== 8 || v.tokens !== 8192
            ? '请保持 7B 示例、8 位权重、16 位 KV、8192 token 和原有预算。'
            : v.batch === budget(v).maxBatch
              ? ''
              : budget(v).fits
                ? '还没用尽可容纳的整条序列数。'
                : '已经超额，减少并发数。',
      },
    ],
    quiz: [
      [
        '上下文长度和等长并发序列数都翻倍，其他不变，KV 缓存怎么变？',
        ['不变', '约为原来的 2 倍', '约为原来的 4 倍'],
        2,
        '全量 KV 同时与序列数和上下文长度成正比，两个因素各翻倍。',
      ],
      [
        '权重从 16 位降到 4 位，KV 数据类型没改。能推出什么？',
        ['整卡需求必降到四分之一', '理论权重降到四分之一，KV 不变', '生成速度一定提升 4 倍'],
        1,
        '权重和 KV 是不同的内存项。量化元数据、临时空间和实际性能还需独立评估。',
      ],
    ],
  },
]
function standard(v: Experiments['budget']) {
  return (
    v.params === 7 &&
    v.card === 16 &&
    v.reserve === 2 &&
    v.layers === 32 &&
    v.heads === 8 &&
    v.dim === 128 &&
    v.kvBits === 16
  )
}
