import { progressOK, type Snapshot } from './backup.ts'
import { bank, newStudy, studyOK, type Study } from './advanced/study.ts'
import { modelKeys, objectLike } from './advanced/engine.ts'
import { newWorkbook, workbookOK } from './diagnosis/workbook.ts'
import type { Progress } from './state'

// Used only for local state. Explicit file imports always validate the whole snapshot.
export function repairProgress(input: unknown, blank: Progress[]) {
  if (!Array.isArray(input)) return blank
  return blank.map((fallback, i) => {
    const candidate = blank.slice()
    candidate[i] = input[i]
    return progressOK(candidate) ? candidate[i] : fallback
  })
}
export function repairStudy(input: unknown): Study {
  const clean = newStudy()
  if (!objectLike(input)) return clean
  const raw = input as unknown as Partial<Study>
  const accept = (patch: Partial<Study>) => {
    if (studyOK({ ...clean, ...patch })) Object.assign(clean, patch)
  }
  if (raw.current !== undefined) accept({ current: raw.current })
  for (const key of modelKeys) {
    if (raw.labs?.[key] !== undefined) accept({ labs: { ...clean.labs, [key]: raw.labs[key] } })
    if (raw.pins?.[key] !== undefined) accept({ pins: { ...clean.pins, [key]: raw.pins[key] } })
  }
  if (Array.isArray(raw.scores))
    for (let i = 0; i < clean.scores.length; i++) {
      const scores = clean.scores.slice()
      scores[i] = raw.scores[i]
      accept({ scores })
    }
  for (const { key } of bank) {
    if (raw.cleared?.[key] !== undefined) accept({ cleared: { ...clean.cleared, [key]: raw.cleared[key] } })
  }
  if (raw.pipe !== undefined) accept({ pipe: raw.pipe })
  if (raw.serving !== undefined) accept({ serving: raw.serving })
  if (raw.workbook !== undefined) {
    const book = newWorkbook()
    if (objectLike(raw.workbook) && Array.isArray(raw.workbook.rows)) {
      if (workbookOK({ ...book, current: raw.workbook.current })) book.current = raw.workbook.current
      for (let i = 0; i < book.rows.length; i++) {
        const rows = book.rows.slice()
        rows[i] = raw.workbook.rows[i]
        if (workbookOK({ ...book, rows })) book.rows = rows
      }
      clean.workbook = book
    }
  }
  return clean
}

export function restoredStudy(s: Snapshot, current: Study): Study {
  // The first edition stored no labs. Its chapter mistakes cannot be matched to newer reviews.
  if (!s.study)
    return {
      ...current,
      cleared: Object.fromEntries(Object.entries(current.cleared).filter(([key]) => key.startsWith('1-'))),
    }
  if (s.revision === 2) return s.study
  // Prior unversioned exports cannot distinguish a feature not yet shipped from an unused one.
  const saved = { ...s.study }
  for (const key of ['pins', 'pipe', 'serving', 'workbook'] as const) {
    if (saved[key] === undefined && current[key] !== undefined) Object.assign(saved, { [key]: current[key] })
  }
  return saved
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
// localStorage has no cross-key transaction. Prepare all writes first. In case of a quota
// failure, reverse the successful writes before changing any of the rendered state.
export function applyBackup(storage: Store, key: string, s: Snapshot, current: Study) {
  const study = restoredStudy(s, current)
  const entries = [
    [key + '.board', JSON.stringify(s.board)],
    [key + '.study', JSON.stringify(study)],
    [key, JSON.stringify(s.progress)],
    [key + '.id', JSON.stringify(s.chapter)],
  ].map(([name, value]) => ({ name, value, prev: storage.getItem(name) }))
  let done = 0
  try {
    for (const { name, value } of entries) {
      storage.setItem(name, value)
      done++
    }
  } catch (e) {
    while (done > 0) {
      const { name, prev } = entries[--done]
      if (prev === null) storage.removeItem(name)
      else storage.setItem(name, prev)
    }
    throw e
  }
  return study
}
