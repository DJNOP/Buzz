// Steering: what a slide must be, what it is worth, and that nothing else pays. The timing alone is in race.test.mjs.
// Needs only Node, race.mjs, styring.mjs, room.mjs and public/launch.js. What is seen of it is in styring-billede.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RULES, dealFor, middleOf } from '../race.mjs';
import { MODES, SIDES, createRace, input, sideFor, tick, untouched } from '../styring.mjs';
import { COUNTDOWN_MS, PADS, createRoom } from '../room.mjs';

const ONE = 4, PAYS = ['safe', 'sweet', 'top', 'seven'];            // round 4: the first lane has a 7 in its first hold
const OTHER = { up: 'left', left: 'down', down: 'right', right: 'up' }, BACK = { up: 'down', down: 'up', left: 'right', right: 'left' };
function rig(seed = ONE, fuel = 0) {
  let state = createRace(['a', 'b'], seed), seq = 0; state.lanes.a.fuel = fuel;
  return {
    get lane() { return state.lanes.a; }, get state() { return state; },
    send(type, at, x, y, player = 'a', n = seq++) { const r = input(state, { type, player, seq: n, at, x, y }); state = r.state; return r.rejected; },
    tick(at) { state = tick(state, at); },
    to(side, at, k = 1) { return this.send('move', at, ...SIDES[side].map((v) => Math.round(v * k))); },
    /** path: [[ms, side, how far], ...]; lifted after `ms`. */
    hold(ms, path, at = 10_000) { this.send('down', at); for (const [t, side, k] of path) this.to(side, at + t, k); this.send('up', at + ms); return state.lanes.a.outcome; },
  };
}

test('every hand goes each way once, in the same pairs of way and card for everybody, and no two lanes the same way at once', () => {
  const first = {};
  for (let seed = 0; seed < 100; seed += 1) for (let hand = 0; hand < 4; hand += 1) {
    const four = [0, 1, 2, 3].map((slot) => [0, 1, 2, 3].map((i) => [sideFor(seed, slot, hand * 4 + i), dealFor(seed, slot, hand * 4 + i).edges.join()]));
    for (const mine of four) { assert.equal(new Set(mine.map(([side]) => side)).size, 4); assert.deepEqual(mine.map(String).sort(), four[0].map(String).sort()); }
    for (let i = 0; i < 4; i += 1) assert.equal(new Set(four.map((mine) => mine[i][0])).size, 4);
    first[four[0][0][0]] = (first[four[0][0][0]] ?? 0) + 1;
  }
  for (const n of Object.values(first)) assert.ok(Math.abs(n / 400 - 0.25) < 0.08, JSON.stringify(first));
});

test('a lift pays only after a slide to this hold\'s circle, on 1 and 3 as on 5 and 7', () => {
  const { side, deal } = rig().lane;
  for (const kind of PAYS) {
    const ms = middleOf(deal, kind), right = rig(ONE, 10).hold(ms, [[200, side, 0.5], [300, side, 1]]);
    assert.deepEqual([right.kind, right.units], [kind, RULES.units[kind]]);
    const cost = kind === 'safe' || kind === 'sweet' ? -1 : -2;        // more once 3 is passed
    for (const [name, path] of [['only held', []], ['a tremble', [[300, side, 0.3]]], ['not far enough', [[300, side, 0.45]]], ['a quarter wrong', [[300, OTHER[side], 1]]], ['the opposite way', [[300, BACK[side], 1]]], ['there and back', [[200, side, 1], [400, side, 0.1]]]]) {
      const r = rig(ONE, 10), o = r.hold(ms, path);
      assert.deepEqual([o.kind, o.units, r.lane.fuel, r.lane.restUntil - o.at], ['gap', cost, 10 + cost, 450], `${name}, let go on ${kind}`);
      assert.equal(rig(ONE, 0).hold(ms, path).units, 0, 'an empty tank loses nothing');
    }
  }
  const late = rig(ONE, 10); late.send('down', 0); late.to(side, 300); late.tick(60_000);
  assert.deepEqual([late.lane.outcome.kind, late.lane.fuel], ['red', 8], 'a good slide saves nobody from red');
  const tap = rig(ONE, 10).hold(400, [[300, OTHER[side], 1]]); assert.deepEqual([tap.kind, tap.units], ['tap', 0]);
});

test('a wrong slide can be put right until red, a right one lost again, and a long or slanted one is good enough', () => {
  const { side, deal } = rig().lane, five = middleOf(deal, 'top');
  const end = (path) => rig(ONE, 10).hold(five, path).kind, [x, y] = SIDES[side];
  assert.equal(end([[200, OTHER[side], 1], [900, side, 1]]), 'top');
  assert.equal(end([[200, side, 1], [five - 30, OTHER[side], 1]]), 'gap');
  assert.equal(end([[200, side, 1], [500, side, 0], [700, side, 1]]), 'top');
  assert.equal(end([[200, side, 2]]), 'top', 'past the circle is as far as the circle');
  const slanted = (deg) => { const r = rig(ONE), a = deg * Math.PI / 180; r.send('down', 0); r.send('move', 300, Math.round(x * Math.cos(a) - y * Math.sin(a)), Math.round(x * Math.sin(a) + y * Math.cos(a))); r.send('up', five); return r.lane.outcome.kind; };
  assert.deepEqual([0, 25, -25, 45, -45, 90].map(slanted), ['top', 'top', 'top', 'gap', 'gap', 'gap']);
  const drift = rig(ONE); drift.send('down', 0); drift.to(side, 300); drift.to(side, 800, 0.4); assert.equal(drift.lane.grip.word, 'on', 'a thumb may drift a little while the eyes are on the TV');
  drift.to(side, 900, 0.2); assert.equal(drift.lane.grip.word, 'off'); drift.to(side, 950, 0.4); assert.equal(drift.lane.grip.word, 'off', 'but it has to come properly back');
});

test('there is time for the slide before the first field opens, on every card', () => {
  for (let seed = 0; seed < 500; seed += 1) for (let n = 0; n < 12; n += 1) assert.ok(dealFor(seed, n % 4, n).edges[0] - 500 > 100, 'down, 300 ms to find the way, 200 ms to slide, and 100 ms to spare');
  const r = rig(); r.send('down', 0); r.to(r.lane.side, 400, 0.5); r.to(r.lane.side, 500); r.send('up', r.lane.deal.edges[0]); assert.equal(r.lane.fuel, 1);
});

test('nobody starts at the circle: not by pressing on it, and not by sliding there in the rest', () => {
  const { side, deal } = rig().lane, [x, y] = SIDES[side], on = rig(), three = middleOf(deal, 'sweet');
  on.send('down', 0, x, y); on.send('move', 300, x, y); on.send('up', three); assert.deepEqual([on.lane.outcome.kind, on.lane.fuel], ['gap', 0]);
  const out = rig(); out.send('down', 0, x, y); out.to(side, 300, 0.2); out.to(side, 600); out.send('up', three); assert.equal(out.lane.fuel, 3, 'out and back in is a slide');
  for (const slid of [false, true]) {
    const r = rig(); r.hold(three, [[300, side]], 0); const next = r.lane.side, go = r.lane.restUntil;
    assert.equal(r.send('down', go - 300), 'resting'); assert.equal(r.to(next, go - 100), 'resting');
    assert.equal(r.to(next, go + 20), null); assert.equal(r.lane.grip.word, 'none', 'the first report of a hold that waited is only where it starts');
    if (slid) { r.to(next, go + 200, 0); r.to(next, go + 300); }
    r.send('up', go + middleOf(r.lane.deal, 'sweet')); assert.equal(r.lane.fuel, slid ? 6 : 2);
  }
});

test('a cancel and a tap keep the way, pay nothing and leave no slide behind', () => {
  for (const type of ['cancel', 'up']) {
    const r = rig(ONE, 5), { side } = r.lane; r.send('down', 0); r.to(side, 300); r.send(type, 450);
    assert.deepEqual([r.lane.fuel, r.lane.side, r.lane.grip, r.lane.attempt], [5, side, null, 0]);
    r.send('down', 2000); assert.equal(r.lane.grip.word, 'none'); r.send('up', 2000 + middleOf(r.lane.deal, 'safe')); assert.equal(r.lane.fuel, 4, 'the old slide pays nothing now');
  }
});

test('only a whole, new position from the right finger counts, and a claim counts for nothing', () => {
  const r = rig(), { side } = r.lane, [x, y] = SIDES[side];
  assert.equal(r.send('move', 0, x, y), 'not-holding');
  for (const bad of [[NaN, 0], [0.5, 0], ['100', 0], [201, 0], [0, -201], [null, 0], [undefined, undefined], [1e9, 0], [[100], 0]]) assert.equal(r.send('move', 10, ...bad), 'invalid');
  assert.equal(r.send('down', 10, 0, 999), 'invalid'); assert.equal(r.lane.pressedAt, null);
  r.send('down', 100, 0, 0, 'a', 50);
  for (const seq of [50, 49, 3]) assert.equal(r.send('move', 300, x, y, 'a', seq), 'stale');
  for (const seq of [-1, 1.5, '51', null]) assert.equal(r.send('move', 300, x, y, 'a', seq), 'invalid');
  assert.equal(r.send('move', 300, x, y, 'b', 51), 'not-holding'); assert.equal(r.send('move', 300, x, y, 'toString', 51), 'unknown-player');
  assert.equal(r.lane.grip.word, 'none');
  let state = r.state; state = input(state, { type: 'up', player: 'a', seq: 60, at: 100 + middleOf(r.lane.deal, 'sweet'), word: 'on', led: 'on', grip: { word: 'on' }, kind: 'sweet', units: 7 }).state;
  assert.deepEqual([state.lanes.a.outcome.kind, state.lanes.a.fuel], ['gap', 0]);
  // a report that belonged to the hold before arrives in the next one
  const again = state.lanes.a.restUntil + 10; state = input(state, { type: 'down', player: 'a', seq: 70, at: again }).state;
  const next = SIDES[state.lanes.a.side], late = input(state, { type: 'move', player: 'a', seq: 55, at: again + 100, x: next[0], y: next[1] });
  assert.equal(late.rejected, 'stale'); assert.equal(late.state.lanes.a.grip.word, 'none');
});

const SEED = 2595;
/** Three holds on every pad: right, no slide or a wrong one, and right again. */
const PRESSES = PADS.flatMap((player, slot) => {
  let ready = 0;
  return ['ret', slot % 2 ? 'ingen' : 'skaev', 'ret'].flatMap((how, n) => {
    const at = ready + 300 + 40 * slot, deal = dealFor(SEED, slot, n), side = sideFor(SEED, slot, n), up = at + middleOf(deal, 'sweet'), [x, y] = SIDES[how === 'skaev' ? OTHER[side] : side]; ready = up + 450;
    return [{ at, type: 'down', player }, ...(how === 'ingen' ? [] : [{ at: at + 250, type: 'move', player, x, y }]), { at: up, type: 'up', player }];
  });
}).sort((a, b) => a.at - b.at);
/** The same presses in a room, in one of its two modes. */
function play(styr) {
  const room = createRoom({ seedOf: () => SEED }), zero = COUNTDOWN_MS, seqs = [0, 0, 0, 0], told = [];
  for (const n of ['A', 'B', 'C', 'D']) room.join(n, 0);
  assert.equal(room.host('start', 0, undefined, styr), null); const { round } = room.show(0);
  for (const { type, player, at, x, y } of PRESSES) { const seat = PADS.indexOf(player); room.press(seat, { type, seq: seqs[seat]++, round, x, y }, zero + at); told.push(room.showSeat(seat, zero + at)); }
  return { room, told, now: zero + PRESSES.at(-1).at };
}

test('the two modes are one game: the same presses give the same race, and only one screen is told where the circle is', () => {
  const [phone, tv] = MODES.map(play), lanes = (r) => r.room.show(r.now).race.lanes;
  assert.deepEqual(lanes(phone), lanes(tv)); assert.ok(Object.values(lanes(tv)).every((l) => l.attempt === 3 && l.fuel === 5), 'three, a miss and three');
  assert.deepEqual([phone.room.show(phone.now).race.styr, tv.room.show(tv.now).race.styr], MODES);
  assert.ok(phone.told.every((m) => m.styr === 'mobil' && Object.hasOwn(SIDES, m.lane.side)) && tv.told.every((m) => m.styr === 'tv' && m.lane.side === null));
  for (const { told } of [phone, tv]) assert.ok(told.every((m) => !/edges|marks|grip/.test(JSON.stringify(m))), 'no phone is told when to lift');
  assert.deepEqual(['none', 'on', 'off'].map((w) => phone.told.some((m) => m.lane.led === w)), [true, true, true]);
});

test('the TV chooses the mode, for the lobby and for a start, and never during a race', () => {
  const room = createRoom(); room.join('A', 0); room.join('B', 0);
  assert.equal(room.show(0).styr, 'mobil'); assert.equal(room.host('styr', 0, undefined, 'tv'), null); assert.equal(room.showSeat(0, 0).styr, 'tv');
  for (const bad of ['', 'begge', null, 7, '__proto__']) for (const t of ['styr', 'start']) assert.equal(room.host(t, 0, undefined, bad), 'invalid');
  assert.equal(room.host('start', 0), null); assert.equal(room.host('styr', 10, undefined, 'mobil'), 'busy'); assert.equal(room.show(10).styr, 'tv');
  const shown = untouched(room.show(10).race); assert.deepEqual([shown.styr, shown.lanes.p2.side], ['tv', room.show(10).race.lanes.p2.side], 'the countdown already shows the way');
});
