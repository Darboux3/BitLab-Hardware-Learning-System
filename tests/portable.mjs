import { chromium } from 'playwright-core'
import { mkdir, readdir, copyFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
const dest = 'qa/isolated/BitLab Offline.html'
await mkdir('qa/isolated', { recursive: true })
await copyFile('硬件实验室.html', dest)
assert.equal((await readdir('qa/isolated')).length, 1)
const browser = await chromium.launch({ channel: process.env.BROWSER || 'msedge' })
try {
  const ctx = await browser.newContext({ offline: true, viewport: { width: 1440, height: 900 } })
  const p = await ctx.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (e) => {
    if (/^http/.test(e.url())) errors.push(e.url())
  })
  await p.goto(pathToFileURL(dest).href)
  await p.locator('.lab').waitFor({ timeout: 5000 })
  await p.screenshot({ path: 'qa/portable-preview.png', animations: 'disabled' })
  await p.getByRole('button', { name: '开关 A', exact: true }).click()
  assert.equal(await p.locator('.marked span').last().innerText(), '0')
  await p.getByRole('button', { name: '电路工坊', exact: true }).click()
  await p.getByText('半加器', { exact: true }).click()
  await p.getByText('半加器已验证', { exact: true }).waitFor()
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  await click('进阶实验')
  await click('走半拍')
  await click('固定对照')
  await p.locator('.ax-compare').waitFor({ timeout: 5000 })
  await click('知识手册')
  await click('CPU 流水线')
  await click('运行到底')
  assert.equal(await p.locator('.pipe-registers b').last().innerText(), '16')
  await click('本机实测')
  await p.getByText('开始实测', { exact: true }).click()
  await p.locator('.result').waitFor({ timeout: 15000 })
  await click('复核程序计时')
  await click('载入教学计时')
  await p.getByText('CPU 多线程的中位数最短', { exact: true }).waitFor({ timeout: 5000 })
  await click('拆解多出的 31 ms')
  await click('CPU 分工')
  await click('重新均分')
  assert.equal(await p.locator('.tl-summary strong').innerText(), '48 ms')
  assert.deepEqual(errors, [])
  console.log('PASS portable single-file offline session')
  await p.goto(pathToFileURL('index.html').href)
  await p.locator('.lab').waitFor({ timeout: 5000 })
  assert.equal(p.url(), pathToFileURL('硬件实验室.html').href)
  console.log('PASS local index redirect')
} finally {
  await browser.close()
}
