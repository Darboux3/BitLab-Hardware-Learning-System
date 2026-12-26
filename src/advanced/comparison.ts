import { bits, fmt } from '../model.ts'
import { budget, GiB, counter, register, matrix, modelKeys, warp, type Experiments } from './engine.ts'
import type { Study } from './study.ts'
import { topics } from './course.ts'

export function pinLab(s: Study, id: number, action: 'save' | 'swap' | 'clear'): Study {
  const key = modelKeys[id],
    saved = s.pins?.[key],
    pins = { ...s.pins }
  if (action === 'clear') {
    delete pins[key]
    return { ...s, pins }
  }
  if (action === 'swap' && !saved) return s
  return {
    ...s,
    pins: { ...pins, [key]: s.labs[key] },
    labs: action === 'save' ? s.labs : { ...s.labs, [key]: saved },
  }
}
export function reference(s: Study, id: number) {
  const key = modelKeys[id],
    old = s.pins?.[key]
  return old ? { ...s.labs, [key]: old } : null
}
const memory = (bytes: number) =>
  bytes === 0
    ? '0 GiB'
    : Math.abs(bytes) / GiB < 0.01
      ? '不足 0.01 GiB'
      : fmt(Math.abs(bytes) / GiB, 2) + ' GiB'
const traffic = (a: number, b: number) =>
  a === b
    ? '读取量相同。'
    : (a > b ? '少读 ' : '多读 ') + Math.abs(b - a) + ' B（' + fmt((100 * Math.abs(b - a)) / a, 1) + '%）。'

export function summarize(id: number, l: Experiments) {
  switch (id) {
    case 0: {
      const v = l.reg,
        r = register(v)
      return {
        label: 'D ' + bits(v.data) + ' · WE ' + Number(v.write) + ' · 第 ' + v.log.length + ' 半拍',
        metric: 'Q ' + bits(r.q) + ' · CLK ' + Number(r.high),
        detail:
          '从 0 开始，每半拍的输入与写使能（D/WE）为 ' +
          (v.log.map((n) => bits(n % 16) + '/' + Number(n >= 16)).join(' → ') || '尚未采样') +
          '。',
      }
    }
    case 1: {
      const v = l.matrix,
        m = matrix(v)
      return {
        label: ['逐行', '逐列', '4×4 分块'][v.order] + ' · ' + v.capacity + ' 行缓存 · ' + v.step + '/64',
        metric: m.bytes + ' B · ' + m.hits + ' 次命中',
        detail: '和为 ' + m.sum + '，共 ' + m.misses + ' 次未命中，每次取回 16 B。',
      }
    }
    case 2: {
      const v = l.counter,
        c = counter(v)
      return {
        label: ['普通加一', '互斥锁', '原子加'][v.mode] + ' · ' + (v.order || '未调度'),
        metric:
          '共享值 ' + c.shared + ' · ' + (!c.complete ? '进行中' : c.shared === 2 ? '结果正确' : '丢失更新'),
        detail: c.events.map((e) => e.who + e.op + '后共享值 ' + e.shared).join(' → ') || '尚未执行。',
      }
    }
    case 3: {
      const v = l.warp,
        w = warp(v)
      return {
        label: v.active + ' 线程 · 步长 ' + v.stride + ' · 偏移 ' + v.offset,
        metric: w.sectors.length + ' 段 · ' + w.fetched + ' B · ' + fmt(w.efficiency, 1) + '%',
        detail:
          '有效请求 ' +
          w.requested +
          ' B。线程 ' +
          v.lane +
          ' 访问字节偏移 ' +
          w.focus.address +
          '，位于第 ' +
          w.focus.sector +
          ' 段。',
      }
    }
    default: {
      const v = l.budget,
        b = budget(v)
      return {
        label:
          v.params + 'B · 权重/KV ' + v.weightBits + '/' + v.kvBits + ' 位 · ' + v.tokens + ' × ' + v.batch,
        metric: '占用 ' + memory(b.used) + ' · ' + (b.fits ? '余 ' : '超 ') + memory(b.remaining),
        detail:
          v.layers +
          ' 层、' +
          v.heads +
          ' 个 KV 头、头维度 ' +
          v.dim +
          '。卡容量 ' +
          v.card +
          ' GiB，预留 ' +
          v.reserve +
          ' GiB。权重 ' +
          memory(b.weight) +
          '，KV ' +
          memory(b.kv) +
          '。',
      }
    }
  }
}
export function compareLabs(id: number, a: Experiments, b: Experiments) {
  const left = summarize(id, a),
    right = summarize(id, b)
  let note = ''
  switch (id) {
    case 0: {
      const before = register(a.reg),
        now = register(b.reg)
      note =
        before.q === now.q
          ? '两次 Q 相同。检查上升沿那一刻的 WE 和 D。'
          : 'Q 从 ' + before.q + ' 变到 ' + now.q + '。对照波形里的有效上升沿。'
      break
    }
    case 1: {
      const first = matrix(a.matrix),
        second = matrix(b.matrix)
      note =
        a.matrix.step === 64 && b.matrix.step === 64
          ? '求和都是 2080。' + traffic(first.bytes, second.bytes) + '读取量不能直接换算为加速比。'
          : '两边都读完 64 项，才能比较同一份工作的读取量。'
      break
    }
    case 2: {
      const x = counter(a.counter),
        y = counter(b.counter)
      note =
        !x.complete || !y.complete
          ? '请先让两组线程各自执行完毕。'
          : x.shared !== y.shared
            ? '同样各加一次，结果不同。找一找哪次写回覆盖了另一次更新。'
            : x.shared === 2
              ? '本次都得到 2。要确认所有顺序都正确，请展开合法交错逐一检查。'
              : '两次都丢失了一次更新。试试互斥锁或原子加。'
      break
    }
    case 3: {
      const x = warp(a.warp),
        y = warp(b.warp)
      note =
        x.requested === y.requested
          ? '有效请求都是 ' +
            x.requested +
            ' B。覆盖段数从 ' +
            x.sectors.length +
            ' 变为 ' +
            y.sectors.length +
            '，实际流量还受缓存影响。'
          : '活跃线程数不同，先统一有效数据量，再比较覆盖段数。'
      break
    }
    default: {
      const x = budget(a.budget),
        y = budget(b.budget)
      const d = y.used - x.used
      note =
        (d === 0 ? '总占用相同。' : '预计占用' + (d > 0 ? '增加 ' : '减少 ') + memory(d) + '。') +
        '卡容量 ' +
        a.budget.card +
        ' → ' +
        b.budget.card +
        ' GiB，KV ' +
        memory(x.kv) +
        ' → ' +
        memory(y.kv) +
        '。'
    }
  }
  return { left, right, note }
}
export function comparisonText(id: number, a: Experiments, b: Experiments) {
  const t = topics[id],
    { left, right, note } = compareLabs(id, a, b)
  return [
    '# BitLab 对照实验 · ' + t.name,
    '',
    t.title,
    '',
    ...[left, right].flatMap(({ label, metric, detail }, i) => [
      '## ' + (i ? '当前' : '对照'),
      '',
      label,
      '',
      metric,
      '',
      detail,
      '',
    ]),
    '## 观察结果',
    '',
    note,
    '',
    '## 适用范围',
    '',
    '这是教学模型的计算结果。实机耗时需要另行测量。',
    '',
    ...t.terms.map(([term, value]) => '- **' + term + '**　' + value),
    '',
    '## 留给自己的问题',
    '',
    '- 我改变了哪些条件，哪些量保持不变？',
    '- 哪个结果最出乎意料？',
    '- 换一个输入后，这个结论还成立吗？',
    '',
    ...t.source.map(([name, url]) => '- [' + name + '](' + url + ')'),
    '',
  ].join('\n')
}
