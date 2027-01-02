// Steering, on top of the timing in race.mjs, and what the room, the server and the replay all play by. Pure, like race.mjs.
// A hold pays only if the finger has slid to this hold's circle and is there when it lifts. A phone reports where the finger
// is, never what that was worth. Positions: 100 is the distance from the start to the circle, x to the right and y down.
import * as timing from './race.mjs';

export const MODES = Object.freeze(['mobil', 'tv']);           // where the circle is shown. For the eye only: no rule below reads it
export const SIDES = Object.freeze({ up: [0, -100], right: [100, 0], down: [0, 100], left: [-100, 0] });
/** slide: the way a finger must have gone in this hold. enter, leave: how near the circle's middle it gets in, and how far off it may drift again. off: a slide this long that went elsewhere is a wrong one. */
export const STEER = Object.freeze({ reach: 100, slide: 48, off: 65, enter: 52, leave: 68, most: 200 });

/** Which way this hold goes. Every hand has each way once, tied to the card, so all lanes get the same four pairs. A tap or a cancel keeps it. */
export const sideFor = (seed, slot, attempt) => timing.shuffled(Object.keys(SIDES), seed, Math.floor(attempt / timing.ROUND_OF), 91)[(attempt + slot) % timing.ROUND_OF];

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Further out than the circle is as far as the circle, so a long slide the right way is right. */
const stop = (at) => { const k = STEER.reach / Math.max(STEER.reach, Math.hypot(...at)); return [Math.round(at[0] * k), Math.round(at[1] * k)]; };
/** A hold that has just begun. `from` is the first place the finger is reported at, and the slide is counted from there: wherever a finger goes down or has waited, it has not slid yet. */
const fresh = (now) => ({ from: null, at: [0, 0], was: [0, 0], t: now, slid: false, word: 'none', since: now, prior: null });

/** word: 'none' has not slid, 'on' is at the circle, 'off' is somewhere else. was, t, since, prior: for the picture and the sound only. */
function led(grip, spot, side, now) {
  const at = stop(spot);
  if (!grip.from) return { ...grip, from: at, at, was: at, t: now };
  const way = far(at, grip.from), slid = grip.slid || way >= STEER.slide, near = far(at, SIDES[side]) <= (grip.word === 'on' ? STEER.leave : STEER.enter);
  const word = slid && near ? 'on' : slid && (grip.word !== 'none' || way >= STEER.off) ? 'off' : 'none';
  return { ...grip, at, was: grip.at, t: now, slid, word, ...(word === grip.word ? null : { since: now, prior: { word: grip.word, since: grip.since } }) };
}

/** What a lift is worth. Off the circle every field is a miss, and once 3 has been passed there is so much pressure that it costs two. */
function judge(kind, lane, heldMs) {
  if (kind === 'tap' || kind === 'red' || lane.grip.word === 'on') return [kind, timing.RULES.units[kind]];
  return ['gap', heldMs < lane.deal.edges[3] ? -1 : -2];
}

/** Carries the steering along with whatever the timing has just begun or ended. */
function carry(before, after) {
  if (after.lanes === before.lanes) return after;
  const lanes = Object.fromEntries(Object.entries(after.lanes).map(([id, lane]) => {
    const was = before.lanes[id];
    if (lane.outcome !== was.outcome) return [id, { ...lane, grip: null, side: sideFor(after.seed, lane.slot, lane.attempt), outcome: { ...lane.outcome, side: was.side, grip: was.grip } }];
    return [id, lane.pressedAt !== null && was.pressedAt === null ? { ...lane, grip: fresh(lane.pressedAt) } : lane];
  }));
  return { ...after, lanes };
}

const aimed = (race) => ({ ...race, lanes: Object.fromEntries(Object.entries(race.lanes).map(([id, lane]) => [id, { ...lane, side: sideFor(race.seed, lane.slot, lane.attempt), grip: null }])) });
export const createRace = (players, seed = 0, styr = MODES[0]) => ({ ...aimed(timing.createRace(players, seed)), styr });
export const untouched = (race) => aimed(timing.untouched(race));
export const tick = (state, at) => carry(state, timing.tick(state, at));

/** As in race.mjs, and also { type: 'move', x, y }. 'down' may say where the finger is too. Numbers only go up, so a late move can never reach the next hold. */
export function input(state, { type, player, seq, at, x, y }) {
  let next = tick(state, at);
  const reject = (rejected) => ({ state: next, rejected });
  const spot = type === 'down' && x === undefined && y === undefined ? [0, 0] : [x, y];
  if (!Object.hasOwn(next.lanes, player)) return reject('unknown-player');
  if (['down', 'move'].includes(type) && !spot.every((v) => Number.isSafeInteger(v) && Math.abs(v) <= STEER.most)) return reject('invalid');
  const put = (changes) => { next = { ...next, lanes: { ...next.lanes, [player]: { ...next.lanes[player], ...changes } } }; };
  const slide = () => { const lane = next.lanes[player]; put({ grip: led(lane.grip, spot, lane.side, next.now) }); };

  if (type !== 'move') {
    const r = timing.input(next, { type, player, seq, at }, judge);
    next = carry(next, r.state);
    if (type === 'down' && r.rejected === null) slide();
    return reject(r.rejected);
  }
  if (!Number.isSafeInteger(seq) || seq < 0) return reject('invalid');
  if (seq <= next.lanes[player].lastSeq) return reject('stale');
  put({ lastSeq: seq });
  if (next.winner) return reject('finished');
  if (next.lanes[player].pressedAt === null) return reject(next.lanes[player].waiting ? 'resting' : 'not-holding');
  slide();
  return reject(null);
}
