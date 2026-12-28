export type Sample = { a: number; b: number; resident?: number }
export type RecordSet = {
  mode: number
  workers: number
  n: number
  at: number
  samples: Sample[]
  logical: number
  answer: number
  windowSize?: number
  adapter?: string
}

export const testSizes = [262144, 2097152, 8388608]
export const sizeNames = ['26 万', '210 万', '839 万']
export { median } from './evidence.ts'
export const windows = [3, 15, 63]
export const workersList = [2, 4, 8]
function recordOK(r: RecordSet) {
  const duration = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1e9
  return (
    !!r &&
    [0, 1, 2].includes(r.mode) &&
    testSizes.includes(r.n) &&
    Number.isSafeInteger(r.at) &&
    r.at > 0 &&
    r.at < 8.64e15 &&
    Number.isFinite(r.answer) &&
    Number.isSafeInteger(r.logical) &&
    r.logical >= 0 &&
    (r.mode === 2
      ? r.workers === 1 &&
        windows.includes(r.windowSize!) &&
        typeof r.adapter === 'string' &&
        r.adapter.length <= 256
      : workersList.includes(r.workers)) &&
    Array.isArray(r.samples) &&
    r.samples.length === 5 &&
    r.samples.every((s) => s && duration(s.a) && duration(s.b) && (r.mode !== 2 || duration(s.resident)))
  )
}
export function recentRuns(records: RecordSet[]) {
  return records.filter(recordOK).slice(0, 8)
}
export const runFilename = (r: RecordSet) =>
  'BitLab-' + ['workers', 'memory', 'gpu'][r.mode] + '-' + r.at + '.csv'
export const names = (mode: number, workers: number) =>
  mode === 2
    ? ['CPU 单线程', 'GPU 含往返']
    : mode
      ? ['顺序读取', '跨步读取']
      : ['1 个 Worker', workers + ' 个 Worker']
export const titles = ['多线程', '内存访问', 'CPU / GPU']
export const kernel = `
let data
onmessage = ({data: msg})=>{
 const {kind,start,end,step}=msg
 let answer=0
 if(kind==='init'){
  if(step){
   data=new Uint32Array(end)
   for(let i=0;i<end;i++)data[i]=msg.cycle?i%256:i%97
  }
 }else if(kind==='compute'){
   for(let i=start;i<end;i++)if(Math.sin(i*0.001)*Math.cos(i*0.0007)>0.25)answer++
 }else{
   for(let k=0;k<step;k++)
    for(let i=k;i<end;i+=step)answer+=data[i]
 }
 postMessage(answer)
}
`
type Dispatch = (worker: Worker, msg: object) => Promise<number>
export async function withCpuPool<T>(
  count: number,
  signal: AbortSignal,
  task: (pool: Worker[], message: Dispatch) => Promise<T>,
): Promise<T> {
  signal.throwIfAborted()
  const url = URL.createObjectURL(new Blob([kernel], { type: 'text/javascript' }))
  const pool: Worker[] = []
  const cancel = () => pool.forEach((w) => w.terminate())
  const aborted = () => new DOMException('已取消', 'AbortError')
  function message(w: Worker, msg: object) {
    return new Promise<number>((resolve, reject) => {
      if (signal.aborted) {
        reject(aborted())
        return
      }
      const clean = () => {
        clearTimeout(timer)
        signal.removeEventListener('abort', stop)
        w.onmessage = null
        w.onerror = null
      }
      const stop = () => {
        clean()
        reject(aborted())
      }
      const timer = setTimeout(() => {
        clean()
        reject(Error('测试超时。请关闭占用较高的程序，或选择更小的规模。'))
      }, 30000)
      signal.addEventListener('abort', stop, { once: true })
      w.onmessage = (e) => {
        clean()
        resolve(e.data)
      }
      w.onerror = () => {
        clean()
        reject(Error('当前浏览器无法运行本地工作线程。请使用 Chrome 或 Edge 打开离线文件。'))
      }
      try {
        w.postMessage(msg)
      } catch (e) {
        clean()
        reject(e)
      }
    })
  }
  try {
    for (let i = 0; i < count; i++) pool.push(new Worker(url))
    return await task(pool, message)
  } finally {
    cancel()
    URL.revokeObjectURL(url)
  }
}

export async function measure(
  mode: number,
  n: number,
  workers: number,
  signal: AbortSignal,
  progress: (step: number) => void,
) {
  const logical = navigator.hardwareConcurrency || 0
  return withCpuPool(mode ? 1 : workers, signal, async (pool, message) => {
    await Promise.all(pool.map((w) => message(w, { kind: 'init', step: mode, end: n })))
    const run = async (b: boolean) => {
      const num = !b || mode ? 1 : workers
      const jobs = pool.slice(0, num).map((w, i) => ({
        w,
        msg: {
          kind: mode ? 'read' : 'compute',
          start: (i * n) / num,
          end: ((i + 1) * n) / num,
          step: b ? 256 : 1,
        },
      }))
      const t = performance.now()
      const sums = await Promise.all(jobs.map(({ w, msg }) => message(w, msg)))
      const answer = sums.reduce((a, n) => a + n, 0)
      return { time: performance.now() - t, answer }
    }
    const { answer } = await run(false)
    if ((await run(true)).answer !== answer) throw Error('预热结果不一致，本次测试已中止。')
    progress(0)
    const samples: Sample[] = []
    for (let i = 0; i < 5; i++) {
      const first = await run(!!(i % 2))
      progress(i * 2 + 1)
      const second = await run(!(i % 2))
      if (first.answer !== answer || second.answer !== answer)
        throw Error('两种方法的结果不一致，本次测试无效。')
      samples.push({ a: i % 2 ? second.time : first.time, b: i % 2 ? first.time : second.time })
      progress(i * 2 + 2)
    }
    return { mode, workers, n, at: Date.now(), samples, logical, answer }
  })
}
export function csvLog(r: RecordSet) {
  const [a, b] = names(r.mode, r.workers)
  return [
    '轮次,' +
      a +
      ' (ms),' +
      b +
      ' (ms),元素数,逻辑处理器,校验值,测量完成时间' +
      (r.mode === 2 ? ',GPU 驻留 (ms),窗口宽度,适配器' : ''),
    ...r.samples.map((s, i) =>
      [
        i + 1,
        s.a.toFixed(4),
        s.b.toFixed(4),
        r.n,
        r.logical || '未知',
        r.answer,
        new Date(r.at).toISOString(),
        ...(r.mode === 2 ? [s.resident?.toFixed(4), r.windowSize, r.adapter] : []),
      ].join(','),
    ),
  ].join('\r\n')
}
