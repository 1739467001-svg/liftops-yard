import { generate, encode } from './src/planner.mjs'
const url = 'http://127.0.0.1:' + Number(process.env.PORT || 8046)
async function event(e) {
  const response = await fetch(url + '/event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(e),
  })
  const data = await response.json()
  if (!response.ok) throw Error(data.error)
  const { revision, metrics, decision, done } = data.state
  console.log({ revision, remaining: metrics?.lifts, decision, completed: done.length })
  return data.state
}
let current = await (await fetch(url + '/state')).json()
if (!current)
  current = await event({ type: 'start', revision: 0, id: 'demo-1', layout: encode(generate(33, 16)) })
const command = process.argv[2] || 'close'
let next = { revision: current.revision, id: 'demo-' + (current.revision + 1) }
if (command === 'advance' && current.plan.length) {
  const { a, d, id } = current.plan[0]
  await event({ ...next, type: 'confirm', box: id, from: a, to: d })
} else if (['close', 'open'].includes(command))
  await event({ ...next, type: 'closure', column: command === 'close' ? 0 : -1 })
