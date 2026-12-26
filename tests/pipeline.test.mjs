import assert from 'node:assert/strict'
import test from 'node:test'
import {
  advance,
  initialPipe,
  move,
  dependencyError,
  pipeOK,
  observe,
  phase,
  schedule,
  stalling,
} from '../src/pipeline.ts'
import { newStudy, studyOK } from '../src/advanced/study.ts'
import { cache, frames, patterns } from '../src/model.ts'
const permutations = (letters) =>
  letters.length === 0
    ? ['']
    : [...letters].flatMap((l) => permutations(letters.replace(l, '')).map((t) => l + t))

test('all four instruction permutations accept precisely the three legal data dependency orders', () => {
  const orders = permutations('ABCD')
  assert.equal(orders.length, 24)
  assert.deepEqual(
    orders.filter((k) => !dependencyError(k)),
    ['ABCD', 'ACBD', 'CABD'],
  )
  for (const order of orders) if (dependencyError(order)) assert.throws(() => schedule(order, true))
  for (const bad of [null, '', 'AABC', 'abcd', 'ABCD1', {}, 'DABC']) assert.ok(dependencyError(bad))
  assert.equal(move('ABCD', 2, -1), 'ACBD')
  assert.match(dependencyError(move('ABCD', 0, 1)), /B 需要 A 生成的 R1/)
})
test('all legal pipelines have one instruction per stage and cycle, valid operands and identical results', () => {
  for (const [order, totals] of Object.entries({ ABCD: [12, 9], ACBD: [11, 8], CABD: [12, 9] })) {
    for (const forward of [false, true]) {
      const plan = schedule(order, forward)
      assert.equal(plan.answer, 16)
      assert.equal(plan.cycles, totals[Number(forward)])
      assert.equal(plan.cycles, 8 + plan.stalls)
      const reg = { 1: 7, 2: 10, 3: 6, 4: 16 }
      for (const r of plan.rows) {
        assert.equal(r.value, reg[r.dst])
        for (const source of r.src) {
          if (source === 5) continue
          const producer = plan.rows.find((row) => row.dst === source)
          if (!forward) assert.ok(producer.write <= r.execute - 1)
          else assert.ok((producer.id === 'A' ? producer.memory : producer.execute) < r.execute)
        }
      }
      let bubbles = 0,
        waits = 0
      for (let i = 1; i <= plan.cycles; i++) {
        const view = observe(plan, i, forward)
        const slots = plan.rows.map((row) => phase(row, i)).filter((k) => k >= 0)
        assert.equal(new Set(slots).size, slots.length)
        assert.equal(view.retired.length, plan.rows.filter((r) => r.write <= i).length)
        assert.ok(!view.message.includes('undefined'))
        if (view.bubble) {
          assert.equal(view.active[2], undefined)
          bubbles++
        }
        if (view.stalled) {
          assert.equal(view.stalled, view.active[1])
          waits++
        }
      }
      assert.equal(bubbles, plan.stalls)
      assert.equal(waits, plan.stalls)
    }
  }
})
test('load-use dependency still inserts one bubble with bypass, independent work fills that slot', () => {
  const serial = schedule('ABCD', true)
  assert.ok(stalling(serial.rows[1], 3))
  assert.ok(observe(serial, 4, true).bubble)
  assert.equal(observe(serial, 5, true).passed[0].id, 'A')
  assert.deepEqual(observe(schedule('ACBD', true), 4, true).active[2].id, 'C')
  assert.equal(schedule('ACBD', true).stalls, 0)
})
test('pipeline completion is optional, cumulative and structurally checked on restore', () => {
  const s = newStudy()
  assert.ok(studyOK(s))
  let pipe = advance(initialPipe, { cycle: 12 })
  assert.equal(pipe.seen, 1)
  pipe = advance(pipe, { forward: true, cycle: 9 })
  assert.equal(pipe.seen, 3)
  pipe = advance(pipe, { order: 'ACBD', cycle: 8 })
  assert.equal(pipe.seen, 7)
  assert.ok(pipeOK(pipe))
  assert.ok(studyOK({ ...s, pipe }))
  for (const change of [{ cycle: 9 }, { cycle: 1.5 }, { order: 'ABDC' }, { seen: 8 }, { forward: 1 }])
    assert.equal(studyOK({ ...s, pipe: { ...pipe, ...change } }), false)
})
test('3C labels agree with an independent reuse-distance oracle on all 64 cache accesses and captions', () => {
  patterns.forEach((_, pattern) => {
    const { events } = cache({ pattern, step: 16 })
    const captions = frames(3, { pattern })
    events.forEach((event, i) => {
      const blocks = events.slice(0, i).map((e) => e.block)
      const last = blocks.lastIndexOf(event.block)
      const distance = new Set(blocks.slice(last + 1)).size
      const type = event.hit
        ? '命中'
        : last === -1
          ? '首次未命中'
          : distance < 2
            ? '冲突未命中'
            : '容量未命中'
      assert.equal(event.kind, type)
      assert.ok(captions[i].caption.includes(type))
    })
  })
})
