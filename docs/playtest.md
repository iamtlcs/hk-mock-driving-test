# Hodgson chaos tests

The baseline was Unity overhaul commit `df4e6e3`. The follow-up used desktop Edge, a local production preview and the compiled Unity physics. The automated driver uses normal steering, throttle and brakes with an automatic gearbox. These counts measure route completion. A player can finish a route with examination faults.

## Initial route results

Each traffic level used seeds 0, 1, 17, 62, 315 and 9001. The reference and compiled physics agreed on every outcome.

| Traffic | Private car before | Private car after | Light goods before | Light goods after |
| --- | ---: | ---: | ---: | ---: |
| Low | 6/6 | 6/6 | 6/6 | 6/6 |
| Medium | 5/6 | 6/6 | 5/6 | 6/6 |
| High | 3/6 | 6/6 | 6/6 | 6/6 |
| Total | 14/18 | 18/18 | 17/18 | 18/18 |

- On Blue Pool Road (high, 62), the learner stopped at 458 m for three simulated minutes. At 578 m, two opposing taxis faced each other about 8 cm apart near a parked van. Oncoming vehicles now use the spare width towards their kerb as they approach a tight pass.
- At the Hawthorn Road exit (high, 17 and medium, 9001), slow traffic now keeps the junction mouth open until the learner clears the turn. Previously the queue could start moving as soon as the learner accelerated.
- The test driver now checks farther into the opposing Blue Pool turn before crossing Sing Woo Road (high, 1) and gives way to through traffic before the Caroline Hill Road merge (medium, 62).

As a separate check, the original driver from the baseline ran against the new traffic with reference physics. It finished all four previously failing private-car runs. It still drove into a taxi at the Caroline Hill merge. Giving way in the test driver resolved that case. Collision detection and examination thresholds stayed unchanged.

## Initial browser results

All 25 checks in the local browser fault suite passed.

| Scenario | Verified behaviour |
| --- | --- |
| Lose WebGL while moving on Stadium Path | The simulation stops. Retry rebuilds the view and returns to the paused session. Resume starts the clock again. A separate run also recovered when the original context never returned. |
| Interrupt one Unity loader, framework or street survey request | Retry loads the scene without a page refresh or repeating setup. |
| Lose focus while holding throttle, steering and a mirror key | Clock and speed freeze. Inputs clear and the view recentres. |
| Try reverse while moving, open the map four times and send 40 rapid inputs | Reverse is rejected. One centred cockpit remains. |
| Disconnect after loading, finish a guest drive and open Replay | The latest route plays offline in the same tab. After reconnecting and reloading, History can still play it. A cold start or another route may require a connection. |
| Replace local history with an object or mix bad rows with a valid report | The app opens and usable reports remain accessible. |
| Move off promptly, then repeat after waiting six seconds | The guide requests a fresh check. The report distinguishes expired observations from missed ones. |
| Open automatic and manual setup at 1280 × 720 | The full Start driving button fits without scrolling. |

All 179 automated tests and the local Postgres checks passed. Browser checks also covered all four vehicle and transmission combinations, history, yard guidance and uphill turn retries. Touch emulation covered rotation fallback, simultaneous steering and throttle, pointer cancellation, mirrors and blind spots at 568 × 320, 667 × 375 and 844 × 390. Test manual controls with learners on physical phones before drawing conclusions about comfort.

Upload rejection, local backup, quota, retry, sign-in recovery and account isolation used mocked requests. No production outage or live account was involved.

## Follow-up on 28 December 2026

The expanded route suite includes seed `273924082`. On Blue Pool Road in heavy traffic, the test car previously stopped at 393 m, partway out around a parked van. An oncoming car now checks the path past a stationary learner before proceeding slowly. The compiled run finished in 536 simulated seconds. Both routes completed at all three traffic levels across seven seeds, giving 42 compiled finishes and 42 reference finishes. A second set of 36 reference drives with seeds 7, 88, 2026, 9381, 17767598 and 273924082 also finished. The sets overlap on the regression seed.

In a separate low-traffic exercise, the pedestrian stepped out after about eight simulated seconds in 15 of 16 approaches. One light goods run had no safe gap. These runs used the normal test driver from the new guided starting points, with seeds 0, 1, 7, 17, 88, 315, 2026 and 9001.

All 209 automated tests, the local Postgres checks and 31 browser fault checks passed. Additional coverage includes the following cases.

- Block the driving screen or street preview download, reconnect and choose **Reload page**. The selected view can open again after reload.
- Save a private car drive and a light goods drive from two guest tabs. Both reports survive even when the second tab misses the storage notification.
- Tap **Shift + E** for 60 ms. The shoulder check reaches at least 1.8 radians (103°) before credit. The guide gives a move-off prompt after the checks.
- Enter parking practice from Stadium Path and return. The distance to the next junction stays the same when the checkpoint is clear.
- Select reverse early in a parking exercise. The map stays on the approach with the original distance to the gold dot. At phone widths the four manual yard buttons each have a minimum width of 44 pixels.
- Retry from the drive report. The acknowledgement box is available immediately and still requires an explicit check.

## Reproduce

Use the local Unity build and installed Playwright Chromium. Set `EDGE=1` to use Microsoft Edge. The browser fault suite only accepts a loopback host.

```sh
npm test
npm run test:routes -- --stress
# With Vite dev running on port 5173
npm run test:unity-routes -- --stress
# With npm run preview -- --port 4174 running after npm run build
node tests/chaos.mjs
```

Without the stress flag each route command runs the usual two medium-traffic drives. The browser suite writes screenshots and `outcomes.json` to `test-results/chaos/`. Compare `context-before.jpg` with `context-lost.jpg`, and `departure-0.jpg` with `departure-6.jpg`.
