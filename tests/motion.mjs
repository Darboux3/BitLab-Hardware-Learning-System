import { frames } from '../src/model.ts'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const url = process.env.LAB_URL || pathToFileURL(resolve('硬件实验室.html')).href
const b = await chromium.launch({ channel: process.env.BROWSER || 'chrome' })
const errors = []
const button = (p, name) => p.getByRole('button', { name, exact: true })
await mkdir('qa', { recursive: true })
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } })
  p.on('pageerror', (e) => errors.push(e.message))
  await p.clock.install()
  await p.goto(url)
  await p.locator('.lab').waitFor()
  await button(p, '选择逻辑门').focus()
  await p.keyboard.press('Enter')
  await p.locator('.gate-popup button').nth(1).click()
  assert.equal(await p.locator('.tr.marked span').last().innerText(), '1')
  await button(p, '重置实验台').click()
  for (let i = 0; i < 8; i++) {
    await p.locator('.ch').nth(i).click()
    const stored = () => p.evaluate((id) => JSON.parse(localStorage.getItem('bitlab.course.1'))[id].v, i)
    const before = await stored()
    await p.locator('.speed').click()
    await p.locator('.speed').click()
    await p.locator('.play').click()
    const count = await p.locator('.ticks button').count()
    for (let j = 0; j < count; j++) {
      assert.equal(await p.locator('.caption .mono').innerText(), j + 1 + '/' + count)
      if (j === 1) await p.screenshot({ path: 'qa/animation' + i + '.png' })
      await p.clock.fastForward(i === 3 ? 790 : 1360)
    }
    await button(p, '重新演示').waitFor()
    await button(p, '关闭演示说明').click()
    assert.equal(await p.locator('.caption').count(), 0)
    assert.deepEqual(await stored(), before)
    await p.locator('.ticks button').first().click()
    await button(p, '采用这一步').click()
    assert.equal(await p.locator('.caption').count(), 0)
    assert.deepEqual(await stored(), { ...before, ...frames(i, before)[0].state })
    await p.locator('.ticks button').last().click()
    await p
      .locator('.ch')
      .nth((i + 1) % 8)
      .click()
    assert.deepEqual(await stored(), { ...before, ...frames(i, before)[0].state })
    console.log('PASS animation', i + 1, count, 'steps')
  }
  await button(p, '整机导览').click()
  await button(p, '播放导览').click()
  for (let j = 0; j < 7; j++) {
    assert.equal(await p.locator('.tour-ticks [aria-current]').innerText(), String(j + 1))
    if (j === 2) await p.screenshot({ path: 'qa/tour.png', fullPage: true, animations: 'disabled' })
    await p.clock.fastForward(4600)
  }
  assert.equal(await p.locator('.tour-clock strong').innerText(), '32.6 ms')
  await button(p, 'CPU').click()
  await button(p, '编码并保存新图片').click()
  assert.equal(await p.locator('.tour-clock strong').innerText(), '40 ms')
  await p.close()
  const m = await b.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 1,
  })
  m.on('pageerror', (e) => errors.push(e.message))
  await m.goto(url)
  await button(m, '开关 B').tap()
  assert.equal(await m.locator('.marked span').last().innerText(), '0')
  await button(m, '专注模式').tap()
  await m.locator('.expanded').waitFor()
  await button(m, '退出专注').tap()
  await m.locator('.chapter-pill').tap()
  await m.locator('dialog .modal-route button').nth(1).tap()
  await button(m, 'A 权重 8').tap()
  await m.getByText('13 + 3 = 16', { exact: true }).waitFor()
  await button(m, '电路工坊').tap()
  await button(m, '开关 B').tap()
  assert.equal(await m.locator('.marked .output-cell').innerText(), '0')
  await button(m, '半加器').tap()
  await m.getByText('半加器已验证', { exact: true }).waitFor()
  console.log('PASS touch controls')
  await m.close()
  const offline = await b.newPage()
  offline.on('pageerror', (e) => errors.push(e.message))
  await offline.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Storage blocked')
      },
    })
  })
  await offline.goto(url)
  await offline.locator('.warning').waitFor({ timeout: 2000 })
  await button(offline, '开关 B').click()
  assert.equal(await offline.locator('.marked span').last().innerText(), '0')
  assert.deepEqual(errors, [])
  console.log('PASS storage-disabled mode')
} finally {
  await b.close()
}
