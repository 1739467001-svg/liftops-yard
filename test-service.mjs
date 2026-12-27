import { service } from './server.mjs'
import { generate, encode } from './src/planner.mjs'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const dir = mkdtempSync(join(tmpdir(), 'liftops-')),
  log = join(dir, 'events.ndjson')
let srv, url
async function boot() {
  srv = service(log)
  srv.listen(0, '127.0.0.1')
  await once(srv, 'listening')
  url = 'http://127.0.0.1:' + srv.address().port
}
async function send(payload, expected = 200) {
  let r = await fetch(url + '/event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  assert.equal(r.status, expected)
  return r.json()
}
try {
  await boot()
  assert.equal((await fetch(url + '/app.js')).status, 200)
  let start = { id: 'open', revision: 0, type: 'start', layout: encode(generate(33, 16)) }
  let { state } = await send(start)
  assert.equal(state.metrics.lifts, 24)
  assert.equal((await send(start)).duplicate, true)
  await send({ ...start, layout: '1|||||' }, 409)
  state = (await send({ id: 'stop', revision: 1, type: 'closure', column: 0 })).state
  assert.equal(state.decision, 'invalidate and replace')
  assert.equal(state.metrics.lifts, 25)
  await send({ id: 'stale', revision: 1, type: 'closure', column: 4 }, 409)
  await send({ id: 'wrong', revision: 2, type: 'confirm', box: 5, from: 2, to: 0 }, 409)
  while (state.plan.length) {
    let m = state.plan[0]
    state = (
      await send({
        id: 'ack-' + state.revision,
        revision: state.revision,
        type: 'confirm',
        box: m.id,
        from: m.a,
        to: m.d,
      })
    ).state
    if (state.done.length === 2) {
      let current = state.current
      state = (await send({ id: 'reroute', revision: state.revision, type: 'closure', column: 1 }))
        .state
      assert.deepEqual(state.current, current)
      assert.equal(state.done.length, 2)
      srv.close()
      await boot()
      assert.deepEqual(await (await fetch(url + '/state')).json(), state)
    }
  }
  const journal = await (await fetch(url + '/journal')).json()
  assert.equal(journal.length, state.revision)
  assert.deepEqual(journal[0], start)
  assert.equal(state.current.flat().length, 0)
  assert.equal(state.done.filter((m) => m.d === -1).length, 16)
  console.log('HTTP workflow passed. All 16 pickups completed. Revision', state.revision)
} finally {
  srv?.close()
  rmSync(dir, { recursive: true, force: true })
}
