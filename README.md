<h1 align="center">
  <img src="./docs/images/bitlab.svg" width="100%" alt="BitLab 硬件实验室 · 从逻辑门到 GPU，动手看懂计算机">
</h1>

<p align="center">
  <strong>8 章主线</strong> · <strong>5 站进阶</strong> · <strong>39 项动手任务</strong> · <strong>34 道题</strong> · <strong>3 组实测</strong>
</p>
<p align="center">
  <a href="https://github.com/Darboux3/BitLab-Hardware-Learning-System/archive/refs/heads/main.zip"><strong>下载 ZIP</strong></a>　·　<a href="#课程地图">课程</a>　·　<a href="#进阶实验">进阶</a>　·　<a href="#本机实测">实测</a>　·　<a href="#开发指南">开发</a>
</p>

**程序跑得慢，该加线程、换 GPU，还是先改数据访问顺序？**

BitLab 带你从点亮一盏灯开始，逐拍跟踪一行代码，再用自己的电脑验证猜想。无需电路基础。已经会写程序的话，可以直接试试**矩阵与缓存**，或者把自己的计时表带进**复核程序计时**。

> **离线学习**　下载并解压 [项目 ZIP](https://github.com/Darboux3/BitLab-Hardware-Learning-System/archive/refs/heads/main.zip)，用 Chrome 或 Edge 打开 **硬件实验室.html**，本地免安装、免登录。<br>
> **单文件版**　也可以打开 [硬件实验室.html](./硬件实验室.html) 文件页，点击 **Download raw file**。一个文件包含完整课堂、实验台和计时工具。

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="./课堂预览.png">
    <img src="./docs/images/classroom.gif" width="100%" alt="实机操作演示。关闭开关 B，与门的灯熄灭，改成或门后灯重新亮起。随后逐拍执行 CPU 指令，调整线程数和 GPU 批量，在电路工坊验证半加器。">
  </picture>
  <br>
  <sub>32 秒课堂与工坊演示　·　<a href="./课堂预览.png">查看高清静态图</a></sub>
</p>

## 滤镜加速 9 倍，全程呢？

第一次打开，点「章节路线」旁的 **整机导览**。在这个教学模拟中，同一张照片从 SSD 读入内存，分别交给 CPU 和独立 GPU 做模糊处理。

<picture>
  <source media="(max-width: 640px)" srcset="./docs/images/timing-mobile.svg">
  <img src="./docs/images/timing.svg" width="100%" alt="读取、解码、编码和保存共用 22 ms。CPU 再花 18 ms 做滤镜，全程 40 ms。GPU 另花 8 ms 传输、0.6 ms 启动和 2 ms 计算，全程 32.6 ms。">
</picture>

**全程只加速了约 1.23 倍**（40 ÷ 32.6）。滤镜计算省了 16 ms，但数据往返和启动又花了 8.6 ms。算上读写、解码和编码，用户实际少等了 **7.4 ms**。

<details>
<summary><strong>再试一题</strong>　连续做两次滤镜，中间结果留在显存，能省多少时间？</summary>

假设只读一次、保存一次，每次滤镜都要单独启动，且各阶段依次执行。

- 两次滤镜之间传回内存再上传，耗时为 `22 + 2 × (4 + 0.6 + 2 + 4) = 43.2 ms`。
- 让第二次滤镜直接读取显存里的结果，耗时为 `22 + 4 + 2 × (0.6 + 2) + 4 = 35.2 ms`。

**省下 8 ms**，刚好少了一次传回和一次上传。去第 6 章切换「往返」和「驻留」，看看传输时间如何变化。

</details>

## 课程地图

每章先看概念和动画，再动手改参数。完成 **3 项实验 + 3 道测验** 即可通关。答错会给出解释，可以重试，也可以随时跳章。

| 图 | 章节与实验 |
| :---: | :--- |
| <img src="./docs/images/chapters/01.svg" width="40" alt="开关与指示灯"> | **01 · 逻辑门**　打开 A、关闭 B。把与门换成或门，灯会亮吗？ |
| <img src="./docs/images/chapters/02.svg" width="40" alt="二进制积木"> | **02 · 二进制加法**　算一遍 `1111 + 0001`。只保留低四位时，为什么结果变成了零？ |
| <img src="./docs/images/chapters/03.svg" width="40" alt="处理器"> | **03 · CPU 指令**　逐拍执行 `x += 3`。第 6 拍寄存器变了，内存为何没变？ |
| <img src="./docs/images/chapters/04.svg" width="40" alt="内存条"> | **04 · 内存与缓存**　读同样的 16 个元素。跨步读和同槽读都可能零命中，原因一样吗？ |
| <img src="./docs/images/chapters/05.svg" width="40" alt="多核芯片"> | **05 · 多核与线程**　让 80% 的工作可以并行。开 4 个线程，能把 100 ms 压到 25 ms 吗？ |
| <img src="./docs/images/chapters/06.svg" width="40" alt="显卡"> | **06 · GPU 并行**　切换「往返」和「驻留」，比较 1 个与 128 个任务。何时传输比计算更慢？ |
| <img src="./docs/images/chapters/07.svg" width="40" alt="性能图"> | **07 · 性能瓶颈**　调整每字节的浮点运算次数。何时从带宽受限变成算力受限？ |
| <img src="./docs/images/chapters/08.svg" width="40" alt="分析工具"> | **08 · 性能实战**　为数组相加、批量卷积和递推计算选方案。为什么最优方案会变？ |

<details>
<summary><strong>电路工坊</strong>　用两个开关、两个逻辑门和两盏灯搭出半加器</summary>

1. 先打开「电路工坊 → 半加器」，点击真值表最后一行。两个输入都是 1 时，和位 S 熄灭，进位 C 亮起，刚好是二进制的 `10`。
2. 清空画板，添加两个开关、一个 XOR、一个 AND 和两盏灯。将 A、B 各自接到两个门，让每个门都收到 A 和 B。
3. XOR 输出接和位灯，AND 输出接进位灯。工坊会自动检查全部四组输入。

![工坊里的半加器。两个开关同时接到 XOR 和 AND，两个输入均为 1 时，和位 S 为 0，进位 C 为 1。](./docs/images/half-adder.png)

从右侧输出端接到左侧输入端，依次点击或直接拖线都可以。点击导线拆线，黄色端口表示信号未确定。选中元件后按 <kbd>Delete</kbd> 删除。<kbd>Ctrl</kbd> + <kbd>Z</kbd> 撤销，<kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd> 重做，切换示例和清空也可撤销。

工坊支持无反馈环的组合逻辑，最多 4 个开关和 4 盏灯。图中省略供电、接地和偏置等细节。

</details>

<details>
<summary><strong>单核也能重叠工作</strong>　把四条指令从 12 拍缩短到 8 拍</summary>

从第 3 章点「探索 CPU 流水线」，也可以在「知识手册」进入。先用原顺序运行到底，再打开结果转发，把独立的 C 上移到 A 与 B 之间。检查三次运行结束时 R4 是否都为 16。

![流水线运行到第 4 拍。B 正在等 A 的寄存器，C 留在取指阶段，执行位出现空泡。](./docs/images/pipeline.png)

这里使用按序、单发射、访存一拍的五级模型。三个拓展目标单独记录。试着把 B 放到 A 前面，看看系统为什么拒绝这种改动。

</details>

## 进阶实验

**先猜结果，固定一组输入，只改一个条件。** 每站有分步演示、3 项挑战和 2 道小测。点击「固定对照」后可以交换两组设置，或导出附带实验条件、计算结果和适用范围的 Markdown 笔记。

| 入口 | 动手做一次 | 能带回代码的问题 |
| --- | --- | --- |
| 01 · 时钟与寄存器 | 设置四位输入，走半拍，关闭写使能 | 数据线变了，保存的值什么时候才变？ |
| 02 · 矩阵与缓存 | 从逐列切换到逐行或 4 × 4 分块 | 两层循环交换顺序，为什么可能少搬数据？ |
| 03 · 线程竞态 | 让两个线程先读后写，再试锁和原子加 | 结果偶尔正确，能证明所有交错都正确吗？ |
| 04 · GPU 合并访存 | 改变步长和偏移，从线程追到内存段 | 同样请求 128 B，为什么覆盖的段数不同？ |
| 05 · 大模型显存 | 分开调权重和 KV 位宽，再放大上下文和并发 | 权重能放下，还能多服务几条序列？ |

![同一份矩阵逐列读和逐行读的对照。求和都是 2080，四行缓存下分别读取 1024 B 和 256 B。](./docs/images/matrix.png)

在这台 **4 行、每行 16 B** 的教学缓存上，逐列读完后固定对照，换成逐行再读完。读取量减少 **75%**，两次求和都为 2080。实际运行是否能快四倍，还要看其他计算、预取与缓存层级。接下来可以在「本机实测 → 内存访问」验证访问顺序在自己设备上的影响。

> **复习站**　点击右上角的进度环，进入「复习站」。先独立回答，再看解析。错题会按待练状态与失误次数排序。没有错题也能抽取 3 道主线题与 2 道进阶题做混合自测。

## 本机实测

打开 **本机实测**，先猜哪种实现会更快，再换一个数据规模试试。浏览器会运行内置样例，预热后交替测量 **5 轮**，校验结果并比较中位数。每轮数据都能导出为 CSV。

- **多线程**　对比 1 个 Web Worker 和 2、4 或 8 个 Worker 完成同一任务的耗时。计时包含任务派发和结果回传，排除线程创建时间。浏览器报告的逻辑处理器数量可能受到限制。
- **内存访问**　顺序读取整个数组，再以 256 项为步长读完同一批元素。缓存、预取和运行时优化都会影响结果。
- **CPU / GPU**　用单线程 JavaScript 和 WebGPU 做环形滑动平均。分别看含往返和数据已驻留的耗时，后者仍计入命令提交与同步。

测量时让页面保持在前台，尽量减少其他负载。GPU 实测需要浏览器能访问 WebGPU 硬件适配器。设备暂不支持时，仍可完成所有课程、CPU 和内存实测。

### 怎么评估自己的程序？

从第 8 章或「本机实测」进入 **评估我的程序**。工具根据你填写的数据估算用时，原程序需要在自己的运行环境里复测。

1. **建立基线。** 固定输入并校验输出，记录单线程全程耗时和最耗时那段代码的用时。
2. **比较方案。** 填入可并行比例、有效核数和调度开销，再填 GPU 计算、启动、传输量和带宽。对比三种方案的全程时间，查看 GPU 占优的传输量上限。
3. **带回项目。** 导出评估与验证清单，交给编程助手，在原有环境里运行。GPU 要等待完成，记录含传输的端到端时间。
4. **复核计时。** 在「本机实测 → 复核程序计时」粘贴或导入 CSV，先确认输入和输出，再比较中位数、波动与加速比。选择「同时对照估算」即可检查偏差并导出报告。
5. **拆解耗时。** 在时间线里检查一轮运行。选中等待区间，查看这段时间还有哪些线程或设备在工作。

<details>
<summary><strong>看一个估算示例</strong>　多传多少数据，GPU 就会失去优势？</summary>

载入「批量图像处理」。示例中，单线程耗时 100 ms，多线程 48 ms，GPU 含往返 41 ms。GPU 领先 7 ms。

![评估我的程序界面，展示批量图像处理的输入参数、端到端耗时与传输量临界值。](./docs/images/planner.png)

保持其他参数不变，在 16 GB/s 的有效带宽下，多传 112 MB 就会耗尽这 7 ms。把总传输量从 160 MB 调到 **272 MB**，看看两个方案是否打平。

</details>

<details>
<summary><strong>预计 GPU 最快，计时却是多线程领先</strong>　复算偏差，再设计下一次测量</summary>

点击「复核程序计时 → 载入教学计时」。合成示例中，GPU 含往返的五轮中位数为 72 ms，比预计的 41 ms 多了 31 ms。下一步分别测上传、执行、同步等待和读回，才能判断多出来的时间花在哪里。

![教学计时复核页面。三组预计时间和计时中位数并排显示，每组标出范围、误差和相对加速比。](./docs/images/verification.png)

也可以用 [Node.js 示例](./examples/measure-program.mjs) 在自己的电脑上执行 `node examples/measure-program.mjs run-01.csv`，得到逐字节校验过的单线程与多线程数据。详见 [程序计时实验指南](./docs/measurement.md)。

</details>

<details>
<summary><strong>读一次时间线</strong>　CPU 等了 51 ms，为什么全程不用再加 51 ms？</summary>

从教学计时点「拆解多出的 31 ms」，看看一种与第 3 轮数据相符的情形。CPU 等待时，GPU 方案正在上传、计算和读回。这些时间已经落在同一段里。点击「计算用时减半」，再试「恢复预计传输」，看看哪个变化对全程影响更大。

![GPU 的一次教学运行。等待设备的 51 ms 与 18 ms 上传、10 ms 计算和 23 ms 读回重叠，全程为 72 ms。](./docs/images/trace.png)

换到「CPU 分工」，单独缩短不同线程的任务，观察最晚完成的分块。也可以运行 `node examples/measure-program.mjs --trace trace.csv`，到「拆解耗时 → 我的时间线」导入本机四个线程的处理记录。详见[采样与读图练习](./docs/measurement.md)。

</details>

多轮计时表的表头为 `single_ms,multi_ms,gpu_ms`。至少 3 轮，建议 5 轮以上，未测的对照方案可整列留空。导入内容仅在评估页内存里处理。内置实测的 CSV 描述各自的任务，不能与另一段程序的时间混用。

## 使用与备份

<details>
<summary><strong>课堂操作</strong>　回放动画、查术语、继续学习</summary>

- 主线实验台下方可以暂停、前进、后退、选步和调速。演示期间点对号采用这一步，点叉号恢复原设置。手动操作会从当前画面接管。
- 点击概念面板的信息图标，或在「知识手册」搜索术语。各章附有参考资料，打开外部原文需要联网。
- 点击顶部进度环打开「学习记录」，继续未完成的章节。设置中可以开启操作音效或减少动态效果。
- 小屏可以通过进阶快捷栏在操作台与挑战间跳转。用键盘时，可按 <kbd>Tab</kbd> 进入矩阵或线程组，用方向键移动，再按 <kbd>Enter</kbd> 选择。

</details>

<details>
<summary><strong>进度迁移</strong>　移动 HTML 文件或更换浏览器前，先导出备份</summary>

进度、实验状态、电路和最近 8 份实测记录保存在当前浏览器本地，没有云同步。移动文件、更换浏览器、使用隐私窗口或清除浏览数据后，可能看不到原记录。禁用本地存储时仍可在当前会话学习。

在原位置打开「设置 → 导出备份」，在新位置点击「恢复备份」，选择 JSON 文件并确认。备份包含八章主线、五站进阶、固定的对照、流水线拓展、复习记录和当前电路。恢复第一版备份会保留新版进阶记录。内置实测请单独导出 CSV，程序估算和复核报告也请另行保存。

</details>

## 开发指南

[课程设计与下一阶段计划](./docs/roadmap.md) · [五轮核验与改进记录](./docs/iterations.md) · [程序计时指南](./docs/measurement.md)

<details>
<summary><strong>从源码运行与验证</strong>　Node.js 24 · npm · React · TypeScript</summary>

在项目根目录打开 PowerShell，运行以下命令。直接使用离线版可跳过本节。

```powershell
npm.cmd ci
npm.cmd run dev
```

| 命令 | 用途 |
| :--- | :--- |
| `npm.cmd run build` | 检查 TypeScript 类型，用 esbuild 打包完整的离线 HTML |
| `npm.cmd test` | 检查计算模型、真值表、电路求值和备份校验 |
| `npm.cmd run test:ui` | 用已安装的 Chrome 验证学习流程、工坊、实测、导出、触控和动画 |
| `npm.cmd run verify` | 依次执行构建、单元测试和界面测试 |
| `node tests/portable.mjs` | 用 Edge 在断网环境验证独立副本，生成课堂预览图 |
| `npm.cmd run screenshots` | 使用构建出的离线版更新 README 内的六张功能截图 |

可用 `$env:BROWSER='msedge'` 或 `$env:BROWSER='chrome'` 切换测试浏览器。测试使用独立的浏览器上下文。

</details>

<details>
<summary><strong>源码导航</strong>　课程、图形、计算模型与实测实现</summary>

- [课程与题目](./src/course.ts) · [计算模型与分步演示](./src/model.ts) · [整机导览](./src/Tour.tsx)
- [五站进阶实验](./src/advanced/) · [流水线调度](./src/pipeline.ts) · [复习站](./src/Review.tsx)
- [实验场景与 SVG 元件](./src/scenes/) · [组合电路求值](./src/circuit.ts)
- [CPU 和内存实测](./src/measure.ts) · [WebGPU 实测](./src/gpuTrial.ts) · [程序评估模型](./src/estimation.ts) · [计时复核](./src/timings.ts) · [时间线统计](./src/trace.ts)

离线文件内含 React、React DOM、Scheduler 和 Lucide React 的许可声明。

</details>
