import { open, click, button, choose, download, shot } from './browser.mjs'
import assert from 'node:assert/strict'
await open(async (p) => {
  const c = (n) => click(p, n)
  await c('本机实测')
  await c('CPU 热点分析')
  await c('16×')
  const prev = await p.locator('.hp-numbers strong').allTextContents()
  await c('验证查表优化')
  const curve = p.locator('.tn-curve code')
  assert.equal(await curve.innerText(), 'table[64] = 84')
  await choose(p, '调色指数', '0.5')
  assert.equal(await curve.innerText(), 'table[64] = 128')
  await p.getByLabel('输入灰度', { exact: true }).press('End')
  assert.equal(await curve.innerText(), 'table[255] = 255')
  await p.getByLabel('对比输入输出').press('Home')
  assert.equal(await p.locator('.tn-image b').first().isVisible(), false)
  await p.locator('.tn-image canvas').click({ position: { x: 3, y: 3 } })
  assert.notEqual(await curve.innerText(), 'table[255] = 255')
  await choose(p, '调色指数', '0.8')
  await choose(p, '每帧像素数', '1,048,576')
  await c('实测三种实现')
  await c('停止调色实测')
  assert.equal(await p.locator('.tn-results').count(), 0)
  assert.match(await p.locator('.tn-test [role=status]').innerText(), /已停止/)
  await choose(p, '每帧像素数', '64')
  await c('实测三种实现')
  await p.locator('.tn-results').waitFor({ timeout: 30000 })
  assert.equal(await p.locator('.tn-bar').count(), 3)
  await p.locator('.tn-results summary').click()
  const csv = await download(p, '导出调色 CSV')
  const lines = csv
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((l) => l.split(','))
  assert.equal(lines.length, 6)
  assert.equal(new Set(lines.map((row) => row[3])).size, 6)
  for (const row of lines) {
    assert.equal(+row[0], 64)
    assert.equal(+row[1], 0.8)
    assert.ok(+row[4] > 0)
    assert.ok(row.slice(5, 8).every((n) => Number.isFinite(+n) && +n >= 0))
    assert.equal(row[8], '一致')
  }
  await shot(p, 'tone')
  for (const width of [1440, 1024, 926, 768, 600, 390, 320]) {
    await p.setViewportSize({ width, height: 754 })
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.deepEqual(
      await p
        .locator('.tn-grid button,.tn-code code,.hp-info button')
        .evaluateAll((nodes) =>
          nodes.filter((n) => n.scrollWidth > n.clientWidth + 2).map((n) => n.innerText),
        ),
      [],
    )
  }
  await choose(p, '每帧像素数', '4,096')
  assert.equal(await button(p, '导出调色 CSV').count(), 0)
  await c('实测三种实现')
  await c('采样与火焰图')
  assert.deepEqual(await p.locator('.hp-numbers strong').allTextContents(), prev)
  await c('知识手册')
  await p.getByLabel('搜索知识').fill('LUT')
  await p.locator('.search-result').first().click()
  await p.locator('.tn-test').waitFor()
  await c('实测三种实现')
  await p.locator('.tn-results').waitFor({ timeout: 30000 })
  console.log(
    'Tone: checked 3 implementations, stopped trial, independent profiles, CSV and 7 widths',
    await p.locator('.tn-bar b').allTextContents(),
  )
})
