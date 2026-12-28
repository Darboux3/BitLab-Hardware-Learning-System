import assert from 'node:assert/strict'
import { open, click, choose, saved, download } from './browser.mjs'

await open(async (p) => {
  const c = (n) => click(p, n)
  const load = async (buffer) =>
    p
      .getByLabel('备份文件')
      .setInputFiles({ name: 'prev.json', mimeType: 'application/json', buffer: Buffer.from(buffer) })
  await c('设置')
  const clean = await download(p, '导出备份')
  assert.equal(JSON.parse(clean).revision, 2)
  await c('关闭')
  await c('进阶实验')
  await c('走半拍')
  await c('知识手册')
  await c('推理调度实验')
  await c('显存紧张')
  await c('本机实测')
  await c('性能诊断实战')
  await choose(p, '初步猜想', '暂时无法判断')
  await c('记录猜想，查看证据')
  await c('查看GPU 整帧轨迹')
  await c('设置')
  const good = await download(p, '导出备份')
  const old = JSON.parse(good)
  delete old.revision
  delete old.study.serving
  delete old.study.workbook
  old.study.scores[2].tasks = 2
  old.progress[1].tasks = 3
  await load(JSON.stringify(old))
  await p.getByText('这是旧版备份', { exact: false }).waitFor()
  await c('确认恢复')
  const study = await saved(p, '.study')
  assert.equal(study.scores[2].tasks, 2)
  assert.deepEqual(study.workbook.rows[0].opened, [2])
  assert.equal(study.serving.jobs[0].prompt, 4080)
  const stored = await p.evaluate(() => {
    const k = 'bitlab.course.1'
    const progress = JSON.parse(localStorage.getItem(k)),
      s = JSON.parse(localStorage.getItem(k + '.study'))
    progress[2].v = null
    s.serving.slots = -1
    localStorage.setItem(k, JSON.stringify(progress))
    localStorage.setItem(k + '.study', JSON.stringify(s))
    return { progress: JSON.stringify(progress), study: JSON.stringify(s) }
  })
  await p.reload()
  await p.locator('.repair-notice').waitFor()
  const repaired = await saved(p, '.study')
  assert.deepEqual(repaired.workbook, study.workbook)
  assert.equal(repaired.serving, undefined)
  assert.equal(repaired.scores[2].tasks, 2)
  assert.equal((await saved(p))[1].tasks, 3)
  assert.deepEqual(repaired.labs.reg.log, [21])
  assert.deepEqual(JSON.parse(await download(p, '另存原始记录')), stored)
  await c('知道了')
  await p.reload()
  assert.equal(await p.locator('.repair-notice').count(), 0)
  await c('设置')
  await load(clean)
  const snapshot = async () => p.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()))
  const original = await snapshot()
  await p.evaluate(() => {
    const write = Storage.prototype.setItem
    let fail = true
    Storage.prototype.setItem = function (k, v) {
      if (k === 'bitlab.course.1' && fail) {
        fail = false
        throw new DOMException('Simulated quota exceeded', 'QuotaExceededError')
      }
      write.call(this, k, v)
    }
  })
  await c('确认恢复')
  await p.getByText('本地存储不可用，恢复失败。').waitFor()
  assert.equal(await snapshot(), original)
  await c('确认恢复')
  assert.deepEqual(await saved(p, '.study'), JSON.parse(clean).study)
  await c('设置')
  await load(good)
  await c('确认恢复')
  await p.reload()
  assert.deepEqual(await saved(p, '.study'), JSON.parse(good).study)
  assert.deepEqual(await saved(p), JSON.parse(good).progress)
})
console.log(
  'Local progress: older and current backups, recoverable damage, raw record export, quota rollback and retry passed',
)
