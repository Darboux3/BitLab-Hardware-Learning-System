import test from 'node:test'
import assert from 'node:assert/strict'
import { applyBackup, restoredStudy, repairProgress, repairStudy } from '../src/recovery.ts'
import { parseBackup, progressOK } from '../src/backup.ts'
import { newStudy, studyOK } from '../src/advanced/study.ts'
import { initialPipe } from '../src/pipeline.ts'
import { newServing } from '../src/serving.ts'
import { newWorkbook } from '../src/diagnosis/workbook.ts'
import { defaults } from '../src/model.ts'
import { presets } from '../src/circuit.ts'

const blank = () => defaults.map((v) => ({ v, tasks: 0, quiz: 0, miss: [0, 0, 0], tab: 1, visited: false }))
const snapshot = {
  schema: 'bitlab-1',
  revision: 2,
  progress: blank(),
  chapter: 3,
  board: presets[1],
  study: newStudy(),
}
function current() {
  const s = {
    ...newStudy(),
    serving: newServing(),
    pipe: initialPipe,
    workbook: newWorkbook(),
    cleared: { '0-0-0': 2, '1-1-1': 1 },
  }
  s.current = 3
  s.labs.reg.log = [21]
  s.scores[4].tasks = 2
  s.workbook.current = 5
  s.workbook.rows[4].prior = 2
  s.pins = { reg: s.labs.reg }
  assert.ok(studyOK(s))
  return s
}
test('Unversioned backups preserve newer optional modules and complete newer snapshots replace them', () => {
  const s = current()
  const before = structuredClone(s)
  assert.deepEqual(restoredStudy(snapshot, s), newStudy())
  const prior = { ...snapshot }
  delete prior.revision
  const migrated = restoredStudy(prior, s)
  assert.deepEqual(migrated.workbook, s.workbook)
  assert.deepEqual(migrated.serving, s.serving)
  assert.deepEqual(migrated.pipe, s.pipe)
  assert.deepEqual(migrated.pins, s.pins)
  assert.equal(migrated.scores[4].tasks, 0)
  assert.deepEqual(migrated.labs.reg.log, [])
  assert.ok(studyOK(migrated))
  const first = restoredStudy({ ...prior, study: undefined }, s)
  assert.deepEqual(first.cleared, { '1-1-1': 1 })
  assert.deepEqual(first.labs, s.labs)
  assert.deepEqual(s, before)
  assert.throws(() => parseBackup(JSON.stringify({ ...snapshot, revision: 3 })))
  assert.deepEqual(parseBackup(JSON.stringify(snapshot)), snapshot)
})
test('Fault injection at each of four local writes leaves all original keys unchanged', () => {
  const study = current()
  for (const sparse of [false, true])
    for (let fail = 0; fail <= 4; fail++) {
      const data = new Map([
        ['bit', 'progress'],
        ['bit.id', '1'],
        ['bit.runs', 'results'],
      ])
      if (!sparse) {
        data.set('bit.board', 'old')
        data.set('bit.study', 'previous')
      }
      const original = new Map(data)
      let n = 0
      const restore = () =>
        applyBackup(
          {
            getItem: (k) => data.get(k) ?? null,
            removeItem: (k) => data.delete(k),
            setItem: (k, v) => {
              if (++n === fail) throw Error('quota')
              data.set(k, v)
            },
          },
          'bit',
          snapshot,
          study,
        )
      if (fail) {
        assert.throws(restore, /quota/)
        assert.deepEqual(data, original)
      } else {
        assert.deepEqual(restore(), snapshot.study)
        assert.deepEqual(JSON.parse(data.get('bit.board')), snapshot.board)
        assert.deepEqual(JSON.parse(data.get('bit.study')), snapshot.study)
        assert.equal(data.get('bit.runs'), 'results')
      }
    }
})
test('Only local state is salvaged per chapter, lab and case, while malformed external backups are rejected', () => {
  const s = current()
  s.labs.warp.offset = -7
  s.workbook.rows[1].opened = [17]
  s.scores[1].tasks = 8
  s.serving.slots = 0
  s.cleared['bad'] = 1
  const cleaned = repairStudy(s)
  assert.ok(studyOK(cleaned))
  assert.equal(cleaned.current, 3)
  assert.deepEqual(cleaned.labs.reg.log, [21])
  assert.deepEqual(cleaned.pipe, initialPipe)
  assert.equal(cleaned.scores[4].tasks, 2)
  assert.equal(cleaned.scores[1].tasks, 0)
  assert.equal(cleaned.workbook.current, 5)
  assert.equal(cleaned.workbook.rows[4].prior, 2)
  assert.deepEqual(cleaned.workbook.rows[1], newWorkbook().rows[1])
  assert.equal(cleaned.serving, undefined)
  assert.equal(cleaned.cleared['1-1-1'], 1)
  assert.ok(!('bad' in cleaned.cleared))
  assert.throws(() => parseBackup(JSON.stringify({ ...snapshot, study: s })))
  for (const value of [
    undefined,
    null,
    {},
    42,
    '',
    [],
    { scores: [null, {}], labs: 4, pipe: [] },
    { workbook: { rows: [null], current: null } },
  ])
    assert.ok(studyOK(repairStudy(value)))
  const progress = blank()
  progress[1].tasks = 2
  progress[3].v = {}
  progress[5] = null
  const usable = repairProgress(progress, blank())
  assert.ok(progressOK(usable))
  assert.equal(usable[1].tasks, 2)
  assert.deepEqual(usable[3], blank()[3])
  assert.deepEqual(usable[5], blank()[5])
})
