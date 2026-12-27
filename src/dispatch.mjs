import { read, apply } from './planner.mjs'
import { decide } from './policy.mjs'
const lane = (x) => Number.isInteger(x) && x >= 0 && x < 6
function payload(event) {
  const shape = {
    start: ['layout'],
    confirm: ['box', 'from', 'to'],
    closure: ['column'],
    restrict: ['columns'],
    watch: ['column'],
  }
  if (typeof event?.type !== 'string' || !Object.hasOwn(shape, event.type)) throw Error('unknown event')
  const names = ['id', 'type', 'revision', ...shape[event.type]].sort()
  if (Object.keys(event).sort().join('|') !== names.join('|')) throw Error('invalid event fields')
  return JSON.stringify(names.map((k) => event[k]))
}
export function transition(prior, event) {
  if (!Number.isSafeInteger(event.revision) || event.revision !== (prior?.revision ?? 0))
    throw Error('stale revision')
  let initial = prior?.initial,
    closed = prior?.closed ?? [],
    watch = prior?.watch ?? null,
    done = prior?.done ?? [],
    tail = prior?.hold ? null : prior?.plan
  if (event.type === 'start' && !prior) {
    if (typeof event.layout !== 'string' || event.layout.length > 100) throw Error('invalid manifest')
    initial = read(event.layout)
  } else if (event.type === 'closure' && prior) {
    if (!lane(event.column) && event.column !== -1) throw Error('unknown column')
    closed = event.column === -1 ? [] : [event.column]
  } else if (event.type === 'restrict' && prior) {
    let c = event.columns
    if (!Array.isArray(c) || c.length > 6 || !c.every(lane) || new Set(c).size !== c.length)
      throw Error('invalid closures')
    closed = [...c].sort()
  } else if (event.type === 'watch' && prior) {
    if (event.column !== null && (!lane(event.column) || closed.includes(event.column)))
      throw Error('invalid watch')
    watch = event.column
  } else if (event.type === 'confirm' && tail?.length) {
    const lift = tail[0]
    if (lift.a !== event.from || lift.d !== event.to || lift.id !== event.box)
      throw Error('observation contradicts planned lift')
    done = done.concat([{ ...lift, closed }])
    tail = tail.slice(1)
    watch = null
  } else throw Error('invalid transition')
  if (closed.includes(watch)) watch = null
  const current = done.reduce(apply, initial)
  const result = decide(current, closed, watch, tail)
  if (prior?.hold && !result.hold) result.decision = 'recover'
  return { revision: event.revision + 1, initial, done, current, closed, watch, ...result }
}
export function dispatcher(previous = []) {
  let latest = null
  const keys = new Map(),
    events = [],
    trace = []
  function handle(event, save = () => {}) {
    if (typeof event?.id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(event.id))
      throw Error('invalid event ID')
    const fingerprint = payload(event)
    const old = keys.get(event.id)
    if (old) {
      if (old.fingerprint !== fingerprint) throw Error('ID conflict')
      return { duplicate: true, state: old.state }
    }
    const next = transition(latest, event)
    const copy = structuredClone(event)
    save(copy)
    keys.set(copy.id, { fingerprint, state: next })
    events.push(copy)
    const {
      revision,
      decision,
      plan,
      closed,
      watch,
      candidates,
      metrics,
      hold,
      rejection,
      visited,
      proved,
      done,
    } = next
    trace.push({
      revision,
      decision,
      confirmed: done.length,
      closed,
      watch,
      move: plan[0] ?? null,
      remaining: metrics?.lifts ?? null,
      hold,
      candidates,
      rejection,
      visited,
      proved,
    })
    latest = next
    return { duplicate: false, state: next }
  }
  previous.forEach((e) => {
    if (handle(e).duplicate) throw Error('duplicate in journal')
  })
  return {
    handle,
    get state() {
      return latest
    },
    get events() {
      return events.slice()
    },
    get trace() {
      return trace.slice()
    },
    export() {
      return { schema: 'liftops/2', events, trace, state: latest }
    },
  }
}
