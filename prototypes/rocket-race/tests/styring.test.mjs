// Steering: what a slide must be, what it is worth, and that nothing else pays. The timing alone is in race.test.mjs.
// Needs only Node, race.mjs, styring.mjs, room.mjs and public/launch.js. What is seen of it is in styring-billede.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RULES, dealFor, middleOf } from '../race.mjs';
import { MODES, SIDES, STEER, createRace, dangerRoute, fencesOf, input, safeRoute, sideFor, tick, turnFor, untouched } from '../styring.mjs';
import { COUNTDOWN_MS, PADS, createRoom } from '../room.mjs';

const ONE = 4, PAYS = ['safe', 'sweet', 'top', 'seven'];            // round 4: the first lane has a 7 in its first hold
const OTHER = { up: 'left', left: 'down', down: 'right', right: 'up' }, BACK = { up: 'down', down: 'up', left: 'right', right: 'left' };
/** turn: how the fences stand in the first hold. 0 leaves every way open, so a test of the slide itself can go straight. */
function rig(seed = ONE, fuel = 0, turn = 0) {
  let state = createRace(['a', 'b'], seed), seq = 0; Object.assign(state.lanes.a, { fuel, turn });
  return {
    get lane() { return state.lanes.a; }, get state() { return state; },
    send(type, at, x, y, player = 'a', n = seq++, path = undefined) { const r = input(state, { type, player, seq: n, at, x, y, path }); state = r.state; return r.rejected; },
    /** One report after another along a way, 60 ms apart, the last one at `at`. */
    go(way, at) { way.forEach(([x, y], i) => this.send('move', at - 60 * (way.length - 1 - i), x, y)); },
    /** Everything in one report. */
    once(way, at) { const all = [...way], [x, y] = all.pop(); return this.send('move', at, x, y, 'a', seq++, all.flat()); },
    /** Round the fences to this hold's circle. */
    right(at) { this.go(safeRoute(this.lane.side, this.lane.turn), at); },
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
  assert.equal(end([[200, OTHER[side], 1], [550, side, 0], [900, side, 1]]), 'top'); assert.equal(end([[200, OTHER[side], 1], [900, side, 1]]), 'gap', 'but not straight across: there is a fence between two circles');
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
    const r = rig(); r.hold(three, [[300, side]], 0); r.lane.turn = 0; const next = r.lane.side, go = r.lane.restUntil;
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
    const at = ready + 300 + 40 * slot, deal = dealFor(SEED, slot, n), side = sideFor(SEED, slot, n), up = at + middleOf(deal, 'sweet'), [way] = [safeRoute(how === 'skaev' ? OTHER[side] : side, turnFor(SEED, slot, n))]; ready = up + 450;
    return [{ at, type: 'down', player }, ...(how === 'ingen' ? [] : way.map(([x, y], i) => ({ at: at + 130 + 60 * i, type: 'move', player, x, y }))), { at: up, type: 'up', player }];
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
  const pattern = (r) => r.told.map((m) => `${m.lane.hegn}`); assert.deepEqual(pattern(phone), pattern(tv)); assert.ok(pattern(phone).every((p) => [0, 1, -1].some((turn) => p === `${fencesOf(turn)}`)), 'the phone is shown the fences in both');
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

// ---- the fences

const ms = [240, 360, 480];       // when a guided thumb is at each of its three places
test('sweeping through every way and ending on the circle pays nothing, in any round and either mode; going round the fences to the same place at the same time always does', () => {
  const paid = { sweep: 0, safe: 0, danger: 0 }, ways = new Set(); let n = 0;
  for (const styr of MODES) for (let seed = 0; seed < 64; seed += 1) {
    n += 1;
    const play = (way) => {
      let state = createRace(['a', 'b', 'c', 'd'], seed, styr), seq = 0; const { side, turn, deal } = state.lanes.a; ways.add(`${side}${turn}`);
      const put = (type, at, [x, y] = []) => { state = input(state, { type, player: 'a', seq: seq++, at, x, y }).state; };
      put('down', 0); for (const [at, spot] of way(side, turn)) put('move', at, spot); put('up', middleOf(deal, 'safe')); return state.lanes.a.fuel;
    };
    paid.sweep += play((side) => [...Object.values(SIDES).map((spot, i) => [[80, 175, 270, 365][i], spot]), [480, SIDES[side]]]);
    paid.safe += play((side, turn) => safeRoute(side, turn).map((spot, i) => [ms[i], spot]));
    paid.danger += play((side) => dangerRoute(side).map((spot, i) => [ms[i + 1], spot]));
  }
  assert.deepEqual([n, paid], [128, { sweep: 0, safe: 128, danger: 0 }]); assert.equal(ways.size, 12, 'every way with every pattern');
});

test('a pattern looks the same from all four sides, so it cannot tell the way, and every lane gets the same four in a hand', () => {
  for (const turn of [0, 1, -1]) { const all = fencesOf(turn).map(String).sort(); assert.deepEqual(fencesOf(turn).map(([a, b, c, d, half]) => `${[0 - b, a, 0 - d, c, half]}`).sort(), all); assert.equal(new Set(all).size, 4); }
  const met = {};
  for (let seed = 0; seed < 300; seed += 1) for (let hand = 0; hand < 3; hand += 1) {
    const four = [0, 1, 2, 3].map((slot) => [0, 1, 2, 3].map((i) => `${turnFor(seed, slot, hand * 4 + i)} ${sideFor(seed, slot, hand * 4 + i)} ${dealFor(seed, slot, hand * 4 + i).edges}`).sort());
    for (const mine of four) assert.deepEqual(mine, four[0]);
    assert.deepEqual(four[0].map((s) => Number(s.split(' ')[0])).sort((a, b) => a - b), [-1, 0, 0, 1]);
    for (const s of four[0]) { const key = s.split(' ').slice(0, 2).join(); met[key] = (met[key] ?? 0) + 1; }
  }
  assert.equal(Object.keys(met).length, 12); for (const [key, n] of Object.entries(met)) assert.ok(Math.abs(n / 900 - (key[0] === '0' ? 0.5 : 0.25)) < 0.06, `${key}: ${n}`);
});

test('open fences leave a straight slide its old room; bent ones stop every straight slide from the centre; and no ring round the start passes them', () => {
  for (const side of Object.keys(SIDES)) for (const turn of [0, 1, -1]) {
    const word = (way) => { const r = rig(ONE, 0, turn); r.lane.side = side; r.send('down', 0); r.once(way, 300); return r.lane.grip.word; }, [x, y] = SIDES[side];
    for (let deg = -180; deg < 180; deg += 1) {
      const a = deg * Math.PI / 180, to = [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)].map(Math.round), got = word([to]);
      if (turn) assert.notEqual(got, 'on', `${side} ${turn} ${deg}`); else if (Math.abs(deg) <= 29) assert.equal(got, 'on', `${side} ${deg}`);
    }
    for (let far = STEER.slide; far <= 200; far += 4) for (const back of [1, -1]) {
      const ring = Array.from({ length: 16 }, (_, i) => { const a = back * (i + 1) * Math.PI / 30; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)].map((v) => Math.round(v * far / 100)); });
      const r = rig(ONE, 0, turn); r.lane.side = side; r.send('down', 0, ...SIDES[side].map((v) => Math.round(v * far / 100))); r.once(ring, 300); assert.equal(r.lane.grip.word, 'hit', `${side} ${turn}, a quarter round at ${far}`);
    }
    assert.equal(word(safeRoute(side, turn)), 'on'); assert.equal(word(dangerRoute(side)), 'hit');
    // the start has room for a thumb that is not still, whichever way it trembles
    for (let deg = 0; deg < 360; deg += 5) assert.equal(word([[Math.round(30 * Math.cos(deg)), Math.round(30 * Math.sin(deg))], [0, 0]]), 'none');
  }
});

test('a fence that was met counts until the finger lifts, costs once and then, and is forgotten in the next hold', () => {
  for (const turn of [0, 1, -1]) for (const kind of PAYS) {
    const r = rig(ONE, 10, turn), { side, deal } = r.lane, cost = kind === 'safe' || kind === 'sweet' ? -1 : -2;
    r.send('down', 0); r.go(dangerRoute(side), 300); assert.deepEqual([r.lane.grip.word, r.lane.fuel], ['hit', 10], 'nothing is lost while it is down'); const { since } = r.lane.grip;
    r.go([[0, 0], ...safeRoute(side, turn)], 560); assert.deepEqual([r.lane.grip.word, r.lane.grip.since], ['hit', since], 'on the circle, and told once');
    r.send('up', middleOf(deal, kind)); assert.deepEqual([r.lane.outcome.kind, r.lane.outcome.units, r.lane.fuel], ['gap', cost, 10 + cost]);
    const again = r.lane.restUntil; r.send('down', again); assert.equal(r.lane.grip.word, 'none'); r.right(again + 400); r.send('up', again + middleOf(r.lane.deal, 'safe')); assert.equal(r.lane.fuel, 11 + cost);
  }
  for (const end of ['cancel', 'up']) {      // let go of before 1: free, as always, and the same card again without the mark
    const r = rig(ONE, 5, 1), { side } = r.lane; r.send('down', 0); r.go(dangerRoute(side), 300); r.send(end, 450); assert.deepEqual([r.lane.fuel, r.lane.turn, r.lane.grip], [5, 1, null]);
    r.send('down', 1000); r.right(1400); r.send('up', 1000 + middleOf(r.lane.deal, 'safe')); assert.equal(r.lane.fuel, 6);
  }
});

test('a wrong way in the open can be put right; what was done between two reports counts, and a bend is not cut short', () => {
  for (const turn of [0, 1, -1]) {
    const five = (way, at = 700) => { const r = rig(ONE, 10, turn), { side, deal } = r.lane; r.send('down', 0); way(r, side, at); r.send('up', middleOf(deal, 'top')); return [r.lane.outcome.grip.word, r.lane.outcome.units]; };
    for (const wrong of [OTHER, BACK]) assert.deepEqual(five((r, side, at) => { const out = safeRoute(wrong[side], turn); r.go([...out, out[1], out[0], [0, 0], ...safeRoute(side, turn)], at); }), ['on', 5], 'out, back the same way, and right');
    assert.deepEqual(five((r, side, at) => r.once(safeRoute(side, turn), at)), ['on', 5], 'a whole bend in one report');
    const fence = fencesOf(turn)[0], deep = [(fence[0] + fence[2]) / 2, (fence[1] + fence[3]) / 2].map(Math.round);
    assert.deepEqual(five((r, side, at) => { r.right(at - 100); r.once([deep, SIDES[side]], at); }), ['hit', -2], 'out to a fence and back within one report');
    assert.deepEqual(five((r, side, at) => { r.right(at - 100); r.once([SIDES[side], SIDES[side]], at); }), ['on', 5], 'the same ends without it');
    if (turn) assert.deepEqual(five((r, side, at) => r.to(side, at)), ['hit', -2], 'the same end, straight through');
  }
});

/** The same places in a hold, told in reports of so many. Without sizes: each on its own. */
function told(way, sizes, { seed = ONE, turn = 0, side, kind = 'safe', from = [0, 0] } = {}) {
  const r = rig(seed, 10, turn), rest = [...way]; if (side) r.lane.side = side;
  r.send('down', 0, ...from); for (let i = 0; rest.length; i += 1) r.once(rest.splice(0, sizes?.[i % sizes.length] ?? 1), 400);
  const { from: start, at, slid, word } = r.lane.grip; r.send('up', middleOf(r.lane.deal, kind)); return { start, at, slid, word, units: r.lane.outcome.units };
}

test('how the places are put together in reports decides nothing: out and a little back is paid, and back to the start and half out again is not', () => {
  const { side, turn } = rig(2).lane; assert.deepEqual([side, turn], ['up', 0], 'the first hold of round 2 goes up');
  for (const sizes of [null, [2], [1, 2], [3]]) {
    assert.deepEqual([told([[0, -100], [0, -40]], sizes, { seed: 2 })].map((r) => [r.word, r.units]), [['on', 1]], `${sizes}`);
    assert.deepEqual([told([[0, -100], [0, 0], [0, -40]], sizes, { seed: 2 })].map((r) => [r.word, r.units]), [['off', -1]], `${sizes}`);
  }
  // any wandering: near the circles, over the fences, and in small steps where the limits are
  let n = 7; const roll = (most) => { n = (n * 48271) % 2147483647; return n % (most + 1); }, words = {};
  for (let i = 0; i < 1500; i += 1) {
    const way = [], side = Object.keys(SIDES)[roll(3)], turn = roll(2) - 1, from = [roll(40) - 20, roll(40) - 20]; let at = from;
    for (let k = 3 + roll(25); k > 0; k -= 1) { const to = roll(2) ? SIDES[side] : SIDES[Object.keys(SIDES)[roll(3)]], step = roll(40) / 100; at = at.map((v, j) => Math.round(v + (to[j] * 1.2 - v) * step) + roll(8) - 4); way.push(at); }
    const one = told(way, null, { side, turn, from }); words[one.word] = (words[one.word] ?? 0) + 1;
    for (const sizes of [[STEER.path + 1], [2], [1, 5, 3]]) assert.deepEqual(told(way, sizes, { side, turn, from }), one, JSON.stringify({ way, side, turn, from, sizes }));
  }
  assert.ok(['none', 'on', 'off', 'hit'].every((w) => words[w] > 20), JSON.stringify(words));
});

test('a report with many places is one change in the picture: from where the last one ended, at one time', () => {
  const r = rig(ONE), [x, y] = SIDES[r.lane.side]; r.send('down', 0); r.once([[x * 0.2, y * 0.2], [x, y], [x * 0.9, y * 0.9]], 300);
  const { was, at, t, word, since, prior } = r.lane.grip; assert.deepEqual([was.map(Math.abs), at, t, word, since, prior.word], [[0, 0], [x * 0.9, y * 0.9], 300, 'on', 300, 'none']);
  r.once([[0, 0], [x, y]], 400); assert.deepEqual([r.lane.grip.word, r.lane.grip.since], ['on', 300], 'away and back within one report changes nothing that is seen');
});

test('the edge of a fence is the fence: a thumb exactly on it has met it, and one unit further off has not', () => {
  for (const sizes of [null, [2]]) for (const [x, word] of [[28, 'hit'], [27, 'on']]) assert.equal(told([[x, -37], [0, -100]], sizes, { side: 'up' }).word, word, `${x}`);
  assert.equal(Math.hypot(28 - fencesOf(0)[0][0], -37 - fencesOf(0)[0][1]), fencesOf(0)[0][4]);
});

test('a slide that only just touches the end of a fence has met it, however it is reported', () => {
  for (const [way, units] of [[[[18, -4], [39, -76]], 0], [[[18, -4], [25, -28], [39, -76]], 0], [[[17, -4], [39, -76]], 3], [[[19, -4], [39, -76]], 0]]) for (const back of [false, true]) {
    let state = createRace(['p1', 'p2'], 2); const { deal, side, turn } = state.lanes.p1, [x, y] = way.at(-1); assert.deepEqual([side, turn], ['up', 0]);
    const put = (seq, type, at, more) => { const r = input(state, { type, player: 'p1', seq, at, ...more }); state = r.state; assert.equal(r.rejected, null); };
    put(0, 'down', 0); put(1, 'move', 250, { x, y, path: way.slice(0, -1).flat() });
    if (back) put(2, 'move', 300, { x: 18, y: -76 });      // what was met stays met
    put(3, 'up', middleOf(deal, 'sweet')); assert.deepEqual([state.lanes.p1.fuel, state.lanes.p1.outcome.grip.word], [units, units ? 'on' : 'hit'], JSON.stringify(way));
  }
  // and the same a quarter further on, for every fence, both ways along the line
  const quarter = ([x, y], n) => (n ? quarter([0 - y, x], n - 1) : [x, y]), sides = ['up', 'right', 'down', 'left'];
  for (let n = 0; n < 4; n += 1) for (const [x, word] of [[17, 'on'], [18, 'hit'], [19, 'hit']]) {
    const way = [[x, -4], [39, -76]].map((spot) => quarter(spot, n));
    assert.equal(told(way, [2], { side: sides[n] }).word, word, `${n} ${x}`); assert.equal(told([...way].reverse(), [2], { side: sides[n], from: way[1] }).word === 'hit', word === 'hit', `${n} ${x} back`);
  }
});

test('a straight way through several fences names the one it came to first', () => {
  const first = (way, turn = 0) => { const r = rig(ONE, 0, turn); r.send('down', 0, ...way[0]); r.once(way.slice(1), 200); return r.lane.grip.fence; };
  for (const [way, fence] of [[[[0, -80], [90, 10], [0, 90]], 0], [[[-90, -60], [90, -60]], 3], [[[90, -60], [-90, -60]], 0], [[[0, 90], [0, 0]], -1]]) assert.equal(first(way), fence, JSON.stringify(way));
  const r = rig(); r.send('down', 0); r.once([[60, -60], [0, 0], [60, 60]], 200); assert.equal(r.lane.grip.fence, 0, 'and it stays that one');
});

test('bent fences stop a straight slide from the centre to anywhere on a circle, but one from a little beside it that touches nothing is paid', () => {
  for (const turn of [1, -1]) for (const side of Object.keys(SIDES)) {
    let n = 0; const [cx, cy] = SIDES[side];
    for (let x = -100; x <= 100; x += 1) for (let y = -100; y <= 100; y += 1) if (Math.hypot(x - cx, y - cy) <= STEER.enter && Math.hypot(x, y) <= 100) { const r = rig(ONE, 0, turn); r.lane.side = side; r.send('down', 0); r.send('move', 300, x, y); n += 1; assert.equal(r.lane.grip.word, 'hit', `${side} ${turn} ${x},${y}`); }
    assert.ok(n > 2000);
  }
  for (const turn of [1, -1]) { const near = [-10 * turn, 5], out = [-45 * turn, -76]; assert.deepEqual([told([out], null, { side: 'up', turn, from: near }), told([near, out], [2], { side: 'up', turn })].map((r) => [r.word, r.units]), [['on', 1], ['on', 1]]); }
});

test('a finger that waited has met nothing before its hold begins, and a way that is no way is refused whole', () => {
  const r = rig(); r.hold(middleOf(r.lane.deal, 'safe'), [[300, r.lane.side]], 0); const go = r.lane.restUntil;
  r.send('down', go - 200); assert.equal(r.once(dangerRoute(r.lane.side), go - 100), 'resting'); r.send('move', go + 20, 0, 0); assert.equal(r.lane.grip.word, 'none');
  r.right(go + 400); r.send('up', go + middleOf(r.lane.deal, 'safe')); assert.equal(r.lane.fuel, 2);
  const q = rig(ONE, 0, 1); q.send('down', 0); let seq = 100;
  for (const bad of [[1], [0, 0.5], [0, '1'], [0, 201], [null, 0], 'ab', {}, null, Array(2 * STEER.path + 2).fill(0), [[0, 0]]]) assert.equal(q.send('move', 300, ...SIDES[q.lane.side], 'a', seq += 1, bad), 'invalid');
  assert.deepEqual([q.lane.grip.word, q.lane.grip.at], ['none', [0, 0]]);
});
