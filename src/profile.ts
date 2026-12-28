// V8 CPU sample profiles. Count samples rather than assigning timeDeltas to
// callers. Preserve one node per call path, with a separate whole-function index.
export const maxProfileBytes = 8 * 1024 * 1024
export const profileHint = '这是 CPU 采样记录，请在「本机实测 → CPU 热点分析」里导入。'
export interface Frame {
  id: number
  name: string
  file: string
  line: number
  group: number
  parent: number | null
  children: number[]
  self: number
  total: number
  depth: number
}
export interface HotFunction {
  key: number
  name: string
  file: string
  line: number
  self: number
  total: number
  paths: number[]
}
export interface Profile {
  root: number
  nodes: Map<number, Frame>
  groups: HotFunction[]
  count: number
  method: 'samples' | 'hits'
}
const whole = (v: unknown): v is number => Number.isSafeInteger(v) && Number(v) >= 0
const invalid = (reason: string): never => {
  throw Error(reason + '。请选择完整的 Node.js / V8 .cpuprofile 文件。')
}
function shortFile(url: string) {
  if (url.startsWith('data:') || url.startsWith('blob:')) return '动态脚本'
  const end = url.split(/[?#]/, 1)[0].split(/[\\/]/).pop() ?? ''
  try {
    return decodeURIComponent(end).split(/[\\/]/).pop()!.slice(0, 80)
  } catch {
    return end.slice(0, 80)
  }
}

export function parseProfile(text: string): Profile {
  if (new TextEncoder().encode(text).length > maxProfileBytes)
    throw Error('文件超过 8 MiB，请缩短采样后重试。')
  let raw
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    return invalid('没有读到有效的 JSON')
  }
  if (!raw || !Array.isArray(raw.nodes) || !raw.nodes.length) {
    if (raw?.traceEvents)
      throw Error('这是事件时间线。请使用 V8 CPU 采样文件，或将阶段整理为 CSV 后到「拆解耗时」查看。')
    return invalid('缺少调用节点')
  }
  if (raw.nodes.length > 20000) throw Error('超过 20,000 个调用节点，请缩短采样。')
  const nodes = new Map<number, Frame>()
  const keys = new Map<string, number>(),
    groups: HotFunction[] = []
  const bySample = raw.samples !== undefined
  for (const item of raw.nodes) {
    const c = item?.callFrame
    if (
      !c ||
      typeof c.functionName !== 'string' ||
      typeof c.url !== 'string' ||
      !Number.isSafeInteger(c.lineNumber) ||
      c.lineNumber < -1 ||
      !whole(item.id) ||
      String(c.scriptId ?? '').length > 128 ||
      !['string', 'number'].includes(typeof c.scriptId) ||
      !Number.isSafeInteger(c.columnNumber) ||
      c.columnNumber < -1
    )
      return invalid('节点编号或函数位置不完整')
    if (nodes.has(item.id)) return invalid('调用节点编号重复')
    const children = item.children ?? []
    if (!Array.isArray(children) || !children.every(whole)) return invalid('子节点编号无效')
    if (!bySample && !whole(item.hitCount)) return invalid('缺少采样序列或命中次数')
    const signature = JSON.stringify([c.scriptId, c.url, c.lineNumber, c.columnNumber, c.functionName])
    let key = keys.get(signature)
    const name = c.functionName.trim().slice(0, 160) || '（匿名函数）'
    const file = shortFile(c.url),
      line = c.lineNumber + 1
    if (key === undefined) {
      key = groups.length
      keys.set(signature, key)
      groups.push({ key, name, file, line, self: 0, total: 0, paths: [] })
    }
    const frame: Frame = {
      id: item.id,
      name,
      file,
      line,
      group: key,
      parent: null,
      children,
      self: bySample ? 0 : item.hitCount,
      total: 0,
      depth: 0,
    }
    nodes.set(frame.id, frame)
    groups[key].paths.push(frame.id)
  }
  for (const node of nodes.values())
    for (const id of node.children) {
      const child = nodes.get(id)
      if (!child) return invalid('找不到某个子节点')
      if (child.parent !== null) return invalid('同一调用节点有多个父级')
      child.parent = node.id
    }
  const roots = [...nodes.values()].filter((n) => n.parent === null)
  if (roots.length !== 1) return invalid('无法唯一确定调用树的根节点')
  const root = roots[0]
  if (bySample) {
    if (!Array.isArray(raw.samples) || !raw.samples.length) return invalid('采样列表为空')
    if (raw.samples.length > 500000) throw Error('超过 50 万个样本，请缩短采样。')
    for (const id of raw.samples) {
      const node = nodes.get(id)
      if (!node) return invalid('采样引用了未知节点')
      node.self++
    }
  }
  // Iterative DFS is safe even with very deep recursion. Each group counts the
  // union of its call paths; nested occurrences never count a sample twice.
  const active = new Map<number, number>()
  const stack = [{ node: root, exit: false }]
  let visited = 0
  while (stack.length) {
    const { node, exit } = stack.pop()!
    const g = groups[node.group]
    const level = active.get(g.key) ?? 0
    if (exit) {
      active.set(g.key, level - 1)
      if (level === 1) g.total += node.total
      if (node.parent !== null) nodes.get(node.parent)!.total += node.total
    } else {
      visited++
      active.set(g.key, level + 1)
      node.total = node.self
      g.self += node.self
      stack.push({ node, exit: true })
      for (const id of node.children) {
        const child = nodes.get(id)!
        child.depth = node.depth + 1
        stack.push({ node: child, exit: false })
      }
    }
  }
  if (visited !== nodes.size) return invalid('调用树含有断开或循环的路径')
  if (!whole(root.total) || !root.total || root.total > 500000)
    return invalid('有效样本数须在 1 到 50 万之间')
  for (const g of groups) {
    g.paths.sort(
      (a, b) => nodes.get(b)!.total - nodes.get(a)!.total || nodes.get(b)!.self - nodes.get(a)!.self,
    )
  }
  return { root: root.id, nodes, groups, count: root.total, method: bySample ? 'samples' : 'hits' }
}

export const percentOf = (n: number, total: number) => {
  const x = (100 * n) / total
  return n === 0 ? '0%' : x < 0.1 ? '<0.1%' : x > 99.9 && n < total ? '>99.9%' : Number(x.toFixed(1)) + '%'
}
export function rank(p: Profile, sort: 'self' | 'total', filter = '') {
  const q = filter.trim().toLocaleLowerCase()
  return p.groups
    .filter(
      (g) =>
        g.total > 0 && !g.paths.includes(p.root) && (!q || (g.name + ' ' + g.file).toLowerCase().includes(q)),
    )
    .sort((a, b) => b[sort] - a[sort] || b.self - a.self || b.total - a.total || a.key - b.key)
}
export function ancestors(p: Profile, id: number) {
  const path: Frame[] = []
  let n = p.nodes.get(id)
  while (n) {
    path.push(n)
    n = n.parent === null ? undefined : p.nodes.get(n.parent)
  }
  return path.reverse()
}
export function flameLayout(p: Profile, origin: number, depth = 6, minWidth = 0.018) {
  const top = p.nodes.get(origin)!
  const layers: { node: Frame; left: number; width: number }[][] = []
  const queue = [{ node: top, left: 0 }]
  let folded = false
  while (queue.length) {
    const { node, left } = queue.pop()!
    const y = node.depth - top.depth
    if (!node.total) continue
    if (y >= depth || node.total / top.total < minWidth) {
      folded = true
      continue
    }
    const level = (layers[y] ??= [])
    level.push({ node, left: left / top.total, width: node.total / top.total })
    let end = left
    for (const id of node.children) {
      const child = p.nodes.get(id)!
      queue.push({ node: child, left: end })
      end += child.total
    }
  }
  for (const layer of layers) layer.reverse()
  return { layers, folded }
}
// This is a hypothetical serial calculation, not a prediction about wall time.
export function projectedShare(group: HotFunction, p: Profile, factor: number) {
  const touched = group.self / p.count
  const saved = touched * (1 - 1 / factor)
  return { saved, speed: 1 / (1 - saved) }
}

function sample() {
  // 1,000 leaves. Wrappers are deliberately expensive inclusively and cheap
  // exclusively. The same function, clamp, occurs under different callers.
  const rows: [number, string, number, number, number[]][] = [
    [1, '(root)', 0, 0, [2, 9, 10]],
    [2, 'thumbnail', 14, 20, [3, 4, 7]],
    [3, 'loadPixels', 8, 90, []],
    [4, 'applyFilter', 23, 20, [5, 6, 8]],
    [5, 'gamma', 29, 560, []],
    [6, 'blur', 33, 115, [11]],
    [8, 'clamp', 53, 35, []],
    [11, 'clamp', 53, 40, []],
    [7, 'encode', 62, 60, []],
    [9, '(idle)', 0, 35, []],
    [10, '(garbage collector)', 0, 25, []],
  ]
  return parseProfile(
    JSON.stringify({
      nodes: rows.map(([id, functionName, line, hitCount, children]) => ({
        id,
        callFrame: {
          functionName,
          url: line ? 'demo.mjs' : '',
          scriptId: line ? '1' : '0',
          lineNumber: line - 1,
          columnNumber: line ? 0 : -1,
        },
        children,
        hitCount,
      })),
    }),
  )
}
export const demoProfile = sample()
