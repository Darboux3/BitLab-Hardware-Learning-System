import { open, click, button, saved, download, shot, choose } from './browser.mjs'
import { scaleCSV, scaleOK, dataFor, simulated } from '../src/scaling.ts'
import assert from 'node:assert/strict'

await open(async (p) => {
  const go = (n) => click(p, n)
  const seed = {
    mode: 0,
    n: 2097152,
    workers: 4,
    at: 1_700_000_000_000,
    logical: 8,
    answer: 652617,
    samples: [5, 5.5, 6, 7, 25].map((b, i) => ({ a: [9, 10, 10, 10, 11][i], b })),
  }
  await p.evaluate((r) => {
    localStorage.setItem('bitlab.course.1.runs', JSON.stringify([r]))
    localStorage.setItem('bitlab.course.1.scaling', '[{},null]')
  }, seed)
  await go('本机实测')
  assert.match(await p.locator('.result .response').innerText(), /暂不判断.*\s*.*30%/)
  assert.doesNotMatch(await p.locator('.result .response').innerText(), /速度是/)
  await go('线程扩展曲线')
  assert.equal(await p.locator('.sc-label').innerText(), '教学样例 · 合成数据')
  await go('数组求和')
  await go('查看 8 个 Worker')
  assert.match(await p.locator('.sc-detail').innerText(), /增加/)
  await go('并行效率')
  assert.match(await p.locator('.sc-cards').innerText(), /%/)
  assert.equal((await download(p, '导出曲线 CSV')).trim(), scaleCSV(simulated(1)))
  await go('三角函数')
  await go('839 万')
  await go('实测 4 档线程')
  await go('停止测量')
  assert.match(await p.getByRole('alert').innerText(), /未保存/)
  assert.deepEqual(await saved(p, '.scaling'), [{}, null])
  await go('210 万')
  for (const [i, name] of ['三角函数', '数组求和'].entries()) {
    await go(name)
    await choose(p, '预测用时最短的 Worker 数（可选）', '4')
    if (i) await p.setViewportSize({ width: 390, height: 820 })
    await go('实测 4 档线程')
    await p.locator('.sc-label:not(.demo)').waitFor({ timeout: 45000 })
    const records = await saved(p, '.scaling')
    assert.equal(records.length, i + 1)
    const r = records[0]
    assert.ok(scaleOK(r))
    assert.equal(r.workload, i)
    assert.equal(r.answer, i ? 267386880 : 652617)
    if (i) await p.waitForFunction(() => document.activeElement.classList.contains('sc-target'))
    assert.equal((await download(p, '导出曲线 CSV')).trim(), scaleCSV(r))
    assert.ok((await p.locator('.sc-board').innerText()).includes(dataFor(r).verdict))
  }
  await p.reload()
  await go('本机实测')
  await go('线程扩展曲线')
  assert.equal(await p.locator('.sc-label').innerText(), '本机实测')
  await p.locator('.sc-raw summary').click()
  for (const w of [320, 390, 768, 900, 1024, 1440]) {
    await p.setViewportSize({ width: w, height: 800 })
    for (const name of ['加速比', '耗时', '并行效率']) {
      await go(name)
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), w + ' ' + name)
    }
  }
  await shot(p, 'scaling')
  await go('返回本机实测')
  await go('线程扩展曲线')
  await go('839 万')
  await go('实测 4 档线程')
  await go('学习课堂')
  await go('本机实测')
  assert.equal((await saved(p, '.scaling')).length, 2)
  console.log('Controlled thread sweeps, exports, interrupted sessions, histories and layout passed')
})
