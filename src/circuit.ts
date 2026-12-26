import { seq, gateOut } from './model.ts'
export const parts = ['INPUT', 'AND', 'OR', 'XOR', 'NOT', 'LED'] as const
export type Part = (typeof parts)[number]
export type Node = { id: number; kind: Part; x: number; y: number; label: string; bit: number }
export type Edge = { from: number; to: number; pin: number }
export type Circuit = { nodes: Node[]; edges: Edge[] }
export type Port = { id: number; pin: number }
export const labels = ['开关', '与门', '或门', '异或门', '非门', '指示灯']
export const numPins = (kind: Part) => (kind === 'INPUT' ? 0 : kind === 'LED' || kind === 'NOT' ? 1 : 2)
export const point = (n: Node, pin: number) => [
  n.x + (pin === -1 ? 68 : -68),
  n.y + (numPins(n.kind) === 2 && pin !== -1 ? (pin ? 20 : -20) : 0),
]
const node = (id: number, kind: Part, x: number, y: number, label: string, bit = 0) => ({
  id,
  kind,
  x,
  y,
  label,
  bit,
})
export const presets: Circuit[] = [
  {
    nodes: [
      node(1, 'INPUT', 108, 136, 'A', 1),
      node(2, 'INPUT', 108, 334, 'B', 1),
      node(3, 'AND', 437, 234, 'AND'),
      node(4, 'LED', 765, 234, 'Y'),
    ],
    edges: [
      { from: 1, to: 3, pin: 0 },
      { from: 2, to: 3, pin: 1 },
      { from: 3, to: 4, pin: 0 },
    ],
  },
  {
    nodes: [
      node(1, 'INPUT', 104, 140, 'A', 1),
      node(2, 'INPUT', 104, 330, 'B', 0),
      node(3, 'XOR', 435, 140, 'XOR'),
      node(4, 'AND', 435, 330, 'AND'),
      node(5, 'LED', 772, 140, 'S'),
      node(6, 'LED', 772, 330, 'C'),
    ],
    edges: [
      { from: 1, to: 3, pin: 0 },
      { from: 2, to: 3, pin: 1 },
      { from: 1, to: 4, pin: 0 },
      { from: 2, to: 4, pin: 1 },
      { from: 3, to: 5, pin: 0 },
      { from: 4, to: 6, pin: 0 },
    ],
  },
  {
    nodes: [
      node(1, 'INPUT', 94, 84, 'A', 1),
      node(2, 'INPUT', 94, 235, 'B', 1),
      node(3, 'INPUT', 94, 386, 'C', 0),
      node(4, 'AND', 329, 84, 'AND'),
      node(5, 'AND', 329, 235, 'AND'),
      node(6, 'AND', 329, 386, 'AND'),
      node(7, 'OR', 536, 147, 'OR'),
      node(8, 'OR', 587, 327, 'OR'),
      node(9, 'LED', 792, 235, 'Y'),
    ],
    edges: [
      { from: 1, to: 4, pin: 0 },
      { from: 2, to: 4, pin: 1 },
      { from: 1, to: 5, pin: 0 },
      { from: 3, to: 5, pin: 1 },
      { from: 2, to: 6, pin: 0 },
      { from: 3, to: 6, pin: 1 },
      { from: 4, to: 7, pin: 0 },
      { from: 5, to: 7, pin: 1 },
      { from: 7, to: 8, pin: 0 },
      { from: 6, to: 8, pin: 1 },
      { from: 8, to: 9, pin: 0 },
    ],
  },
  { nodes: [], edges: [] },
]
export function connect(c: Circuit, start: Port, end: Port): Circuit {
  const [o, i] = start.pin < 0 ? [start, end] : [end, start]
  if (o.pin !== -1 || i.pin < 0) throw Error('请用一个输出端连接一个输入端。')
  const from = o.id,
    to = i.id,
    pin = i.pin
  const src = c.nodes.find((n) => n.id === from),
    dst = c.nodes.find((n) => n.id === to)
  if (!src || !dst || src.kind === 'LED' || pin >= numPins(dst.kind)) throw Error('这个端口不可连接。')
  const edges = c.edges.filter((e) => e.to !== to || e.pin !== pin)
  const seen = new Set<number>()
  const visit = (id: number) => {
    if (id === from) throw Error('这会形成反馈环路。工坊只模拟无环的组合逻辑。')
    if (seen.has(id)) return
    seen.add(id)
    for (const e of edges) if (e.from === id) visit(e.to)
  }
  visit(to)
  return { ...c, edges: [...edges, { from, to, pin }] }
}
export function evaluate(c: Circuit, override: Record<number, number> = {}) {
  const values = new Map<number, number | null>()
  const byId = new Map(c.nodes.map((n) => [n.id, n]))
  const resolve = (id: number): number | null => {
    if (values.has(id)) return values.get(id)!
    const n = byId.get(id)!
    values.set(id, null)
    const ins = seq(numPins(n.kind)).map((pin) => {
      const incoming = c.edges.find((e) => e.to === id && e.pin === pin)
      return incoming ? resolve(incoming.from) : null
    })
    const val =
      n.kind === 'INPUT'
        ? (override[n.id] ?? n.bit)
        : ins.includes(null)
          ? null
          : n.kind === 'LED'
            ? ins[0]
            : gateOut({ a: ins[0]!, b: ins[1] ?? 0, gate: parts.indexOf(n.kind) - 1 })
    values.set(id, val)
    return val
  }
  for (const n of c.nodes) resolve(n.id)
  return values
}
export function truthRows(c: Circuit) {
  const ins = c.nodes.filter((n) => n.kind === 'INPUT'),
    outs = c.nodes.filter((n) => n.kind === 'LED')
  const rows = seq(2 ** ins.length).map((num) => {
    const bits = ins.map((_, i) => (num >> (ins.length - i - 1)) & 1)
    const result = evaluate(c, Object.fromEntries(ins.map((n, i) => [n.id, bits[i]])))
    return { bits, active: ins.every((n, i) => n.bit === bits[i]), out: outs.map((n) => result.get(n.id)!) }
  })
  return { ins, outs, rows }
}
export function addNode(c: Circuit, kind: Part) {
  const similar = c.nodes.filter((n) => n.kind === kind)
  if ((kind === 'INPUT' || kind === 'LED') && similar.length >= 4)
    throw Error('为便于查看完整真值表，最多支持 4 个开关和 4 个指示灯。')
  const label =
    kind === 'INPUT' || kind === 'LED'
      ? [...(kind === 'INPUT' ? 'ABCD' : 'YZWQ')].find((l) => !similar.some((n) => n.label === l))!
      : kind
  const coords =
    kind === 'INPUT'
      ? [102, 288, 479, 667, 790]
      : kind === 'LED'
        ? [778, 587, 399, 211, 95]
        : [434, 260, 610, 100, 780]
  for (const x of coords)
    for (const y of [90, 230, 376, 300, 160, 411]) {
      if (c.nodes.every((n) => Math.abs(x - n.x) > 157 || Math.abs(y - n.y) > 113)) {
        const id = Math.max(0, ...c.nodes.map((n) => n.id)) + 1
        return { nodes: [...c.nodes, node(id, kind, x, y, label)], edges: c.edges }
      }
    }
  throw Error('面板空间不足。请先拖动元件腾出空位。')
}
