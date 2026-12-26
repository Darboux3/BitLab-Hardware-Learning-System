/**
 * 在项目根目录运行 node examples/measure-program.mjs [计时.csv]
 * 若要查看一次运行的分段时间，使用 node examples/measure-program.mjs --trace [轨迹.csv]
 * 只依赖 Node.js 内置模块。可选文件名必须是新文件，否则拒绝写入。
 *
 * 任务：对固定灰度图做相同的亮度变换。串行遍历与四段并行遍历使用完全相同的算法。
 * 输入是只读的共享数组，四个工作线程写入不相交的输出区间。
 * 已分配内存和线程池可复用。计入消息派发、执行和所有工作线程返回所用的墙钟时间。
 * 首次创建线程、预热和每轮的逐字节正确性检查在计时之外。
 */
import { once } from 'node:events'
import { writeFile } from 'node:fs/promises'
import { isMainThread, Worker, parentPort, workerData } from 'node:worker_threads'
import { performance } from 'node:perf_hooks'
import { pathToFileURL } from 'node:url'

// 可替换为自己的实现。输出须在 Promise 完成时可用，GPU 路径请包含同步与读回。
// agree 在每次计时结束后执行，必须独立核验输出。不得把上一次的可变缓冲区当作参考值。
export async function measureProgram({ single, multi, gpu }, agree, rounds = 7) {
  if (!Number.isInteger(rounds) || rounds < 3 || rounds > 1000) throw Error('请使用 3–1000 轮。')
  if (!single || !(multi || gpu) || !agree) throw Error('需要基准、对照实现和结果校验。')
  const variants = Object.entries({ single, multi, gpu }).filter(([, run]) => run)
  const lines = [variants.map(([key]) => key + '_ms').join(',')]
  for (let i = -2; i < rounds; i++) {
    const measurements = new Map()
    const order = i % 2 ? [...variants].reverse() : variants
    for (const [label, run] of order) {
      const before = performance.now()
      const output = await run()
      const elapsed = performance.now() - before
      if (!(await agree(output))) throw Error(label + ' 的结果未通过校验，停止计时。')
      if (elapsed < 0.000001) throw Error('单轮过短，请扩大任务后重测。')
      measurements.set(label, elapsed.toFixed(6))
    }
    if (i >= 0) lines.push(variants.map(([key]) => measurements.get(key)).join(','))
  }
  return lines.join('\n') + '\n'
}

function transform(input, output, from, to) {
  for (let i = from; i < to; i++) {
    output[i] = Math.round(255 * (input[i] / 255) ** 0.8)
  }
  return output
}

export async function pictureExample(trace = false) {
  const n = 1280 * 1024
  const input = new Uint8Array(new SharedArrayBuffer(n))
  const serial = new Uint8Array(n)
  const parallel = new Uint8Array(new SharedArrayBuffer(n))
  for (let i = 0; i < n; i++) input[i] = (31 * i + (i >> 7)) % 256
  const reference = Buffer.from(transform(input, serial, 0, n))
  const count = 4
  const pool = []
  try {
    for (let k = 0; k < count; k++) {
      pool.push(
        new Worker(new URL(import.meta.url), {
          workerData: { input, output: parallel, from: (k * n) / count, to: ((k + 1) * n) / count },
        }),
      )
    }
    const runMulti = async () => {
      await Promise.all(
        pool.map(async (worker) => {
          const done = once(worker, 'message')
          worker.postMessage('start')
          await done
        }),
      )
      return parallel
    }
    if (trace) {
      for (let i = 0; i < 2; i++) {
        if (!reference.equals(await runMulti())) throw Error('预热校验失败。')
      }
      // performance.now() shares the process origin in Node. Check it on each worker.
      const begin = performance.now()
      const pending = pool.map((worker) => {
        const result = once(worker, 'message')
        worker.postMessage('trace')
        return result
      })
      const sent = performance.now()
      const intervals = await Promise.all(pending)
      const end = performance.now()
      if (!reference.equals(parallel)) throw Error('追踪时结果不一致。')
      const ms = (n) => (n - begin).toFixed(6)
      const records = intervals.map(([part], i) => {
        if (
          part.origin !== performance.timeOrigin ||
          part.start < begin ||
          part.stop > end ||
          part.stop <= part.start
        )
          throw Error('线程时间戳不在本轮范围内。')
        return ['线程 ' + (i + 1), '图像分块 ' + (i + 1), ms(part.start), ms(part.stop), 'work'].join(',')
      })
      return [
        'lane,stage,start_ms,end_ms,kind',
        ['主线程', '派发', '0', ms(sent), 'work'].join(','),
        ['主线程', '等待汇合', ms(sent), ms(end), 'wait'].join(','),
        ...records,
        '',
      ].join('\n')
    }
    return await measureProgram({ single: () => transform(input, serial, 0, n), multi: runMulti }, (output) =>
      reference.equals(output),
    )
  } finally {
    await Promise.all(pool.map((worker) => worker.terminate()))
  }
}

if (!isMainThread && workerData?.input && workerData?.output) {
  const { input, output, from, to } = workerData
  parentPort.on('message', (mode) => {
    const trace = mode === 'trace'
    const start = trace ? performance.now() : 0
    transform(input, output, from, to)
    parentPort.postMessage(
      trace ? { start, stop: performance.now(), origin: performance.timeOrigin } : 'done',
    )
  })
} else if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const trace = process.argv[2] === '--trace'
  const file = process.argv[trace ? 3 : 2]
  const csv = await pictureExample(trace)
  if (file) {
    await writeFile(file, csv, { flag: 'wx' })
    console.error(
      '已写入 ' +
        file +
        '。请到「本机实测 → 复核程序计时' +
        (trace ? ' → 拆解耗时 → 我的时间线' : '') +
        '」导入。',
    )
  } else process.stdout.write(csv)
}
