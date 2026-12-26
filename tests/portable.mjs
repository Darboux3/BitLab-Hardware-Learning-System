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
  await p.screenshot({ path: '课堂预览.png', animations: 'disabled' })
  await p.getByRole('button', { name: '开关 A', exact: true }).click()
  assert.equal(await p.locator('.marked span').last().innerText(), '0')
  await p.getByRole('button', { name: '电路工坊', exact: true }).click()
  await p.getByText('半加器', { exact: true }).click()
  await p.getByText('半加器已验证', { exact: true }).waitFor()
  await p.getByRole('button', { name: '本机实测', exact: true }).click()
  await p.getByText('开始实测', { exact: true }).click()
  await p.locator('.result').waitFor({ timeout: 15000 })
  assert.deepEqual(errors, [])
  console.log('PASS portable single-file offline session')
  await p.goto(pathToFileURL('index.html').href)
  await p.locator('.lab').waitFor({ timeout: 5000 })
  assert.equal(p.url(), pathToFileURL('硬件实验室.html').href)
  console.log('PASS local index redirect')
} finally {
  await browser.close()
}
