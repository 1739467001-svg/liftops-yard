// One-step robust optimization. A watch predicts a *possible* closure after the next lift.
// Each branch must pass a full, independent replay. Infinity is represented by null on the wire.
import { apply, options, solve, check, nearest } from './planner.mjs'
function search(b, closed, budget) {
  const result = solve(b, closed, budget)
  if (result.plan) check(b, result.plan, closed)
  return result
}
export function decide(b, closed, watch, previous, limit = 65000) {
  let valid = false,
    rejection = null
  if (previous) {
    try {
      check(b, previous, closed)
      valid = true
    } catch (e) {
      const i = Number(e.message.match(/\d+$/)?.[0] || 0)
      rejection = { index: i, move: previous[i] ?? null, reason: e.message }
    }
  }
  const nominal = search(b, closed, limit)
  let { plan, proved, visits } = nominal
  if (valid && (!plan || previous.length <= plan.length)) plan = previous
  const normal = plan,
    candidates = []
  const base = nearest(b, closed)
  if (base) check(b, base, closed)
  let decision = !previous
    ? 'plan'
    : !valid
      ? 'invalidate and replace'
      : plan === previous
        ? 'retain'
        : 'improve'
  if (watch !== null && plan?.length) {
    let winner = null
    const outage = [...closed, watch]
    for (const move of options(b, closed)) {
      const next = apply(b, move)
      const stay = search(next, closed, limit),
        fail = search(next, outage, limit)
      visits += stay.visits + fail.visits
      proved = proved && stay.proved && fail.proved
      const same = move.d === normal[0].d
      const route = same ? normal : stay.plan && [move, ...stay.plan]
      if (route) check(b, route, closed)
      const candidate = {
        to: move.d,
        open: route?.length ?? null,
        closed: fail.plan ? 1 + fail.plan.length : null,
        nominal: same,
        certified: stay.proved && fail.proved,
      }
      candidates.push(candidate)
      if (!route || !fail.plan) continue
      const rank = [
        Math.max(candidate.open, candidate.closed),
        candidate.open,
        same ? 0 : 1,
        Math.abs(move.d - move.a),
        move.d,
      ]
      if (!winner || less(rank, winner.rank)) winner = { rank, route }
    }
    plan = winner?.route ?? null
    decision = plan === normal ? 'retain under risk' : 'hedge'
  }
  let hold = null
  if (!plan) {
    decision = 'hold'
    hold = !proved
      ? 'Search budget exhausted'
      : normal
        ? 'No route survives both outcomes'
        : 'No complete route under current closures'
  }
  const metrics = plan ? check(b, plan, closed) : null
  return {
    plan: plan ?? [],
    decision,
    hold,
    metrics,
    proved,
    visited: visits,
    baseline: base?.length ?? null,
    nominal: normal?.length ?? null,
    nominalMove: normal?.[0] ?? null,
    candidates,
    rejection,
  }
}
function less(a, b) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]
  return false
}
