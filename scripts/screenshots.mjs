import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ channel: process.env.BROWSER || 'chrome' })
const errors = []
try {
  await mkdir('docs/images', { recursive: true })
  const page = await browser.newPage({
    viewport: { width: 1344, height: 960 },
    offline: true,
    reducedMotion: 'reduce',
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(4000)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const capture = async (name, selector) => {
    await page.mouse.move(0, 0)
    await page.evaluate(async () => {
      window.scrollTo(0, 0)
      await document.fonts.ready
    })
    const section = page.locator(selector)
    const box = await section.boundingBox()
    assert.ok(box)
    const height = Math.ceil(box.y + box.height) + 12
    await page.screenshot({
      path: 'docs/images/' + name + '.png',
      animations: 'disabled',
      fullPage: true,
      clip: {
        x: 0,
        y: 0,
        width: 1344,
        height: Math.min(height, await page.evaluate(() => document.documentElement.scrollHeight)),
      },
    })
  }
  await page.goto(pathToFileURL('硬件实验室.html').href)
  await page.locator('.lab').waitFor()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: '课堂预览.png', animations: 'disabled' })
  await page.setViewportSize({ width: 1344, height: 960 })
  await click('电路工坊')
  await click('半加器')
  await page.locator('.matrix button').last().click()
  await page.getByText('半加器已验证', { exact: true }).waitFor()
  await capture('half-adder', '.work-grid')
  await click('本机实测')
  await click('评估我的程序')
  await capture('planner', '.plan-grid')
  await click('用计时复核估算')
  await click('载入教学计时')
  await capture('verification', '.tc-layout')
  await click('拆解多出的 31 ms')
  await page.locator('.tl-summary strong').filter({ hasText: '72 ms' }).waitFor()
  await capture('trace', '.tl-layout')
  await click('进阶实验')
  await page.locator('.ax-list button').nth(1).click()
  await click('读完')
  await click('固定对照')
  await click('逐行')
  await click('读完')
  assert.match(await page.locator('.ax-compare p').innerText(), /少读 768 B/)
  await capture('matrix', '.ax-layout')
  await click('知识手册')
  await click('CPU 流水线')
  await click('查看第 4 拍')
  await page.locator('.pipe-belt .bubble').waitFor()
  await capture('pipeline', '.pipe-layout')
  await click('知识手册')
  await click('推理调度实验')
  await click('跳到接收时刻')
  await page.locator('.sv-event').filter({ hasText: 'A 暂停生成' }).waitFor()
  await capture('inference', '.sv-compare')
  await click('本机实测')
  await click('线程扩展曲线')
  await click('数组求和')
  await click('查看 8 个 Worker')
  await page.locator('.sc-label').filter({ hasText: '合成数据' }).waitFor()
  await capture('scaling', '.sc-layout')
  await click('本机实测')
  await click('CPU 热点分析')
  await page.locator('.hp-meta').filter({ hasText: '合成数据' }).waitFor()
  await capture('profile', '.hp-layout')
  await click('验证查表优化')
  await capture('tone', '.tn-grid')
  await click('本机实测')
  await click('性能诊断实战')
  await click('把整帧交给 GPU')
  await click('记录猜想，查看证据')
  await click('查看CPU 全程耗时')
  await click('查看GPU 整帧轨迹')
  assert.equal(await page.locator('.dx-data').count(), 2)
  await capture('diagnosis', '.dx-evidence')
  assert.deepEqual(errors, [])
  console.log('README screenshots regenerated from the offline app.')
} finally {
  await browser.close()
}
