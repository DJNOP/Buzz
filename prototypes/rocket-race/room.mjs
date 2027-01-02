// One room: who sits where, which round it is, and what each finger may do. No sockets, no timers:
// every call gets the server's clock in ms, so tests can run it in made-up time. race.mjs owns the rules.
import { randomBytes, randomInt } from 'node:crypto';
import { RULES, wakeAt } from './race.mjs';
import { MODES, createRace, fencesOf, input, tick } from './styring.mjs';
import { LAUNCH } from './public/launch.js';

export const PADS = Object.freeze(['p1', 'p2', 'p3', 'p4']);
export const COUNTDOWN_MS = 3000;
export const REMATCH_MS = LAUNCH.gone; // a new round waits until pilot and rocket have left; the TV offers it from then on
export const AWAY_MS = 45_000;       // an empty phone keeps its seat this long outside a race

export const cleanName = (raw) => (typeof raw === 'string'
  ? [...raw.normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/gu, ' ').trim()].slice(0, 12).join('').trim() : '');

/** seedOf: a new whole number for every round, which decides all of its deals. Tests may give their own. */
export function createRoom({ seedOf = () => randomInt(2 ** 31) } = {}) {
  const seats = [null, null, null, null];   // { token, name, here, leftAt }
  let phase = 'lobby';                      // lobby, countdown, race. A race with a winner is over but still shown.
  let round = 0;
  let styr = MODES[0];                      // where the circle is shown. The TV chooses it, and never during a race
  let startAt = 0;
  let race = null;
  let names = {};                           // pad -> who this round belongs to. Fixed at the start, whoever leaves.

  const over = () => phase === 'race' && race.winner !== null;
  const idle = () => phase === 'lobby' || over();
  const raceTime = (now) => now - startAt;  // below zero in the countdown, which the rules see as one long rest
  const winner = () => (race?.winner ? { seat: PADS.indexOf(race.winner), name: names[race.winner] } : null);
  const act = (pad, type, seq, now, x, y, path) => {
    const r = input(race, { type, player: pad, seq, at: raceTime(now), x, y, path });
    race = r.state;
    return r.rejected;
  };
  const letGo = (pad, now) => {             // a finger that vanished is never a release
    if (race?.lanes[pad]) act(pad, 'cancel', race.lanes[pad].lastSeq + 1, now);
  };

  function advance(now) {
    if (phase === 'countdown' && now >= startAt) phase = 'race';
    if (phase === 'race') race = tick(race, raceTime(now));
    if (idle()) seats.forEach((s, i) => { if (s && !s.here && now - s.leftAt >= AWAY_MS) seats[i] = null; });
  }

  return {
    advance,
    /** When advance() next has something to do, or null. */
    next(now) {
      const times = [];
      if (phase === 'countdown') times.push(startAt);
      if (phase === 'race' && !race.winner) {
        for (const lane of Object.values(race.lanes)) { const at = wakeAt(lane); if (at !== null) times.push(startAt + at); }
      }
      if (idle()) for (const s of seats) if (s && !s.here) times.push(s.leftAt + AWAY_MS);
      return times.length ? Math.max(now, Math.min(...times)) : null;
    },
    join(rawName, now) {
      advance(now);
      const name = cleanName(rawName);
      if (!name) return { error: 'navn' };
      // A pad that is part of this round keeps its fuel and its name until the next one, even if its player left.
      const seat = seats.findIndex((s, i) => !s && !race?.lanes[PADS[i]]);
      if (seat < 0) return { error: seats.includes(null) ? 'igang' : 'fuldt' };
      const token = randomBytes(18).toString('base64url');
      seats[seat] = { token, name, here: true, leftAt: 0 };
      return { seat, token };
    },
    /** The same phone coming back. Returns its seat, or -1. A finger from before is already forgotten. */
    resume(token, now) {
      advance(now);
      const seat = typeof token === 'string' && token.length === 24 ? seats.findIndex((s) => s?.token === token) : -1;
      if (seat >= 0) { letGo(PADS[seat], now); seats[seat].here = true; }
      return seat;
    },
    away(seat, now) {
      advance(now);
      if (!seats[seat]) return;
      letGo(PADS[seat], now);
      seats[seat].here = false; seats[seat].leftAt = now;
    },
    leave(seat, now) { advance(now); letGo(PADS[seat], now); seats[seat] = null; },
    /** A finger. Returns why it was refused, or null. Only the round it was meant for counts. */
    press(seat, { type, seq, round: meant, x, y, path } = {}, now) {
      advance(now);
      if (meant !== round || phase === 'lobby') return 'round';
      if (!Number.isSafeInteger(seq) || seq < 0 || seq > 1e9) return 'invalid';
      return act(PADS[seat], type, seq * 2, now, x, y, path);   // even numbers are the phone's, so letGo never uses one of them up
    },
    /** How this seat's finger is led right now: 'none', 'on', 'off', 'hit', or null without a hold. */
    led: (seat) => race?.lanes[PADS[seat]]?.grip?.word ?? null,
    /** From the TV only. `meant`: the round on the screen when the button was pressed; a late click changes nothing. `mode`: one of MODES, with 'styr' and 'start'. */
    host(command, now, meant = round, mode = styr) {
      advance(now);
      if (meant !== round) return 'round';
      if (command === 'lobby') { phase = 'lobby'; race = null; names = {}; round += 1; return null; }
      if (!['styr', 'start'].includes(command) || !MODES.includes(mode)) return 'invalid';
      if (command === 'styr') { if (phase !== 'lobby') return 'busy'; styr = mode; return null; }
      if (!idle()) return 'busy';
      if (over() && raceTime(now) - race.lanes[race.winner].outcome.at < REMATCH_MS) return 'busy';
      const ready = PADS.filter((_, i) => seats[i]?.here);
      if (ready.length < 2) return 'players';
      styr = mode; round += 1; phase = 'countdown'; startAt = now + COUNTDOWN_MS;
      race = { ...createRace(ready, seedOf(), styr), now: -COUNTDOWN_MS };
      names = Object.fromEntries(ready.map((pad) => [pad, seats[PADS.indexOf(pad)].name]));
      return null;
    },
    /** For the TV: everything but the tokens. */
    show: (now) => ({
      phase, round, now, startAt, styr, race, winner: winner(),
      seats: seats.map((s, i) => (s ? { name: s.name, here: s.here } : names[PADS[i]] ? { name: names[PADS[i]], here: false } : null)),
    }),
    /** For one phone: its own lane and the winner's name. */
    showSeat(seat, now) {
      const pad = PADS[seat], lane = race?.lanes[pad] ?? null;
      return {
        phase, round, styr, seat, name: seats[seat].name,
        startsIn: phase === 'countdown' ? Math.max(0, startAt - now) : 0,
        playing: Boolean(lane),
        nextSeq: lane ? Math.floor(lane.lastSeq / 2) + 1 : 0,
        lane: lane && {
          fuel: lane.fuel, holding: lane.pressedAt !== null, rest: Math.max(0, lane.restUntil - raceTime(now)), waiting: lane.waiting,
          side: styr === 'mobil' ? lane.side : null, led: lane.grip?.word ?? null, ramt: lane.grip?.fence ?? -1,       // the circle of the next lift is on one screen only
          hegn: fencesOf(lane.turn),                                                     // and the fences on the phone alone: they stand alike round every way, so they tell no more
          outcome: lane.outcome && { kind: lane.outcome.kind, units: lane.outcome.units, at: lane.outcome.at, led: lane.outcome.grip?.word ?? 'none' },
        },
        winner: winner(),
        tank: RULES.tank,
      };
    },
  };
}
