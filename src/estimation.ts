export const cases = [
  {
    name: '批量图像处理',
    total: 100,
    hot: 80,
    p: 90,
    cores: 4,
    cost: 2,
    kernel: 10,
    traffic: 160,
    bw: 16,
    launch: 1,
  },
  {
    name: '小数组操作',
    total: 5,
    hot: 1,
    p: 98,
    cores: 4,
    cost: 0.8,
    kernel: 0.2,
    traffic: 6,
    bw: 10,
    launch: 0.4,
  },
  {
    name: '大量数据往返',
    total: 200,
    hot: 160,
    p: 85,
    cores: 8,
    cost: 7,
    kernel: 18,
    traffic: 2048,
    bw: 12,
    launch: 1,
  },
]
export type Plan = (typeof cases)[number]
export const engines = ['CPU 单线程', 'CPU 多线程', 'GPU 含往返']
// Cover floating-point arithmetic noise, without turning a real performance gap into a tie.
export const sameTime = (a: number, b: number) =>
  a === b || Math.abs(a - b) <= 16 * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b))
export function evaluatePlan(plan: Plan) {
  const { total, hot, p, cores, cost, kernel, traffic, bw, launch } = plan
  const values = [total, hot, p, cores, cost, kernel, traffic, bw, launch]
  if (values.some((x) => !Number.isFinite(x) || x < 0 || x > 1e9))
    throw Error('每一项都需要填写 0 到 10 亿之间的数值。')
  if (values.some((x) => x > 0 && x < 1e-6))
    throw Error('非零参数至少为 0.000001。耗时过短时，可以放大工作量后再测。')
  if (total <= 0 || hot <= 0 || hot > total) throw Error('总耗时和热点耗时都要大于 0，且热点不能长于全程。')
  if (p > 100) throw Error('热点内可并行比例不能大于 100%。')
  if (!Number.isInteger(cores) || cores < 1) throw Error('可用核心数需要是正整数。')
  if (bw <= 0 || kernel <= 0) throw Error('有效带宽和 GPU 计算耗时要大于 0。')
  const rest = total - hot
  const hotMulti = hot * ((100 - p) / 100 + p / 100 / cores)
  const multi = rest + hotMulti + cost
  const transfer = traffic / bw,
    graphics = rest + kernel + launch + transfer
  const times = [total, multi, graphics]
  const fastest = Math.min(...times),
    winner = times.indexOf(fastest)
  const winners = times.map((_, i) => i).filter((i) => sameTime(times[i], fastest))
  const cpu = Math.min(total, multi)
  const fixedGPU = rest + kernel + launch
  const limit = sameTime(cpu, fixedGPU) ? 0 : (cpu - fixedGPU) * bw
  return {
    rest,
    multi,
    hotMulti,
    transfer,
    graphics,
    times,
    fastest,
    winner,
    winners,
    limit,
    speed: total / fastest,
  }
}
export function planOK(value: Plan) {
  if (!value || typeof value !== 'object' || typeof value.name !== 'string') return false
  try {
    evaluatePlan(value)
    return true
  } catch {
    return false
  }
}
