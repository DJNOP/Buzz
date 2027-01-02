// Rocket race timing. What is played is this with steering on top: styring.mjs. Pure: (state, action) -> state. No clock, no I/O.
// Every `at` is the server's own time in ms. The browser never supplies one.

export const RULES = Object.freeze({
  tank: 40,
  seatMs: 300,                                  // before this the hose is not locked on
  burstMs: 350,                                 // time in red before the hose lets go by itself
  units: { tap: 0, cancel: 0, safe: 1, sweet: 3, top: 5, seven: 7, gap: -1, red: -2 },
  restMs: { tap: 450, cancel: 450, safe: 450, sweet: 450, top: 450, seven: 450, gap: 450, red: 900 },
});
const KINDS = ['tap', 'safe', 'gap', 'sweet', 'gap', 'top', 'gap', 'seven'];     // between the edges, each from its edge up to the next; red after the last

const PAYS = ['safe', 'sweet', 'top', 'seven'];

// ---- the deal: what one hold looks like. Drawn on the dial, timed by the server and aimed at in the replay from the same object.
export const DIAL = Object.freeze({ seat: 0.04 });     // where the needle is when the hose is seated. 1 is the whole turn
/** ms each field stays open at least, whatever the needle does: the time a finger has. The needle gets quicker, this does not get shorter. */
export const FIELD = Object.freeze({ safe: 201, sweet: 182, top: 152, seven: 124 });
export const ROUND_OF = 4;                      // so many pulls hold the same cards for everybody
const FIRST = 605, STEP = 84;                   // ms: the earliest first field, and from one card's first field to the next card's
/** ms between two fields, after 1, 3 and 5: [at least, more for each card that began later, more for a whole hand that is a long one]. */
const GAPS = [[115, 14, 28], [159, 25, 97], [145, 0, 0]];
const PACES = [1690, 1820, 1955, 2090];         // ms for a whole turn, and as much more as the gaps of a long hand take
/** How the needle's speed swells and falls: [turns of the swell, how much]. Quick then slow, a pause in the middle, late strain, an early rush. None makes a dearer field look wider than a cheaper one. */
const WAVES = [[0.5, -0.16], [1, -0.12], [0.75, -0.14], [1.5, 0.12]];
/** How much longer everything lasts, hand by hand: an easy opening, a quicker middle, and full speed from the ninth pull on. */
const EASE = [1.2, 1.06, 1];

/** 0..1 from whole numbers. The same numbers give the same answer in the server, the browser and the replay. */
function roll(...keys) {
  let h = 0x9e3779b9;
  for (const k of keys) { h = Math.imul(h ^ (k + 0x7f4a7c15), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; }
  return (h >>> 0) / 4294967296;
}
export const shuffled = (list, ...keys) => list.map((v, i) => [roll(...keys, i), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);

/**
 * Four cards make a hand: every speed and every wave once, and a 7 on two of them. In a hand every lane gets the same four
 * cards, each lane starting at another one, so luck is even after four pulls. seed: the round; slot: the lane's number in it.
 *
 * The first fields of the four cards start one STEP apart and drift further apart from gap to gap, and every gap is longer than
 * the distance between two cards there. So the gaps of the four overlap like tiles, and no single time pays on all of them: whoever
 * always lifts after the same time goes unpaid at least once in every hand. Each gap is also short or long for a whole hand, so a
 * time that suited one hand does not suit the next, and a steady finger is no quicker than one that looks and takes only ones.
 */
export function dealFor(seed, slot, attempt) {
  const hand = Math.floor(attempt / ROUND_OF);
  return cardOf(seed, hand, shuffled([0, 1, 2, 3], seed, hand, 3)[(attempt + slot) % ROUND_OF]);
}
function cardOf(seed, hand, card) {
  const ease = EASE[Math.min(hand, EASE.length - 1)], own = (i) => roll(seed, hand, card, 10 + i), shared = (i) => roll(seed, hand, 20 + i);      // shared: the same for all four
  const long = (i) => { const r = shared(1 + i); return r < 0.5 ? r / 4 : 0.75 + r / 4; };      // 0..1, and never in the middle
  const seven = shuffled([true, true, false, false], seed, hand, 63)[card], [turns, wave] = shuffled(WAVES, seed, hand, 2)[card];
  const edges = []; let ms = FIRST + ease * (STEP * (card + shared(0)) + 5 * own(0));
  PAYS.slice(0, seven ? 4 : 3).forEach((kind, i) => { const end = ms + ease * (FIELD[kind] + 5 * own(1 + i)); edges.push(Math.round(ms), Math.round(end)); const [least, drift, more] = GAPS[i] ?? GAPS[2]; ms = end + ease * (least + drift * card + more * long(i)); });
  const deal = { seven, pace: ease * GAPS.reduce((sum, [, , more], i) => sum + more * long(i), PACES[card]), turns, wave, edges };
  return { ...deal, marks: edges.map((at) => needleOf(at, deal)) };
}
/** The one timeline: ms into the hold when the needle stands at `v`. Its speed swells and falls evenly, and never stops. */
const msAt = ({ pace, turns, wave }, v) => {
  const x = v - DIAL.seat, w = (2 * Math.PI * turns) / (1 - DIAL.seat);
  return RULES.seatMs + pace * (x + (wave * Math.sin(w * x)) / w);
};
export const redAt = (deal) => deal.edges.at(-1);
/** ms into a hold in the middle of a field, for scripts and tests: 'safe', 'sweet', 'top' or 'seven'. */
export const middleOf = ({ edges }, kind) => { const i = KINDS.indexOf(kind); return Math.round((edges[i - 1] + edges[i]) / 2); };

const newLane = (seed, slot) => ({
  slot, deal: dealFor(seed, slot, 0),                               // deal: the hold that is on, or the next one
  fuel: 0, fuelBefore: 0, attempt: 0, lastSeq: -1,
  pressedAt: null, restUntil: 0, waiting: false,                    // waiting: a finger went down in the rest and is still there
  outcome: null, previous: null,     // previous: the outcome before, for the picture only
});

/** seed: a whole number that decides every deal of the round. */
export function createRace(players, seed = 0) {
  return { now: 0, seed, winner: null, lanes: Object.fromEntries(players.map((id, slot) => [id, newLane(seed, slot)])) };
}

export const burstAt = (lane) => (lane.pressedAt === null ? null : lane.pressedAt + redAt(lane.deal) + RULES.burstMs);

/** The same race with nobody at it: for the picture in the countdown, where an early finger may be waiting already. */
export const untouched = (race) => ({ ...race, lanes: Object.fromEntries(Object.entries(race.lanes).map(([id, { slot, deal }]) => [id, { ...newLane(race.seed, slot), deal }])) });

/** When the clock next changes this lane by itself: a waiting finger begins, or a hose lets go. Or null. */
export const wakeAt = (lane) => (lane.waiting ? lane.restUntil : burstAt(lane));

export const zoneAt = (heldMs, deal) => (heldMs >= redAt(deal) ? 'red' : KINDS[deal.edges.filter((edge) => heldMs >= edge).length]);

function settle(state, id, kind, at, worth = RULES.units[kind]) {
  const lane = state.lanes[id];
  const fuel = Math.max(0, Math.min(RULES.tank, lane.fuel + worth));
  // A tap or a cancel keeps the same deal, so nobody can skip a hard one.
  const attempt = lane.attempt + (kind === 'tap' || kind === 'cancel' ? 0 : 1);
  const next = {
    ...lane, fuel, fuelBefore: lane.fuel, pressedAt: null, restUntil: at + RULES.restMs[kind],
    attempt, deal: attempt === lane.attempt ? lane.deal : dealFor(state.seed, lane.slot, attempt),
    previous: lane.outcome,
    outcome: { kind, at, heldMs: at - lane.pressedAt, attempt: lane.attempt, deal: lane.deal, units: fuel - lane.fuel },     // units: what really moved, also at an empty or a nearly full tank
  };
  const lanes = { ...state.lanes, [id]: next };
  if (state.winner || fuel < RULES.tank) return { ...state, lanes };
  // The race is over at this instant: every other hold is put down, unpaid.
  const won = { ...state, winner: id, lanes };
  return Object.keys(lanes).reduce((s, other) => (s.lanes[other].pressedAt === null
    ? { ...s, lanes: { ...s.lanes, [other]: { ...s.lanes[other], waiting: false } } } : settle(s, other, 'cancel', at)), won);
}

/** Advance the clock. A waiting finger begins exactly when the rest ends, and a hose held too long lets go
 *  at its exact limit, however late the tick is and whoever caused it. */
export function tick(state, at) {
  const now = Math.max(state.now, at);
  let next = { ...state, now };
  if (next.winner) return next;
  for (const id of Object.keys(next.lanes)) {
    const lane = next.lanes[id];
    if (lane.waiting && now >= lane.restUntil) next = { ...next, lanes: { ...next.lanes, [id]: { ...lane, waiting: false, pressedAt: lane.restUntil } } };
    const limit = burstAt(next.lanes[id]);
    if (limit !== null && now >= limit) next = settle(next, id, 'red', limit);
  }
  return next;
}

/** action: { type: 'down' | 'up' | 'cancel', player, seq, at }. Returns { state, rejected }.
 *  judge(kind, lane, heldMs) -> [kind, units]: what steering makes of a lift that was timed here (styring.mjs).
 *  'resting' means not yet: the finger waits, and tick() begins its hold unless it is lifted first. */
export function input(state, { type, player, seq, at }, judge = (kind) => [kind]) {
  let next = tick(state, at);
  const reject = (rejected) => ({ state: next, rejected });
  if (!Object.hasOwn(next.lanes, player)) return reject('unknown-player');
  if (!['down', 'up', 'cancel'].includes(type) || !Number.isSafeInteger(seq) || seq < 0) return reject('invalid');
  let lane = next.lanes[player];
  if (seq <= lane.lastSeq) return reject('stale');
  const put = (changes) => { lane = { ...lane, ...changes }; next = { ...next, lanes: { ...next.lanes, [player]: lane } }; };
  put({ lastSeq: seq });
  if (next.winner) return reject('finished');

  if (type === 'down') {
    if (lane.pressedAt !== null) return reject('already-holding');
    if (next.now < lane.restUntil) { put({ waiting: true }); return reject('resting'); }
    put({ pressedAt: next.now });
    return { state: next, rejected: null };
  }
  if (lane.pressedAt === null) { put({ waiting: false }); return reject('not-holding'); }
  const held = next.now - lane.pressedAt, [kind, worth] = type === 'cancel' ? ['cancel'] : judge(zoneAt(held, lane.deal), lane, held);
  return { state: settle(next, player, kind, next.now, worth), rejected: null };
}

/** Needle position 0..1 for a hold of `heldMs`: the timeline above read the other way. In red it runs to its stop. */
export function needleAt(heldMs, deal) {
  const red = redAt(deal), last = deal.marks.at(-1);
  if (heldMs <= RULES.seatMs) return DIAL.seat * Math.max(0, heldMs / RULES.seatMs);
  if (heldMs >= red) return last + (1 - last) * Math.min(1, (heldMs - red) / RULES.burstMs);
  return needleOf(heldMs, deal);
}
function needleOf(heldMs, deal) {
  let low = DIAL.seat, high = 1;
  for (let i = 0; i < 22; i += 1) { const v = (low + high) / 2; if (msAt(deal, v) < heldMs) low = v; else high = v; }
  return high;
}
