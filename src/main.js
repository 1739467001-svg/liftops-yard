import { yard } from './yard.js'
import { dispatcher } from './dispatch.mjs'
import { encode, generate, read } from './planner.mjs'
const $ = (id) => document.getElementById(id),
  dialog = document.querySelector('dialog')
const letters = 'ABCDEF',
  all = [0, 1, 2, 3, 4, 5],
  lane = (i) => (i < 0 ? 'Out' : letters[i]),
  pad = (n) => String(n).padStart(2, '0')
const path = (m) => lane(m.a) + ' → ' + lane(m.d)
let model
try {
  model = yard($('world'))
} catch {
  $('world').className = 'fallback'
  model = {
    draw(b, m, f, closed) {
      $('world').innerHTML = b
        .map(
          (stack, i) =>
            '<div class="' +
            (closed.includes(i) ? 'danger' : '') +
            '">' +
            stack
              .slice()
              .reverse()
              .map((n) => '<b>' + pad(n) + '</b>')
              .join('') +
            lane(i) +
            '</div>',
        )
        .join('')
    },
    view() {},
    frame() {},
    night() {},
  }
  document.querySelector('.cluster').hidden = true
}
let history = null,
  q,
  run = false,
  one = false,
  drill = false,
  rate = 1,
  f = 0,
  last = 0,
  dark = false,
  cam = 0,
  pending = null,
  toastTimer,
  stored = true
const storage = 'liftops-v2.1'
function toast(msg) {
  clearTimeout(toastTimer)
  $('toast').hidden = false
  $('toast').textContent = msg
  toastTimer = setTimeout(() => ($('toast').hidden = true), 3400)
}
function persist() {
  try {
    sessionStorage.setItem(storage, JSON.stringify(q.events))
    stored = true
  } catch {
    stored = false
  }
}
function send(e) {
  const revision = q.events.length
  q.handle({ id: 'evt-' + (revision + 1), revision, ...e })
  persist()
}
const standard = () => encode(generate(21, 16))
function start(layout, watch = null) {
  read(layout)
  q = dispatcher()
  f = 0
  run = one = drill = false
  pending = null
  send({ type: 'start', layout })
  if (watch !== null) send({ type: 'watch', column: watch })
  render()
}
function issue(e) {
  if (f > 0) {
    pending = e
    toast('Change queued for the next lift boundary.')
    render()
    return
  }
  send(e)
  drill = false
  render()
}
function execute() {
  const s = q.state,
    m = s.plan[0]
  if (!m) return
  send({ type: 'confirm', box: m.id, from: m.a, to: m.d })
  f = 0
  if (pending) {
    send(pending)
    pending = null
    drill = false
  } else if (drill && s.watch !== null) {
    send({ type: 'restrict', columns: [...s.closed, s.watch] })
    toast('Sensor update · ' + lane(s.watch) + ' closed after lift ' + q.state.done.length)
  }
  if (one || !q.state.plan.length) one = run = drill = false
  render()
}
function table(candidates, choice, watch) {
  const cost = (n) => n ?? '—'
  const rows = candidates.slice().sort((a, b) => a.to - b.to)
  return (
    '<table><thead><tr><th>Landing</th><th>Stays open</th><th>' +
    lane(watch) +
    ' closes</th></tr></thead><tbody>' +
    rows
      .map(
        (r) =>
          '<tr class="' +
          (r.to === choice ? 'pick' : '') +
          '"><td>' +
          lane(r.to) +
          (r.to === choice ? ' ✓' : r.nominal ? ' · min' : '') +
          '</td><td>' +
          cost(r.open) +
          '</td><td>' +
          cost(r.closed) +
          '</td></tr>',
      )
      .join('') +
    '</tbody></table>'
  )
}
function reason(s) {
  const m = s.plan[0],
    a = s.candidates.find((r) => r.nominal),
    b = s.candidates.find((r) => r.to === m?.d)
  if (s.hold) return s.hold + '. Change landing access or clear the risk signal.'
  if (!m) return 'All pickups left in order. Download the event journal to verify this shift.'
  if (s.rejection) {
    const r = s.rejection
    return (
      'Rejected lift ' +
      pad(s.done.length + r.index + 1) +
      ' (' +
      path(r.move) +
      '). ' +
      s.done.length +
      ' confirmed, ' +
      s.metrics.lifts +
      ' rechecked.'
    )
  }
  if (a && b && a.to !== b.to)
    return (
      'If ' +
      lane(s.watch) +
      ' closes, ' +
      lane(b.to) +
      ' takes ' +
      b.closed +
      ' lifts vs ' +
      (a.closed === null ? 'no route via ' + lane(a.to) : a.closed + ' via ' + lane(a.to)) +
      '. If open, ' +
      (b.open - a.open >= 0 ? '+' : '') +
      (b.open - a.open) +
      ' lift' +
      (b.open - a.open === 1 ? '' : 's') +
      '.'
    )
  if (a)
    return (
      'Tested ' + lane(s.watch) + ' closing after the next lift. The current move covers both outcomes.'
    )
  if (s.decision === 'recover')
    return 'Replay passed. Resuming after lift ' + pad(s.done.length) + ' without repeating work.'
  if (m.d < 0)
    return 'Pickup ' + pad(m.id) + ' is exposed. Dispatch now to keep the gate sequence in order.'
  return 'Move the top blocker to reach pickup ' + pad(m.k) + '. Every remaining lift passed replay.'
}
function render() {
  const s = q.state,
    m = s.plan[0],
    n = s.done.length,
    complete = !s.current.flat().length,
    total = n + s.plan.length
  if (!m) run = false
  $('rev').textContent = 'REV ' + String(s.revision).padStart(3, '0')
  $('heading').textContent = s.hold
    ? 'Hold dispatch'
    : complete
      ? 'Bay cleared'
      : m.d < 0
        ? 'Dispatch ' + pad(m.id)
        : 'Send ' + pad(m.id) + ' to ' + lane(m.d)
  $('heading').className = s.hold ? 'danger' : ''
  $('why').textContent = reason(s)
  $('watch').innerHTML =
    '<option value="-1">None</option>' +
    all
      .filter((i) => !s.closed.includes(i))
      .map((i) => '<option value="' + i + '">Watch ' + lane(i) + '</option>')
      .join('')
  $('watch').value = s.watch ?? -1
  $('watch').disabled = complete || !!pending
  $('analysis').innerHTML = s.candidates.length
    ? table(s.candidates, m?.d, s.watch)
    : s.hold
      ? '<h3 class="danger">No lift issued</h3><p>The last confirmed stack is preserved. Pickups still follow the original order.</p>'
      : complete
        ? '<h3 class="green">' +
          n +
          ' confirmed lifts</h3><p>' +
          s.initial.flat().length +
          ' pickups · ' +
          (n - s.initial.flat().length) +
          ' relocations · ' +
          q.events.length +
          ' accepted events</p>'
        : '<table><tr><th>Route</th><th>Remaining</th><th>Shift total</th></tr><tr class="pick"><td>Planner</td><td>' +
          s.metrics.lifts +
          '</td><td>' +
          total +
          '</td></tr><tr><td>Nearest</td><td>' +
          (s.baseline ?? '—') +
          '</td><td>' +
          (s.baseline === null ? '—' : n + s.baseline) +
          '</td></tr></table>'
  $('verification').textContent = s.hold
    ? '■  HOLD  /  ' + n + ' confirmed'
    : complete
      ? '✓  Full shift replayed'
      : '✓  Replay passed · ' +
        (s.proved ? (s.watch === null ? 'Minimum proved' : 'Worst case checked') : 'Search capped')
  $('verification').className = s.hold ? 'danger' : ''
  const prior = s.rejection?.move

  let headline = '',
    note = ''
  if (s.candidates.length) {
    headline = 'Two futures per move'
    note = 'Minimize the higher lift count. Break ties by open cost, original plan, then proximity.'
  } else if (s.hold) {
    headline = 'Interlock active'
    note = 'The plan must clear the entire bay before the simulator can confirm another lift.'
  } else if (complete) {
    headline = 'Journal ready'
    note = 'Review the shift at any revision in the decision log.'
  } else if (s.rejection) {
    const alt = s.plan[s.rejection.index]
    headline = 'Rejected  ·  #' + pad(prior.id) + '  ' + path(prior)
    note = alt
      ? 'Replacement at lift ' +
        pad(s.done.length + s.rejection.index + 1) +
        '  ·  #' +
        pad(alt.id) +
        '  ' +
        path(alt)
      : 'Removed from the remaining queue.'
  } else {
    headline = 'Independent replay'
    note = 'Top access, pickup order, tier limit and landing access checked before release.'
  }
  $('explain').innerHTML = '<b>' + headline + '</b><p>' + note + '</p>'
  $('help').textContent = pending
    ? 'Queued · applies after this lift'
    : s.closed.length
      ? 'Closed to landings · ' + s.closed.map(lane).join(' + ')
      : 'Select a lane to block new landings.'
  $('lanes').innerHTML = all
    .map(
      (i) =>
        '<button id="lane' +
        i +
        '" class="' +
        (s.closed.includes(i) ? 'block' : i === s.watch ? 'watch' : '') +
        '" aria-label="Toggle lane ' +
        lane(i) +
        '" aria-pressed="' +
        s.closed.includes(i) +
        '">' +
        lane(i) +
        '</button>',
    )
    .join('')
  all.forEach((i) => {
    const el = $('lane' + i)
    el.disabled = complete || !!pending
    el.onclick = () =>
      issue({
        type: 'restrict',
        columns: s.closed.includes(i) ? s.closed.filter((j) => j !== i) : s.closed.concat(i),
      })
  })
  $('lock').textContent = s.closed.length === 6 ? 'Open all' : 'Close all'
  $('lock').disabled = complete || !!pending
  $('incident').textContent = complete
    ? 'New shift'
    : s.hold
      ? 'Restore access'
      : s.watch !== null
        ? 'Test ' + lane(s.watch) + ' closure'
        : s.closed.length
          ? 'Open all lanes'
          : 'Block next landing'
  $('incident').disabled =
    (drill && run) ||
    !!pending ||
    (!s.hold && !complete && s.watch === null && !s.closed.length && !s.plan.some((x) => x.d >= 0))
  $('simulation').textContent = drill && m ? 'Drill active' : 'Run drill ↗'
  $('simulation').disabled = drill && !!m
  $('play').textContent = run
    ? 'Ⅱ   Pause'
    : complete
      ? '↺   Restart'
      : f
        ? '▶   Resume'
        : '▶   Run shift'
  $('step').disabled = !m || run
  $('play').disabled = !!s.hold
  $('count').textContent = n + ' / ' + (s.hold ? '—' : total) + ' lifts'
  $('track').innerHTML = Array.from(
    { length: total },
    (_, i) => '<b class="' + (i < n ? 'ok' : i === n ? 'now' : '') + '"></b>',
  ).join('')
  $('confirmed').textContent =
    s.initial.flat().length - s.current.flat().length + ' / ' + s.initial.flat().length + ' dispatched'
  $('strip').innerHTML = m
    ? s.plan
        .slice(0, 5)
        .map(
          (v, i) =>
            '<div class="move">' +
            (i ? 'L' + pad(n + i + 1) : 'NEXT') +
            ' · #' +
            pad(v.id) +
            '<strong>' +
            path(v) +
            '</strong></div>',
        )
        .join('')
    : '<div class="move" style="grid-column:1/-1">' +
      (complete ? 'Shift complete · all containers dispatched' : 'Waiting for a verified route') +
      '</div>'
  $('stage').textContent = m
    ? '#' + pad(m.id) + '  /  ' + path(m)
    : s.hold
      ? 'Landing hold'
      : 'All clear'
  $('altKey').hidden = !(m && s.candidates.length && s.nominalMove.d !== m.d)
  $('banKey').hidden = !s.closed.length
  document.querySelector('.legend').hidden = !m && !s.hold
  $('foot').textContent =
    (stored ? 'Tab journal' : 'Memory only') +
    '  /  ' +
    q.events.length +
    ' events  /  ' +
    s.visited.toLocaleString('en-US') +
    ' search nodes  /  ' +
    (model && document.querySelector('canvas') ? 'WebGL 2' : '2D fallback')
  draw()
}
function draw() {
  const s = q.state,
    m = s.plan[0]
  const visible = history ?? s
  model.draw(
    visible.current,
    visible.plan[0],
    history ? 0 : f,
    visible.closed,
    visible.done.at(-1),
    visible.watch,
    visible.candidates.length ? visible.nominalMove?.d : null,
  )
  if (history) {
    $('stage').textContent = visible.plan[0]
      ? '#' + pad(visible.plan[0].id) + '  /  ' + path(visible.plan[0])
      : visible.hold
        ? 'Landing hold'
        : 'All clear'
    $('phase').textContent = 'REPLAY  /  REV ' + visible.revision
    document.querySelector('.legend').hidden = true
    return
  }
  let phase = !m
    ? s.hold
      ? 'STOPPED'
      : 'COMPLETE'
    : f === 0
      ? 'NEXT LIFT'
      : f < 0.105
        ? 'POSITION'
        : f < 0.22
          ? 'LOCK'
          : f < 0.4
            ? 'HOIST'
            : f < 0.61
              ? 'TRAVERSE'
              : f < 0.77
                ? 'LOWER'
                : f < 0.89
                  ? 'RELEASE'
                  : 'CONFIRM'
  $('phase').textContent = (m ? 'LIFT ' + pad(s.done.length + 1) + '   /   ' : '') + phase
}
function frame(t) {
  const dt = Math.min(120, Math.max(0, t - last))
  last = t
  if (run) {
    f += (dt * rate) / 4100
    if (f >= 1) execute()
    else draw()
  }
  model.frame(t)
  requestAnimationFrame(frame)
}
$('play').onclick = () => {
  if (!q.state.plan.length) {
    restart()
    return
  }
  one = false
  run = !run
  render()
}
$('step').onclick = () => {
  one = run = true
  render()
}
$('rate').onclick = () => {
  rate = rate === 1 ? 2 : rate === 2 ? 4 : rate === 4 ? 8 : 1
  $('rate').textContent = rate + '×'
}
function restart() {
  const w = q.events[1]
  start(encode(q.state.initial), w?.type === 'watch' ? w.column : null)
}
$('reset').onclick = restart
$('lock').onclick = () => issue({ type: 'restrict', columns: q.state.closed.length === 6 ? [] : all })
$('watch').onchange = (e) =>
  issue({ type: 'watch', column: +e.target.value < 0 ? null : +e.target.value })
$('incident').onclick = () => {
  const s = q.state
  if (s.hold) {
    if (s.watch !== null) send({ type: 'watch', column: null })
    issue({ type: 'restrict', columns: [] })
    return
  }
  if (!s.plan.length) {
    start(standard(), 4)
    return
  }
  if (s.watch !== null) {
    drill = true
    one = run = true
    render()
    return
  }
  issue({ type: 'restrict', columns: s.closed.length ? [] : [s.plan.find((x) => x.d >= 0).d] })
}
$('simulation').onclick = () => {
  modal(
    'Incident drill',
    '<h2>Can the yard finish?</h2><p>This starts a fresh 16-box shift. A sensor warns of a possible closure at E. After the first lift the simulator closes E. The controller must invalidate the old route and clear the bay on its own.</p><p>Pause to inspect a decision, reload to test recovery, or interrupt with another closure. Reset replaces this tab’s journal.</p><button class="primary" id="drill">Start new drill</button>',
  )
  $('drill').onclick = () => {
    dialog.close()
    start(standard(), 4)
    drill = run = true
    render()
  }
}
function camera(i) {
  cam = i
  model.view(i)
  for (let j = 0; j < 4; j++) $('cam' + j).classList.toggle('active', j === i)
}
for (let j = 0; j < 4; j++) $('cam' + j).onclick = () => camera(j)
$('night').onclick = () => {
  dark = !dark
  model.night(dark)
  $('night').textContent = dark ? 'Day' : 'Night'
}
function leaveHistory() {
  history = null
  $('history').hidden = true
  for (const el of [document.querySelector('aside'), $('console'), $('edit')]) el.inert = false
  render()
}
function replay(revision) {
  history = dispatcher(q.events.slice(0, revision)).state
  dialog.close()
  $('history').hidden = false
  $('history').innerHTML =
    '<button id="prev" aria-label="Previous">←</button><span>Rev ' +
    revision +
    ' / ' +
    q.events.length +
    ' · ' +
    history.done.length +
    ' confirmed</span><button id="next" aria-label="Next">→</button><button id="live">Exit replay</button>'
  $('prev').disabled = revision === 1
  $('next').disabled = revision === q.events.length
  $('prev').onclick = () => replay(revision - 1)
  $('next').onclick = () => replay(revision + 1)
  $('live').onclick = leaveHistory
  for (const el of [document.querySelector('aside'), $('console'), $('edit')]) el.inert = true
  draw()
}
function modal(title, html) {
  run = false
  if (history) leaveHistory()
  render()
  $('modalTitle').textContent = title
  $('inside').innerHTML = html
  dialog.showModal()
  dialog.scrollTop = 0
}
$('close').onclick = () => dialog.close()
$('audit').onclick = () => {
  const events = q.events
  modal(
    'Decision log · newest first',
    '<h2>' +
      events.length +
      ' accepted events</h2><p>Each revision reconstructs the stacks, searches the remaining work and checks every lift. Export to verify independently.</p>' +
      q.trace
        .slice()
        .reverse()
        .map((t) => {
          const e = events[t.revision - 1]
          const headline =
            e.type === 'confirm'
              ? 'Confirmed #' + pad(e.box) + ' · ' + lane(e.from) + ' → ' + lane(e.to)
              : e.type === 'watch'
                ? t.watch === null
                  ? 'Risk cleared'
                  : 'Watch ' + lane(t.watch)
                : e.type === 'start'
                  ? 'Manifest accepted'
                  : t.closed.length
                    ? 'Closed ' + t.closed.map(lane).join(' + ')
                    : 'Access restored'
          return (
            '<div class="entry"><div class="row"><b>' +
            headline +
            '</b><button class="revision" data-rev="' +
            t.revision +
            '">View R' +
            t.revision +
            ' ↗</button></div><p class="' +
            (t.hold ? 'danger' : 'green') +
            '">' +
            t.decision +
            ' · ' +
            t.confirmed +
            ' confirmed · ' +
            (t.remaining ?? '—') +
            ' remaining</p>' +
            (t.rejection
              ? '<p class="yellow">Rejected #' +
                pad(t.rejection.move.id) +
                ' · ' +
                path(t.rejection.move) +
                ' at lift ' +
                pad(t.confirmed + t.rejection.index + 1) +
                '</p>'
              : '') +
            (t.hold ? '<p>' + t.hold + '</p>' : '') +
            (t.candidates.length ? table(t.candidates, t.move?.d, t.watch) : '') +
            '<small>' +
            t.visited +
            ' nodes · ' +
            (t.proved ? 'search complete' : 'budget reached') +
            '</small></div>'
          )
        })
        .join(''),
  )
  document
    .querySelectorAll('.revision')
    .forEach((btn) => (btn.onclick = () => replay(+btn.dataset.rev)))
}
$('edit').onclick = () => {
  modal(
    'Manifest · start a new shift',
    '<h2>Change the yard</h2><p>Six stacks, bottom first. Separate stacks with |. Use consecutive IDs from 1, up to 17 boxes and four tiers. A new shift replaces this tab’s journal.</p><textarea id="manifest" aria-label="Container stacks">' +
      encode(q.state.initial) +
      '</textarea><p id="warning"></p><button class="primary" id="apply">Load yard</button> <button id="sample">Case 33</button> <button id="random">Random</button> <button id="default">Risk case</button><p>Case 33 starts at 24 lifts. Block A to trigger a 25-lift replacement. Risk case loads the E warning.</p><div id="syncArea"></div>',
  )
  $('apply').onclick = () => {
    try {
      start($('manifest').value)
      dialog.close()
    } catch {
      $('warning').textContent = 'Invalid manifest. Check IDs, tiers and stack count.'
    }
  }
  $('sample').onclick = () => {
    start(encode(generate(33, 16)))
    dialog.close()
  }
  $('random').onclick = () => {
    start(encode(generate(1 + Math.floor(Math.random() * 10000), 16)))
    dialog.close()
  }
  $('default').onclick = () => {
    start(standard(), 4)
    dialog.close()
  }
  if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') {
    $('syncArea').innerHTML =
      '<button id="sync">Import loopback journal</button><p>Creates a local copy. Controls never write to the service.</p>'
    $('sync').onclick = async () => {
      try {
        const data = await (await fetch('/journal', { cache: 'no-store' })).json()
        restore(data)
        dialog.close()
      } catch {
        $('warning').textContent = 'No valid loopback journal available.'
      }
    }
  }
}
$('about').onclick = () =>
  modal(
    'Evidence · synthetic data',
    '<h2>When does a warning help?</h2><p>For each legal next move, branch-and-bound search solves two futures. The watched lane stays open or closes immediately after this lift. Minimize the larger lift count. Break ties by open cost, original plan, then travel distance and lane index.</p><h3>1,200 paired scenarios</h3><p>200 seeded yards × six possible closures. Against the nominal first move followed by replanning, the risk policy reduced lifts in 16 cases, tied in 1,184 and lost in zero. It saved 17 lifts in total. If all warnings were false, it cost one extra lift across all cases.</p><h3>Separate baseline · all lanes open</h3><p>Across the same 200 yards, nearest landing needed 5,148 lifts. Search used 4,431. That 13.93% difference measures planning, not forecasting.</p><h3>Independent checks</h3><p>Separate replay checks top access, order, height and current bans. An exhaustive reference covers 64 closure masks. Run npm test and npm run benchmark in the source package.</p><p>One simulated bay, no live crane controls or measured time savings. The watch is an input, not a learned prediction. Each search stops at 65,000 nodes.</p>',
  )
$('download').onclick = () => {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(q.export(), null, 2)], { type: 'application/json' }),
  )
  link.download = 'liftops-r' + q.state.revision + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
  toast('Journal exported · verify with node verify.mjs')
}
function restore(events) {
  if (!Array.isArray(events) || !events.length) throw Error('missing journal')
  q = dispatcher(events)
  f = 0
  one = drill = run = false
  pending = null
  persist()
  render()
  toast('Restored · ' + q.state.done.length + ' confirmed · paused')
}
try {
  restore(JSON.parse(sessionStorage.getItem(storage)))
} catch {
  start(standard(), 4)
}
camera(0)
requestAnimationFrame(frame)
