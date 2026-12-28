import { toneProgram } from './tone.ts'
import { assess, summarize } from './evidence.ts'

export const sizes = [64, 4096, 65536, 1048576]
export const powers = [0.5, 0.8, 1.6]
export const variants = ['直接计算', '每帧建表', '复用查表']
// All six permutations. Each implementation goes first and last twice.
export const sequences = [
  [0, 1, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
  [1, 0, 2],
  [0, 2, 1],
]
export interface ToneResult {
  n: number
  power: number
  repeats: number
  samples: number[][]
}
// This exact body also runs in a dedicated worker. No main-thread closures.
export function compareFrames(
  factory: typeof toneProgram,
  n: number,
  power: number,
  orders: number[][],
  progress: (step: number) => void,
) {
  const render = factory().makeImage(n, power)
  const ref = render(false).slice()
  function batch(k: number, reps: number) {
    let pixels: Uint8Array | undefined
    const start = performance.now()
    for (let i = 0; i < reps; i++) pixels = render(k !== 0, k === 1)
    const delta = performance.now() - start
    if (!pixels || pixels.length !== ref.length) throw Error('输出长度与基线不一致。')
    for (let i = 0; i < ref.length; i++)
      if (pixels[i] !== ref[i]) throw Error('像素输出与基线不一致，已丢弃测量。')
    return delta
  }
  for (let i = 0; i < 2; i++) for (const k of orders[i]) batch(k, 1)
  // Calibrate on all three implementations. Cap both work and iteration count.
  let repeats = 1
  const limit = Math.min(65536, Math.floor((8 * 1024 * 1024) / (n + 256)) || 1)
  while (repeats < limit) {
    const times = orders[0].map((k) => batch(k, repeats))
    const fastest = Math.min(...times)
    if (fastest >= 3 || Math.max(...times) > 140) break
    const factor = Math.min(16, Math.max(2, Math.ceil(4 / Math.max(0.05, fastest))))
    repeats = Math.min(limit, repeats * factor)
  }
  const samples: number[][] = []
  for (const order of orders) {
    const row: number[] = []
    for (const k of order) row[k] = batch(k, repeats)
    samples.push(row)
    progress(samples.length)
  }
  return { n, power, repeats, samples }
}
export function launchTone(
  n: number,
  power: number,
  signal: AbortSignal,
  on: (step: number) => void,
): Promise<ToneResult> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()
    if (!sizes.includes(n) || !powers.includes(power)) throw Error('图像实验参数无效。')
    // Only these two fixed, self-contained program functions form the worker.
    // Files and form data never enter its source.
    const source =
      'const run = ' +
      compareFrames.toString() +
      '\nconst factory = ' +
      toneProgram.toString() +
      '\nonmessage=({data:d})=>{try {const result=run(factory,d.n,d.power,d.orders,step=>postMessage({step}));postMessage({result})}catch(error){postMessage({error:error.message})}}'
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
    let worker: Worker
    try {
      worker = new Worker(url)
    } finally {
      URL.revokeObjectURL(url)
    }
    const clean = () => {
      worker.terminate()
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
    }
    const cancel = () => {
      clean()
      reject(new DOMException('已取消', 'AbortError'))
    }
    const timer = setTimeout(() => {
      clean()
      reject(Error('实测超时，请减小图像规模再试。'))
    }, 60000)
    signal.addEventListener('abort', cancel, { once: true })
    worker.onmessage = ({ data }) => {
      if (data.step) {
        on(data.step)
        return
      }
      clean()
      if (data.error) reject(Error(data.error))
      else resolve(data.result)
    }
    worker.onerror = (e) => {
      e.preventDefault()
      clean()
      reject(Error('图像实验未能完成，请检查浏览器是否允许 Worker。'))
    }
    worker.postMessage({ n, power, orders: sequences })
  })
}
export function toneStats(r: ToneResult) {
  const rows = variants.map((title, k) =>
    summarize(
      title,
      r.samples.map((row) => row[k] / r.repeats),
    ),
  )
  return { rows, ...assess(rows, r.repeats) }
}
export function toneCSV(r: ToneResult) {
  return [
    '每帧像素数,指数,轮次,运行顺序,每组帧数,直接计算整组 ms,每帧建表整组 ms,复用查表整组 ms,组末输出逐字节校验',
    ...r.samples.map((row, i) =>
      [r.n, r.power, i + 1, sequences[i].map((j) => variants[j]).join(' → '), r.repeats, ...row, '一致'].join(
        ',',
      ),
    ),
  ].join('\r\n')
}
