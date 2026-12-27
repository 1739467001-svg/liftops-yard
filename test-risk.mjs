import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { dispatcher } from './src/dispatch.mjs'
import { generate, encode, check, apply, solve, options } from './src/planner.mjs'
import { decide } from './src/policy.mjs'
const q = dispatcher()
const send = (e) => q.handle({ revision: q.events.length, id: 'e' + q.events.length, ...e }).state
let s = send({ type: 'start', layout: encode(generate(21, 16)) })
assert.equal(s.plan[0].d, 1)
assert.equal(s.metrics.lifts, 20)
assert.throws(() => send({ type: 'restrict', columns: [0, 0] }))
assert.throws(() => send({ type: 'watch', column: 7 }))
assert.throws(() => send({ type: 'restrict', columns: [5], extra: 1 }))
const before = q.export().state
assert.throws(
  () =>
    q.handle({ type: 'watch', column: 4, id: 'x', revision: 1 }, () => {
      throw Error('disk full')
    }),
  /disk full/,
)
assert.deepEqual(q.state, before)
s = send({ type: 'watch', column: 4 })
assert.equal(s.plan[0].d, 3)
assert.deepEqual(
  s.candidates.filter((x) => x.nominal || x.to === 3).map((x) => [x.open, x.closed]),
  [
    [21, 23],
    [20, 24],
  ],
)
send({ type: 'confirm', box: 16, from: 4, to: 3 })
s = send({ type: 'restrict', columns: [4] })
assert.equal(s.rejection.index, 1)
assert.equal(s.done.length + s.metrics.lifts, 23)
const prefix = s.done
const all = [0, 1, 2, 3, 4, 5]
s = send({ type: 'restrict', columns: all })
assert(s.hold && !s.plan.length && s.metrics === null)
assert.throws(() => send({ type: 'confirm', box: 1, from: 4, to: -1 }))
s = send({ type: 'restrict', columns: [4] })
assert.deepEqual(s.done, prefix)
assert.equal(s.decision, 'recover')
while (s.plan.length) {
  const { id, a, d } = s.plan[0]
  s = send({ type: 'confirm', box: id, from: a, to: d })
}
assert.equal(s.done.length, 23)
assert.equal(s.current.flat().length, 0)
assert.deepEqual(dispatcher(q.events).export(), q.export())
assert.throws(() => dispatcher([...q.events, q.events[0]]), /duplicate/)
const limited = decide(generate(33, 16), [], 4, null, 0)
assert(!limited.proved)
assert.equal(check(generate(33, 16), limited.plan).dispatches, 16)
// Independent small-yard reference using exhaustive FIFO queues including infeasible cases.
function bfs(y, closed) {
  const queue = [[y, 0]],
    seen = new Set()
  for (const [b, n] of queue) {
    if (!b.flat().length) return n
    const key = JSON.stringify(b)
    if (seen.has(key)) continue
    seen.add(key)
    const k = Math.min(...b.flat()),
      a = b.findIndex((x) => x.includes(k))
    const v = structuredClone(b),
      id = v[a].pop()
    if (id === k) queue.push([v, n + 1])
    else
      for (let j = 0; j < 6; j++)
        if (j !== a && !closed.includes(j) && v[j].length < 4) {
          const w = structuredClone(v)
          w[j].push(id)
          queue.push([w, n + 1])
        }
  }
  return null
}
for (let mask = 0; mask < 64; mask++) {
  const closed = all.filter((j) => mask & (1 << j))
  const yard = generate(mask + 1, 10)
  assert.equal(solve(yard, closed).plan?.length ?? null, bfs(yard, closed))
  const watch = all.find((j) => !closed.includes(j))
  if (watch === undefined) continue
  const pick = decide(yard, closed, watch, null)
  const costs = options(yard, closed)
    .map((m) => bfs(apply(yard, m), [...closed, watch]))
    .filter((n) => n !== null)
  if (!costs.length) assert(pick.hold)
  else assert.equal(bfs(apply(yard, pick.plan[0]), [...closed, watch]), Math.min(...costs))
}
console.log('64 closure masks, 63 contingency checks, hold, resume, storage failure and replay passed.')
if (process.argv.includes('--benchmark')) {
  const rows = ['seed,lane,normalOpen,normalOutage,guardOpen,guardOutage,certified']
  const totals = { runs: 0, improved: 0, worse: 0, saved: 0, openPenalty: 0, proved: 0 }
  for (let seed = 1; seed <= 200; seed++) {
    const b = generate(seed, 16)
    for (const lane of all) {
      const p = decide(b, [], lane, null)
      const a = p.candidates.find((x) => x.nominal),
        g = p.candidates.find((x) => x.to === p.plan[0].d)
      assert(a && g && g.closed !== null && a.closed !== null)
      totals.runs++
      totals.proved += Number(p.proved)
      totals.improved += Number(g.closed < a.closed)
      totals.worse += Number(g.closed > a.closed)
      totals.saved += a.closed - g.closed
      totals.openPenalty += g.open - a.open
      rows.push([seed, 'ABCDEF'[lane], a.open, a.closed, g.open, g.closed, p.proved].join(','))
    }
  }
  writeFileSync('risk.csv', rows.join('\n') + '\n')
  console.log(totals)
}
