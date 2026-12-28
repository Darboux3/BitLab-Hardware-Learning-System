import { blankExperiments, experimentsOK, intIn, modelKeys, objectLike, type Experiments } from './engine.ts'
import { topics } from './course.ts'
import { course, type Question } from '../course.ts'
import { servingOK, type Serving } from '../serving.ts'
import { workbookOK, type Workbook } from '../diagnosis/workbook.ts'
import { pipeOK, type PipeState } from '../pipeline.ts'
import type { Progress } from '../state'

export type ExtraProgress = { tab: number; tasks: number; quiz: number; miss: number[] }
export interface Study {
  current: number
  labs: Experiments
  pins?: Partial<Experiments>
  pipe?: PipeState
  serving?: Serving
  workbook?: Workbook
  scores: ExtraProgress[]
  cleared: Record<string, number>
}
export const newStudy = (): Study => ({
  current: 0,
  labs: blankExperiments(),
  scores: topics.map((t) => ({ tab: 0, tasks: 0, quiz: 0, miss: t.quiz.map(() => 0) })),
  cleared: {},
})
export const mastered = (s: ExtraProgress, i: number) =>
  s.tasks === topics[i].tasks.length && s.quiz === topics[i].quiz.length
export const taskStart = (labs: Experiments, i: number, k: number): Experiments => {
  const id = modelKeys[i]
  return { ...labs, [id]: topics[i].tasks[k].start?.[id] ?? blankExperiments()[id] }
}
export const resetLab = (labs: Experiments, i: number): Experiments => ({
  ...labs,
  [modelKeys[i]]: blankExperiments()[modelKeys[i]],
})
export const bank = [course, topics].flatMap((lessons, track) =>
  lessons.flatMap((lesson, id) =>
    lesson.quiz.map((content: Question, index) => ({
      key: track + '-' + id + '-' + index,
      track,
      id,
      name: lesson.name,
      index,
      content,
    })),
  ),
)
export function studyOK(s: Study) {
  return (
    objectLike(s) &&
    intIn(s.current, 0, topics.length - 1) &&
    experimentsOK(s.labs) &&
    (s.pipe === undefined || pipeOK(s.pipe)) &&
    (s.serving === undefined || servingOK(s.serving)) &&
    (s.workbook === undefined || workbookOK(s.workbook)) &&
    (s.pins === undefined ||
      (objectLike(s.pins) &&
        Object.keys(s.pins).every((k) => modelKeys.includes(k as keyof Experiments)) &&
        experimentsOK({ ...blankExperiments(), ...s.pins }))) &&
    Array.isArray(s.scores) &&
    s.scores.length === topics.length &&
    s.scores.every(
      (r, i) =>
        objectLike(r) &&
        intIn(r.tab, 0, 2) &&
        intIn(r.tasks, 0, topics[i].tasks.length) &&
        intIn(r.quiz, 0, topics[i].quiz.length) &&
        Array.isArray(r.miss) &&
        r.miss.length === topics[i].quiz.length &&
        r.miss.every((n) => intIn(n, 0, 1e9)),
    ) &&
    objectLike(s.cleared) &&
    Object.entries(s.cleared).every(([k, n]) => bank.some((q) => q.key === k) && intIn(n, 1, 1e9))
  )
}
export function reviewList(progress: Progress[], s: Study) {
  return bank
    .map((q) => {
      const count = (q.track ? s.scores : progress)[q.id].miss[q.index]
      return { ...q, count, needs: count > (s.cleared[q.key] ?? 0) }
    })
    .filter((q) => q.count > 0)
    .sort((a, b) => Number(b.needs) - Number(a.needs) || b.count - a.count)
}

export type Card = (typeof bank)[number]

function shuffled<T>(items: T[]) {
  const result = items.slice()
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const swap = result[j]
    result[j] = result[i]
    result[i] = swap
  }
  return result
}
// Three core questions plus two lab questions, drawn without replacement.
export function mixedQuiz() {
  return shuffled(
    [0, 1].flatMap((track) => shuffled(bank.filter((q) => q.track === track)).slice(0, track ? 2 : 3)),
  )
}
export function reviewOrder(q: Card) {
  const order = shuffled(q.content[1].map((_, i) => i))
  // Do not let recognition of the original answer position pass for recall.
  if (order[q.content[2]] === q.content[2]) order.push(order.shift()!)
  return order
}
export function recordMiss<T extends { miss: number[] }>(rows: T[], q: Card) {
  return rows.map((row, i) =>
    i === q.id ? { ...row, miss: row.miss.map((n, k) => (k === q.index ? Math.min(n + 1, 1e9) : n)) } : row,
  )
}
export function recordReview(s: Study, progress: Progress[], q: Card, correct: boolean): Study {
  if (!correct) {
    const cleared = { ...s.cleared }
    delete cleared[q.key]
    return { ...s, cleared, scores: q.track ? recordMiss(s.scores, q) : s.scores }
  }
  const n = (q.track ? s.scores : progress)[q.id].miss[q.index]
  if (!n) return s
  return { ...s, cleared: { ...s.cleared, [q.key]: n } }
}
