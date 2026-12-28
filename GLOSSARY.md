# Glossary

Shared vocabulary for Buzz. Mechanics live in [architecture](docs/architecture.md).

- **Local press** — a player touching a control. The phone may show it and
  vibrate at once. It says nothing about points.
- **Input event** — one `down` or `up` sent by a controller. A press is one of each.
- **Accepted input** — an input event the server has tied to a connected player
  and found valid, new, and correctly paired. It may still have no game effect,
  for example during a stun.
- **Scored point** — a `down` that the game rules matched to the player's target.
  Only the server awards points.
- **Mistake** — a `down` on any other button while the player may act. It starts a stun.
- **Physical reaction** — what a character and its stage show because of a scored
  point or a mistake. It follows the server's result and never decides it. An
  accepted input alone gets at most a small neutral acknowledgement.
- **Robot action** (*robothandling*) — the movement a robot makes at the part of
  its stage that belongs to the button actually pressed, right or wrong. It is a
  physical reaction, not a source of points.
- **Action cue** (*handlingssignal*) — the light on the physical part that is the
  player's next target, in that button's colour. It shows what is asked for, never what was pressed.
- **Game outcome** (*spiludfald*) — the server's result for one press: a scored
  point or a mistake, with player, button, and time. A press that is early,
  stunned, or redelivered has none.
- **Stun** — 600 ms in which the player's presses have no game effect. It ends
  exactly at `stunnedUntil`; a press at that instant counts.
- **Reconnect** — the same player returning on a new connection within the grace
  period, with score, target, and any stun kept.
- **Redelivery** — the same input event arriving again. A second press of the
  same button is a new input event, not a redelivery.
- **Input sequence** — the number a controller gives each input event so the
  server can recognise redelivery. It is not a time and never affects timing.
- **Reference timeline** — the synthetic list of actions in
  `apps/server/tests/fixtures/signal-sprint-reference.json`.
- **Reference trace** — the ordered public result of running that timeline in
  virtual time. Identical on every run.
- **Replay** — the player-facing **Play again** action, which starts a new round.
  Running the reference timeline is never called a replay.
