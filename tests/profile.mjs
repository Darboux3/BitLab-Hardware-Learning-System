import { execFileSync } from 'node:child_process'
import { readFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { open, click, download, shot, button } from './browser.mjs'
await mkdir('qa', { recursive: true })
const path = 'qa/test-image.cpuprofile'
execFileSync(process.execPath, [
  '--cpu-prof',
  '--cpu-prof-dir=qa',
  '--cpu-prof-name=test-image.cpuprofile',
  'examples/profile-image.mjs',
])
const raw = JSON.parse(await readFile(path, 'utf8'))
await open(async (p) => {
  const go = (n) => click(p, n)
  const search = p.getByLabel('搜索热点函数')
  const file = p.getByLabel('CPU 采样文件')
  const numbers = () => p.locator('.hp-numbers strong').allInnerTexts()
  const upload = (text) =>
    file.setInputFiles({ name: 'sample.cpuprofile', mimeType: 'application/json', buffer: Buffer.from(text) })
  await go('本机实测')
  await go('CPU 热点分析')
  assert.deepEqual(await numbers(), ['56%', '56%', '1.724×'])
  await shot(p, 'hotspots')
  await go('选取调用 4 applyFilter')
  assert.deepEqual(await numbers(), ['2%', '77%', '1.015×'])
  await go('放大此分支')
  assert.match(await p.locator('.hp-flame').innerText(), /770 个样本/)
  await go('上一级')
  await go('查看全图')
  await go('定位函数 F7 clamp')
  assert.match(await p.locator('.hp-where').innerText(), /自身 40/)
  assert.equal((await numbers())[0], '7.5%')
  await go('下一条调用路径')
  assert.match(await p.locator('.hp-where').innerText(), /自身 35/)
  await go('含子调用')
  await go('16×')
  await go('重置样例')
  assert.deepEqual(await numbers(), ['56%', '56%', '1.724×'])
  await file.setInputFiles(path)
  await p.locator('.hp-meta b').filter({ hasText: '本地文件' }).waitFor()
  assert.ok(
    (await p.locator('.hp-meta').innerText()).includes(raw.samples.length.toLocaleString() + ' 个样本'),
  )
  const hot = raw.nodes.find((n) => n.callFrame.functionName === 'toneDirect')
  assert.ok(hot)
  await search.fill('toneDirect')
  await p.locator('.hp-items button').first().click()
  const note = await download(p, '导出匿名笔记')
  assert.doesNotMatch(note, /profile-image|toneDirect|file:|Users/)
  for (const w of [1440, 1024, 946, 880, 600, 390, 320]) {
    await p.setViewportSize({ width: w, height: 770 })
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  const hidden = 'unpublished-sample.mjs'
  const local = {
    nodes: [
      {
        id: 1,
        callFrame: { functionName: 'root', scriptId: '1', lineNumber: 0, columnNumber: 0, url: '' },
        children: [2],
      },
      {
        id: 2,
        callFrame: {
          functionName: 'fn'.repeat(120),
          scriptId: '1',
          lineNumber: 1,
          columnNumber: 3,
          url: 'file:///user/personal/' + hidden + '?session=private',
        },
      },
    ],
    samples: [2, 2, 2],
  }
  await upload(JSON.stringify(local))
  await p.locator('.hp-meta').filter({ hasText: '3 个样本' }).waitFor()
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert.doesNotMatch(await p.locator('.hp-page').innerText(), /personal|private/)
  assert.equal(await p.evaluate(() => JSON.stringify(localStorage).includes('unpublished-sample')), false)
  await upload('broken')
  await p.getByRole('alert').filter({ hasText: 'JSON' }).waitFor()
  assert.equal(await p.locator('.hp-layout').count(), 0)
  await go('回到教学样例')
  await button(p, '跳到函数榜').focus()
  await p.keyboard.press('Enter')
  assert.ok(await search.evaluate((e) => document.activeElement === e))
  await go('返回本机实测')
  await go('复核程序计时')
  await p.getByLabel('程序计时文件').setInputFiles(path)
  assert.match(await p.getByRole('alert').innerText(), /CPU 热点分析/)
  await go('3 拆解耗时')
  await go('我的时间线')
  await p.getByLabel('时间线文件').setInputFiles(path)
  assert.match(await p.getByRole('alert').innerText(), /CPU 热点分析/)
  console.log(
    'CPU profile: real V8 recording, context, zoom, ranking, path privacy, malformed input, routing and narrow layout passed',
  )
})
