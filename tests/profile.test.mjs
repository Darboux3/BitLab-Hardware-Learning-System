import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseProfile,
  rank,
  ancestors,
  flameLayout,
  demoProfile,
  projectedShare,
  maxProfileBytes,
} from '../src/profile.ts'
import { makeImage } from '../examples/profile-image.mjs'
const frame = (id, fn, children = [], self = 0) => ({
  id,
  callFrame: {
    functionName: fn,
    scriptId: '4',
    lineNumber: 0,
    columnNumber: 0,
    url: 'file:///local/secret/module.mjs?test=1',
  },
  hitCount: self,
  children,
})
const parse = (nodes, samples) => parseProfile(JSON.stringify({ nodes, samples }))
test('rankings, tree widths and estimated improvements keep the sample denominator explicit', () => {
  const p = demoProfile
  assert.equal(p.count, 1000)
  assert.equal(p.method, 'hits')
  assert.equal(rank(p, 'self')[0].name, 'gamma')
  assert.equal(rank(p, 'total')[0].name, 'thumbnail')
  const g = rank(p, 'self', 'APPLY')[0]
  assert.equal(g.self, 20)
  assert.equal(g.total, 770)
  assert.equal(projectedShare(g, p, 4).saved, 0.015)
  assert.deepEqual(rank(p, 'total', 'clamp')[0].paths, [11, 8])
  for (const root of [1, 2, 4, 5]) {
    const { layers } = flameLayout(p, root)
    for (const layer of layers) {
      let prev = 0
      for (const { node, left, width } of layer) {
        assert.ok(prev <= left + 1e-12)
        assert.ok(left + width <= 1 + 1e-12)
        assert.equal(width, node.total / p.nodes.get(root).total)
        prev = left + width
      }
    }
  }
})
test('unsorted IDs, inconsistent hitCount and recursive frames: each sample contributes only once per function', () => {
  const p = parse(
    [
      frame(5, 'foo', [3], 999),
      frame(10, 'root', [5, 4]),
      frame(3, 'foo', [1]),
      frame(1, 'bar'),
      frame(4, 'foo'),
    ],
    [5, 3, 1, 1, 1, 1, 4, 4],
  )
  const foo = rank(p, 'self', 'foo')[0]
  assert.equal(p.method, 'samples')
  assert.equal(p.count, 8)
  assert.equal(foo.total, 8)
  assert.equal(foo.self, 4)
  assert.equal(foo.file, 'module.mjs')
  assert.equal(p.nodes.get(5).total, 6)
  assert.deepEqual(
    ancestors(p, 1).map((n) => n.id),
    [10, 5, 3, 1],
  )
  assert.doesNotMatch(JSON.stringify(p.groups), /local|secret|test=1/)
})
test('deep profiles work without recursive traversal or accidental double counting', () => {
  const n = 10000
  const p = parse(
    Array.from({ length: n }, (_, i) => frame(i, i === 0 ? 'root' : 'fn', i === n - 1 ? [] : [i + 1])),
    [n - 1, n - 2],
  )
  assert.equal(ancestors(p, n - 1).length, n)
  assert.equal(p.groups[1].total, 2)
  assert.equal(p.groups[1].self, 2)
  assert.ok(flameLayout(p, p.root).folded)
})
test('invalid profile graphs, counts and files fail with actionable errors', () => {
  const a = frame(1, 'r'),
    b = frame(2, 'b'),
    child = frame(1, 'r', [2])
  for (const [nodes, samples, re] of [
    [[a, a], [1], /重复/],
    [[a, b], [1], /根节点/],
    [[child], [1], /子节点/],
    [[frame(1, 'r', [2, 2]), b], [2], /父级/],
    [[a], [2], /未知/],
    [[a], [], /为空/],
    [[a], undefined, /有效样本/],
    [[a, frame(2, 'b', [3]), frame(3, 'c', [2])], [1], /循环/],
    [[{ ...a, callFrame: null }], [1], /位置/],
  ])
    assert.throws(() => parse(nodes, samples), re)
  assert.throws(() => parseProfile('x'.repeat(maxProfileBytes + 1)), /8 MiB/)
  assert.throws(() => parseProfile('{"traceEvents":[]}'), /事件时间线/)
  assert.throws(() => parseProfile('broken'), /JSON/)
})
test('example lookup optimization is byte-equal to direct computation', () => {
  for (const n of [2, 1024, 65536, 1024 * 1024]) {
    const render = makeImage(n)
    const direct = render(false).slice()
    assert.deepEqual(render(true), direct)
  }
})
