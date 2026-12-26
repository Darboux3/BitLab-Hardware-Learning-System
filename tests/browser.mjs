import { chromium } from 'playwright-core'
import { mkdir, readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

export const url = process.env.LAB_URL || pathToFileURL('硬件实验室.html').href
export const button = (root, name) => root.getByRole('button', { name, exact: true })
export const click = (root, name) => button(root, name).click()
export const choose = (p, group, name) =>
  click(p.getByRole('group', { name: group, exact: true }), String(name))
export const shown = (p, text) => p.getByText(text, { exact: true }).first().waitFor()
export const saved = (p, suffix = '') =>
  p.evaluate((s) => JSON.parse(localStorage.getItem('bitlab.course.1' + s)), suffix)
export const shot = (p, name) =>
  p.screenshot({ path: 'qa/' + name + '.png', fullPage: true, animations: 'disabled' })
export async function download(p, name) {
  const result = p.waitForEvent('download')
  await click(p, name)
  const file = await result
  return readFile(await file.path(), 'utf8')
}
export async function open(run, options = {}) {
  await mkdir('qa', { recursive: true })
  const browser = await chromium.launch({ channel: process.env.BROWSER || 'chrome' })
  const errors = []
  try {
    const p = await browser.newPage({
      viewport: { width: 1366, height: 768 },
      offline: url.startsWith('file:'),
      reducedMotion: 'reduce',
      ...options,
    })
    p.setDefaultTimeout(4000)
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    p.on('request', (r) => {
      if (url.startsWith('file:') && /^https?:/.test(r.url())) errors.push('unexpected network ' + r.url())
    })
    await p.goto(url)
    await p.locator('.lab').waitFor()
    try {
      await run(p)
    } catch (err) {
      await shot(p, 'test-failure').catch(() => {})
      console.error(errors)
      throw err
    }
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
