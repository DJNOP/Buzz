'use strict';
// Fire robotter spiller Signal Sprint på to fysiske baner. Serveren ejer point, fejl, pauser, tid og vinder.
// Filen her oversætter dens beskeder til bevægelse og er en ren funktion af (hændelser, tid).
(function () {
  const { add, sub, mul, norm, len, mix, mix3, clamp, ss, chain, T, RX, RY, td, tp, alongY, SPEC } = window.BM;
  const { body, animate, magnet, track, ring, ik, solveArm, solidsOf, legSolids, SOLID, ARM, shape } = window.BM.rig;
  const WHO = [null, 'orange', 'teal', 'bulder', 'fjeder'], ROBOTS = WHO.slice(1);

  // ---------- to nye kroppe i samme rig ----------
  // Bulder: lav og tung på larvefødder. Fjeder: slank på tre ben med en spiral som ryg.
  Object.assign(SPEC, {
    bulder: { side: { N: -1, F: 1 }, shoulder: { N: [0.86, 0.6, 0.08], F: [0.86, 0.6, 0.08] }, up: 0.6, fore: 0.62, palm: 0.27, neck: [0, 0.93, 0.06], eye: 0.28 },
    fjeder: { side: { N: -1, F: 1 }, shoulder: { N: [0.4, 0.5, 0], F: [0.42, 0.62, 0] }, up: 0.68, fore: 0.7, palm: 0.3, neck: [0, 0.86, 0.02], eye: 0.5 }
  });
  Object.assign(ARM, {
    bulder: { up: [[0.45, 0.16], [0.7, 0.15], [1, 0.17]], fore: [[0.25, 0.17], [0.5, 0.18], [0.72, 0.2], [0.9, 0.21]] },
    fjeder: { up: [[0.35, 0.08], [0.6, 0.07], [1, 0.1]], fore: [[0.25, 0.09], [0.5, 0.1], [0.72, 0.11], [0.9, 0.11]] }
  });
  const { lathe, cuboid, ball } = shape;
  Object.assign(SOLID, {
    bulder: { chest: [cuboid([0, 0.42, 0], [0.69, 0.45, 0.57], 0.14), cuboid([0, 0.2, 0.52], [0.6, 0.2, 0.17], 0.08)], head: [cuboid([0, 0.25, 0], [0.56, 0.28, 0.42], 0.1)] },
    fjeder: { chest: [lathe([[0, -0.08], [0.22, -0.08], [0.31, 0.2], [0.33, 0.5], [0.24, 0.8], [0, 0.88]])], head: [lathe([[0, 0], [0.22, 0.02], [0.37, 0.3], [0.35, 0.62], [0.2, 0.9], [0, 0.98]]), ball([0.05, 0.56, 0.2], 0.28), ball([-0.14, 0.22, 0.24], 0.17)] }
  });

  // ---------- baner ----------
  // Station: robotten står i nulpunktet og ser mod +z. Foran den sidder en stjernevælger med midte i (x, H, D) og fem låse.
  // Robotten holder i knoppen og fører den ud til den lås, spilleren trykkede på. SPOT er låsens retning, r er knoppens vandring.
  const SPOT = { primary: [0, 1], secondary1: [-0.91, 0.42], secondary2: [0.91, 0.42], secondary3: [-0.77, -0.64], secondary4: [0.77, -0.64] };
  const COL = [-5.1, -1.7, 1.7, 5.1], DEPTH = [0.4, -0.05, -0.05, 0.4];
  const ARENAS = {
    A: { yaw: -0.95, shift: 0.68, catch: 0.1, // Stormslusen
      dev: { orange: { D: 1.35, H: 1.32, x: 0.71, hands: ['F'], hs: 0, r: 0.34, pole: [-0.2, 0.1, 1.2] }, teal: { D: 1.25, H: 1.56, x: 0.61, hands: ['N'], hs: 0, r: 0.34, pole: [-0.2, 0.1, 1.2] }, bulder: { D: 1.52, H: 1.06, x: 0, hands: ['N', 'F'], hs: 0.72, r: 0.3 }, fjeder: { D: 1.25, H: 1.3, x: 0.3, hands: ['F'], hs: 0, r: 0.34 } } },
    B: { yaw: 0.95, shift: -0.5, catch: 0.1, // Spejltaget
      dev: { orange: { D: 1.55, H: 1.26, x: -0.09, hands: ['N', 'F'], hs: 0.82, r: 0.3, pole: [-0.2, 0.1, 1.2] }, teal: { D: 1.18, H: 1.35, x: 0, hands: ['N', 'F'], hs: 0.68, r: 0.34, pole: [-0.45, -0.3, 1.1] }, bulder: { D: 1.52, H: 1.06, x: 0, hands: ['N', 'F'], hs: 0.72, r: 0.3 }, fjeder: { D: 1.35, H: 1.25, x: 0.2, hands: ['F'], hs: 0, r: 0.34 } } }
  };
  const station = (arena, n) => { const a = ARENAS[arena], x = COL[n - 1] + a.shift, z = DEPTH[n - 1]; return { x, z, yaw: a.yaw, m: chain(T(x, 0, z), RY(a.yaw)) }; };
  const GRIP = 0.3, barAt = (d, [x, y], side) => [d.x + side * d.hs + d.r * x, d.H + d.r * y, d.D - GRIP]; // knoppen sidder på robottens side af stjernen

  const spotAt = (d, button, out = 0.13) => { const [x, y] = SPOT[button]; return [d.x + (d.r + out) * x, d.H + (d.r + out) * y, d.D]; }; // låsen i stationens mål

  // ---------- serverbeskeder -> hændelser ----------
  // Et udfald vises én gang pr. lastOutcome.sequence. Det, der allerede var sket i den første besked, afspilles ikke igen.
  function reader() {
    const events = [], states = []; let seen = 0, last = null;
    const push = entry => {
      const at = entry.at;
      if (entry.type === 'accepted-input') { if (entry.event.phase === 'down') events.push({ at, kind: 'press', player: entry.event.playerNumber, button: entry.event.button }); return; }
      if (entry.type !== 'game-state') return;
      const g = entry.state, fresh = !last || last.roundId !== g.roundId;
      if (!last) seen = Math.max(0, ...g.players.map(p => p.lastOutcome?.sequence ?? 0));
      if (fresh || last.phase !== g.phase) events.push({ at, kind: g.phase });
      for (const p of g.players.filter(p => p.lastOutcome && p.lastOutcome.sequence > seen).sort((a, b) => a.lastOutcome.sequence - b.lastOutcome.sequence)) { seen = p.lastOutcome.sequence; events.push({ at: p.lastOutcome.occurredAt ?? at, kind: p.lastOutcome.kind, button: p.lastOutcome.button, player: p.playerNumber, sequence: seen, score: p.score }); }
      for (const p of g.players) {
        const was = fresh ? null : last.players.find(q => q.playerId === p.playerId); if (!was) continue;
        if (was.connectionState !== p.connectionState) events.push({ at, kind: p.connectionState === 'connected' ? 'back' : 'away', player: p.playerNumber });
      }
      if (g.phase === 'results' && (fresh || last.phase !== 'results')) for (const p of g.players) events.push({ at, kind: g.winnerPlayerIds.includes(p.playerId) ? 'win' : 'lose', player: p.playerNumber });
      states.push({ at, state: g }); last = g;
    };
    return { events, states, push };
  }
  const stateAt = (feed, ms) => { let s = null; for (const x of feed.states) if (x.at <= ms) s = x.state; else break; return s; };

  // ---------- grundstillinger ----------
  // Arme: [frem, op, ud] fra skulderen. hold = 1: hænderne sidder på stangen. s = håndtagets slag, 0 til 1.
  const BASE = {
    orange: { fwd: 0, side: 0, y: 0.79, pitch: 0.12, roll: 0, twist: 0, squash: 1, s: 0, hold: 1, N: [0.42, -0.5, 0.42], F: [0.42, -0.5, 0.42], brow: -0.2, lid: 0.12, mouth: 0.1, tilt: 0 },
    teal: { fwd: 0, side: 0, y: 1.5, pitch: 0.05, roll: 0, twist: 0, squash: 1, s: 0, hold: 1, N: [0.3, -1.1, 0.22], F: [0.16, -1.24, 0.2], brow: 0.15, lid: 0.28, mouth: 0.15, tilt: 0 },
    bulder: { fwd: 0, side: 0, y: 0.68, pitch: 0.03, roll: 0, twist: 0, squash: 1, s: 0, hold: 1, N: [0.6, -0.5, 0.18], F: [0.6, -0.5, 0.18], brow: -0.35, lid: 0.34, mouth: 0, tilt: 0 },
    fjeder: { fwd: 0, side: 0, y: 1.62, pitch: 0.08, roll: 0.03, twist: 0, squash: 1, s: 0, hold: 1, N: [0.5, -0.5, 0.4], F: [0.5, -0.6, 0.3], brow: 0.3, lid: 0.06, mouth: 0, tilt: -0.08 }
  };
  // Tallene er forskelle fra grundstillingen, bortset fra N og F, som er hele stillinger; 0 betyder tilbage til grundstillingen.
  // Slaget s: 1 er gennem låsen. Et forkert slag rammer den lukkede lås ved STOP, preller af, og hånden mister grebet.
  const STOP = 0.8, off = [[0, 0], [0.1, 0], [0.16, -1], [0.42, -1], [0.57, 0]], BLOCK = [[0, 0], [0.08, STOP], [0.12, 0.62], [0.16, STOP - 0.02], [0.24, 0.35], [0.36, 0]];
  const STEP_BACK = [[0.06, 0.18, -0.36, 0.1], [0.38, 0.19, 0, 0.1]];
  const MOVES = {
    A: {
      orange: { // hele kroppen hiver med og fjedrer efter
        correct: { s: [[0, 0], [0.1, 1.04], [0.16, 1], [0.22, 1], [0.38, 0]], fwd: [[0, 0], [0.11, -0.04], [0.3, -0.03], [0.52, 0]], y: [[0, 0], [0.1, -0.15], [0.22, 0.03], [0.36, -0.03], [0.52, 0]], squash: [[0, 0], [0.1, -0.12], [0.22, 0.07], [0.36, -0.03], [0.52, 0]], pitch: [[0, 0], [0.11, -0.13], [0.3, -0.1], [0.52, 0]], N: [[0, 0], [0.12, [0.1, -0.35, 0.62]], [0.3, [0.2, -0.1, 0.62]], [0.55, 0]], mouth: [[0, 0], [0.12, 0.8], [0.35, 0.6], [0.6, 0]], brow: [[0, 0], [0.12, 0.9], [0.35, 0.7], [0.6, 0]] },
        wrong: { steps: STEP_BACK, s: BLOCK, hold: off, fwd: [[0, 0], [0.05, 0.03], [0.2, -0.36], [0.36, -0.4], [0.57, 0]], pitch: [[0, 0], [0.05, 0.05], [0.16, -0.44], [0.36, -0.3], [0.57, 0]], y: [[0, 0], [0.1, 0.05], [0.24, -0.12], [0.4, -0.05], [0.58, 0]], squash: [[0, 0], [0.12, 0.08], [0.24, -0.12], [0.45, 0]], F: [[0, 0], [0.05, 0], [0.15, [0.66, 0.6, -0.12]], [0.38, [0.66, 0.62, -0.12]], [0.52, [0.7, 0, 0.1]], [0.6, 0]], N: [[0, 0], [0.14, [0.15, 0.1, 0.75]], [0.36, [0.1, -0.05, 0.75]], [0.6, 0]], brow: [[0, 0], [0.06, 1], [0.4, 0.5], [0.6, 0]], lid: [[0, 0], [0.04, -0.1], [0.12, 0.85], [0.36, 0.8], [0.48, 0]], mouth: [[0, 0], [0.08, 0.6], [0.3, 0.3], [0.55, 0]] }
      },
      teal: { // en rolig hånd, præcist slag, lille nik
        correct: { s: [[0, 0], [0.09, 1], [0.2, 1], [0.36, 0]], fwd: [[0, 0], [0.1, -0.05], [0.28, -0.05], [0.46, 0]], pitch: [[0, 0], [0.09, -0.07], [0.28, -0.05], [0.46, 0]], twist: [[0, 0], [0.09, -0.26], [0.28, -0.22], [0.48, 0]], y: [[0, 0], [0.09, -0.07], [0.46, 0]], F: [[0, 0], [0.12, [-0.3, -1.1, 0.4]], [0.3, [-0.25, -1.12, 0.38]], [0.5, 0]], mouth: [[0, 0], [0.12, 0.7], [0.4, 0.5], [0.6, 0]], brow: [[0, 0], [0.1, 0.5], [0.5, 0]], tilt: [[0, 0], [0.12, -0.12], [0.35, -0.1], [0.55, 0]] },
        wrong: { steps: [[0.06, 0.2, -0.42, 0.14], [0.38, 0.2, 0, 0.12]], s: BLOCK, hold: off, fwd: [[0, 0], [0.05, 0.03], [0.22, -0.42], [0.36, -0.44], [0.58, 0]], pitch: [[0, 0], [0.16, -0.32], [0.36, -0.24], [0.58, 0]], y: [[0, 0], [0.24, -0.12], [0.4, -0.08], [0.58, 0]], N: [[0, 0], [0.05, 0], [0.16, [1, 0.3, -0.55]], [0.36, [1, 0.2, -0.5]], [0.6, 0]], F: [[0, 0], [0.16, [-0.35, -0.75, 0.75]], [0.36, [-0.3, -0.8, 0.7]], [0.6, 0]], brow: [[0, 0], [0.06, 0.9], [0.4, 0.4], [0.6, 0]], lid: [[0, 0], [0.04, -0.2], [0.12, 0.7], [0.36, 0.66], [0.48, 0]], mouth: [[0, 0], [0.08, -0.9], [0.4, -0.6], [0.58, 0]] }
      },
      bulder: { // jævnt træk, dødt stop: hele vægten rykker én gang og står
        correct: { s: [[0, 0], [0.12, 1], [0.25, 1], [0.42, 0]], fwd: [[0, 0], [0.12, -0.04], [0.28, -0.04], [0.5, 0]], pitch: [[0, 0], [0.13, -0.1], [0.155, 0.05], [0.19, 0], [0.55, 0]], y: [[0, 0], [0.14, 0.02], [0.165, -0.05], [0.2, 0], [0.55, 0]], brow: [[0, 0], [0.12, -0.3], [0.2, 0.6], [0.45, 0.4], [0.6, 0]], lid: [[0, 0], [0.12, 0.15], [0.2, -0.2], [0.5, 0]], tilt: [[0, 0], [0.16, 0], [0.2, 0.05], [0.24, 0]] },
        wrong: { s: BLOCK, hold: off, fwd: [[0, 0], [0.05, 0.02], [0.17, -0.24], [0.36, -0.24], [0.56, 0]], pitch: [[0, 0], [0.13, -0.2], [0.21, 0.06], [0.26, 0], [0.56, 0]], y: [[0, 0], [0.12, 0.05], [0.2, -0.05], [0.26, 0]], N: [[0, 0], [0.06, 0], [0.17, [0.92, 0.42, -0.42]], [0.38, [0.92, 0.42, -0.42]], [0.6, 0]], F: [[0, 0], [0.12, [0.7, -0.25, 0.4]], [0.38, [0.62, -0.4, 0.4]], [0.6, 0]], brow: [[0, 0], [0.06, 1], [0.38, 0.4], [0.6, 0]], lid: [[0, 0], [0.04, -0.25], [0.12, 0.6], [0.38, 0.6], [0.5, 0]], tilt: [[0, 0], [0.14, 0.16], [0.36, 0.14], [0.56, 0]] }
      },
      fjeder: { // læner sig langt og svinger forbi, før den falder til ro
        correct: { s: [[0, 0], [0.1, 1.06], [0.17, 0.94], [0.24, 1], [0.42, 0]], fwd: [[0, 0], [0.11, -0.3], [0.21, -0.12], [0.31, -0.22], [0.56, 0]], pitch: [[0, 0], [0.11, -0.3], [0.22, 0.02], [0.33, -0.14], [0.5, 0.04], [0.68, 0]], y: [[0, 0], [0.1, -0.2], [0.22, 0.1], [0.34, -0.06], [0.48, 0.03], [0.62, 0]], N: [[0, 0], [0.12, [0.1, 0.3, 0.72]], [0.24, [0.2, 0.45, 0.6]], [0.36, [0.1, 0.3, 0.7]], [0.62, 0]], brow: [[0, 0], [0.1, 0.7], [0.5, 0]], tilt: [[0, 0], [0.12, 0.24], [0.26, -0.16], [0.4, 0.08], [0.6, 0]] },
        wrong: { lift: [2, 0.08, 0.4, 0.42], s: BLOCK, hold: off, fwd: [[0, 0], [0.05, 0.05], [0.18, -0.46], [0.3, -0.26], [0.42, -0.2], [0.58, 0]], pitch: [[0, 0], [0.16, -0.5], [0.3, -0.2], [0.42, -0.26], [0.58, 0]], y: [[0, 0], [0.16, -0.12], [0.3, 0.05], [0.44, -0.04], [0.58, 0]], F: [[0, 0], [0.05, 0], [0.15, [0.62, 0.42, -0.4]], [0.38, [0.62, 0.42, -0.4]], [0.6, 0]], N: [[0, 0], [0.16, [0.2, 0.3, 0.8]], [0.36, [0.1, 0.1, 0.8]], [0.6, 0]], brow: [[0, 0], [0.06, 1], [0.6, 0]], lid: [[0, 0], [0.11, 0.9], [0.36, 0.85], [0.48, 0]], tilt: [[0, 0], [0.16, 0.3], [0.32, -0.14], [0.58, 0]] }
      }
    },
    B: {
      orange: {
        correct: { s: [[0, 0], [0.1, 1.04], [0.16, 1], [0.22, 1], [0.38, 0]], fwd: [[0, 0], [0.11, 0.12], [0.3, 0.09], [0.52, 0]], pitch: [[0, 0], [0.11, 0.21], [0.3, 0.16], [0.52, 0]], y: [[0, 0], [0.1, -0.1], [0.22, 0.03], [0.52, 0]], squash: [[0, 0], [0.1, -0.08], [0.22, 0.07], [0.52, 0]], mouth: [[0, 0], [0.12, 0.8], [0.35, 0.6], [0.6, 0]], brow: [[0, 0], [0.12, 0.9], [0.35, 0.7], [0.6, 0]] },
        wrong: { steps: [[0.1, 0.24, -0.12, 0.34, 'F'], [0.4, 0.17, 0, 0.08, 'F']], s: BLOCK, hold: off, fwd: [[0, 0], [0.06, 0.08], [0.2, -0.06], [0.36, -0.06], [0.57, 0]], side: [[0, 0], [0.2, 0.06], [0.36, 0.04], [0.55, 0]], pitch: [[0, 0], [0.06, 0.15], [0.18, -0.2], [0.3, 0.06], [0.4, -0.08], [0.56, 0]], roll: [[0, 0], [0.08, 0], [0.2, 0.14], [0.32, 0.1], [0.44, -0.04], [0.57, 0]], y: [[0, 0], [0.18, 0.06], [0.44, -0.06], [0.57, 0]], N: [[0, 0], [0.07, 0], [0.18, [0.6, 0.55, 0.3]], [0.27, [0.7, 0.15, 0.3]], [0.36, [0.55, 0.6, 0.3]], [0.6, 0]], F: [[0, 0], [0.07, 0], [0.18, [0.35, 0.7, 0.62]], [0.27, [0, 0.4, 0.85]], [0.36, [0.4, 0.65, 0.65]], [0.6, 0]], brow: [[0, 0], [0.07, 1], [0.45, 0.8], [0.6, 0]], lid: [[0, 0], [0.07, -0.12], [0.5, -0.12], [0.6, 0]], mouth: [[0, 0], [0.08, 0.7], [0.4, 0.5], [0.58, 0]] }
      },
      teal: {
        correct: { s: [[0, 0], [0.09, 1], [0.2, 1], [0.36, 0]], fwd: [[0, 0], [0.09, 0.1], [0.28, 0.08], [0.46, 0]], pitch: [[0, 0], [0.09, 0.14], [0.28, 0.12], [0.46, 0]], y: [[0, 0], [0.09, -0.06], [0.46, 0]], mouth: [[0, 0], [0.12, 0.7], [0.4, 0.5], [0.6, 0]], brow: [[0, 0], [0.1, 0.5], [0.5, 0]], tilt: [[0, 0], [0.12, -0.12], [0.35, -0.1], [0.55, 0]] },
        wrong: { steps: [[0.1, 0.24, -0.14, 0.4, 'F'], [0.4, 0.17, 0, 0.1, 'F']], s: BLOCK, hold: off, fwd: [[0, 0], [0.06, 0.1], [0.2, -0.12], [0.36, -0.08], [0.57, 0]], side: [[0, 0], [0.2, 0.18], [0.36, 0.14], [0.55, 0]], pitch: [[0, 0], [0.06, 0.12], [0.18, -0.16], [0.3, 0.06], [0.42, -0.06], [0.57, 0]], roll: [[0, 0], [0.08, 0], [0.2, -0.22], [0.32, -0.15], [0.44, 0.05], [0.57, 0]], N: [[0, 0], [0.07, 0], [0.18, [0.3, 0.25, 1]], [0.27, [0.5, -0.1, 0.9]], [0.36, [0.2, 0.2, 1]], [0.6, 0]], F: [[0, 0], [0.07, 0], [0.18, [0.4, 0.5, 1.05]], [0.27, [0, 0, 1.2]], [0.36, [0.35, 0.4, 1.05]], [0.6, 0]], brow: [[0, 0], [0.07, 0.9], [0.45, 0.7], [0.6, 0]], lid: [[0, 0], [0.07, -0.28], [0.5, -0.28], [0.6, 0]], mouth: [[0, 0], [0.08, -0.9], [0.42, -0.6], [0.58, 0]] }
      },
      bulder: {
        correct: { s: [[0, 0], [0.12, 1], [0.25, 1], [0.42, 0]], fwd: [[0, 0], [0.12, 0.08], [0.28, 0.08], [0.5, 0]], pitch: [[0, 0], [0.13, 0.08], [0.155, -0.04], [0.19, 0], [0.55, 0]], y: [[0, 0], [0.14, 0.02], [0.165, -0.05], [0.2, 0]], brow: [[0, 0], [0.12, -0.3], [0.2, 0.6], [0.45, 0.4], [0.6, 0]], lid: [[0, 0], [0.12, 0.15], [0.2, -0.2], [0.5, 0]] },
        wrong: { tip: [[0, 0], [0.07, 0.03], [0.2, -0.24], [0.33, 0], [0.38, -0.05], [0.44, 0]], s: BLOCK, hold: off, fwd: [[0, 0], [0.06, 0.08], [0.2, -0.12], [0.36, -0.12], [0.57, 0]], pitch: [[0, 0], [0.33, 0], [0.36, 0.09], [0.42, 0]], N: [[0, 0], [0.07, 0], [0.19, [0.62, 0.5, 0.5]], [0.32, [0.7, 0.05, 0.42]], [0.6, 0]], F: [[0, 0], [0.07, 0], [0.19, [0.62, 0.5, 0.5]], [0.32, [0.7, 0.05, 0.42]], [0.6, 0]], brow: [[0, 0], [0.07, 1.2], [0.4, 0.8], [0.6, 0]], lid: [[0, 0], [0.07, -0.34], [0.32, -0.34], [0.37, 0.4], [0.5, 0]] }
      },
      fjeder: {
        correct: { s: [[0, 0], [0.1, 1.06], [0.17, 0.94], [0.24, 1], [0.42, 0]], fwd: [[0, 0], [0.11, 0.3], [0.21, 0.14], [0.31, 0.22], [0.56, 0]], pitch: [[0, 0], [0.11, 0.24], [0.22, 0], [0.33, 0.12], [0.5, -0.03], [0.68, 0]], y: [[0, 0], [0.1, -0.16], [0.22, 0.08], [0.34, -0.05], [0.62, 0]], N: [[0, 0], [0.12, [-0.4, 0.2, 0.7]], [0.24, [-0.2, 0.4, 0.7]], [0.36, [-0.35, 0.2, 0.7]], [0.62, 0]], brow: [[0, 0], [0.1, 0.7], [0.5, 0]], tilt: [[0, 0], [0.12, -0.2], [0.26, 0.14], [0.4, -0.06], [0.6, 0]] },
        wrong: { lift: [1, 0.09, 0.42, 0.5], s: BLOCK, hold: off, fwd: [[0, 0], [0.06, 0.16], [0.18, -0.2], [0.3, 0.08], [0.42, -0.08], [0.58, 0]], side: [[0, 0], [0.16, 0.24], [0.28, -0.12], [0.42, 0.08], [0.57, 0]], pitch: [[0, 0], [0.06, 0.16], [0.18, -0.26], [0.32, 0.1], [0.58, 0]], roll: [[0, 0], [0.17, -0.42], [0.31, 0.2], [0.44, -0.08], [0.58, 0]], N: [[0, 0], [0.16, [0.2, 0.7, 0.65]], [0.27, [0.3, 0, 0.9]], [0.38, [0, 0.55, 0.8]], [0.6, 0]], F: [[0, 0], [0.07, 0], [0.16, [0.2, 0.2, 0.95]], [0.27, [0.3, 0.7, 0.65]], [0.38, [0.1, 0.1, 0.95]], [0.6, 0]], brow: [[0, 0], [0.07, 1], [0.6, 0]], tilt: [[0, 0], [0.17, 0.3], [0.3, 0.16], [0.58, 0]] /* hovedet følger kroppens rul, så skulderkappen går fri */ }
      }
    }
  };
  const UP = { orange: { N: [0.25, 0.75, 0.6], F: [0.25, 0.75, 0.6] }, teal: { N: [0.3, 1.1, 0.55], F: [0.05, -0.95, 0.6] }, bulder: { N: [0.62, 0.7, 0.35], F: [0.62, 0.7, 0.35] }, fjeder: { N: [0.2, 0.9, 0.6], F: [0.2, 1.0, 0.55] } };
  const DOWN = { orange: { N: [0.16, -0.72, 0.4], F: [0.16, -0.72, 0.4] }, teal: { N: [0.06, -1.3, 0.25], F: [0.06, -1.3, 0.2] }, bulder: { N: [0.58, -0.46, 0.2], F: [0.58, -0.46, 0.2] }, fjeder: { N: [0.25, -0.85, 0.6], F: [0.25, -0.95, 0.45] } };
  const REST = { // fælles for begge baner; kun kroppens tyngde skiller robotterne
    lobby: () => ({ hold: [[0, -1], [1, -1]] }),
    countdown: () => ({ hold: [[0, -1], [1.25, -1], [1.8, 0]], y: [[0, 0], [1.75, 0], [1.9, -0.06], [2.1, 0]], brow: [[0, 0.3], [1.2, 0], [1.8, -0.3], [2.6, -0.2]] }),
    back: () => ({ hold: [[0, -1], [0.3, 0]], y: [[0, -0.1], [0.12, 0.03], [0.3, 0]], brow: [[0, 0.8], [0.4, 0]] }),
    away: w => ({ hold: [[0, 0], [0.15, -1]], N: [[0, 0], [0.5, DOWN[w].N]], F: [[0, 0], [0.5, DOWN[w].F]], y: [[0, 0], [0.5, w === 'bulder' ? -0.03 : -0.14]], pitch: [[0, 0], [0.5, w === 'bulder' ? 0.06 : 0.26]], lid: [[0, 0], [0.35, 0.95]] }),
    win: w => ({ hold: [[0, 0], [0.08, 0], [0.36, -1]], N: [[0, 0], [0.24, UP[w].N]], F: [[0, 0], [0.24, UP[w].F]], pitch: [[0, 0], [0.12, 0.08], [0.32, -0.12]], mouth: [[0, 0], [0.2, 0.85]], brow: [[0, 0], [0.2, 0.9]], lid: [[0, 0], [0.2, -0.2]], beat: { orange: [2, 0.1], teal: [1, 0.03], bulder: [1.2, 0.03], fjeder: [1.7, 0.16] }[w] }),
    lose: w => ({ hold: [[0, 0], [0.15, 0], [0.55, -1]], N: [[0, 0], [0.35, DOWN[w].N]], F: [[0, 0], [0.35, DOWN[w].F]], pitch: [[0, 0], [0.7, w === 'bulder' ? 0.05 : 0.2]], y: [[0, 0], [0.7, w === 'bulder' ? 0 : -0.09]], mouth: [[0, 0], [0.4, -0.3]], lid: [[0, 0], [0.5, 0.2]], tilt: [[0, 0], [0.7, 0.1]] })
  };
  const META = new Set(['steps', 'lift', 'beat']), HAND = k => k === 'N' || k === 'F', done = new Map();
  const compile = (who, move) => {
    if (!done.has(move)) { const o = {}; for (const k in move) if (!META.has(k)) o[k] = track(move[k].map(([t, v]) => [t, HAND(k) ? (v === 0 ? [0, 0, 0] : sub(v, BASE[who][k])) : v])); done.set(move, o); }
    return done.get(move);
  };
  for (const kind in REST) for (const a of ['A', 'B']) for (const w of ROBOTS) (MOVES[a][w][kind] = REST[kind](w));

  // Bulders larvefod: to lige stykker og to halvcirkler med 18 knaster. Laveste knasthjørne afgør, hvor højt kroppen står.
  const TAU = Math.PI * 2, TR = { L: 1.04, r: 0.255, h: 0.255 }, LUG = 0.045, LOOP = 2 * TR.L + TAU * TR.r;
  const treadAt = s => { s = ((s % LOOP) + LOOP) % LOOP; const c = Math.PI * TR.r; if (s < TR.L) return [TR.L / 2 - s, -TR.r, Math.PI]; s -= TR.L; if (s < c) { const a = -Math.PI / 2 - s / TR.r; return [-TR.L / 2 + TR.r * Math.cos(a), TR.r * Math.sin(a), a - Math.PI / 2]; } s -= c; if (s < TR.L) return [-TR.L / 2 + s, TR.r, 0]; s -= TR.L; const a = Math.PI / 2 - s / TR.r; return [TR.L / 2 + TR.r * Math.cos(a), TR.r * Math.sin(a), a - Math.PI / 2]; };
  function treadLow(roll, tip, back) {
    let low = 9; const c = Math.cos(tip), s = Math.sin(tip);
    for (let i = 0; i < 18; i++) { const [z, y, a] = treadAt(i / 18 * LOOP + roll); for (const u of [-0.038, 0.038]) for (const v of [LUG * 0.4 - 0.0105, LUG * 0.4 + 0.0105]) low = Math.min(low, (TR.h + LUG + y + u * Math.sin(a) + v * Math.cos(a)) * c - (z + u * Math.cos(a) - v * Math.sin(a) - back) * s - 0.012); }
    return low;
  }

  // Fjeders tre fødder, bevidst ulige; plantede punkter i stationens mål
  const TRIPOD = [[0.36, 0.5], [-0.5, 0.02], [0.2, -0.52]];

  // ---------- forestilling ----------
  function performance(arena, feed) {
    const A = ARENAS[arena], stations = [1, 2, 3, 4].map(n => station(arena, n)), cue = {}, tap = {}, steps = {}, looks = {}, shown = [], rounds = [], hits = {}, misses = {}; let used = 0;
    ROBOTS.forEach((w, i) => { cue[w] = [{ t: -9, kind: 'lobby' }]; tap[w] = []; hits[w] = []; misses[w] = []; steps[w] = { N: [], F: [] }; looks[w] = [[-9, 1, 'cam'], [0.5 + i * 0.12, 0.25, 'peer'], [1.15 + i * 0.05, 0.2, 'core']]; });
    function start(w, t, kind, button) {
      cue[w].push({ t, kind, button }); const m = MOVES[arena][w][kind], s = stations[WHO.indexOf(w) - 1];
      for (const [a, d, fwd, lift, only] of m.steps || []) for (const q of only ? [only] : ['N', 'F']) { const e = q === 'F' && !only ? 0.02 : 0; steps[w][q].push([t + a + e, d - e, s.x + Math.sin(s.yaw) * fwd, s.z + Math.cos(s.yaw) * fwd, s.yaw, { lift }]); }
    }
    function take(e) {
      const t = e.at / 1000, w = WHO[e.player];
      if (e.kind === 'countdown') { rounds.push(t); for (const x of ROBOTS) { start(x, t, 'countdown'); if (t > 0) looks[x].push([t, 0.2, 'cam'], [t + 1.1, 0.2, 'core']); } }
      else if (e.kind === 'lobby') { rounds.push(t); for (const x of ROBOTS) start(x, t, 'lobby'); }
      if (!w) return;
      if (e.kind === 'press') tap[w].push(t);
      else if (e.kind === 'correct') { shown.push(e); hits[w].push(t); start(w, t, 'correct', e.button); looks[w].push([t, 0.05, 'magnet'], [t + 0.4, 0.1, 'core']); }
      else if (e.kind === 'wrong') { shown.push(e); misses[w].push(t); start(w, t, 'wrong', e.button); looks[w].push([t, 0.05, 'magnet'], [t + 0.44, 0.1, 'core']); }
      else if (e.kind === 'away') { start(w, t, 'away'); looks[w].push([t, 0.3, 'floor']); }
      else if (e.kind === 'back') { start(w, t, 'back'); looks[w].push([t, 0.1, 'core']); }
      else if (e.kind === 'win' || e.kind === 'lose') { start(w, t + 0.35, e.kind); looks[w].push([t + 0.3, 0.2, e.kind === 'win' ? 'cam' : 'peer'], [t + 1.6, 0.3, e.kind === 'win' ? 'cam' : 'floor']); }
    }
    const sync = () => { while (used < feed.events.length) take(feed.events[used++]); };

    // forskel fra grundstillingen: nyeste bevægelse blandes ind over den foregående
    function pose(w, t, still) {
      const list = cue[w], out = {}, blend = c => c.kind === 'correct' || c.kind === 'wrong' ? 0.045 : 0.16; let i = list.length - 1; while (i > 0 && !(t >= list[i].t + blend(list[i]))) i--;
      for (; i < list.length && list[i].t <= t; i++) {
        const c = list[i], a = t - c.t, k0 = i && c.t > 0 ? ss(0, blend(c), a) : 1, move = MOVES[arena][w][c.kind], m = compile(w, move), v = {}; for (const k in m) v[k] = m[k](a);
        if (c.button && v.s) { // slaget får retning efter den knap, serveren har afgjort; kroppen lægger vægt i samme retning
          const [x, y] = SPOT[c.button]; v.hx = x * v.s; v.hy = y * v.s; v.y = (v.y || 0) + 0.06 * y * v.s; if (w !== 'bulder') { v.side = (v.side || 0) + 0.12 * x * v.s; v.twist = (v.twist || 0) + 0.12 * x * v.s; }
        }
        for (const k of new Set([...Object.keys(out), ...Object.keys(v)])) { const zero = HAND(k) ? [0, 0, 0] : 0, from = out[k] ?? zero, to = v[k] ?? zero; out[k] = HAND(k) ? mix3(from, to, k0) : mix(from, to, k0); }
        if (move.beat && !still) { const [f, h] = move.beat, u = ss(0.4, 0.9, a); out.y = (out.y || 0) - u * h * (0.5 - 0.5 * Math.cos(6.2832 * f * (a - 0.4))); out.roll = (out.roll || 0) + u * h * 0.5 * Math.sin(3.1416 * f * (a - 0.4)); }
      }
      // modtaget tryk: et lille neutralt dyk, aldrig ansigt, håndtag eller lyd
      for (const q of tap[w]) { const a = t - q; if (a > 0 && a < 0.16) out.y = (out.y || 0) - 0.03 * Math.sin(Math.PI * a / 0.16); }
      if (!still) { const f = { orange: 0.7, teal: 0.42, bulder: 0.3, fjeder: 0.55 }[w]; out.y = (out.y || 0) + { orange: 0.012, teal: 0.012, bulder: 0.005, fjeder: 0.025 }[w] * Math.sin(6.2832 * f * t); if (w === 'fjeder') out.roll = (out.roll || 0) + 0.025 * Math.sin(6.2832 * 0.37 * t); }
      return out;
    }
    const control = {};
    ROBOTS.forEach((w, i) => {
      const s = stations[i], memo = new Map(), b = BASE[w], c = { still: false, start: { x: s.x, z: s.z, yaw: s.yaw }, steps: steps[w] };
      const at = t => { let p = memo.get(t); if (!p) { if (memo.size > 6) memo.clear(); p = pose(w, t, c.still); memo.set(t, p); } return p; };
      for (const k in b) c[k] = HAND(k) ? t => add(b[k], at(t)[k] || [0, 0, 0]) : t => b[k] + (at(t)[k] || 0);
      // riggen trækker selv vejret; ved nedsat bevægelse trækkes det fra igen
      c.rise = c.y; if (w !== 'bulder') c.y = t => c.rise(t) - (c.still ? 0.012 * Math.sin(t * (w === 'orange' ? 4.4 : 2.6)) * ss(0, 0.6, t) : 0);
      c.knob = t => [at(t).hx || 0, at(t).hy || 0]; c.tip = t => at(t).tip || 0; c.yaw = () => s.yaw; const sx = Math.sin(s.yaw), cz = Math.cos(s.yaw);
      c.x = t => s.x + sx * c.fwd(t) + cz * c.side(t); c.z = t => s.z + cz * c.fwd(t) - sx * c.side(t);
      c.lid = (f => t => clamp(f(t), 0, 1))(c.lid); c.mouth = (f => t => clamp(f(t), -1, 1))(c.mouth);
      c.gripN = c.gripF = t => mix(0.12, 0.85, clamp(c.hold(t), 0, 1)); c.footN = c.footF = () => 0; c.forget = () => memo.clear(); control[w] = c;
    });
    const blinks = ROBOTS.map((_, i) => Array.from({ length: 160 }, (_, k) => k * 3.1 + 1.7 + i * 0.7 + (k * 0.618 % 1)));

    // hånden om stangen: håndleddet findes, så håndfladen ligger på stangen med fingrene rundt om
    function reach(b, side, c, t, s, dev) {
      const sp = SPEC[b.who], sgn = sp.side[side], k = b.who === 'orange' ? 1.12 : 1.08, sh = tp(b.chest, [sgn * sp.shoulder[side][0], sp.shoulder[side][1], sp.shoulder[side][2]]), local = o => td(b.rot, [sgn * o[2], o[1], o[0]]);
      const w = dev.hands.includes(side) ? clamp(c.hold(t), 0, 1) : 0, rest = add(sh, local(c[side](t))), restPn = local([0, 0, -1]);
      const bar = tp(s.m, barAt(dev, c.knob(t), sgn)), pn = norm(td(s.m, [0, -0.9, 0.43])), pole = local(dev.pole || (b.who === 'bulder' ? [-0.3, 0.25, 0.9] : [-0.45, -0.65, 0.6]));
      let W = bar; for (let i = 0; i < 6; i++) { const a = ik(sh, W, sp.up, sp.fore, pole), h = alongY(a.end, sub(a.end, a.mid), pn); W = sub(bar, td(h, [0, 0.2 * k, 0.1 * k])); }
      const arm = ik(sh, mix3(rest, W, w), sp.up, sp.fore, pole); arm.pn = norm(mix3(restPn, pn, w)); arm.hand = alongY(arm.end, sub(arm.end, arm.mid), arm.pn); arm.grip = c['grip' + side](t); arm.bar = bar; arm.w = w; return arm;
    }

    function state(t, still = false) {
      sync(); const g = stateAt(feed, t * 1000), here = g?.players.length ? g.players : feed.players || [];
      const round = rounds.findLast(r => r <= t) ?? -1, before = rounds.findLast(r => r < round) ?? -1;
      const ease = a => ss(0, 0.09, a - A.catch + 0.02), list = [];
      for (let n = 1; n <= 4; n++) {
        const w = WHO[n], s = stations[n - 1], dev = A.dev[w], c = control[w], p = here.find(q => (q.playerNumber ?? q.number) === n), mine = hits[w].filter(h => h >= round && h <= t);
        const old = hits[w].filter(h => h >= before && h < round).length, value = mine.reduce((v, h) => v + ease(t - h), 0) + old * (1 - ss(0, 0.9, t - round));
        const hit = t - (mine.at(-1) ?? -99), miss = t - (misses[w].findLast(h => h >= round && h <= t) ?? -99);
        c.still = still; c.forget(); const stroke = c.s(t), act = cue[w].findLast(x => x.t <= t && x.button)?.button ?? null, pivot = tp(s.m, [dev.x, dev.H, dev.D]);
        list.push({ n, who: w, present: !!p, st: s, dev, act, knob: c.knob(t), target: p?.target ?? null, ready: g?.phase === 'playing' && !!p && p.stunnedUntil === null && p.connectionState === 'connected', stroke, pivot, value, hit, miss, c, score: mine.length, goal: arena === 'A' ? [COL[n - 1], 4.2, -2.1] : [COL[n - 1] + 0.75, 4.35, -1.7] });
      }
      for (const r of list) if (r.present) r.b = figure(r, t);
      const alive = list.filter(r => r.present);
      for (const r of alive) {
        const { b, c, who } = r, peer = (list.find(q => q.present && q.n === (r.n % 4) + 1) || alive.find(q => q !== r) || r).b;
        animate(b, peer, c, t, { core: add(r.pivot, [0, who === 'bulder' ? 1.05 : 0.8, 0.9]), magnet: tp(r.st.m, spotAt(r.dev, r.act || 'primary')), looks: looks[who].filter(l => l[0] <= t).slice(-6), blinks: still ? [] : blinks[r.n - 1] });
        const own = [...solidsOf(b, b.head), ...(b.legs ? legSolids(b) : [])];
        for (const q of ['N', 'F']) { b.arms[q] = reach(b, q, c, t, r.st, r.dev); solveArm(b, q, own, who === 'orange' && q === 'N' ? [[-0.2, 0.05, -0.2, 0.1], [0.2, 0.05, -0.2, 0.1], [0, 0.44, -0.2, 0.12]] : []); }
        if (who === 'orange') r.magnet = magnet('A', t, b, r.pivot);
      }
      return { arena, t, still, list, round };
    }
    function figure(r, t) {
      const { who, c, st } = r; if (who === 'orange' || who === 'teal') return body(who, c, t);
      const b = body(who, c, t, true); b.arms = {}; b.base = st.m;
      if (who === 'bulder') { // larvefødderne ruller lige så langt, som kroppen flytter sig, og vipper kun om bageste hjul
        b.roll = c.fwd(t); const tip = c.tip(t), back = -0.52 * Math.sign(-tip || 1); b.base = chain(T(c.x(t), -treadLow(b.roll, tip, back), c.z(t)), RY(st.yaw), T(0, 0, back), RX(tip), T(0, 0, -back));
        b.p = tp(b.base, [0, c.y(t), 0]); b.chest = chain(b.base, T(0, c.y(t), 0), RX(c.pitch(t))); b.rot = chain(RY(st.yaw), RX(tip + c.pitch(t)));
      } else { // tre ben fra et nav, der kun følger halvt med kroppens hældning
        const last = cue.fjeder.findLast(x => x.t <= t), lift = MOVES[arena].fjeder[last.kind].lift, a = t - last.t;
        b.hub = tp(st.m, [c.side(t) * 0.25, 0.98 + (c.rise(t) - BASE.fjeder.y) * 0.3, c.fwd(t) * 0.25]);
        b.tri = TRIPOD.map((f, i) => { const up = lift && lift[0] === i ? lift[3] * Math.pow(Math.sin(Math.PI * clamp((a - lift[1]) / (lift[2] - lift[1]), 0, 1)), 1.2) : 0, foot = tp(st.m, [f[0] * (1 + up * 0.5), up, f[1] * (1 + up * 0.5)]), out = td(st.m, norm([f[0], 0, f[1]])); return { up, foot, ...ik(add(b.hub, add(mul(out, 0.13), [0, -0.05, 0])), add(foot, [0, 0.09, 0]), 0.62, 0.62, add(out, [0, 0.8, 0])) }; });
      }
      return b;
    }
    return { state, shown, sync, cue, tap };
  }
  window.BA = { CONTACT: 0.09, SPOT, STOP, GRIP, spotAt, TR, LUG, LOOP, treadAt, WHO, ROBOTS, ARENAS, COL, DEPTH, TRIPOD, reader, stateAt, performance, barAt, ring };
})();
