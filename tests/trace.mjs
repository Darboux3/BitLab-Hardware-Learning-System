import assert from 'node:assert/strict'
import { open, click, button, shown, download, shot } from './browser.mjs'
import { pictureExample } from '../examples/measure-program.mjs'
import { traceHeader, parseTrace, spanMS, unit } from '../src/trace.ts'

const sample = await pictureExample(true)
await open(async (p) => {
  const go = (name) => click(p, name)
  const field = (label) => p.getByLabel(label, { exact: true })
  const total = async () => p.locator('.tl-summary strong').innerText()
  const pos = () => field('时间线位置').inputValue().then(Number)
  await go('本机实测')
  await go('评估我的程序')
  for (const [label, num] of Object.entries({
    热点耗时: 0.3,
    全程耗时: 0.3,
    热点内可并行比例: 0,
    新增开销: 0,
    'GPU 计算': 0.1,
    启动等额外开销: 0.2,
    总传输量: 0,
  })) {
    await field(label).fill(String(num))
  }
  assert.match(
    await p.locator('.prediction .response strong').innerText(),
    /CPU 单线程 与 CPU 多线程 与 GPU 含往返 最快/,
  )
  await go('用计时复核估算')
  await go('载入教学计时')
  await go('拆解多出的 31 ms')
  assert.equal(await total(), '72 ms')
  assert.match(await p.locator('.tl-focus p').innerText(), /其中 51 ms/)
  await shot(p, 'time-axis')
  await go('传输 · 上传 · 18 ms')
  assert.equal(await pos(), 22 * unit)
  await go('下一区间')
  assert.equal(await pos(), 31 * unit)
  await go('上一区间')
  assert.equal(await pos(), 13 * unit)
  await field('时间线位置').press('Home')
  assert.equal(await pos(), 0)
  await field('时间线位置').press('ArrowRight')
  assert.equal(await pos(), 12 * unit)
  await field('选看阶段').selectOption({ label: '主线程 · 提交 · 1 ms' })
  assert.equal(await pos(), 12.5 * unit)
  await go('播放时间线')
  await p.waitForFunction(() => Number(document.querySelector('.tl-scrub input').value) > 13000000)
  await go('设置')
  const paused = await pos()
  await p.waitForTimeout(170)
  assert.equal(await pos(), paused)
  await go('关闭')
  await go('暂停时间线')
  await go('计算用时减半')
  assert.equal(await total(), '67 ms')
  await go('恢复预计传输')
  assert.equal(await total(), '41 ms')
  await go('CPU 分工')
  assert.equal(await total(), '52 ms')
  await go('A 用时减半')
  assert.equal(await total(), '52 ms')
  await go('D 用时减半')
  assert.equal(await total(), '50 ms')
  await go('重新均分')
  assert.equal(await total(), '48 ms')
  assert.match(await download(p, '导出时间线笔记'), /合成教学数据 · CPU 分工 · 重新均分/)
  await go('2 复核计时')
  await go('退出示例')
  const raw = field('逐轮计时表')
  const timing = 'single_ms,multi_ms\n' + '13,5\n'.repeat(5)
  await raw.fill(timing)
  for (const box of await p.locator('.tc-check input').all()) await box.check()
  await go('导入分阶段记录')
  assert.equal(await p.locator('.tl-summary').count(), 0)
  const table = field('阶段记录表')
  assert.equal((await download(p, '下载阶段模板')).trim(), traceHeader)
  const file = (data) =>
    field('时间线文件').setInputFiles({ name: 'trace.csv', mimeType: 'text/csv', buffer: Buffer.from(data) })
  await file('\uFEFF' + sample)
  await shown(p, '已载入 5 条轨道，共 6 个阶段。')
  assert.equal(await total(), spanMS(parseTrace(sample).elapsed))
  const report = await download(p, '导出时间线笔记')
  assert.ok(report.includes(sample.trim()))
  assert.match(report, /用户提供的单次记录/)
  await go('2 复核计时')
  assert.equal(await raw.inputValue(), timing)
  await go('3 拆解耗时')
  assert.equal(await table.inputValue(), sample)
  await go('GPU 往返')
  await go('我的时间线')
  assert.equal(await table.inputValue(), sample)
  await file('x'.repeat(65537))
  await p.getByRole('alert').filter({ hasText: '64 KiB' }).waitFor()
  assert.equal(await p.locator('.tl-layout').count(), 0)
  await table.fill(traceHeader + '\nA,work,2,5,work\nA,wait,3,6,wait')
  assert.match(await p.getByRole('alert').innerText(), /第 3 行与第 2 行/)
  assert.equal(await button(p, '导出时间线笔记').count(), 0)
  await go('清空记录')
  await go('1 估算方案')
  assert.equal(await field('热点耗时').inputValue(), '0.3')
  await go('3 拆解耗时')
  await table.fill(sample)
  await go('返回本机实测')
  await go('复核程序计时')
  await go('3 拆解耗时')
  await go('我的时间线')
  assert.equal(await table.inputValue(), '')
  assert.equal(await p.evaluate(() => JSON.stringify(localStorage).includes('start_ms')), false)
  console.log(
    'Trace player, what-if calculations, decimal ties, recorded workers, handoff, reports and local-only inputs passed',
  )
})

await open(
  async (p) => {
    const tap = (name) => button(p, name).tap()
    await tap('本机实测')
    await tap('复核程序计时')
    await tap('3 拆解耗时')
    const raw =
      traceHeader +
      '\nProcessing-thread-999999,Stage-with-a-name-999999,100.000001,100.000002,work\nCPU,同步等待,90,99999999.99,wait'
    for (const source of ['CPU 分工', 'GPU 往返', '我的时间线']) {
      await tap(source)
      if (source === '我的时间线') await p.getByLabel('阶段记录表').fill(raw)
      for (const width of [320, 390, 560, 768, 925, 940, 1024, 1366]) {
        await p.setViewportSize({ width, height: 780 })
        const layout = await p.evaluate(() => {
          const range = document.querySelector('.tl-scrub input').clientWidth
          const overflow = document.documentElement.scrollWidth > innerWidth
          const cut = [
            ...document.querySelectorAll(
              '.tc-toggle button,.tl-source button,.tl-try button,.tl-board,.tl-summary,.tl-scope,.tl-now,.tl-metrics,.tl-axis',
            ),
          ]
            .filter((el) => el.scrollWidth > el.clientWidth + 2)
            .map((el) => el.className || el.innerText)
          return { range, overflow, cut }
        })
        assert.ok(layout.range > 84, JSON.stringify(layout))
        assert.equal(layout.overflow, false)
        assert.deepEqual(layout.cut, [], width + ' ' + source + ' ' + layout.cut)
        if (width === 390) {
          await tap('查看分析')
          await p.waitForFunction(() => document.activeElement.id === 'tl-analysis')
          await tap('回看时间线')
          await p.waitForFunction(() => document.activeElement.id === 'tl-chart')
          if (source === 'CPU 分工') await shot(p, 'trace-phone')
          if (source === '我的时间线') {
            await p.getByLabel('选看阶段').selectOption('0')
            assert.match(await p.locator('.tl-focus p').innerText(), /1.00e-6 ms/)
          }
        }
      }
    }
    console.log('24 touch trace layouts, short events, long stage labels and keyboard alternatives passed')
  },
  { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
)
