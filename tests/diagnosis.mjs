import { open, click, button, choose, download, saved, shot } from './browser.mjs'
import assert from 'node:assert/strict'
import { files } from '../src/diagnosis/cases.ts'
import { toolNames } from '../src/resources.ts'
import { clearedCount } from '../src/diagnosis/workbook.ts'

await open(async (p) => {
  const c = (n) => click(p, n)
  const book = async () => (await saved(p, '.study')).workbook
  const select = async (name, i) =>
    p.getByRole('group', { name, exact: true }).locator('button').nth(i).click()
  const checkFit = async () => {
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.deepEqual(
      await p
        .locator('.dx-lab button,.dx-code code')
        .evaluateAll((nodes) =>
          nodes.filter((n) => n.scrollWidth > n.clientWidth + 2).map((n) => n.innerText),
        ),
      [],
    )
  }
  await c('本机实测')
  await c('性能诊断实战')
  assert.ok(await button(p, '导出复盘').isDisabled())
  assert.equal(await p.locator('.dx-data').count(), 0)
  assert.ok(await button(p, '查看CPU 全程耗时').isDisabled())
  await choose(p, '初步猜想', '暂时无法判断')
  await c('记录猜想，查看证据')
  await c('查看设备标称峰值')
  await c('查看主线程提交时间')
  assert.ok(await button(p, '提交诊断').isDisabled())
  await select('最终决策', 0)
  await select('验证方法', 0)
  await c('提交诊断')
  assert.match(await p.locator('.dx-review h2').innerText(), /0 \/ 4/)
  assert.equal(clearedCount(await book()), 0)
  await c('重新诊断')
  const targets = {
    timings: '.tc-toggle',
    scale: '.sc-layout',
    matrix: '.ax-lab-1',
    profile: '.hp-layout',
    inference: '.sv-grid',
  }
  for (let i = 0; i < files.length; i++) {
    const f = files[i]
    const width = [1366, 1181, 1024, 882, 870, 768, 590, 390, 360, 320][i]
    await p.setViewportSize({ width, height: 760 })
    assert.equal((await book()).current, i)
    assert.equal(await p.locator('.dx-data').count(), 0)
    await checkFit()
    await select('初步猜想', (f.answer + 1) % 3)
    await c('记录猜想，查看证据')
    const extra = f.probes.findIndex((_, k) => !f.key.includes(k))
    for (const k of [extra, ...f.key]) await c('查看' + f.probes[k].title)
    await c('引用' + f.probes[f.key[1]].title)
    assert.deepEqual((await book()).rows[i].cited, f.key)
    await c('取消引用' + f.probes[f.key[1]].title)
    assert.ok(await button(p, '做出判断').isDisabled())
    await c('引用' + f.probes[f.key[1]].title)
    await c('做出判断')
    await select('最终决策', f.answer)
    if (!i) {
      await shot(p, 'diagnosis')
      const snapshot = await book()
      await p.reload()
      await c('本机实测')
      await c('性能诊断实战')
      assert.deepEqual(await book(), snapshot)
    }
    await select('验证方法', f.method)
    await checkFit()
    await c('提交诊断')
    assert.equal(await p.locator('.dx-data').count(), 4)
    assert.match(await p.locator('.dx-review h2').innerText(), /诊断通过/)
    assert.equal(clearedCount(await book()), i + 1)
    await checkFit()
    if (i % 2 === 0) {
      await click(p.locator('.dx-review'), toolNames[f.practice])
      await p.locator(targets[f.practice]).first().waitFor()
      await p.locator('.dx-return').click()
      assert.equal((await book()).current, i)
      assert.match(await p.locator('.dx-review h2').innerText(), /诊断通过/)
    }
    if (i < 9) await c('下一情形')
  }
  assert.match(await p.locator('.dx-all').innerText(), /均已通过/)
  const markdown = await download(p, '导出复盘')
  assert.match(markdown, /通过 10 \/ 10/)
  assert.equal((markdown.match(/^## /gm) || []).length, 10)
  await c('重新诊断')
  assert.equal(clearedCount(await book()), 10)
  await p.setViewportSize({ width: 1366, height: 768 })
  await c('设置')
  const data = JSON.parse(await download(p, '导出备份'))
  const restore = async (backup) =>
    p
      .getByLabel('备份文件')
      .setInputFiles({
        name: 'practice.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(backup)),
      })
  const invalid = structuredClone(data)
  invalid.study.workbook.rows[0].best.cited = [1, 1]
  await restore(invalid)
  await p.getByText('无法识别这份备份', { exact: false }).waitFor()
  assert.equal(await button(p, '确认恢复').count(), 0)
  await c('重置课程进度')
  await c('确认清空')
  assert.equal((await saved(p, '.study')).workbook, undefined)
  await c('设置')
  await restore(data)
  await c('确认恢复')
  assert.deepEqual(await book(), data.study.workbook)
  await c('学习记录')
  await p.locator('.extra-menu button').filter({ hasText: '性能诊断实战' }).click()
  assert.match(await p.locator('.dx-tally').innerText(), /10 \/ 10/)
  for (const [key, selector] of [
    ['热点函数', '.hp-layout'],
    ['线程扩展', '.sc-layout'],
    ['TTFT', '.sv-grid'],
    ['判断瓶颈', '.dx-layout'],
    ['并发轨迹', '.tc-toggle'],
    ['矩阵转置', '.ax-lab-1'],
  ]) {
    await c('知识手册')
    await p.getByLabel('搜索知识').fill(key)
    await p.locator('.search-result').first().click()
    await p.locator(selector).first().waitFor()
    if (key === '并发轨迹') assert.equal(await p.locator('.planner h1').innerText(), '拆解一次运行')
  }
})
console.log(
  'Diagnosis: 10 cases, 10 widths, scoring, incorrect guesses, evidence revisions, navigation, saved drafts, imports and export passed',
)
