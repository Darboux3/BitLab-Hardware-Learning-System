import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir, stat } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { course } from '../src/course.ts'
import { topics } from '../src/advanced/course.ts'
import { files } from '../src/diagnosis/cases.ts'
import { parseTrace, unit } from '../src/trace.ts'
import { exampleCSV, parseTimings } from '../src/timings.ts'

const text = async (p) => (await readFile(p, 'utf8')).replace(/\r\n/g, '\n')
test('README course counts, local Markdown links, preview images and chapter anchors match the release', async () => {
  const readme = await text('README.md'),
    lessons = [...course, ...topics]
  const count = (k) => lessons.reduce((n, l) => n + l[k].length, 0)
  for (const label of [
    course.length + ' 章主线',
    topics.length + ' 站进阶',
    count('tasks') + ' 项动手任务',
    count('quiz') + ' 道题',
    files.length + ' 个诊断情形',
  ])
    assert.ok(readme.includes(label), label)
  const chapters = (await readdir('docs')).filter((f) => f.endsWith('.md')).map((f) => 'docs/' + f)
  for (const file of ['README.md', ...chapters]) {
    const md = await text(file)
    const refs = [...md.matchAll(/\]\(([^)\n]+)\)|(?:href|src|srcset)="([^"]+)"/g)]
    for (const match of refs) {
      const ref = match[1] ?? match[2]
      if (/^https?:/.test(ref)) continue
      const [rel, hash] = ref.split('#')
      const target = rel ? resolve(dirname(file), decodeURIComponent(rel)) : file
      assert.ok(await stat(target), file + ' → ' + ref)
      if (hash) assert.ok((await text(target)).includes('## ' + decodeURIComponent(hash)), file + ' → ' + ref)
    }
  }
})
test('Both documented CSV examples still import and produce the stated numbers', async () => {
  const md = await text('docs/measurement.md')
  const blocks = [...md.matchAll(/```csv\n([^`]*)```/g)]
  assert.equal(blocks.length, 2)
  const timing = blocks[0][1].trim()
  assert.equal(timing, exampleCSV)
  assert.equal(parseTimings(timing).rounds, 5)
  const t = parseTrace(blocks[1][1])
  assert.deepEqual(
    [t.elapsed, t.work, t.wait, t.parallel].map((n) => n / unit),
    [8, 11, 5, 3],
  )
})
