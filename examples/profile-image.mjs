/**
 * Node.js 24, no packages. In the project directory:
 *   node --cpu-prof examples/profile-image.mjs
 *   node --cpu-prof examples/profile-image.mjs --table
 *   node examples/profile-image.mjs --compare
 *
 * Demonstrates a CPU hotspot and an equivalent implementation. The two
 * .cpuprofile files are independent snapshots; use --compare for wall time.
 */
import { performance } from 'node:perf_hooks'
import { pathToFileURL } from 'node:url'

import { makeImage } from '../src/tone.ts'
export { makeImage }

function run() {
  const thumbnail = makeImage()
  const args = process.argv.slice(2)
  if (args.includes('--compare')) {
    const ref = Buffer.from(thumbnail(false))
    const times = [[], []]
    for (let i = -2; i < 7; i++) {
      for (const index of i % 2 ? [1, 0] : [0, 1]) {
        const t = performance.now()
        const data = thumbnail(index === 1)
        const wall = performance.now() - t
        if (!ref.equals(data)) throw Error('输出不一致。')
        if (i >= 0) times[index].push(wall)
      }
    }
    console.log('单线程，各预热 2 轮，交替测量 7 轮。两种实现输出逐字节一致。')
    for (const [idx, v] of times.entries())
      console.log(
        idx ? '查表' : '逐像素计算',
        '中位数 ms',
        v
          .slice()
          .sort((a, b) => a - b)[3]
          .toFixed(3),
        '原始轮次 ms',
        v.map((n) => +n.toFixed(3)),
      )
    return
  }
  const table = args.includes('--table')
  let checksum = 0
  for (let i = 0; i < 12; i++) {
    const image = thumbnail(table)
    checksum += image[(i * 7919) % image.length]
  }
  console.log(table ? '查表路径' : '逐像素计算路径', '完成 12 帧，抽样校验值', checksum)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) run()
