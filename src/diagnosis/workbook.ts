import { intIn, objectLike } from '../advanced/engine.ts'
import { files, type File } from './cases.ts'

export type Answer = { prior: number; opened: number[]; cited: number[]; verdict: number; method: number }
export type Attempt = Answer & { locked: boolean; submitted: boolean; tries: number; best?: Answer }
export type Workbook = { current: number; rows: Attempt[] }
export const fresh = (): Attempt => ({
  prior: -1,
  opened: [],
  cited: [],
  verdict: -1,
  method: -1,
  locked: false,
  submitted: false,
  tries: 0,
})
export const newWorkbook = (): Workbook => ({ current: 0, rows: files.map(fresh) })
export const ready = (a: Answer) => a.cited.length === 2 && a.method >= 0 && a.verdict >= 0
export function scores(f: File, a: Answer) {
  const evidence = f.key.filter((i) => a.cited.includes(i)).length
  const conclusion = Number(a.verdict === f.answer)
  const validation = Number(a.method === f.method)
  return { evidence, conclusion, validation, total: evidence + conclusion + validation }
}
export const passed = (index: number, a: Attempt) =>
  a.best !== undefined && scores(files[index], a.best).total === 4
export const clearedCount = (w?: Workbook) => w?.rows.filter((a, i) => passed(i, a)).length ?? 0
// Keep unfinished work and the highest-scoring submission per variant independently.
export function submit(index: number, a: Attempt): Attempt {
  if (!a.locked || !ready(a) || a.submitted) return a
  const f = files[index]
  const { prior, opened, cited, method, verdict } = a
  const best =
    a.best && scores(f, a.best).total > scores(f, a).total
      ? a.best
      : { prior, opened, cited, method, verdict }
  return { ...a, submitted: true, tries: Math.min(a.tries + 1, 1e6), best }
}
export function retry(a: Attempt): Attempt {
  return { ...fresh(), tries: a.tries, best: a.best }
}
export function inspect(a: Attempt, k: number) {
  if (!a.locked || a.submitted || a.opened.includes(k)) return a
  return { ...a, opened: [...a.opened, k], cited: a.cited.length < 2 ? [...a.cited, k] : a.cited }
}
export function cite(a: Attempt, k: number) {
  if (!a.opened.includes(k) || a.submitted) return a
  return { ...a, cited: a.cited.includes(k) ? a.cited.filter((i) => i !== k) : [...a.cited.slice(-1), k] }
}
function listOK(v: number[], max: number) {
  return Array.isArray(v) && v.length <= max && new Set(v).size === v.length && v.every((n) => intIn(n, 0, 3))
}
function answerOK(a: Answer) {
  return (
    objectLike(a) &&
    intIn(a.prior, -1, 3) &&
    listOK(a.opened, 4) &&
    listOK(a.cited, 2) &&
    a.cited.every((n) => a.opened.includes(n)) &&
    intIn(a.verdict, -1, 2) &&
    intIn(a.method, -1, 2)
  )
}
export function workbookOK(w: Workbook) {
  return (
    objectLike(w) &&
    intIn(w.current, 0, files.length - 1) &&
    Array.isArray(w.rows) &&
    w.rows.length === files.length &&
    w.rows.every((a, i) => {
      if (
        !answerOK(a) ||
        typeof a.locked !== 'boolean' ||
        typeof a.submitted !== 'boolean' ||
        !intIn(a.tries, 0, 1e6)
      )
        return false
      if (!a.locked && (a.opened.length || a.submitted || a.verdict !== -1 || a.method !== -1)) return false
      if (a.locked && a.prior < 0) return false
      if (a.submitted && (!ready(a) || !a.tries)) return false
      if (!a.tries) return a.best === undefined
      return (
        a.best !== undefined &&
        answerOK(a.best) &&
        ready(a.best) &&
        a.best.prior >= 0 &&
        (!a.submitted || scores(files[i], a.best).total >= scores(files[i], a).total)
      )
    })
  )
}
export const groupTitle = (index: number) => files[index].label + ' · 情形 ' + ((index % 2) + 1)
export const unsure = '暂时无法判断'
export const priors = (f: File) => [...f.verdicts, unsure]
export function nextOpen(w: Workbook) {
  for (let k = 1; k <= w.rows.length; k++) {
    const i = (w.current + k) % w.rows.length
    if (!passed(i, w.rows[i])) return i
  }
  return -1
}
export function report(w: Workbook) {
  const out = [
    '# BitLab · 性能诊断实战',
    '',
    `通过 ${clearedCount(w)} / ${files.length} 个情形。各情形保留最高分记录，同分时保留最后一次。案例均为教学数据。`,
  ]
  w.rows.forEach(({ best: a, tries }, i) => {
    if (!a) return
    const f = files[i]
    const g = scores(f, a)
    out.push(
      '',
      '## ' + groupTitle(i),
      '',
      f.question + ' ' + f.context,
      '',
      `提交 ${tries} 次。证据 ${g.evidence}/2，决策 ${g.conclusion}/1，验证 ${g.validation}/1。`,
      '',
      '我的初步猜想为「' + priors(f)[a.prior] + '」，最后选择「' + f.verdicts[a.verdict] + '」。',
      '我计划这样验证。' + f.methods[a.method][0],
      '',
      '查看顺序为 ' + a.opened.map((k) => f.probes[k].title).join(' → ') + '。',
      '',
    )
    for (const k of a.cited) {
      const p = f.probes[k]
      out.push(
        '- 引用「' +
          p.title +
          '」　' +
          p.values.map(([label, n]) => label + ' ' + n + ' ' + p.unit).join('，') +
          '。' +
          p.reason,
      )
    }
    out.push(
      '',
      '推荐依据为 ' +
        f.key.map((k) => f.probes[k].title).join('、') +
        '。建议「' +
        f.verdicts[f.answer] +
        '」。',
      f.explain,
      '',
      f.methods[f.method][0] + ' ' + f.follow,
    )
  })
  return out.join('\n') + '\n'
}
