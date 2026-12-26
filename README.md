<h1 align="center">
  <img src="./docs/images/bitlab.svg" width="100%" alt="BitLab 硬件实验室 · 从逻辑门到 GPU，动手看懂计算机">
</h1>

<p align="center">
  <strong>8 章课程</strong> · <strong>24 项实验</strong> · <strong>24 道题</strong> · <strong>3 组实测</strong>
</p>
<p align="center">
  <a href="https://github.com/Darboux3/BitLab-Hardware-Learning-System/archive/refs/heads/main.zip"><strong>下载 ZIP</strong></a>　·　<a href="#课程地图">课程</a>　·　<a href="#本机实测">实测</a>　·　<a href="#开发指南">开发</a>
</p>

**程序跑得慢，该加线程、换 GPU，还是先改数据访问顺序？**

BitLab 带你从点亮一盏灯开始，逐拍跟踪一行代码，再用自己的电脑验证猜想。无需电路基础。

> **离线学习**　下载并解压 [项目 ZIP](https://github.com/Darboux3/BitLab-Hardware-Learning-System/archive/refs/heads/main.zip)，用 Chrome 或 Edge 打开 **硬件实验室.html**，本地免安装、免登录。<br>
> **单文件版**　也可以打开 [硬件实验室.html](./硬件实验室.html) 文件页，点击 **Download raw file**。一个文件就能用全部功能。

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
| <img src="./docs/images/chapters/04.svg" width="40" alt="内存条"> | **04 · 内存与缓存**　读同样的 16 个元素。换成跨步读，为什么缓存命中率会掉到零？ |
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
3. **带回项目。** 导出 Markdown 报告，把附带的复测清单交给编程助手，用同一份输入验证估算。

<details>
<summary><strong>看一个估算示例</strong>　多传多少数据，GPU 就会失去优势？</summary>

载入「批量图像处理」。示例中，单线程耗时 100 ms，多线程 48 ms，GPU 含往返 41 ms。GPU 领先 7 ms。

![评估我的程序界面，展示批量图像处理的输入参数、端到端耗时与传输量临界值。](./docs/images/planner.png)

保持其他参数不变，在 16 GB/s 的有效带宽下，多传 112 MB 就会耗尽这 7 ms。把总传输量从 160 MB 调到 **272 MB**，看看两个方案是否打平。

</details>

## 使用与备份

<details>
<summary><strong>课堂操作</strong>　回放动画、查术语、继续学习</summary>

- 实验台下方可以暂停、逐步前进或后退、选步和调速。右上角可以重置实验或进入专注模式。
- 点击概念面板的信息图标，或在「知识手册」搜索术语。各章附有参考资料，打开外部原文需要联网。
- 点击顶部「学习进度」，查看记录并选择未完成的章节。小屏可点当前章号切换课程。设置中可以开启按键音效或减少动态效果。

</details>

<details>
<summary><strong>进度迁移</strong>　移动 HTML 文件或更换浏览器前，先导出备份</summary>

进度、实验状态、电路和最近 8 份实测记录保存在当前浏览器本地，没有云同步。移动文件、更换浏览器、使用隐私窗口或清除浏览数据后，可能看不到原记录。禁用本地存储时仍可在当前会话学习。

在原位置打开「设置 → 导出备份」，在新位置点击「恢复备份」，选择 JSON 文件并确认。备份只含课程与当前电路，实测记录请单独导出 CSV。

</details>

## 开发指南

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

可用 `$env:BROWSER='msedge'` 或 `$env:BROWSER='chrome'` 切换测试浏览器。测试使用独立的浏览器上下文。

</details>

<details>
<summary><strong>源码导航</strong>　课程、图形、计算模型与实测实现</summary>

- [课程与题目](./src/course.ts) · [计算模型与分步演示](./src/model.ts) · [整机导览](./src/Tour.tsx)
- [实验场景与 SVG 元件](./src/scenes/) · [组合电路求值](./src/circuit.ts)
- [CPU 和内存实测](./src/measure.ts) · [WebGPU 实测](./src/gpuTrial.ts) · [程序评估模型](./src/estimation.ts)

离线文件内含 React、React DOM、Scheduler 和 Lucide React 的许可声明。

</details>
