# Current state

Moved from the README on 2026-12-10. This is the detailed list of what is
implemented; the current phase, validation status, and next step are in the
[project status](../PROJECT_STATUS.md).

Roadmap Milestones 1–7 and a provisional themed presentation slice are implemented:

- A real phone successfully connected over local Wi-Fi and produced exactly one low-latency host event per deliberate primary-button press, including rapid presses.
- A host creates one temporary four-character room code for up to four distinctly identified controllers.
- Every controller has one large primary action and four smaller labelled secondary controls.
- Typed `down` and `up` phases reach only the controller's own room host.
- Capacity, invalid joins, duplicate names, disconnection, 20-second reconnection, grace expiry, isolation, and host closure are handled.
- The host detects suitable local IPv4 addresses and generates a local SVG QR code containing a controller URL and the room code.
- A scanned controller link prefills the room code but still requires a display name and server-validated join.
- Manual room-code entry remains fully supported.
- Signal Sprint provides one primitive server-authoritative validation game with
  a lobby, three-second countdown, 30-second round, results, replay, and return
  to lobby.
- Correct five-button matches score and advance a geometric marker; wrong
  matches record a mistake and cause a 600 ms server-authoritative stun.
- The first player to 15 wins immediately. Otherwise the highest score wins at
  the time limit, including explicit joint winners for ties.
- Players retain round state through temporary reconnection, late joiners wait
  for the next round, and expired participants become inactive for that round.
- Signal Sprint now takes place in one connected temporary Event Rescue venue.
  A reversible PixelLab prototype path supplies one approved neutral robot per
  player and four-state station art for lighting, sound, decorations/event
  setup, and stage machinery; P1 is red/circle, P2 blue/square, P3
  yellow/triangle, and P4 green/diamond.
- One to four active workstations scale across the foreground without empty
  placeholders. Each robot operates a desk-mounted independent cue while the
  slot-mapped station changes its own part of the central stage: lighting,
  speaker signals, venue dressing, or curtains/backdrop/platform.
- The repository-owned CSS robot and station remain the intentional
  working/losing and image-load fallback. Set
  `VITE_SIGNAL_SPRINT_PIXELLAB_SPRITES=false` at build or dev startup to use
  that fallback for every generated state.
- The host acknowledges every accepted server-received controller down, while
  correct, wrong, stunned, working, winning, and losing presentation remains
  derived from authoritative game snapshots.
- Joined phones use a vertical no-scroll layout: a large round A followed by
  full-width 1 RED, 2 BLUE, 3 YELLOW, and 4 GREEN controls.

Signal Sprint and its Event Rescue world are provisional prototype content used
to validate the shared-screen gameplay loop. They are not final branding,
production artwork, or an approved production minigame. The PixelLab files are
an internal production-pipeline proof with recorded provenance, not cleared
commercial art. The four slot-tied station responsibilities are provisional
presentation candidates; their final roles and art direction remain unresolved
pending multiplayer playtesting. The project
still contains no tournament flow, audio production, game engine, progression,
matchmaking, accounts, database, deployment, or cloud service.
