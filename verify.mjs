import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { dispatcher } from './src/dispatch.mjs'
const data = JSON.parse(readFileSync(process.argv[2], 'utf8'))
if (!data.schema) await import('./verify-v1.mjs')
else {
  assert.equal(data.schema, 'liftops/2')
  assert(data.events?.length > 0)
  const queue = dispatcher(data.events)
  assert.deepEqual(queue.export(), data)
  const { revision, done, current, hold, plan } = queue.state
  console.log('Replay matches all decisions and checks', {
    revision,
    confirmed: done.length,
    boxes: current.flat().length,
    remaining: plan.length,
    hold,
  })
}
