// Restricted container relocation. One lift per action. Top access, numbered export order.
export const H = 4,
  N = 6
export function read(text) {
  const b = text
    .trim()
    .split('|')
    .map((s) => (s.trim() ? s.trim().split(/[ ,]+/).map(Number) : []))
  const a = b.flat().sort((a, b) => a - b)
  if (
    b.length !== N ||
    b.some((s) => s.length > H) ||
    !a.length ||
    a.length > 17 ||
    a.some((x, i) => x !== i + 1)
  )
    throw Error('layout')
  return b
}
export const encode = (b) => b.map((x) => x.join(' ')).join(' | ')
export const target = (b) => Math.min(...b.flat())
export const blockers = (b) =>
  b.reduce((n, s) => n + s.filter((v, i) => s.slice(0, i).some((x) => x < v)).length, 0)
const closed = (ban, d) => (Array.isArray(ban) ? ban.includes(d) : d === ban)
export function options(b, ban = -1) {
  const k = target(b),
    a = b.findIndex((s) => s.includes(k))
  if (a < 0) return []
  let id = b[a].at(-1)
  if (id === k) return [{ a, d: -1, id, k }]
  return b
    .flatMap((s, d) => (d === a || closed(ban, d) || s.length >= H ? [] : [{ a, d, id, k }]))
    .sort((u, v) => Math.abs(u.d - a) - Math.abs(v.d - a) || u.d - v.d)
}
export function apply(b, m) {
  const a = b.map((s) => s.slice())
  a[m.a].pop()
  if (m.d >= 0) a[m.d].push(m.id)
  return a
}
export function nearest(b, ban = -1) {
  const moves = []
  while (b.some((s) => s.length)) {
    let m = options(b, ban)[0]
    if (!m) return null
    moves.push(m)
    b = apply(b, m)
  }
  return moves
}
export function solve(b, ban = -1, limit = 65000) {
  let best = nearest(b, ban),
    visits = 0,
    cut = false,
    depths = new Map()
  function dfs(b, path) {
    if (cut || (best && path.length + b.flat().length + blockers(b) >= best.length)) return
    if (++visits > limit) {
      cut = true
      return
    }
    if (!b.some((s) => s.length)) {
      best = path
      return
    }
    const key = b.map((s) => s.join(',')).join('|')
    if ((depths.get(key) ?? Infinity) <= path.length) return
    depths.set(key, path.length)
    let ms = options(b, ban)
    const rank = ({ d, id }) => {
      let v = Math.min(...b[d])
      return (v > id ? 0 : 100) + (v === Infinity ? 40 : v > id ? v : -v)
    }
    if (ms.length > 1) ms.sort((a, c) => rank(a) - rank(c))
    for (let m of ms) dfs(apply(b, m), [...path, m])
  }
  dfs(b, [])
  return { plan: best, proved: !cut, visits }
}
// Separate audit using explicit invariants, without calling options or apply.
export function check(initial, plan, ban = -1) {
  let b = initial.map((s) => s.slice()),
    first = initial.flat().length ? Math.min(...initial.flat()) : 1,
    order = first
  if (!Array.isArray(plan)) throw Error('No plan')
  for (const [i, m] of plan.entries()) {
    if (
      !m ||
      !Number.isInteger(m.id) ||
      !Number.isInteger(m.d) ||
      !Number.isInteger(m.a) ||
      b[m.a]?.at(-1) !== m.id ||
      !b[m.a].includes(order) ||
      m.k !== order
    )
      throw Error('Source or order at ' + i)
    if (m.d === -1) {
      if (m.id !== order++) throw Error('Early dispatch at ' + i)
    } else {
      if (m.id === order || m.d === m.a || !b[m.d] || closed(ban, m.d) || b[m.d].length >= H)
        throw Error('Landing at ' + i)
      b[m.d].push(m.id)
    }
    b[m.a].pop()
  }
  if (b.flat().length) throw Error('Incomplete')
  return { lifts: plan.length, dispatches: order - first, relocations: plan.length - order + first }
}
export function compare(b, ban = -1) {
  const base = nearest(b, ban),
    { plan, visits, proved } = solve(b, ban)
  if (!plan) throw Error('blocked')
  return {
    base,
    plan,
    visits,
    proved,
    metrics: check(b, plan, ban),
    baseline: base ? check(b, base, ban) : null,
  }
}
export function forks(b, ban = -1) {
  return options(b, ban)
    .filter((m) => m.d !== -1)
    .map((m) => {
      const after = apply(b, m),
        s = solve(after, ban)
      return {
        ...m,
        lifts: s.plan ? s.plan.length + 1 : Infinity,
        proved: s.proved,
        cover: Math.min(...b[m.d]) < m.id ? Math.min(...b[m.d]) : null,
      }
    })
}
export function generate(seed, count = 15) {
  let a = Array.from({ length: count }, (_, i) => i + 1)
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  for (let i = count - 1; i > 0; i--) {
    let j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return Array.from({ length: 6 }, (_, i) => a.filter((_, j) => j % 6 === i))
}
