import { generate, compare, solve, read, encode, check, options, apply, forks } from './src/planner.mjs'
import { strict as assert } from 'node:assert'
import { writeFileSync } from 'node:fs'
// Independent FIFO breadth-first reference. No pruning, rank heuristic, or planner transitions.
function brute(start, closed) {
  let queue = [[start, 0, 1]],
    seen = new Set()
  for (let [s, dist, k] of queue) {
    const key = JSON.stringify(s)
    if (seen.has(key)) continue
    seen.add(key)
    let j = s.findIndex((l) => l.includes(k))
    if (j === -1) return dist
    let copy = structuredClone(s),
      v = copy[j].pop()
    if (v === k) queue.push([copy, dist + 1, k + 1])
    else
      for (let col = 0; col < 6; col++)
        if (col !== j && col !== closed && copy[col].length < 4) {
          let alt = structuredClone(copy)
          alt[col].push(v)
          queue.push([alt, dist + 1, k])
        }
  }
}
for (const invalid of ['', '5 | 6 | 7 | 8 | 9 |', '1 2 3 4 5|||||', '1 1|||||', 'one|||||', '1|2|3|4'])
  assert.throws(() => read(invalid))
let demo = generate(33, 16),
  a = compare(demo),
  c = compare(demo, 0)
assert.deepEqual([a.base.length, a.plan.length, c.plan.length], [31, 24, 25])
assert.equal(a.plan[0].d, 0)
assert.equal(c.plan[0].d, 5)
assert.deepEqual(
  forks(demo).map((m) => m.lifts),
  [25, 25, 24, 25, 24],
)
assert.throws(() => check(demo, a.plan, 0))
assert.throws(() => check(demo, a.plan.slice(1)))
assert.throws(() => check(demo, [{ ...a.plan[0], d: 2 }, ...a.plan.slice(1)]))
assert.equal(solve(demo, -1, 1).proved, false)
assert.equal(compare(read('1|||||')).plan.length, 1)
for (let seed = 1; seed <= 100; seed++) {
  const raw = generate(seed, 10).flat()
  const b = [raw.slice(0, 3), raw.slice(3, 5), raw.slice(5, 8), raw.slice(8), [], []]
  const ban = (seed % 7) - 1
  assert.equal(solve(b, ban).plan.length, brute(b, ban))
}
let stats = { nearest: 0, planned: 0, wins: 0, ties: 0, proved: 0, closedVerified: 0 },
  csv = ['seed,boxes,nearest,search,proved,closedColumn,closedLifts,closedProved']
for (let i = 1; i <= 200; i++) {
  let b = generate(i, 16)
  assert.deepEqual(read(encode(b)), b)
  const a = compare(b),
    closed = compare(b, i % 6)
  stats.nearest += a.base.length
  stats.planned += a.plan.length
  stats.wins += +(a.base.length > a.plan.length)
  stats.ties += +(a.base.length === a.plan.length)
  stats.proved += +a.proved
  assert(a.plan.length <= a.base.length)
  assert.equal(check(b, closed.plan, i % 6).dispatches, 16)
  stats.closedVerified++
  csv.push(
    [
      i,
      16,
      a.base.length,
      a.plan.length,
      a.proved,
      'ABCDEF'[i % 6],
      closed.plan.length,
      closed.proved,
    ].join(','),
  )
}
assert.deepEqual(stats, {
  nearest: 5148,
  planned: 4431,
  wins: 193,
  ties: 7,
  proved: 200,
  closedVerified: 200,
})
if (process.argv.includes('--csv')) writeFileSync('benchmark.csv', csv.join('\n') + '\n')
console.log('100 independent breadth-first comparisons passed.', stats)
