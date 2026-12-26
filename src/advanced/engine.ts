/** Small deterministic models. Each rendered state is reproducible from the inputs below. */
export interface RegisterInput {
  data: number
  write: boolean
  log: number[]
}
export interface MatrixInput {
  order: number
  capacity: number
  step: number
}
export interface CounterInput {
  mode: number
  order: string
}
export interface WarpInput {
  stride: number
  offset: number
  active: number
  lane: number
}
export interface BudgetInput {
  params: number
  layers: number
  heads: number
  dim: number
  weightBits: number
  kvBits: number
  batch: number
  tokens: number
  card: number
  reserve: number
}
export interface Experiments {
  reg: RegisterInput
  matrix: MatrixInput
  counter: CounterInput
  warp: WarpInput
  budget: BudgetInput
}
export const blankExperiments = (): Experiments => ({
  reg: { data: 5, write: true, log: [] },
  matrix: { order: 1, capacity: 4, step: 8 },
  counter: { mode: 0, order: '' },
  warp: { stride: 1, offset: 0, active: 32, lane: 0 },
  budget: {
    params: 7,
    layers: 32,
    heads: 8,
    dim: 128,
    weightBits: 16,
    kvBits: 16,
    batch: 1,
    tokens: 4096,
    card: 16,
    reserve: 2,
  },
})
export const modelKeys = Object.keys(blankExperiments()) as (keyof Experiments)[]

// Encode only the pins presented before each half-cycle. Q is always derived, never edited.
export const edgeLimit = 16
export const halfClock = (v: RegisterInput): RegisterInput =>
  v.log.length >= edgeLimit
    ? v
    : {
        ...v,
        log: [...v.log, v.data + (v.write ? 16 : 0)],
      }
export function register(v: RegisterInput) {
  let q = 0
  const samples = v.log.map((word, i) => {
    const high = i % 2 === 0,
      write = word >= 16,
      data = word % 16,
      old = q
    if (high && write) q = data
    return { high, write, data, old, q }
  })
  return { q, high: v.log.length % 2 === 1, samples, last: samples.at(-1) }
}

// 8 × 8 matrix of four-byte integers in row-major storage. One 16 B line contains four ints.
// For the blocked version the inner loop still walks down a column inside each tile.
function visitOrder(order: number) {
  const out: number[] = []
  const side = order === 2 ? 4 : 8
  for (let y = 0; y < 8; y += side)
    for (let x = 0; x < 8; x += side)
      for (let outer = 0; outer < side; outer++)
        for (let inner = 0; inner < side; inner++) {
          const row = y + (order === 0 ? outer : inner),
            col = x + (order === 0 ? inner : outer)
          out.push(8 * row + col)
        }
  return out
}
export const orders = [0, 1, 2].map(visitOrder)
export function matrix({ order, capacity, step }: MatrixInput) {
  const path = orders[order]
  const slots: number[] = []
  let hits = 0,
    sum = 0
  const events = path.slice(0, step).map((index, i) => {
    const line = Math.floor(index / 4),
      at = slots.indexOf(line),
      hit = at >= 0
    if (hit) {
      hits++
      slots.splice(at, 1)
    }
    const evicted = slots.length === capacity ? slots.pop() : undefined
    slots.unshift(line)
    sum += index + 1
    return { index, line, hit, evicted, step: i + 1 }
  })
  const misses = step - hits
  return {
    slots,
    events,
    last: events.at(-1),
    hits,
    misses,
    bytes: 16 * misses,
    sum,
    rate: step ? (100 * hits) / step : 0,
    path,
  }
}

export const workers = ['A', 'B'] as const
export type Thread = (typeof workers)[number]
export const counterSteps = (mode: number) => (mode === 2 ? 2 : 6)
// Abstract sequentially consistent operations, NOT the semantics of a racy C++ program.
// mode 1 locks the entire read/modify/write region. mode 2 models one indivisible fetch-add.
export function counter({ mode, order }: CounterInput) {
  const pc = { A: 0, B: 0 }
  const temp: Record<Thread, number | null> = { A: null, B: null }
  const events: { who: Thread; op: string; value: number; shared: number; lost: boolean }[] = []
  let owner: Thread | null = null,
    shared = 0
  const can = (who: Thread) => pc[who] < (mode === 2 ? 1 : 3) && (!owner || who === owner)
  for (const letter of order) {
    if ((letter !== 'A' && letter !== 'B') || !can(letter)) throw Error('这一步不能执行。')
    const who = letter
    const op = mode === 2 ? '原子加' : ['读', '加', '写'][pc[who]]
    let lost = false
    if (mode === 2) {
      shared++
      temp[who] = shared
    } else if (pc[who] === 0) {
      if (mode === 1) owner = who
      temp[who] = shared
    } else if (pc[who] === 1) temp[who] = temp[who]! + 1
    else {
      lost = temp[who]! <= shared
      shared = temp[who]!
      owner = null
    }
    pc[who]++
    events.push({ who, op, value: temp[who]!, shared, lost })
  }
  const available = workers.filter(can)
  return { shared, owner, pc, temp, available, events, last: events.at(-1), complete: !available.length }
}
export function schedules(mode: number, prefix = ''): { order: string; result: number }[] {
  const t = counter({ mode, order: prefix })
  if (t.complete) return [{ order: prefix, result: t.shared }]
  return t.available.flatMap((k) => schedules(mode, prefix + k))
}
export const paths = [0, 1, 2].map((mode) => schedules(mode))

// One warp, one global load instruction. The base buffer is aligned to a 32-byte sector.
export function warp({ stride, offset, active, lane }: WarpInput) {
  const lanes = Array.from({ length: active }, (_, i) => {
    const word = offset + i * stride
    return { id: i, word, address: 4 * word, sector: Math.floor(word / 8), within: word % 8 }
  })
  const sectors = [...new Set(lanes.map((x) => x.sector))].map((id) => ({
    id,
    lanes: lanes.filter((x) => x.sector === id),
  }))
  const requested = 4 * active,
    fetched = 32 * sectors.length,
    focus = lanes[lane]
  return {
    lanes,
    sectors,
    focus,
    requested,
    fetched,
    efficiency: (100 * requested) / fetched,
    peers: sectors.find((s) => s.id === focus.sector)!.lanes,
  }
}

export const GiB = 2 ** 30
// Full-length dense KV, identical sequence lengths, no offload, prefix sharing or allocator rounding.
// Nominal model parameter count is decimal billions; the card and reserve use binary GiB.
export function budget(v: BudgetInput) {
  const weight = (v.params * 1e9 * v.weightBits) / 8
  const perToken = 2 * v.layers * v.heads * v.dim * (v.kvBits / 8)
  const kv = perToken * v.tokens * v.batch,
    reserve = v.reserve * GiB,
    capacity = v.card * GiB
  const used = weight + kv + reserve,
    remaining = capacity - used
  const kvRoom = Math.max(0, capacity - weight - reserve)
  return {
    weight,
    perToken,
    kv,
    reserve,
    capacity,
    used,
    remaining,
    fits: remaining >= 0,
    maxTokens: Math.floor(kvRoom / (v.batch * perToken)),
    maxBatch: Math.floor(kvRoom / (v.tokens * perToken)),
  }
}
export const bounds = {
  params: [0.1, 1000],
  layers: [1, 256],
  heads: [1, 256],
  dim: [1, 512],
  card: [1, 512],
  tokens: [1, 1048576],
  batch: [1, 256],
  reserve: [0, 512],
} as const

export const intIn = (n: unknown, lo: number, hi: number): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= lo && n <= hi
export const objectLike = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === 'object' && !Array.isArray(x)
export function budgetOK(b: BudgetInput) {
  return (
    Object.entries(bounds).every(([field, [lo, hi]]) => {
      const n = b[field as keyof BudgetInput]
      return field === 'params' || field === 'reserve' || field === 'card'
        ? Number.isFinite(n) && n >= lo && n <= hi && Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-7
        : intIn(n, lo, hi)
    }) &&
    [4, 8, 16, 32].includes(b.weightBits) &&
    [8, 16, 32].includes(b.kvBits)
  )
}
export function experimentsOK(x: Experiments) {
  if (!objectLike(x)) return false
  const blank = blankExperiments()
  if (!modelKeys.every((k) => objectLike(x[k]) && Object.keys(x[k]).length === Object.keys(blank[k]).length))
    return false
  const { reg: r, matrix: m, counter: c, warp: w, budget: b } = x
  if (!(
    intIn(r.data, 0, 15) &&
    typeof r.write === 'boolean' &&
    Array.isArray(r.log) &&
    r.log.length <= edgeLimit &&
    r.log.every((n) => intIn(n, 0, 31))
  ))
    return false
  if (!intIn(m.order, 0, 2) || ![2, 4, 8].includes(m.capacity) || !intIn(m.step, 0, 64)) return false
  if (
    !intIn(c.mode, 0, 2) ||
    typeof c.order !== 'string' ||
    c.order.length > counterSteps(c.mode) ||
    !paths[c.mode].some((p) => p.order.startsWith(c.order))
  )
    return false
  if (
    ![1, 2, 4, 8].includes(w.stride) ||
    ![8, 16, 32].includes(w.active) ||
    !intIn(w.offset, 0, 7) ||
    !intIn(w.lane, 0, w.active - 1)
  )
    return false
  return budgetOK(b)
}
