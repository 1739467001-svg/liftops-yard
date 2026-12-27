# Review a dispatch decision

The browser stores accepted events in session storage. A reload restores the last confirmed stack and pauses. In-flight animation, temporary controls and future drill triggers are not confirmations. A restriction requested during a moving lift applies at the next lift boundary. Clearing the tab or starting a new shift may discard that local journal. Export first.

**Decision log** shows accepted revisions. Select a revision to reconstruct the corresponding 3D state. Replay disables live controls. Exit to resume. **Export** downloads inputs, decision trace and final state. Run `node verify.mjs path/to/export.json` to reconstruct them and compare every field. This is a consistency check. It does not authenticate the source of observations.

## Service

Run `node test-service.mjs` for an isolated HTTP drill with a scratch journal. For manual work choose a fresh file with `JOURNAL=/tmp/liftops-test.ndjson node server.mjs`. Use `PORT` to change the loopback port. The service is for trusted local testing only. Never expose this single-writer endpoint publicly. It has no tenant separation, log compaction or multi-process locking.

GET /state returns the latest state. GET /journal returns accepted events. POST /event accepts JSON from local clients without an Origin header. Supply the current revision and a unique identifier. Start at revision zero. Column indices are zero-based. The examples below are consecutive request bodies.

```json
{"type":"start","revision":0,"id":"s","layout":"10 13 6 | 7 2 15 | 14 8 3 | 12 11 4 | 1 16 | 9 5"}
{"type":"watch","revision":1,"id":"risk","column":4}
{"type":"confirm","revision":2,"id":"lift1","box":16,"from":4,"to":3}
{"type":"restrict","revision":3,"id":"fault","columns":[4]}
{"type":"restrict","revision":4,"id":"stop","columns":[0,1,2,3,4,5]}
{"type":"restrict","revision":5,"id":"recover","columns":[4]}
```

Confirmation must match the currently selected lift. The exit is -1. A watch lasts one lift, or until cancelled with a null column. Restrict replaces the complete closed set. The legacy closure event accepts a single column or -1 to reopen all lanes.

A repeated ID and payload returns the original response with duplicate set to true. Changing the payload, supplying a stale revision or confirming the wrong box yields a conflict. A flushed append precedes publication. The service reconstructs state on restart. Invalid journal entries stop startup for inspection. No physical equipment is connected.
