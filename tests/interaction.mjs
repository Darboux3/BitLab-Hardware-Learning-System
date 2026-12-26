import assert from 'node:assert/strict'
import { open, button, click, choose, shown, download, shot, saved } from './browser.mjs'
import { tutorial } from '../src/advanced/explain.ts'
import { topics } from '../src/advanced/course.ts'
import { modelKeys } from '../src/advanced/engine.ts'

const lab = (p, i) => p.locator('.ax-list button').nth(i).click()
const study = (p) => saved(p, '.study')
await open(async (p) => {
  const c = (n) => click(p, n)
  const real = process.env.REAL_CLOCK === '1'
  if (!real) {
    await p.clock.install()
    await p.reload()
  } else p.setDefaultTimeout(7500)
  const advance = (ms) => (real ? p.waitForTimeout(ms) : p.clock.fastForward(ms))
  await c('进阶实验')
  for (const [i, topic] of topics.entries()) {
    await lab(p, i)
    if (i === 1) await c('读完')
    if (i === 4) await p.getByLabel('显卡 GiB').fill('24')
    const before = await study(p)
    await c('播放演示')
    const frames = tutorial(i)
    for (let f = 0; f < frames.length; f++) {
      await p.locator('.ax-caption [role=status]').filter({ hasText: frames[f].caption }).waitFor()
      if (f === 1) {
        await c('学习记录')
        await advance(3500)
        assert.ok((await p.locator('.ax-caption').innerText()).includes(frames[f].caption))
        await c('关闭')
      }
      if (f < frames.length - 1) await advance(2900)
    }
    await button(p, '重新演示').waitFor()
    assert.deepEqual(await study(p), before)
    await c('恢复我的设置')
    assert.deepEqual(await study(p), before)
    await c('固定对照')
    const base = await study(p)
    assert.deepEqual(base.pins[modelKeys[i]], before.labs[modelKeys[i]])
    await c('播放演示')
    await c('暂停演示')
    await c('下一步')
    await c('采用这一步')
    assert.deepEqual((await study(p)).labs[modelKeys[i]], frames[1].patch[modelKeys[i]])
    await c('交换两组')
    assert.deepEqual((await study(p)).labs, before.labs)
    await c('交换两组')
    console.log('Playback isolated and reversible ·', topic.name, frames.length, 'frames')
  }
  const pinned = (await study(p)).pins
  assert.equal(Object.keys(pinned).length, 5)
  await p.reload()
  await c('进阶实验')
  assert.deepEqual((await study(p)).pins, pinned)
  await lab(p, 1)
  await c('逐行')
  await c('读完')
  assert.match(await p.locator('.ax-compare p').innerText(), /少读 768 B/)
  await p.evaluate(() => scrollTo(0, 0))
  await shot(p, 'matrix-diff')
  await c('连续读')
  await p.waitForFunction(() => Number(document.querySelector('.step-range input').value) > 0)
  assert.ok((await study(p)).labs.matrix.step < 64)
  await c('暂停读取')
  const step = (await study(p)).labs.matrix.step
  await advance(3000)
  assert.equal((await study(p)).labs.matrix.step, step)
  await c('连续读')
  await c('读取元素 64')
  await advance(300)
  assert.equal((await study(p)).labs.matrix.step, 64)
  await c('取消固定')
  assert.equal(await p.locator('.ax-compare').count(), 0)
  await c('播放演示')
  await c('暂停演示')
  await c('下一步')
  await c('读下一个')
  assert.equal((await study(p)).labs.matrix.step, tutorial(1)[1].patch.matrix.step + 1)
  await lab(p, 4)
  const budget = (await study(p)).labs.budget
  await c('播放演示')
  await c('学习课堂')
  await c('进阶实验')
  assert.deepEqual((await study(p)).labs.budget, budget)
  // Finish all clock manipulation before downloads. Edge may leave a download target open.
  await lab(p, 1)
  await c('固定对照')
  for (const [i, topic] of topics.entries()) {
    await lab(p, i)
    assert.ok((await download(p, '导出对照笔记')).includes(topic.title))
  }
  await c('设置')
  const exported = JSON.parse(await download(p, '导出备份'))
  assert.equal(Object.keys(exported.study.pins).length, 5)
  assert.deepEqual(exported.study.pins, (await study(p)).pins)
  await c('关闭')
  console.log('Continue from demo, switch pages, pin backup and automatic reading passed')
})

await open(async (p) => {
  await click(p, '进阶实验')
  await lab(p, 1)
  const key = (k) => p.keyboard.press(k)
  const focus = () => p.evaluate(() => document.activeElement.getAttribute('aria-label'))
  await button(p, '跳到讲解和挑战').focus()
  await key('Enter')
  await p.waitForFunction(() => document.activeElement.id === 'lab-guide')
  await button(p, '读取元素 1').focus()
  await key('ArrowDown')
  assert.equal(await focus(), '读取元素 9')
  await key('ArrowRight')
  await key('Enter')
  assert.equal((await study(p)).labs.matrix.step, 10)
  await key('End')
  await key('Enter')
  assert.equal((await study(p)).labs.matrix.step, 64)
  await key('Tab')
  assert.ok(!(await p.evaluate(() => document.activeElement.closest('.access-map') !== null)))
  await lab(p, 3)
  await choose(p, '步长', 8)
  assert.equal(
    await p
      .locator('.ax-choices [aria-pressed=true]')
      .last()
      .evaluate((n) => getComputedStyle(n).backgroundColor),
    'rgb(32, 57, 75)',
  )
  await button(p, '线程编号 0').focus()
  await key('ArrowDown')
  await key('Enter')
  assert.equal((await study(p)).labs.warp.lane, 16)
  await key('Tab')
  assert.equal(await focus(), '查看内存段 16')
  await key('End')
  await key('Enter')
  assert.equal((await study(p)).labs.warp.lane, 31)
  await choose(p, '线程数', 8)
  assert.equal((await study(p)).labs.warp.lane, 7)
  console.log('Keyboard shortcuts and grid navigation passed')
})
await open(
  async (p) => {
    const c = (n) => button(p, n).tap()
    await c('进阶实验')
    const nav = p.locator('.ax-quick')
    await p.locator('.ax-list button').nth(1).tap()
    await button(nav, '挑战').tap()
    await p.waitForFunction(() => document.activeElement.id === 'lab-guide')
    await c('回到任务起点')
    await p.waitForFunction(() => document.activeElement.id === 'lab-panel')
    const rect = await p.locator('.ax-machine').boundingBox()
    assert.ok(rect.y >= 0 && rect.y < 550)
    await c('读完')
    await nav.locator('.ax-goal').filter({ hasText: '可验证' }).tap()
    await c('验证挑战')
    await shown(p, '挑战成功！')
    await c('下一项挑战')
    await c('逐行')
    await c('读完')
    await nav.locator('.ax-goal').filter({ hasText: '可验证' }).tap()
    await c('验证挑战')
    assert.equal((await study(p)).scores[1].tasks, 2)
    for (const width of [390, 320]) {
      await p.setViewportSize({ width, height: 740 })
      for (let i = 0; i < 5; i++) {
        await lab(p, i)
        if (width === 390) await c('固定对照')
        await button(nav, '操作台').tap()
        await p.waitForFunction(() => document.activeElement.id === 'lab-panel')
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        const clipped = await p.locator('.ax-lab button:not(.ax-skip)').evaluateAll((nodes) =>
          nodes
            .filter((el) => {
              const r = el.getBoundingClientRect(),
                b = el.closest('.ax-lab').getBoundingClientRect()
              return (
                r.width && (r.left < b.left || r.right > b.right + 1 || el.scrollWidth - el.clientWidth > 2)
              )
            })
            .map((n) => n.textContent),
        )
        assert.deepEqual(clipped, [], width + ' ' + i + ' ' + clipped)
      }
    }
    console.log('Touch task flow, compact navigation and pin layouts passed')
  },
  { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
)
