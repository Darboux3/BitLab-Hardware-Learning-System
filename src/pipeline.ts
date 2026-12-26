// Single-issue, in order. No branches, separate instruction and data memories,
// one-cycle data memory, stores and multi-cycle functional units are out of scope.
export type PipeState = { order: string; forward: boolean; cycle: number; seen: number }
export const initialPipe: PipeState = { order: 'ABCD', forward: false, cycle: 1, seen: 0 }
export const stages = ['取指', '译码', '执行', '访存', '写回']
export const stageNames = ['IF', 'ID', 'EX', 'MEM', 'WB']

export const commands = [
  { id: 'A', dst: 1, src: [], add: 7, code: 'R1 ← M[x]', label: '读内存 7' },
  { id: 'B', dst: 2, src: [1], add: 3, code: 'R2 ← R1 + 3', label: '需要 A' },
  { id: 'C', dst: 3, src: [5], add: 2, code: 'R3 ← R5 + 2', label: '独立计算' },
  { id: 'D', dst: 4, src: [2, 3], add: 0, code: 'R4 ← R2 + R3', label: '需要 B、C' },
]
type Command = (typeof commands)[number]
export interface Schedule extends Command {
  fetch: number
  decode: number
  execute: number
  memory: number
  write: number
  wait: number
  value: number
  blockedBy: string[]
  bypassed: string[]
}
const get = (letter: string) => commands.find((c) => c.id === letter)!
export function dependencyError(order: string) {
  if (
    typeof order !== 'string' ||
    order.length !== commands.length ||
    !commands.every((c) => order.includes(c.id))
  )
    return '指令必须各出现一次。'
  const ready = new Set([5])
  for (const letter of order) {
    const op = get(letter)
    for (const reg of op.src)
      if (!ready.has(reg)) {
        const writer = commands.find((item) => item.dst === reg)!
        return (
          letter +
          ' 需要 ' +
          writer.id +
          ' 生成的 R' +
          reg +
          '，不能排在 ' +
          writer.id +
          ' 前面。转发也不能提前产生结果。'
        )
      }
    ready.add(op.dst)
  }
  return ''
}
export function move(order: string, i: number, delta: 1 | -1) {
  const j = i + delta
  if (j < 0 || j >= order.length) return order
  const items = Array.from(order)
  ;[items[i], items[j]] = [items[j], items[i]]
  return items.join('')
}

export function schedule(order: string, forward: boolean) {
  const error = dependencyError(order)
  if (error) throw Error(error)
  const rows: Schedule[] = []
  const producers = new Map<number, Schedule>()
  const values: Record<number, number> = { 5: 4 }
  for (const [i, letter] of [...order].entries()) {
    const op = get(letter)
    // Fetch stays frozen while its predecessor stalls in decode.
    const fetch = i < 2 ? i + 1 : rows[i - 2].execute
    const decode = i === 0 ? 2 : rows[i - 1].execute
    const deps = op.src.flatMap((reg) => (producers.has(reg) ? [producers.get(reg)!] : []))
    // Without forwarding, ID may read in the producer's WB cycle (write first).
    // With forwarding, EX may start the cycle after ALU execution or a load's memory access.
    const ready = (dep: Schedule) =>
      !forward ? dep.write + 1 : dep.id === 'A' ? dep.memory + 1 : dep.execute + 1
    const execute = Math.max(decode + 1, ...deps.map(ready))
    const wait = execute - decode - 1
    const value = op.src.reduce((n, reg) => n + values[reg], op.add)
    const row = {
      ...op,
      fetch,
      decode,
      execute,
      memory: execute + 1,
      write: execute + 2,
      value,
      wait,
      blockedBy: deps.filter((d) => ready(d) > decode + 1).map((d) => d.id),
      bypassed: deps.filter((d) => forward && d.write >= execute).map((d) => d.id),
    }
    rows.push(row)
    producers.set(op.dst, row)
    values[op.dst] = value
  }
  const cycles = rows.at(-1)!.write
  const stalls = rows.reduce((n, x) => n + x.wait, 0)
  return { rows, cycles, stalls, ipc: rows.length / cycles, answer: values[4] }
}
export type PlanTrace = ReturnType<typeof schedule>
export function phase(row: Schedule, cycle: number) {
  if (cycle < row.fetch || cycle > row.write) return -1
  if (cycle < row.decode) return 0
  if (cycle < row.execute) return 1
  if (cycle === row.execute) return 2
  if (cycle === row.memory) return 3
  return 4
}
export const stalling = (row: Schedule, c: number) => c >= row.decode && c + 1 < row.execute
export function observe(plan: PlanTrace, c: number, forward: boolean) {
  const active = stages.map((_, i) => plan.rows.find((row) => phase(row, c) === i))
  const retired = plan.rows.filter((r) => r.write <= c)
  const stalled = plan.rows.find((r) => stalling(r, c))
  const blocked = stalled
    ? plan.rows
        .filter((x) => stalled.blockedBy.includes(x.id) && (forward ? x.memory + 1 : x.write + 1) > c + 1)
        .map((x) => x.id)
    : []
  const bubble = plan.rows.some((r) => stalling(r, c - 1))
  const ex = active[2]
  const passed = (ex?.bypassed ?? []).map((key) => plan.rows.find((r) => r.id === key)!)
  const message =
    c === plan.cycles
      ? 'R4 写回 ' +
        plan.answer +
        '。完成四条指令，共 ' +
        plan.cycles +
        ' 拍，其中停顿 ' +
        plan.stalls +
        ' 拍。'
      : stalled
        ? stalled.id +
          ' 正在等 ' +
          blocked.join('、') +
          '。' +
          (forward
            ? '读取的值要在访存结束后才可用，下一拍的执行位必须留空。'
            : '没有转发，须等写回寄存器。下一拍执行位留空，取指和译码暂停。')
        : passed.length
          ? passed.map((from) => from.id + ' 的 R' + from.dst + ' = ' + from.value).join('，') +
            ' 直接送进 ' +
            ex!.id +
            ' 的执行单元，省去等待写回的时间。'
          : bubble
            ? '执行单元出现一个空位。译码中的指令等到数据就绪，下一拍才能执行。'
            : c === 1
              ? '先取出指令 ' + active[0]!.id + '。下一拍它进入译码，同时可以取下一条指令。'
              : c === 2
                ? '不同指令可以同时占用不同阶段。同一条指令仍按取指、译码、执行、访存、写回的次序前进。'
                : active[4]
                  ? active[4].id +
                    ' 将 ' +
                    active[4].value +
                    ' 写入 R' +
                    active[4].dst +
                    '。本模型允许同一拍先写回，再在译码阶段读取。'
                  : ex
                    ? ex.id === 'A'
                      ? 'A 正在计算内存地址，数据要等访存结束才会出现。'
                      : ex.id + ' 正在执行加法，结果为 ' + ex.value + '。'
                    : '沿每一行跟踪一条指令，沿每一列观察同一拍内的工作。'
  return { active, retired, stalled, bubble, passed, message }
}
export const goals = [
  '按原顺序，不开转发，运行到底。',
  '保持原顺序，打开转发，再运行一次。',
  '保持转发，把一条独立指令移到合适的位置，消除全部停顿。',
]
export function advance(s: PipeState, patch: Partial<Pick<PipeState, 'cycle' | 'forward' | 'order'>>) {
  const next = { ...s, ...patch }
  const plan = schedule(next.order, next.forward)
  if (next.cycle === plan.cycles) {
    if (next.order === 'ABCD') next.seen |= next.forward ? 2 : 1
    if (plan.stalls === 0) next.seen |= 4
  }
  return next
}
export function pipeOK(s: PipeState) {
  return (
    !!s &&
    !dependencyError(s.order) &&
    typeof s.forward === 'boolean' &&
    Number.isInteger(s.cycle) &&
    s.cycle >= 1 &&
    s.cycle <= schedule(s.order, s.forward).cycles &&
    Number.isInteger(s.seen) &&
    s.seen >= 0 &&
    s.seen <= 7
  )
}
