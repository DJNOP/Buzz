# Project Status

- **Audit date:** 2026-09-17
- **Repository baseline:** `main` contains the implemented Milestones 1–7
  prototype; paused Lighting pre-production remains on its art branch.
- **Current phase:** Gameplay validation
- **Current milestone:** Roadmap Milestone 8 — run one physical
  two-to-four-player Signal Sprint playtest and determine whether players want
  another round.

## Project objective

Create an original, family-friendly shared-screen party game for two to four
people. The host runs on a computer/TV and players use simple phone-browser
controllers. Short games should be immediately understandable, socially
competitive, and replayable.

## Playable state

- `npm.cmd run dev` starts the Socket.IO server, host, and controller locally.
- A host can create one in-memory four-character room. Up to four controllers
  can join by room code or a QR-generated local URL.
- Controllers send paired `down`/`up` events for one primary and four secondary
  buttons. The server associates input with the joined player and room.
- Disconnected controllers have a 20-second token-based reconnection window.
- Signal Sprint is technically playable: lobby, three-second countdown,
  30-second round, per-player targets and scores, 600 ms wrong-input stun,
  first-to-15 finish, timeout/joint winners, replay, and return to lobby.
- The host currently presents Signal Sprint in the provisional Event Rescue
  venue with service robots and slot-derived Lighting, Sound, Event Setup, and
  Machinery stations.
- There is no tournament/cup loop, second minigame, persistence, internet play,
  production deployment, or approved production art/audio.

## Confirmed completed work

- Repository/workspace foundation and source-of-truth documentation.
- One-controller local-network connection and primary-input proof.
- Five-button controller input, in-memory rooms, capacity, isolation,
  disconnect/reconnect, and automated coverage.
- Local QR URL generation, room-code prefilling, address selection, and manual
  join fallback. A real-camera QR acceptance result is not documented.
- One focused server-authoritative Signal Sprint prototype.
- Reversible CSS/PixelLab presentation proof with provenance records and
  retained browser-QA screenshots.
- Windows start/stop launchers that wrap the canonical development command and
  track only their dedicated Buzz process tree.

## Current work

**Technical previews for [#5](https://github.com/DJNOP/Buzz/issues/5), 2026-12-28.**
[Replay draft #6](https://github.com/DJNOP/Buzz/pull/6) provides the verified base
for [arena draft #7](https://github.com/DJNOP/Buzz/pull/7).
Adds a repeatable 30-second Signal Sprint [reference run](docs/signal-sprint-replay.md),
a [glossary](GLOSSARY.md), and a server guard against redelivered input. The
reference first reproduced the defect (2 to 3 points) and now passes all seven
checks. Independent runs yielded identical 40-entry traces and a final 3–1.
Typecheck, all 112 tests, and the production build passed. The multiplayer smoke
script also passed against built entry pages and Socket.IO on loopback with a
synthetic discovery address. Physical phone, camera, and TV playtests are pending.

Reviewed technical previews use the separate `studio/integration` branch.
The next product milestone is a physical playtest with two to four phones and a TV.
The [arena preview guide](prototypes/signal-sprint-arenas/README.md) lists the start
commands and browser checks.

The paragraphs below are from the 2026-09-17 audit.

No application implementation is currently required. This audit re-established
the repository evidence and documentation.

The paused `art/signal-sprint-lighting-station-kit` branch contains a detailed
Lighting-station pre-production specification and two approved direction
references. A separate unmerged branch,
`feat/signal-sprint-lighting-interaction-diorama`, contains a WIP art-heavy
runtime experiment. Neither is evidence that Signal Sprint is fun, and both
should remain paused until the physical playtest supplies a reason to continue.

## Next

1. Run the documented physical playtest with two to four phones and a TV.
2. Record enjoyment, desire for another round, social/readability issues,
   controller comfort, QR/device friction, and perceived latency.
3. Use that evidence to choose exactly one follow-up: revise Signal Sprint,
   prototype a second game, or resume only the visual work the test justifies.

## Current blockers

No known technical blocker. Product progress now depends on arranging and
recording the physical multiplayer playtest.

## Validation status

| Area | Verified status |
| --- | --- |
| Type safety | `npm.cmd run typecheck` passed on 2026-09-17. |
| Automated tests | 98 tests passed: controller 5, host 33, server 52, shared 8. |
| Production build | `npm.cmd run build` passed on 2026-09-17. |
| Live software smoke | `npm.cmd run smoke` passed against the running stack on 2026-09-17, covering two rooms, joining, all five inputs, isolation, stun, scoring, replay, reconnection, and host closure. |
| Browser/layout QA | Retained screenshots and prior repository records cover host/controller target sizes and one-to-four-player states; this audit did not repeat interactive browser QA. |
| Physical device evidence | Earlier repository records confirm one phone connected and primary input reached the host with low perceived latency. Real-camera QR scanning and a four-phone session remain unverified. |
| Physical multiplayer enjoyment | No documented two-to-four-player playtest. Fun, social clarity, accessibility, controller ergonomics, and desire for another round remain unverified. |

## Minigame pipeline

- **Ideas:** 0 additional concrete minigames found.
- **Candidates:** 0.
- **Prototypes:** 1 — Signal Sprint.
- **Playtested:** 0 with documented physical multiplayer evidence.
- **Approved:** 0 production minigames.
- **Parked/rejected:** 0 documented minigames.

See [Game ideas](docs/game-ideas.md) for the recovered interaction and evidence.

## Important unresolved decisions

- Is Signal Sprint enjoyable and socially readable with two to four people?
- Are the five-button layout and colour/shape identities comfortable and
  distinguishable on real phones and a television?
- Which, if any, Event Rescue, robot, station, and PixelLab work is worth
  retaining after gameplay validation?

## Scope and investment guardrail

Gameplay evidence comes before further bespoke art, additional content, a
generic minigame framework, or a game engine. Prototypes should use a coherent,
reusable visual language that is good enough for meaningful playtesting while
minimizing production-art investment until the interaction is validated.

## Key documents

- [README](README.md) — setup, operation, and manual test instructions.
- [Product definition](docs/product.md) — target experience and product constraints.
- [Architecture](docs/architecture.md) — implemented technical boundaries.
- [Roadmap](docs/roadmap.md) — milestone sequence and current gate.
- [Decisions](docs/decisions.md) — accepted and provisional decisions.
- [Open questions](docs/open-questions.md) — unresolved product/technical choices.
- [Game ideas](docs/game-ideas.md) — gameplay inventory and validation state.
- [PixelLab provenance](docs/art-provenance/pixellab/README.md) — temporary asset audit trail.
- [Agent guidance](AGENTS.md) — repository working rules.

## Current workflow behavior

Current for this checkout (workflow PR [#2](https://github.com/DJNOP/Buzz/pull/2),
branch `codex/workflow-controls-20261008`): agent startup reads `PROJECT_STATUS.md` and
only the task-relevant documents; `.codex/config.toml` no longer overrides model or
effort, so user settings apply; and `.github/workflows/ci.yml` (job `validate`: Node 24,
`npm ci`, shared build, typecheck, tests, production build; read-only permissions) is a
real workflow definition. Evidence: the exact-head review and a passing `validate` check
on `f595fd7` were recorded on 2026-10-08. Current integration status comes from the PR
and Git, not from this file. No rendered, smoke, or physical-playtest acceptance is
implied; the product priorities and the gameplay-validation gate are unchanged.

The two candidate blocks below are dated historical checkpoints. Their "unmerged",
"not yet run on GitHub, reviewed", and "next setup step" wording described the state when
they were written and is superseded by the note above. The "Terra Medium" fallback in the
first block is also historical: the model override was removed.

## Workflow setup candidate — 2026-09-22 (historical)

Personal development guidance now records coherent work packages, ordinary corrections,
routine GitHub delivery, review before acceptance/integration, and separate rendered and
physical-playtest evidence. The repository fallback is Terra Medium; explicit task
selection takes precedence. Diff/link review passed; no app or physical playtest was run
for these documentation/configuration edits. This setup branch is a review candidate,
not a change to the gameplay-validation gate or the active checkout's unpublished work.
Next setup step: review the draft PR, authorise integration, and load the resulting
checkout in a new task. Current product priorities above remain unchanged.

## Workflow controls candidate — 2026-10-08 (historical checkpoint)

Unmerged candidate on `codex/workflow-controls-20261008` (base `7c36425`): adds
`.github/workflows/ci.yml` (clean-checkout `npm ci`, shared build, typecheck, tests,
production build on Node 24; no new dependencies), removes the stale model/effort
overrides from `.codex/config.toml` so user settings are inherited, and makes AGENTS
startup reading selective. Not yet run on GitHub, reviewed, or accepted; product status
and the gameplay-validation gate above are unchanged.
