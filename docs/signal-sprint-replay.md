# Signal Sprint reference run

One synthetic 30-second round, run through the production `RoomManager` and
`SignalSprintGame` with virtual time and fixed randomness. Use it to check the
rules, or to compare another implementation or presentation against them.

```powershell
npm.cmd run build --workspace @party-game/shared
node --import tsx apps/server/tests/signal-sprint-reference.ts         # ordered trace as JSON
node --import tsx apps/server/tests/signal-sprint-reference.ts --time  # local timing of the same round
npm.cmd test --workspace @party-game/server -- signal-sprint-reference
```

The first command builds the shared package used by both the runner and the focused test.
The full `npm.cmd test` also builds it automatically.

## Source and focused check

The server [game rules](../apps/server/src/signal-sprint-game.ts) determine
targets, points, the 600 ms stun, and the round end. The
[game tests](../apps/server/tests/signal-sprint-game.test.ts) cover the rules
in isolation. To verify the room path, run the focused reference test above.
Its [timeline fixture](../apps/server/tests/fixtures/signal-sprint-reference.json)
includes a press repeated when its colour is valid again, and a press exactly
at the round deadline. Neither adds a point.

## Timeline

[`signal-sprint-reference.json`](../apps/server/tests/fixtures/signal-sprint-reference.json)
is plain data with no UI or TypeScript dependency.

- `at` is milliseconds of virtual time. The game starts at 0, play at 3000, and
  the round ends at 33000.
- `player` is the player number, starting at 1.
- `press` sends `down` then `up` at the same time.
- `redeliver` sends the exact packets of the earlier `pressId` again.
- `randomValue` is returned by every random draw. With 0, the target is the first
  button in protocol order that differs from the previous target.
- Timers due at or before an action's time run first, each at its own scheduled
  time. Equal-time timers run in the order they were scheduled.

## Trace

Each entry has `order`, `at`, and one `type`:

- `accepted-input`: the public event the host receives.
- `game-state`: a public game snapshot, whenever the game emits one.
- `timeline-event`: the state and every controller status after the action `id`.

Reconnection tokens and input sequences are never included.

| Check | Expected |
| --- | --- |
| Correct | P1 scores at 3100; next target is `secondary1`. |
| Wrong | P1's mistake at 3200 stuns until 3800. |
| Stun boundary | No point at 3799; a point at 3800. |
| Reconnect | P1 leaves at 3300 and returns at 3500 with score, target, and stun intact. |
| Redelivery | The 3100 press, sent again at 3900, changes nothing although `primary` is the target again. |
| Results | P1 scores at 32999 but not at 33000. Final 3–1, one mistake each, P1 wins, stuns cleared. |
| Repeatability | Two independent runs give identical traces. |

## Redelivery guarantee

Before this work, the redelivered press scored (2 to 3). `RoomManager` now
ignores an input event whose `inputSequence` is not higher than the last one seen
from that player, including across reconnects.

- It covers clients that send `inputSequence`, as the current controller does.
  Clients that omit it keep only the earlier down/up pairing check.
- It lasts as long as the player's place in the room.
- An event that arrives after a higher-numbered one is dropped, not reordered.
- It handles repeated packets. It does not stop a modified client from inventing
  new presses.

## Measured time

Measured with Node.js v24.21.0, before the redelivery guard, using a
separate probe that is not in this repository. It ran the same rules with four
synthetic players, 96 input events, and 52 game emissions per round: 100 warm-up
rounds, then 7 batches of 200.

| Work per full round | Median | Batch averages |
| --- | --- | --- |
| Rooms, rules, and snapshots | 1143 µs | 891–1366 µs |
| Plus a second host snapshot, four status lookups, and JSON encoding | 1902 µs | 1866–1931 µs |

`--time` uses the same batching on the smaller two-player reference timeline and
includes trace recording. One run after the guard gave a median of 319 µs
(276–366 µs). The workloads differ, so these numbers do not show the guard's cost.

These figures exclude Socket.IO, Wi-Fi, browsers, and physical screens, so they
do not describe perceived latency. No Rust version was measured. The median for a simulated round is 1.14 ms for rooms, rules, and snapshots. The
rule logic is only part of that budget. This measurement gives no reason to
replace it with Rust.
