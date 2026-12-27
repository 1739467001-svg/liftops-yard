import { readFileSync } from 'node:fs'
import { read, encode, check, solve, nearest } from './src/planner.mjs'
import { strict as assert } from 'node:assert'
let run = JSON.parse(readFileSync(process.argv[2], 'utf8'))
let start = Math.min(...run.initial.flat())
let b = read(encode(run.initial.map((s) => s.map((x) => x - start + 1)))).map((s) =>
  s.map((x) => x + start - 1),
)
assert(Number.isInteger(start) && start >= 1 && start <= 17)
assert.deepEqual(run.initial, b)
assert(Number.isInteger(run.ban) && run.ban >= -1 && run.ban < 6)
let report = check(b, run.plan, run.ban),
  optimal = solve(b, run.ban)
assert.deepEqual(report, run.metrics)
assert.deepEqual(check(b, optimal.plan, run.ban), run.search)
assert.deepEqual(check(b, nearest(b, run.ban), run.ban), run.baseline)
assert.equal(run.proved, optimal.proved)
console.log(
  'Sequence verified:',
  report,
  'search lifts:',
  optimal.plan.length,
  'proved:',
  optimal.proved,
)
