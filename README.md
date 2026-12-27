# LiftOps | When the shortest route is the wrong one

[Run the simulation](https://1739467001-svg.github.io/liftops-yard/) · [Replay a failure](REPLAY.md) · [Planning data](benchmark.csv) · [Risk data](risk.csv)

A dispatch desk needs to get box 01 onto a truck. Box 16 is sitting on it. The fastest plan by lift count puts 16 in lane B. A sensor warns that E may stop accepting landings after one move. Should the crane still pick B?

| First move | E stays open | E closes after lift 1 |
| --- | ---: | ---: |
| E → B | 20 | 24 |
| E → D | 21 | 23 |
| E → F | 21 | 23 |
| E → A | 21 | 23 |

The controller chooses D. It minimizes the larger of the two lift counts, then prefers lower open cost, the incumbent plan, shorter lane distance and lower lane index. F ties D on distance. C costs 21 or 24. This is **one-step robust planning** with an explicit failure scenario. The warning is a supplied observation. No model predicts its probability.

## Try it in one minute

1. In a fresh tab choose **Test E closure**. The simulator confirms the landing, closes E and pauses. Lift 03 can no longer send box 15 from B to E. The new destination is A. One lift stays confirmed and 22 remain.
2. Refresh. Review **Decision log → View R2** and step through the change. Exit replay. Select **Close all**. The policy withholds even an exposed pickup because it cannot verify the whole suffix. Choose **Restore access** to continue.
3. For automatic execution choose **Run drill → Start new drill** and set the speed to 8×. The bay clears in 23 simulated lifts with E closed. **Run shift** alone does not force the predicted incident.
4. Try **Manifest → Case 33**. Block A. The first landing changes from A to F and total work rises from 24 to 25. Or provide your own manifest.

## What runs where

The deployed site and offline index.html run a complete controller per browser tab. WebGL 2 displays the scene. A simple stack view is available on devices without WebGL. The optional Node service runs the same JavaScript controller on loopback with a persistent journal. The public site has no write endpoint, credentials, telemetry or external model calls.

```text
Manifest / access change / warning / simulated confirmation
                    |
            Event gate and revision check        src/dispatch.mjs
                    |
       Reconstruct from confirmed prefix
                    |
       Check previous suffix against new limits
                    |
     Search open and failure branches            src/policy.mjs
                    |
     Independent replay of candidate moves       src/planner.mjs
                    |
       Commit recommendation or hold
                    |
     3D playback / JSON trace / loopback API     src/main.js, src/yard.js, server.mjs
```

The planner uses classical AI state-space search. A nearest-landing rollout gives a feasible upper bound when available. Remaining pickups plus boxes above an earlier pickup give a lower bound. Branch-and-bound prunes uncompetitive paths and memoizes stack layouts. Every individual solve has a 65,000-node budget. A watch compares at most five destinations in two futures, plus the nominal solve. A capped search can return a checked feasible incumbent without a proof. Missing feasible plans trigger a hold. The verifier reconstructs moves using separate logic, without the search move generator or transition helper.

## Reproduce locally

Use Node 22 or newer. The bundled browser and tests run without npm dependencies. To modify the front end, run `npm ci` and `npm run build`.

```sh
npm test
npm run benchmark
node verify.mjs example.json
node server.mjs
```

The service starts at http://127.0.0.1:8046. In a second terminal run `node feed.mjs close`, then `node feed.mjs advance`. In the local UI choose **Manifest → Import loopback journal**. See [REPLAY.md](REPLAY.md) for operating limits and failure cases.

## Results and limits

- **All lanes open** — 200 deterministic yards, seeds 1–200, 16 boxes each. Nearest required 5,148 lifts. Search required 4,431, a 13.93% reduction. Search won 193 and tied seven. 200 additional single-closure plans passed replay.
- **Unexpected closure after one lift** — same 200 yards × six lanes. Both policies replan after the incident. Compared with taking the open-plan first move, the risk policy improved 16 cases, tied 1,184 and lost zero. It saved 17 lifts in aggregate. With all warnings false it cost one extra lift in aggregate. All 1,200 comparisons finished within budget. Seed 21 is a deliberately selected trade-off, not the average result.
- **Verification** — a FIFO reference matches 100 small cases. A separate sweep covers all 64 closure masks on small yards and checks the worst-case optimum for 63 masks with an available watch lane. The service test includes stale revisions, contradictory moves, duplicate delivery, recovery and restart.

The model permits 1–17 boxes, six stacks, height four, ascending pickups, top access and relocations only from the target stack. A closure blocks incoming boxes only. Counts measure lifts, not minutes, energy, revenue or accident risk. Motion is illustrative. One bay has one serial stream. Physical interlocks, lane travel time, stability, mass, multiple cranes and authentication for shared operations are outside scope.

A practical first user would be a yard planning lead investigating unnecessary rehandles. Pilot in read-only shadow mode on historical manifest and closure events. Compare extra moves, false-alarm cost, holds and tail latency with the dispatcher's actual decisions. A multi-bay deployment would partition events by bay, provide a single writer per partition, and arbitrate shared cranes separately. Those are proposed extensions.

## Development and credits

Built during December 2026. The initial search, seeded layouts and procedural yard were developed on December 19 alongside the related LiftLab and 箱见 prototypes. LiftOps adds its own event controller, conditional planning, access masks, recovery, revision replay and incident drills. This version was built on December 27 for the Zyrelyx Global AI Hackathon. OpenAI Codex assisted implementation, design, testing, English narration and demo production. Three.js and OrbitControls are MIT licensed. DM Sans and IBM Plex Mono are bundled with their licenses. esbuild bundles the site. Playwright captured the live app, local Kokoro synthesized the English voice and FFmpeg encoded the walkthrough. All data are synthetic.
