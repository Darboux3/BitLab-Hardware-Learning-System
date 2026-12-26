import { open, button, click, download, saved, shot } from './browser.mjs'
import assert from 'node:assert/strict'

await open(async (p) => {
  const c = (n) => click(p, n)
  const pipe = async () => (await saved(p, '.study')).pipe
  await p.clock.install()
  await p.reload()
  await p.locator('.ch').nth(2).click()
  await c('探索 CPU 流水线')
  await c('上移指令 B')
  assert.match(await p.getByRole('alert').innerText(), /B 需要 A 生成的 R1/)
  await c('播放时序')
  await p.clock.fastForward(1150)
  await p.locator('.pipe-board h2').filter({ hasText: '第 02' }).waitFor()
  await c('暂停播放')
  await c('查看第 4 拍')
  assert.ok(await p.locator('.pipe-belt .bubble').count())
  await c('查看阶段 访存')
  assert.match(await p.locator('.pipe-say').innerText(), /访存 MEM/)
  await c('查看阶段 访存')
  await shot(p, 'pipeline-stall')
  await c('运行到底')
  assert.equal((await pipe()).seen, 1)
  await p.getByRole('switch', { name: '结果转发' }).click()
  await c('查看第 5 拍')
  assert.match(await p.locator('.pipe-say').innerText(), /R1 = 7/)
  await c('运行到底')
  assert.equal((await pipe()).seen, 3)
  await c('上移指令 C')
  await c('运行到底')
  assert.equal((await pipe()).seen, 7)
  assert.equal((await pipe()).cycle, 8)
  assert.equal((await pipe()).order, 'ACBD')
  assert.equal(await p.locator('.pipe-registers b').last().innerText(), '16')
  await p.locator('.pipe-goals .response').waitFor()
  await c('设置')
  assert.equal(JSON.parse(await download(p, '导出备份')).study.pipe.seen, 7)
  await c('关闭')
  await p.reload()
  await c('知识手册')
  await c('CPU 流水线')
  await p.locator('.pipe-goals .response').waitFor()
  for (const width of [1440, 1024, 945, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 760 })
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    if (width < 900) {
      await c('调度指令')
      assert.ok((await p.locator('.pipe-console').boundingBox()).y >= 50)
      await c('查看时序')
      assert.ok((await p.locator('.pipe-board').boundingBox()).y >= 50)
    }
  }
  await c('恢复原始配置')
  const stageNames = await p.locator('.pipe-time tbody tr').first().locator('td small').allTextContents()
  assert.deepEqual(stageNames, ['取', '译', '执', '访', '写'])
  await c('第 03 章 · CPU 指令')
  await p.locator('.ch').nth(3).click()
  for (const [pattern, step, kind] of [
    ['顺序读', 9, '首次未命中'],
    ['跨步读', 5, '容量未命中'],
    ['同槽读', 3, '冲突未命中'],
  ]) {
    await c(pattern)
    await c('演示步骤 ' + step)
    assert.match(await p.locator('.caption').innerText(), new RegExp(kind))
    assert.match(await p.locator('.meter-main').innerText(), new RegExp(kind))
    await c('关闭演示说明')
  }
  await c('读完')
  await p.reload()
  assert.deepEqual((await saved(p))[3].v, { pattern: 3, step: 16 })
  assert.match(await p.locator('.telemetry').innerText(), /176 拍/)
  console.log(
    'CPU pipeline: unsafe order rejected, 12→9→8 cycles, result 16, timing controls, saved goals and cache labels passed',
  )
})
