import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { course } from '../src/course.ts'

const folder = 'qa'
await mkdir(folder, { recursive: true })
const browser = await chromium.launch({ channel: process.env.BROWSER || 'chrome' })
const errors = []
const url = process.env.LAB_URL || pathToFileURL(resolve('硬件实验室.html')).href
async function tab(width = 1366, height = 768) {
  const p = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  p.on('request', (r) => {
    if (url.startsWith('file:') && /^https?:/.test(r.url())) errors.push('unexpected network: ' + r.url())
  })
  p.setDefaultTimeout(4500)
  await p.goto(url)
  await p.locator('.lab').waitFor()
  return p
}
const shot = (p, name) => p.screenshot({ path: 'qa/' + name + '.png', fullPage: true })
const button = (p, name) => p.getByRole('button', { name, exact: true })
const click = (p, name) => button(p, name).click()
const waitText = (p, text) => p.getByText(text, { exact: true }).first().waitFor()
const getProgress = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('bitlab.course.1')))
const groupClick = (p, label, item) =>
  p
    .getByRole('group', { name: label, exact: true })
    .getByRole('button', { name: String(item), exact: true })
    .click()
async function range(p, label, n) {
  const ctl = p.getByRole('slider', { name: label })
  await ctl.focus()
  await ctl.press('Home')
  const count = (n - Number(await ctl.getAttribute('min'))) / Number(await ctl.getAttribute('step'))
  for (let i = 0; i < count; i++) await ctl.press('ArrowRight')
  assert.equal(await ctl.inputValue(), String(n))
}
async function walkthrough(p) {
  await click(p, '开关 A')
  assert.equal(await p.locator('.marked span').last().innerText(), '0')
  await p.locator('.tr').last().click()
  await p.locator('.gate-select button').last().click()
  assert.equal(await p.locator('.matrix button').count(), 2)
  assert.equal(await button(p, '开关 B').getAttribute('aria-disabled'), 'true')
  await click(p, '重置实验台')
  await click(p, '专注模式')
  await p.locator('.expanded').waitFor()
  await p.keyboard.press('Escape')
  await p.locator('.expanded').waitFor({ state: 'detached' })
  await click(p, '播放演示')
  await click(p, '暂停演示')
  await click(p, '下一步')
  await p.locator('.caption').getByText('2/4').waitFor()
  await click(p, '上一步')
  await p.locator('.speed').click()
  await click(p, '关闭演示说明')
  await click(p, '重置实验台')
  const bits = async (a, b) => {
    for (const [row, num] of [
      ['A', a],
      ['B', b],
    ])
      for (const w of [8, 4, 2, 1]) {
        const ctl = button(p, row + ' 权重 ' + w)
        if ((await ctl.getAttribute('aria-pressed')) !== String(Boolean(num & w))) await ctl.click()
      }
  }
  const tick = async (n) => {
    for (let i = 0; i < n; i++) await click(p, '下一拍')
  }
  const set = (label, n) => groupClick(p, label, n)
  const slider = (label, n) => range(p, label, n)
  const methods = [
    [
      async () => {
        await click(p, '验证结果')
        await p.locator('.practice .caution').waitFor()
        await click(p, '开关 B')
      },
      async () => {
        await p.locator('.gate-select button').nth(1).click()
        await click(p, '开关 A')
        await click(p, '开关 B')
      },
      async () => {
        await p.locator('.gate-select button').nth(2).click()
        await click(p, '开关 A')
      },
    ],
    [() => bits(1, 1), () => bits(7, 1), () => bits(15, 1)],
    [
      async () => {
        await click(p, '初值加一')
        await click(p, '初值加一')
        await tick(3)
      },
      async () => {
        await click(p, '加数加一')
        await click(p, '加数加一')
        await tick(6)
      },
      () => click(p, '运行到底'),
    ],
    [
      async () => {
        await set('顺序', '顺序读')
        await click(p, '读下一个')
        await click(p, '读下一个')
      },
      async () => {
        await set('顺序', '跨步读')
        await click(p, '读完')
      },
      async () => {
        await set('顺序', '重复读')
        await click(p, '读完')
      },
    ],
    [
      async () => {
        await set('线程', 1)
        await set('线程', 4)
      },
      async () => {
        await slider('可并行', 50)
        await set('线程', 8)
      },
      async () => {
        await slider('每加一线程', 4)
        await set('线程', 16)
      },
    ],
    [
      () => set('批量', 1),
      () => set('批量', 32),
      async () => {
        await set('批量', 128)
        await set('数据', '驻留')
      },
    ],
    [
      () => slider('算术强度', 1),
      () => slider('算术强度', 20),
      async () => {
        await slider('峰值', 16)
        await slider('算术强度', 64)
      },
    ],
    [
      async () => {
        await set('输入 MB', 128)
        await set('线程', 2)
        await p.locator('.candidates button').nth(1).click()
      },
      async () => {
        await set('工作负载', '批量图像卷积')
        await p.locator('.candidates button').nth(2).click()
      },
      async () => {
        await set('工作负载', '递推计算')
        await set('输入 MB', 16)
        await p.locator('.candidates button').nth(0).click()
      },
    ],
  ]
  for (let i = 0; i < 8; i++) {
    await waitText(p, course[i].title)
    await click(p, '开始动手实验')
    for (let j = 0; j < 3; j++) {
      await waitText(p, course[i].tasks[j][0])
      await methods[i][j]()
      await click(p, '验证结果')
      await waitText(p, '实验成功！')
      assert.equal((await getProgress(p))[i].tasks, j + 1)
      if (j === 0 && i === 0) await p.reload()
      else await click(p, j === 2 ? '完成实验' : '下一个实验')
    }
    await click(p, '开始随堂测验')
    for (let j = 0; j < 3; j++) {
      const [q, , correct] = course[i].quiz[j]
      await waitText(p, q)
      if (j === 0) {
        await p
          .locator('.options button')
          .nth((correct + 1) % 3)
          .click()
        await click(p, '提交答案')
        await waitText(p, '再想一想')
        await click(p, '再试一次')
      }
      await p.locator('.options button').nth(correct).click()
      await click(p, '提交答案')
      await waitText(p, '答对了！')
      assert.equal((await getProgress(p))[i].quiz, j + 1)
      await click(p, j === 2 ? '完成测验' : '下一题')
    }
    await waitText(p, '本章通关！')
    await p.locator('.review button').first().click()
    await click(p, '返回测验结果')
    if (i !== 7) await click(p, '进入下一章')
    console.log('PASS', i + 1, course[i].name)
  }
  await click(p, '查看学习记录')
  await waitText(p, '完成全部课程！')
  await shot(p, 'completion')
  await click(p, '关闭')
  await p.reload()
  assert.equal(await p.locator('.ch.done').count(), 8)
  await backup(p)
  await click(p, '设置')
  await click(p, '重置课程进度')
  await click(p, '确认清空')
  await p.reload()
  assert.equal(await p.locator('.ch.done').count(), 0)
  await waitText(p, course[0].title)
}
async function backup(p) {
  await click(p, '设置')
  const dl = p.waitForEvent('download')
  await click(p, '导出备份')
  const file = await dl
  const bytes = await readFile(await file.path())
  const snapshot = JSON.parse(bytes)
  assert.equal(snapshot.schema, 'bitlab-1')
  assert.equal(snapshot.progress.filter((s) => s.quiz === 3 && s.tasks === 3).length, 8)
  await file.delete()
  await click(p, '重置课程进度')
  await click(p, '确认清空')
  await p.locator('.concept').waitFor()
  await click(p, '设置')
  const field = p.locator('input[type=file]')
  await field.setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"chapter":100}'),
  })
  await p.getByText(/无法识别这份备份/).waitFor()
  assert.equal((await getProgress(p))[0].quiz, 0)
  await field.setInputFiles({ name: 'copy.json', mimeType: 'application/json', buffer: bytes })
  await click(p, '确认恢复')
  await p.reload()
  assert.equal(await p.locator('.ch.done').count(), 8)
  console.log('PASS validated local backup and restore')
}
async function workshop(p) {
  await click(p, '电路工坊')
  const val = () => p.locator('.marked .output-cell').innerText()
  assert.equal(await val(), '1')
  await click(p, '开关 A')
  assert.equal(await val(), '0')
  await click(p, '撤销')
  assert.equal(await val(), '1')
  await click(p, '重做')
  assert.equal(await val(), '0')
  await click(p, '半加器')
  await waitText(p, '半加器已验证')
  await p.locator('.matrix button').last().click()
  assert.deepEqual(await p.locator('.marked .output-cell').allTextContents(), ['0', '1'])
  await click(p, '清空')
  for (const label of ['添加开关', '添加非门', '添加指示灯'])
    await p.getByTitle(label, { exact: true }).click()
  await click(p, '开关 A 输出端')
  await click(p, '逻辑门 NOT 输入端 1')
  const a = button(p, '逻辑门 NOT 输出端'),
    b = button(p, '指示灯 Y 输入端 1')
  await a.dragTo(b)
  assert.equal(await val(), '1')
  await click(p, '开关 A')
  assert.equal(await val(), '0')
  await p.reload()
  await click(p, '电路工坊')
  assert.equal(await val(), '0')
  const node = button(p, '逻辑门 NOT')
  const orig = await node.boundingBox()
  await p.mouse.move(orig.x + 30, orig.y + 30)
  await p.mouse.down()
  await p.mouse.move(orig.x + 70, orig.y + 154, { steps: 10 })
  await p.mouse.up()
  const after = await node.boundingBox()
  assert(after.y > orig.y + 70)
  await click(p, '拆除导线 1')
  assert.equal(await val(), '?')
  await click(p, '三人表决器')
  assert.equal(await p.locator('.matrix button').count(), 8)
  await shot(p, 'voting')
  await click(p, '知识手册')
  await p.getByRole('searchbox').fill('GIL')
  await p.locator('.search-result').first().click()
  await p.locator('.book-body').getByText('Python 与 GIL', { exact: true }).waitFor()
  await click(p, '进入课堂')
  await waitText(p, course[4].title)
  console.log('PASS Workshop + handbook')
}
async function planner(p) {
  await click(p, '评估我的程序')
  await p.locator('.prediction').waitFor()
  await shot(p, 'planner')
  await p.getByLabel('热点耗时', { exact: true }).fill('200')
  await p.locator('.prediction .tip').waitFor()
  await p.getByLabel('热点耗时', { exact: true }).fill('70')
  const saved = p.waitForEvent('download')
  await click(p, '导出评估与验证清单')
  const file = await saved
  const report = await readFile(await file.path(), 'utf8')
  assert.match(report, /热点耗时 70 ms/)
  await file.delete()
  await click(p, '返回本机实测')
  await click(p, '评估我的程序')
  assert.equal(await p.getByLabel('热点耗时', { exact: true }).inputValue(), '70')
  await p.setViewportSize({ width: 390, height: 844 })
  await shot(p, 'planner-narrow')
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await p.setViewportSize({ width: 1366, height: 768 })
  await click(p, '返回本机实测')
  console.log('PASS custom program estimator and report')
}
async function benchmark(p) {
  await click(p, '本机实测')
  for (const s of ['多线程', '内存访问', 'CPU / GPU']) {
    await groupClick(p, '实验类型', s)
    await click(p, '开始实测')
    await p.locator('.result,.config .tip').waitFor({ timeout: 45000 })
    if (await p.locator('.config .tip').count()) {
      assert.equal(s, 'CPU / GPU')
      console.log('GPU device unavailable:', await p.locator('.config .tip').innerText())
      assert(!(await p.evaluate(async () => !!(await navigator.gpu?.requestAdapter()))))
      continue
    }
    assert.equal(await p.locator('.result .tr').count(), 6)
    const saved = p.waitForEvent('download')
    await click(p, '导出 CSV')
    const file = await saved
    const csv = await readFile(await file.path(), 'utf8')
    assert.equal(csv.split('\n').length, 6)
    await file.delete()
    console.log('PASS', s, await p.locator('.verified').innerText())
  }
  await groupClick(p, '实验类型', '多线程')
  await groupClick(p, '元素数量', '839 万')
  await click(p, '开始实测')
  await click(p, '停止测试')
  await button(p, '开始实测').waitFor()
}
let p
try {
  p = await tab()
  if (!process.env.SKIP_LESSONS) await walkthrough(p)
  await workshop(p)
  await benchmark(p)
  await planner(p)
  for (const [w, h] of [
    [1440, 900],
    [1280, 720],
    [1024, 768],
    [390, 844],
    [320, 680],
  ]) {
    await p.setViewportSize({ width: w, height: h })
    for (const name of ['电路工坊', '知识手册', '本机实测', '学习课堂']) {
      await click(p, name)
      assert(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        w + ' ' + name + ' horizontal overflow',
      )
    }
    for (let i = 0; i < 8; i++) {
      await p.locator('.ch').nth(i).click()
      await waitText(p, course[i].title)
      assert(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        w + ' chapter ' + (i + 1),
      )
    }
    console.log('PASS viewport', w, h)
  }
  assert.deepEqual(errors, [])
  console.log('PASS No uncaught errors or unrequested network calls.')
} catch (e) {
  if (p) {
    await shot(p, 'failure')
    console.log((await p.locator('body').innerText()).slice(-1000))
  }
  console.log(errors)
  throw e
} finally {
  await browser.close()
}
