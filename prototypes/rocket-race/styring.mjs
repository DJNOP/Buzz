// Steering, on top of the timing in race.mjs, and what the room, the server and the replay all play by. Pure, like race.mjs.
// A hold pays only if the finger has slid to this hold's circle, round the fences, and is there when it lifts. A phone reports where
// the finger is and has been, never what that was worth. Positions: 100 is the distance from the start to the circle, x to the right and y down.
import * as timing from './race.mjs';

export const MODES = Object.freeze(['mobil', 'tv']);           // where the circle is shown. For the eye only: no rule below reads it
export const SIDES = Object.freeze({ up: [0, -100], right: [100, 0], down: [0, 100], left: [-100, 0] });
/** slide: the way a finger must have gone in this hold. enter, leave: how near the circle's middle it gets in, and how far off it may drift again. off: a slide this long, nearer to another circle, is a wrong one. path: so many places a report may hold besides the last. */
export const STEER = Object.freeze({ reach: 100, slide: 48, off: 75, enter: 52, leave: 68, most: 200, path: 16 });

/** Which way this hold goes. Every hand has each way once, tied to the card, so all lanes get the same four pairs. A tap or a cancel keeps it. */
export const sideFor = (seed, slot, attempt) => timing.shuffled(Object.keys(SIDES), seed, Math.floor(attempt / timing.ROUND_OF), 91)[(attempt + slot) % timing.ROUND_OF];

/** Everything round the start looks the same a quarter further on, so a pattern never tells which way a hold goes. */
const quarters = ([x, y], n) => (n ? quarters([0 - y, x], n - 1) : [x, y]);
/**
 * Four fences round the start, [x, y, x, y, half as wide]: what is drawn on the phone is what is judged. Each stands between two circles,
 * from the start's own room out to the rim, so nobody gets from one circle to the next without going back in. turn 0: they
 * point straight in, and every way is open. 1 and -1: their inner ends are bent across the ways, so that no straight slide from the middle reaches any circle.
 */
const FENCES = Object.freeze(Object.fromEntries([0, 1, -1].map((turn) => [turn, [0, 1, 2, 3].map((n) => [...quarters(turn ? [-19 * turn, -48] : [37, -37], n), ...quarters([turn ? 71 * turn : 71, -71], n), 9])])));
/** turn: from a lane. null is a race without fences. */
export const fencesOf = (turn) => (turn === null ? [] : FENCES[turn]);
/** Two straight hands in four, and one bent each way, tied to the card like the way is: the same four for every lane. */
export const turnFor = (seed, slot, attempt) => timing.shuffled([0, 0, 1, -1], seed, Math.floor(attempt / timing.ROUND_OF), 92)[(attempt + slot) % timing.ROUND_OF];
/** A way round the fences to a circle, as three places with straight lines between them. For the replay and for tests. */
export const safeRoute = (side, turn) => [...(turn ? [[-38 * turn, -18], [-33 * turn, -62]] : [[0, -35], [0, -75]]).map((p) => quarters(p, Object.keys(SIDES).indexOf(side))), [...SIDES[side]]];
/** And one that ends on the circle too, but by way of another: it meets a fence whichever way they stand. */
export const dangerRoute = (side) => [[...quarters(SIDES[side], 1)], [...SIDES[side]]];

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const turned = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
/** Whether p is within `half` of the line from a to b. Every place and width is a whole number, so this is exact: a finger that only just touches has touched. */
function within(p, a, b, half) {
  const dx = b[0] - a[0], dy = b[1] - a[1], x = p[0] - a[0], y = p[1] - a[1], long = dx * dx + dy * dy, along = x * dx + y * dy;
  if (along <= 0) return x * x + y * y <= half * half;
  if (along >= long) return (p[0] - b[0]) ** 2 + (p[1] - b[1]) ** 2 <= half * half;
  return (x * dy - y * dx) ** 2 <= half * half * long;
}
/** Whether a finger that went straight from a to b has been on this fence anywhere on its way. Its very edge is the fence too. */
const touches = (a, b, [x1, y1, x2, y2, half]) => {
  const c = [x1, y1], d = [x2, y2];
  return (turned(a, b, c) * turned(a, b, d) < 0 && turned(c, d, a) * turned(c, d, b) < 0) || within(a, c, d, half) || within(b, c, d, half) || within(c, a, b, half) || within(d, a, b, half);
};
/** Which fence a straight way from a to b comes to first, or -1. Only a way that touches several has to be walked to find out. */
function meets(a, b, turn) {
  const fences = fencesOf(turn), met = fences.map((_, i) => i).filter((i) => touches(a, b, fences[i]));
  if (met.length < 2) return met[0] ?? -1;
  const when = (i) => { let low = 0, high = 1; for (let n = 0; n < 20; n += 1) { const k = (low + high) / 2, [x1, y1, x2, y2, half] = fences[i]; if (touches(a, [a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])], [x1, y1, x2, y2, half + 1e-6])) high = k; else low = k; } return high; };
  return met.map((i) => [when(i), i]).sort((p, q) => p[0] - q[0])[0][1];
}
/** Further out than the circle is as far as the circle, so a long slide the right way is right. */
const stop = (at) => { const k = STEER.reach / Math.max(STEER.reach, Math.hypot(...at)); return [Math.round(at[0] * k), Math.round(at[1] * k)]; };
/** A hold that has just begun. `from` is the first place the finger is reported at, and the slide is counted from there: wherever a finger goes down or has waited, it has not slid yet. */
const fresh = (now) => ({ from: null, at: [0, 0], was: [0, 0], t: now, slid: false, word: 'none', fence: -1, since: now, prior: null });

/** One place further. word: 'none' has not slid, 'on' is at the circle, 'off' is somewhere else, and 'hit' has met a fence, which lasts until the finger lifts. fence: the one it came to first, or -1. */
function step(grip, spot, { side, turn }) {
  const at = stop(spot), from = grip.from ?? at, way = far(at, from), slid = grip.slid || way >= STEER.slide, near = far(at, SIDES[side]) <= (grip.word === 'on' ? STEER.leave : STEER.enter);
  const wrong = way >= STEER.off && Object.values(SIDES).some((other) => far(at, other) < far(at, SIDES[side]));
  const fence = grip.word === 'hit' ? grip.fence : meets(grip.from ? grip.at : at, at, turn);
  const word = fence >= 0 ? 'hit' : slid && near ? 'on' : slid && (grip.word !== 'none' || wrong) ? 'off' : 'none';
  return { ...grip, from, at, slid, word, fence };
}
/** path: the places since the last report, the newest last. Each is judged as if it had been reported alone. was, t, since, prior: for the picture and the sound only, which see one change for a whole report. */
function led(grip, path, lane, now) {
  const next = path.reduce((so, spot) => step(so, spot, lane), grip);
  return { ...next, was: grip.from ? grip.at : next.at, t: now, ...(next.word === grip.word ? null : { since: now, prior: { word: grip.word, since: grip.since } }) };
}

/** What a lift is worth. Off the circle, or after a fence, every field is a miss, and once 3 has been passed there is so much pressure that it costs two. */
function judge(kind, lane, heldMs) {
  if (kind === 'tap' || kind === 'red' || lane.grip.word === 'on') return [kind, timing.RULES.units[kind]];
  return ['gap', heldMs < lane.deal.edges[3] ? -1 : -2];
}

const wayFor = (race, { slot, attempt }) => ({ side: sideFor(race.seed, slot, attempt), turn: race.fenced ? turnFor(race.seed, slot, attempt) : null });
/** Carries the steering along with whatever the timing has just begun or ended. */
function carry(before, after) {
  if (after.lanes === before.lanes) return after;
  const lanes = Object.fromEntries(Object.entries(after.lanes).map(([id, lane]) => {
    const was = before.lanes[id];
    if (lane.outcome !== was.outcome) return [id, { ...lane, grip: null, ...wayFor(after, lane), outcome: { ...lane.outcome, side: was.side, grip: was.grip } }];
    return [id, lane.pressedAt !== null && was.pressedAt === null ? { ...lane, grip: fresh(lane.pressedAt) } : lane];
  }));
  return { ...after, lanes };
}

const aimed = (race) => ({ ...race, lanes: Object.fromEntries(Object.entries(race.lanes).map(([id, lane]) => [id, { ...lane, ...wayFor(race, lane), grip: null }])) });
/** fenced: false only where there is no phone to see the fences on, as on the page that shows one pad. */
export const createRace = (players, seed = 0, styr = MODES[0], fenced = true) => aimed({ ...timing.createRace(players, seed), styr, fenced });
export const untouched = (race) => aimed(timing.untouched(race));
export const tick = (state, at) => carry(state, timing.tick(state, at));

/** As in race.mjs, and also { type: 'move', x, y, path }. path: where the finger was since the last report, [x, y, x, y, ...], oldest first. 'down' may say where the finger is too. Numbers only go up, so a late move can never reach the next hold. */
export function input(state, { type, player, seq, at, x, y, path = [] }) {
  let next = tick(state, at);
  const reject = (rejected) => ({ state: next, rejected });
  const spot = type === 'down' && x === undefined && y === undefined ? [0, 0] : [x, y];
  if (!Object.hasOwn(next.lanes, player)) return reject('unknown-player');
  const whole = (list) => list.every((v) => Number.isSafeInteger(v) && Math.abs(v) <= STEER.most);
  if (['down', 'move'].includes(type) && !whole(spot)) return reject('invalid');
  if (type === 'move' && !(Array.isArray(path) && path.length % 2 === 0 && path.length <= 2 * STEER.path && whole(path))) return reject('invalid');
  const places = type === 'move' ? [...Array.from({ length: path.length / 2 }, (_, i) => [path[2 * i], path[2 * i + 1]]), spot] : [spot];
  const put = (changes) => { next = { ...next, lanes: { ...next.lanes, [player]: { ...next.lanes[player], ...changes } } }; };
  const slide = () => { const lane = next.lanes[player]; put({ grip: led(lane.grip, places, lane, next.now) }); };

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
