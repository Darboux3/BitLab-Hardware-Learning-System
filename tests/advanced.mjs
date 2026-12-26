import assert from 'node:assert/strict'
import { bank } from '../src/advanced/study.ts'
import { topics } from '../src/advanced/course.ts'
import { open, button, click, choose, shown, download, shot, saved } from './browser.mjs'

const lab = (p, id) => p.locator('.ax-list button').nth(id).click()
const pane = (p, id) => p.locator('.ax-guide .tabs button').nth(id).click()
const grade = async (p, k) => {
  await p.locator('.options button').nth(k).click()
  await click(p, '提交答案')
}
const solve = async (p, i, j) => {
  const c = (n) => click(p, n)
  const pick = (name, n) => choose(p, name, n)
  const run = async (names) => {
    for (const name of names) await c(name)
  }
  const steps = (s) => run([...s].map((letter) => '推进线程 ' + letter))
  const solutions = [
    [
      () => c('走半拍'),
      () => run([...[8, 4, 2, 1].map((n) => 'D 权重 ' + n), '走半拍']),
      () => run(['写使能', '走半拍']),
    ],
    [
      () => c('读完'),
      () => run(['逐行', '读完']),
      async () => {
        await pick('缓存行数', 4)
        await c('读完')
      },
    ],
    [
      () => steps('ABABAB'),
      async () => {
        await c('互斥锁')
        await c('推进线程 B')
        assert.ok(await button(p, '推进线程 A').isDisabled())
        await steps('BBAAA')
      },
      async () => {
        await c('原子加')
        await steps('AB')
      },
    ],
    [() => pick('步长', 8), () => run(['偏移加一', '线程编号 7']), () => c('偏移减一')],
    [() => c('8K'), () => pick('权重位宽', 8), () => p.getByLabel('并发序列', { exact: true }).fill('7')],
  ]
  await solutions[i][j]()
}

async function labs(p) {
  await click(p, '随堂测验')
  await grade(p, (bank[0].content[2] + 1) % 3)
  await shown(p, '再想一想')
  await click(p, '进阶实验')
  for (const [i, topic] of topics.entries()) {
    await lab(p, i)
    assert.equal(await p.locator('.ax-lab').count(), 1)
    assert.equal(await p.locator('.ax-reading').count(), 1)
    await shown(p, topic.title)
    await click(p, '播放演示')
    await click(p, '暂停演示')
    await click(p, '下一步')
    await click(p, '上一步')
    await click(p, '关闭演示说明')
    await pane(p, 1)
    await click(p, '回到任务起点')
    for (const [j, task] of topic.tasks.entries()) {
      await shown(p, task.title)
      await click(p, '验证挑战')
      await p.locator('.ax-guide .response.caution').waitFor()
      await click(p, '给我一点提示')
      await shown(p, task.hint)
      await solve(p, i, j)
      await click(p, '验证挑战')
      await shown(p, '挑战成功！')
      assert.equal((await saved(p, '.study')).scores[i].tasks, j + 1)
      await click(p, j === 2 ? '完成挑战' : '下一项挑战')
    }
    await click(p, '开始小测')
    for (const [k, q] of topic.quiz.entries()) {
      await shown(p, q[0])
      if (k === 0) {
        await grade(p, (q[2] + 1) % 3)
        await shown(p, '再想一想')
        await click(p, '再试一次')
      }
      await grade(p, q[2])
      await shown(p, '答对了！')
      await click(p, k ? '完成小测' : '下一题')
    }
    await shown(p, '进阶实验完成！')
    console.log('Completed all challenges and quizzes · ' + topic.name)
  }
  const study = await saved(p, '.study')
  assert.ok(study.scores.every((s) => s.tasks === 3 && s.quiz === 2 && s.miss[0] === 1))
  assert.equal(study.labs.budget.batch, 7)
  const batch = p.getByLabel('并发序列', { exact: true })
  await batch.fill('0')
  assert.equal(await batch.getAttribute('aria-invalid'), 'true')
  await batch.blur()
  assert.equal(await batch.inputValue(), '7')
  await p.reload()
  await click(p, '进阶实验')
  assert.deepEqual(await saved(p, '.study'), study)
}
async function review(p) {
  await click(p, '学习记录')
  await click(p, '复习站 · 待重练 6 题')
  await shot(p, 'review')
  await click(p, '开始重练 · 5 题')
  for (let i = 0; i < 5; i++) {
    const title = await p.locator('.recall-sheet h2').innerText()
    const q = bank.find((row) => row.content[0] === title)
    assert.ok(q)
    const opts = await p.locator('.options button span').allTextContents()
    const right = opts.indexOf(q.content[1][q.content[2]])
    assert.ok(right !== -1 && right !== q.content[2])
    await grade(p, i === 1 ? (right + 1) % 3 : right)
    if (i === 1) await p.locator('.recall-note').waitFor()
    await click(p, i === 4 ? '查看结果' : '下一题')
  }
  await shown(p, '本轮答对 4 / 5 题')
  const s = await saved(p, '.study')
  assert.equal(Object.keys(s.cleared).length, 4)
  assert.equal(s.scores[0].miss[0], 2)
  assert.equal((await saved(p))[0].quiz, 0)
  await click(p, '返回复习站')
  await click(p, '混合自测 · 5 题')
  await click(p, '返回复习站')
  await p.locator('.recall-item .link').first().click()
  await shown(p, topics[0].title)
  assert.equal(await p.locator('.ax-guide .tabs button').first().getAttribute('aria-pressed'), 'true')
  await click(p, '知识手册')
  await p.getByLabel('搜索知识').fill('GQA')
  await p.locator('.search-result').first().click()
  await shown(p, topics[4].title)
  await click(p, '关联主线 · 第 07 章')
  await click(p, topics[4].name)
  await shown(p, topics[4].title)
  console.log('Review, knowledge search, linked chapters and retained completion passed')
}
async function backups(p) {
  await click(p, '设置')
  const snap = JSON.parse(await download(p, '导出备份'))
  const load = async (data) =>
    p.getByLabel('备份文件').setInputFiles({
      name: 'data.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(data)),
    })
  const broken = structuredClone(snap)
  broken.study.labs.counter = { mode: 1, order: 'BA' }
  await load(broken)
  await p.getByText('无法识别这份备份', { exact: false }).waitFor()
  assert.equal(await button(p, '确认恢复').count(), 0)
  assert.deepEqual(await saved(p, '.study'), snap.study)
  const prev = { ...snap }
  delete prev.study
  await load(prev)
  await p.getByText('这是旧版备份', { exact: false }).waitFor()
  await click(p, '确认恢复')
  const updated = await saved(p, '.study')
  assert.deepEqual(updated.scores, snap.study.scores)
  assert.deepEqual(updated.labs, snap.study.labs)
  assert.equal(Object.keys(updated.cleared).length, 3)
  await click(p, '设置')
  await click(p, '重置课程进度')
  await click(p, '确认清空')
  assert.ok((await saved(p, '.study')).scores.every((s) => s.tasks === 0 && s.quiz === 0))
  await click(p, '设置')
  await load(snap)
  await click(p, '确认恢复')
  assert.deepEqual(await saved(p, '.study'), snap.study)
  assert.deepEqual(await saved(p), snap.progress)
  console.log('Export, old and new restore, invalid file, progress reset passed')
}
async function fit(p) {
  await click(p, '进阶实验')
  for (const width of [1440, 1024, 901, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 820 })
    for (let i = 0; i < 5; i++) {
      await lab(p, i)
      await pane(p, 0)
      assert.equal(await p.locator('.ax-layout').count(), 1)
      assert.ok(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        width + ' lab ' + i,
      )
      const clipped = await p.locator('.ax-lab button,.ax-guide button').evaluateAll((nodes) =>
        nodes
          .filter((el) => {
            const r = el.getBoundingClientRect(),
              box = el.closest('section,aside').getBoundingClientRect()
            return r.width && (r.left < box.left - 1 || r.right > box.right + 1)
          })
          .map((n) => n.innerText),
      )
      assert.deepEqual(clipped, [], width + ' ' + i + ' ' + clipped)
    }
  }
  console.log('30 layout checks passed')
}
await open(async (p) => {
  await labs(p)
  await review(p)
  await backups(p)
  await fit(p)
})
