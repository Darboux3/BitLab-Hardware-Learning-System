import type { Progress } from './state'
import { defaults, patterns, type V } from './model.ts'
import { connect, presets, parts, type Circuit, type Node } from './circuit.ts'
import { studyOK, type Study } from './advanced/study.ts'

export type Snapshot = {
  schema: 'bitlab-1'
  revision?: 2
  chapter: number
  progress: Progress[]
  board: Circuit
  study?: Study
}
const isInt = (n: number, max: number, min = 0) => Number.isSafeInteger(n) && n <= max && n >= min
export const chapterOK = (index: number) => isInt(index, 7)
function controlsOK(v: V, i: number) {
  if (
    !v ||
    typeof v !== 'object' ||
    Array.isArray(v) ||
    Object.keys(v).length !== Object.keys(defaults[i]).length
  )
    return false
  const {
    a,
    b,
    gate,
    base,
    add,
    tick,
    pattern,
    step,
    workers,
    parallel,
    tax,
    batch,
    resident,
    diverge,
    ai,
    peak,
    bw,
    profile,
    size,
    device,
  } = v
  switch (i) {
    case 0:
      return isInt(a, 1) && isInt(b, 1) && isInt(gate, 3)
    case 1:
      return isInt(a, 15) && isInt(b, 15)
    case 2:
      return isInt(base, 15) && isInt(add, 15) && isInt(tick, 9)
    case 3:
      return isInt(pattern, patterns.length - 1) && isInt(step, 16)
    case 4:
      return [1, 2, 4, 8, 16].includes(workers) && isInt(parallel, 100) && parallel % 5 === 0 && isInt(tax, 4)
    case 5:
      return [1, 8, 32, 128, 512].includes(batch) && isInt(resident, 1) && isInt(diverge, 1)
    case 6:
      return isInt(ai, 128, 1) && [4, 8, 12, 16].includes(peak) && isInt(bw, 800, 200) && bw % 100 === 0
    case 7:
      return (
        isInt(profile, 2) &&
        [1, 16, 128].includes(size) &&
        [2, 4, 8].includes(workers) &&
        isInt(resident, 1) &&
        isInt(device, 2)
      )
  }
  return false
}
export function progressOK(p: Progress[]) {
  return (
    Array.isArray(p) &&
    p.length === defaults.length &&
    p.every(
      (s, i) =>
        s &&
        isInt(s.tasks, 3) &&
        isInt(s.quiz, 3) &&
        Array.isArray(s.miss) &&
        s.miss.length === 3 &&
        s.miss.every((n) => isInt(n, 1e9)) &&
        isInt(s.tab, 2) &&
        typeof s.visited === 'boolean' &&
        controlsOK(s.v, i),
    )
  )
}
function nodeOK(n: Node) {
  if (
    !n ||
    !parts.includes(n.kind) ||
    !isInt(n.id, 1e8, 1) ||
    !isInt(n.bit, 1) ||
    !isInt(n.x, 793, 87) ||
    !isInt(n.y, 407, 63)
  )
    return false
  if (typeof n.label !== 'string') return false
  return n.kind === 'INPUT'
    ? /^[ABCD]$/.test(n.label)
    : n.kind === 'LED'
      ? /^[YZWQSC]$/.test(n.label)
      : n.label === n.kind
}
export function boardOK(board: Circuit) {
  try {
    const { nodes, edges } = board
    if (
      !Array.isArray(nodes) ||
      nodes.length > 32 ||
      !Array.isArray(edges) ||
      edges.length > 64 ||
      !nodes.every(nodeOK)
    )
      return false
    if (new Set(nodes.map((n) => n.id)).size !== nodes.length) return false
    for (const kind of ['INPUT', 'LED']) {
      const names = nodes.filter((n) => n.kind === kind).map((n) => n.label)
      if (names.length > 4 || new Set(names).size !== names.length) return false
    }
    let trial: Circuit = { nodes, edges: [] }
    for (const e of edges) {
      if (!isInt(e.pin, 1)) return false
      trial = connect(trial, { id: e.from, pin: -1 }, { id: e.to, pin: e.pin })
    }
    return trial.edges.length === edges.length
  } catch {
    return false
  }
}
export function loadBoard(name: string) {
  const raw = localStorage.getItem(name)
  const c = raw ? JSON.parse(raw) : presets[0]
  if (!boardOK(c)) throw Error('电路作品无法读取。')
  return c as Circuit
}
export function parseBackup(raw: string): Snapshot {
  if (raw.length > 200000) throw Error('请选择 BitLab 导出的备份文件。')
  const data = JSON.parse(raw)
  if (
    data?.schema !== 'bitlab-1' ||
    (data.revision !== undefined && data.revision !== 2) ||
    !chapterOK(data.chapter) ||
    !progressOK(data.progress) ||
    !boardOK(data.board) ||
    (data.study !== undefined && !studyOK(data.study))
  )
    throw Error('备份格式或参数无效。')
  return data
}
