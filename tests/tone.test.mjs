import assert from 'node:assert/strict'
import test from 'node:test'
import { makeLut, makeTile, makeImage, toneProgram } from '../src/tone.ts'
import { sequences, compareFrames, powers, toneCSV, toneStats } from '../src/toneTrial.ts'

test('All 256 tones and all 65,536 ordered pairs match direct correction and reduction', () => {
  const src = Uint8Array.from({ length: 65536 * 2 }, (_, i) => (i % 2 ? i >> 1 : i >> 9))
  for (const p of powers) {
    const lut = makeLut(p)
    const expected = (i) => Math.round(255 * (i / 255) ** p)
    assert.deepEqual(
      lut,
      Uint8Array.from({ length: 256 }, (_, i) => expected(i)),
    )
    const oracle = Uint8Array.from({ length: 65536 }, (_, i) =>
      Math.round((expected(i >> 8) + expected(i & 255)) / 2),
    )
    const render = makeImage(src.length, p, src)
    assert.deepEqual(render(false), oracle)
    assert.deepEqual(render(true), oracle)
    assert.deepEqual(render(true, true), oracle)
  }
  assert.equal(makeTile().length, 128 ** 2)
  assert.throws(() => makeImage(13))
  assert.throws(() => makeImage(8, 0))
  assert.throws(() => makeImage(2, 0.8, new Uint8Array(4)))
})
test('Each tone implementation runs in every position twice and invalid output stops the entire trial', () => {
  assert.equal(new Set(sequences.map((row) => row.join(''))).size, 6)
  for (let k = 0; k < 3; k++)
    for (let p = 0; p < 3; p++) assert.equal(sequences.filter((row) => row[p] === k).length, 2)
  const broken = () => ({ makeImage: () => (table) => Uint8Array.of(table ? 2 : 1) })
  assert.throws(() => compareFrames(broken, 64, 0.8, sequences, () => {}), /不一致/)
  const calls = []
  const r = compareFrames(toneProgram, 64, 0.8, sequences.slice(0, 2), (k) => calls.push(k))
  assert.deepEqual(calls, [1, 2])
  assert.ok(r.repeats >= 1)
  const fixture = { ...r, samples: sequences.map(() => [12, 36, 6]), repeats: 3 }
  const { rows, verdict } = toneStats(fixture)
  assert.deepEqual(
    rows.map((r) => r.actual),
    [4, 12, 2],
  )
  assert.match(verdict, /复用查表/)
  assert.equal(toneCSV(fixture).split('\r\n').length, 7)
})
