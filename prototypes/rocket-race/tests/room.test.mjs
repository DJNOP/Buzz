// The room in made-up time: seats, rounds and fingers. No sockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AWAY_MS, COUNTDOWN_MS, PADS, REMATCH_MS, cleanName, createRoom } from '../room.mjs';
import { RULES, dealFor, middleOf, redAt } from '../race.mjs';
import { safeRoute } from '../styring.mjs';

/** What a phone says in one report when the thumb has gone round the fences to this lane's circle. */
const around = ({ side, turn }) => { const way = safeRoute(side, turn), [x, y] = way.pop(); return { x, y, path: way.flat() }; };

function table(...names) {
  const room = createRoom({ seedOf: () => 0 });
  let now = 1000;
  const seqs = [0, 0, 0, 0];
  const seats = names.map((n) => room.join(n, now));
  const api = {
    room, seats,
    get now() { return now; },
    wait: (ms) => { now += ms; room.advance(now); },
    start() { assert.equal(room.host('start', now), null); api.wait(COUNTDOWN_MS); },
    touch: (seat, type, extra = {}) => room.press(seat, { type, seq: seqs[seat]++, round: room.show(now).round, ...extra }, now),
    lane: (seat) => room.show(now).race.lanes[PADS[seat]],
    /** A finger goes down and slides to this hold's circle. */
    hold(seat) { const r = api.touch(seat, 'down'); api.slide(seat); return r; },
    slide: (seat) => api.touch(seat, 'move', around(api.lane(seat))),
    /** ms into this seat's next hold: the middle of field 3. */
    three: (seat) => middleOf(api.lane(seat).deal, 'sweet'),
    /** One hold that takes three, from rest to rest. */
    take(seat) { const a = api.three(seat); api.hold(seat); api.wait(a); api.touch(seat, 'up'); api.wait(500); },
    win(seat) { while (!room.show(now).race.winner) api.take(seat); },
  };
  return api;
}

test('four seats, a clean name, and nobody is pushed out', () => {
  const t = table('Nora', 'Villads', 'Åse', 'Magnus');
  assert.deepEqual(t.seats.map((s) => s.seat), [0, 1, 2, 3]);
  assert.equal(new Set(t.seats.map((s) => s.token)).size, 4);
  assert.equal(t.room.join('Fem', t.now).error, 'fuldt');
  assert.equal(cleanName('  A\u202e\u0000b\n  c '), 'Ab c');
  assert.equal(cleanName('👩‍🚀'.repeat(20)).length <= 24, true);
  for (const bad of ['', '   ', '\u200b', null, 7, {}, undefined]) assert.equal(createRoom().join(bad, 0).error, 'navn');
  assert.ok(!JSON.stringify(t.room.show(t.now)).includes(t.seats[0].token), 'the TV never sees a token');
  for (let i = 0; i < 4; i += 1) for (const s of t.seats) assert.ok(!JSON.stringify(t.room.showSeat(i, t.now)).includes(s.token));
});

test('a round needs two, counts down, and only takes fingers once it runs', () => {
  const alone = table('Nora');
  assert.equal(alone.room.host('start', alone.now), 'players');
  const t = table('Nora', 'Villads');
  assert.equal(t.room.host('start', t.now), null);
  assert.equal(t.touch(0, 'down'), 'resting', 'a finger during the countdown is not a hold');
  t.wait(100); t.touch(0, 'up');
  t.wait(COUNTDOWN_MS - 100);
  assert.deepEqual([t.lane(0).pressedAt, t.lane(0).outcome], [null, null], 'and a lifted one does not become one at the start');
  assert.equal(t.room.host('start', t.now), 'busy');
  assert.equal(t.room.host('sejr', t.now), 'invalid');
  assert.equal(t.touch(0, 'down'), null);
});

test('stale rounds, replays, junk and a rival\'s lane change nothing', () => {
  const t = table('Nora', 'Villads');
  t.start();
  const round = t.room.show(t.now).round;
  const wide = { type: 'move', seq: 1, round, ...around(t.lane(0)) };
  t.room.press(0, { type: 'down', seq: 0, round }, t.now); t.room.press(0, wide, t.now);
  t.wait(t.three(0));
  assert.equal(t.room.press(0, { type: 'up', seq: 2, round: round - 1 }, t.now), 'round');
  assert.equal(t.room.press(0, { type: 'up', seq: 0, round }, t.now), 'stale');
  for (const seq of [-1, 1.5, '1', null, NaN, 2 ** 60, undefined]) assert.equal(t.room.press(0, { type: 'up', seq, round }, t.now), 'invalid');
  assert.equal(t.room.press(0, undefined, t.now), 'round');
  assert.equal(t.room.press(0, { type: 'win', seq: 2, round }, t.now), 'invalid');
  assert.equal(t.room.press(1, { type: 'up', seq: 0, round, player: 'p1', seat: 0 }, t.now), 'not-holding', 'the seat comes from the connection');
  assert.equal(t.lane(0).fuel, 0);
  assert.equal(t.room.press(0, { type: 'up', seq: 2, round }, t.now), null);
  assert.equal(t.lane(0).fuel, 3);
  assert.equal(t.room.press(0, { type: 'up', seq: 2, round }, t.now), 'stale');
  assert.equal(t.lane(0).fuel, 3, 'one release pays once');
});

test('cancel and a lost phone neither pay nor cost; the seat and its fuel wait', () => {
  const t = table('Nora', 'Villads');
  t.start(); t.take(0);
  t.hold(0); t.wait(t.three(0)); t.touch(0, 'cancel');
  assert.deepEqual([t.lane(0).fuel, t.lane(0).outcome.kind], [3, 'cancel']);
  t.wait(500); t.touch(0, 'down'); t.wait(t.lane(0).deal.edges[1] + 5);        // in a gap: a lift would have cost one
  t.room.away(0, t.now);
  assert.deepEqual([t.lane(0).fuel, t.lane(0).outcome.kind], [3, 'cancel']);
  assert.equal(t.room.resume('x'.repeat(24), t.now), -1);
  assert.equal(t.room.resume(null, t.now), -1);
  t.wait(AWAY_MS * 2);
  assert.equal(t.room.join('Tyv', t.now).seat, 2, 'the empty seat in a race is not given away');
  assert.equal(t.room.resume(t.seats[0].token, t.now), 0);
  const me = t.room.showSeat(0, t.now);
  assert.equal(me.lane.fuel, 3);
  assert.equal(t.room.press(0, { type: 'down', seq: me.nextSeq, round: me.round }, t.now), null, 'the page restarts from the number it is told');
});

test('a press a little early starts when the rest ends, unless the finger has gone', () => {
  const t = table('Nora', 'Villads');
  t.start();
  t.hold(0); t.wait(t.three(0)); t.touch(0, 'up');
  t.wait(200); assert.equal(t.touch(0, 'down'), 'resting');
  t.wait(249); assert.equal(t.lane(0).pressedAt, null);
  t.wait(1); const began = t.lane(0).pressedAt;
  assert.ok(began !== null && began === t.lane(0).restUntil);
  t.touch(0, 'move', { x: 0, y: 0 }); t.slide(0);                 // where it is when its hold begins, and then the slide
  t.wait(t.lane(0).deal.edges[2]); assert.equal(t.touch(0, 'up'), null);
  assert.equal(t.lane(0).outcome.kind, 'sweet');
  for (const gone of ['up', 'cancel']) {
    t.wait(100); t.touch(0, 'down'); t.wait(50); t.touch(0, gone); t.wait(1000);
    assert.equal(t.lane(0).pressedAt, null, gone);
  }
});

test('the first full tank wins once; other holds are put down and nothing leaks into the next round', () => {
  const t = table('Nora', 'Villads', 'Åse');
  t.start();
  while (t.lane(1).fuel < RULES.tank - 1) t.take(1);
  while (t.lane(0).fuel < RULES.tank - 1) t.take(0);
  const [mine, theirs] = [t.three(0), t.three(1)], first = mine > theirs ? 0 : 1;                       // two different deals, let go at the same instant
  t.hold(first); t.wait(Math.abs(mine - theirs)); t.hold(1 - first); t.wait(Math.min(mine, theirs));
  assert.equal(t.touch(1, 'up'), null);
  assert.equal(t.touch(0, 'up'), 'finished', 'same instant, second to arrive');
  const { race, round } = t.room.show(t.now);
  assert.equal(race.winner, 'p2');
  assert.deepEqual([race.lanes.p1.fuel, race.lanes.p1.pressedAt, race.lanes.p1.outcome.kind], [RULES.tank - 1, null, 'cancel']);
  assert.equal(t.room.host('start', t.now), 'busy', 'the rocket gets to leave');
  t.touch(2, 'down');
  t.wait(REMATCH_MS); t.start();
  const next = t.room.show(t.now);
  assert.equal(next.round, round + 1);
  assert.equal(next.race.winner, null);
  for (const lane of Object.values(next.race.lanes)) assert.deepEqual([lane.fuel, lane.pressedAt, lane.outcome], [0, null, null]);
  assert.equal(t.room.press(2, { type: 'up', seq: 50, round }, t.now), 'round');
  assert.deepEqual(next.seats.slice(0, 3).map((s) => s.name), ['Nora', 'Villads', 'Åse'], 'same room, same seats');
});

test('back to the lobby at any time, late joiners wait, and only an idle room lets go of empty seats', () => {
  const t = table('Nora', 'Villads');
  t.start();
  assert.equal(t.room.join('Åse', t.now).seat, 2);
  assert.equal(t.room.showSeat(2, t.now).playing, false);
  assert.equal(t.touch(2, 'down'), 'unknown-player');
  assert.equal(t.room.host('lobby', t.now), null);
  assert.deepEqual([t.room.show(t.now).phase, t.room.show(t.now).race], ['lobby', null]);
  t.room.away(1, t.now);
  assert.equal(t.room.next(t.now), t.now + AWAY_MS);
  t.wait(AWAY_MS - 1); assert.ok(t.room.show(t.now).seats[1]);
  t.wait(1); assert.equal(t.room.show(t.now).seats[1], null);
  assert.equal(t.room.resume(t.seats[1].token, t.now), -1);
});

test('no input, no fuel: a room left alone never finishes', () => {
  const t = table('Nora', 'Villads', 'Åse', 'Magnus');
  t.start(); t.wait(3_600_000);
  assert.equal(t.room.show(t.now).race.winner, null);
  assert.equal(t.room.next(t.now), null, 'nothing is even scheduled');
});

test('a finger still down when the countdown ends begins there: no earlier, no free fuel, and only this round\'s', () => {
  const t = table('Nora', 'Villads', 'Åse', 'Magnus');
  t.touch(3, 'down');                                             // in the lobby: belongs to no round
  const before = t.room.show(t.now).round;
  assert.equal(t.room.host('start', t.now), null);
  t.wait(COUNTDOWN_MS - 860);
  for (const seat of [0, 1, 2]) assert.equal(t.touch(seat, 'down'), 'resting');
  assert.equal(t.room.press(3, { type: 'down', seq: 0, round: before }, t.now), 'round');
  assert.equal(t.room.showSeat(0, t.now).lane.waiting, true);
  t.wait(400); t.touch(1, 'cancel'); t.room.away(2, t.now);       // lost capture, lost phone
  t.wait(459); assert.equal(t.lane(0).pressedAt, null);
  t.wait(1);
  assert.deepEqual(PADS.map((_, i) => t.lane(i).pressedAt), [0, null, null, null]);
  const last = t.lane(0).deal.edges[1] - 1; t.touch(0, 'move', { x: 0, y: 0 }); t.slide(0); t.wait(last); t.touch(0, 'up');
  assert.deepEqual([t.lane(0).outcome.kind, t.lane(0).outcome.heldMs], ['safe', last], 'the countdown added nothing');
});

test('an old release that arrives twice does not lift a finger that waits', () => {
  const t = table('Nora', 'Villads');
  t.start(); const { round } = t.room.show(t.now), press = (type, seq, at = {}) => t.room.press(0, { type, seq, round, ...at }, t.now), circle = () => around(t.lane(0));
  press('down', 0); press('move', 1, circle()); t.wait(t.three(0)); press('up', 2); const ends = t.lane(0).restUntil;
  t.wait(100); assert.equal(press('down', 3), 'resting');
  t.wait(30); assert.equal(press('up', 2), 'stale');
  t.wait(320); assert.equal(t.lane(0).pressedAt, ends, 'begins when the rest ends');
  press('move', 4, { x: 0, y: 0 }); press('move', 5, circle()); t.wait(middleOf(t.lane(0).deal, 'safe')); press('up', 6); t.wait(50); press('down', 7); t.wait(20); press('up', 8); t.wait(1000);
  assert.deepEqual([t.lane(0).pressedAt, t.lane(0).fuel], [null, 4], 'a real release in the rest still cancels, unpaid');
});

test('the phone is told what really moved: a miss, a miss on an empty tank, and a five that only partly fits', () => {
  const t = table('Nora', 'Villads');
  t.start();
  const hold = (aim) => { const { deal } = t.lane(0), ms = aim === 'gap' ? deal.edges[3] + 5 : aim === 'red' ? redAt(deal) + 5 : middleOf(deal, aim); t.hold(0); t.wait(ms); t.touch(0, 'up'); t.wait(950); const l = t.room.showSeat(0, t.now).lane; return [l.outcome.kind, l.outcome.units, l.fuel]; };
  assert.equal(t.room.showSeat(0, t.now).tank, RULES.tank);
  assert.deepEqual(['gap', 'top', 'gap', 'top', 'red'].map(hold), [['gap', 0, 0], ['top', 5, 5], ['gap', -1, 4], ['top', 5, 9], ['red', -2, 7]]);
  while (t.lane(0).fuel < RULES.tank - 4) t.take(0);
  assert.deepEqual([t.lane(0).fuel, hold('top')], [RULES.tank - 3, ['top', 3, RULES.tank]]);
  assert.deepEqual(t.room.showSeat(1, t.now).winner, { seat: 0, name: 'Nora' });
});

test('nobody inherits a lane: a pad that was left waits for the next round', () => {
  const t = table('Ada', 'Bo');
  t.start(); t.take(0);
  assert.equal(t.lane(0).fuel, 3);
  t.room.leave(0, t.now);
  const cleo = t.room.join('Cleo', t.now);
  assert.equal(cleo.seat, 2);
  assert.deepEqual([t.room.showSeat(2, t.now).playing, t.room.showSeat(2, t.now).lane], [false, null]);
  assert.deepEqual(t.room.show(t.now).seats.slice(0, 3), [{ name: 'Ada', here: false }, { name: 'Bo', here: true }, { name: 'Cleo', here: true }]);
  assert.equal(t.room.join('Dan', t.now).seat, 3);
  assert.equal(t.room.join('Eva', t.now).error, 'igang', 'told to wait, not put in a dead lane');
  assert.equal(t.room.host('lobby', t.now), null);
  assert.deepEqual([t.room.join('Eva', t.now).seat, t.room.show(t.now).seats[0].name], [0, 'Eva']);
});

test('the winner keeps the name until the next round, whoever leaves or arrives', () => {
  for (const go of [(t) => t.room.leave(0, t.now), (t) => { t.room.away(0, t.now); t.wait(AWAY_MS); }]) {
    const t = table('Ada', 'Bo', 'Åse');
    t.start(); t.win(0); t.wait(REMATCH_MS);
    go(t);
    assert.equal(t.room.join('Cleo', t.now).seat, 3);
    for (const seen of [t.room.show(t.now), t.room.showSeat(1, t.now), t.room.showSeat(3, t.now)]) assert.deepEqual(seen.winner, { seat: 0, name: 'Ada' });
    t.start();
    assert.equal(t.room.show(t.now).winner, null);
    assert.equal(t.room.join('Dina', t.now).seat, 0, 'free again in a round it has no part in');
  }
});

test('a late click from the host changes nothing', () => {
  const t = table('Nora', 'Villads');
  const lobby = t.room.show(t.now).round;
  assert.equal(t.room.host('start', t.now, lobby), null);
  for (const late of ['lobby', 'start']) assert.equal(t.room.host(late, t.now, lobby), 'round');
  t.wait(COUNTDOWN_MS); const race = t.room.show(t.now).round;
  t.win(1); t.wait(REMATCH_MS);
  assert.equal(t.room.host('start', t.now, race), null);
  assert.equal(t.room.host('start', t.now, race), 'round', 'a double click starts one round');
  assert.equal(t.room.host('lobby', t.now, race), 'round', 'and a lobby click for the old result does not end the new one');
  assert.equal(t.room.show(t.now).phase, 'countdown');
});

test('every round deals new cards, the TV gets them with the race, and a phone never does', () => {
  const room = createRoom(), seen = new Set(); let now = 0;
  room.join('Nora', 0); room.join('Bo', 0);
  for (let i = 0; i < 6; i += 1) {
    assert.equal(room.host('start', now), null); now += COUNTDOWN_MS; room.advance(now);
    const { lanes } = room.show(now).race; seen.add(JSON.stringify([lanes.p1.deal, lanes.p2.deal]));
    assert.notDeepEqual(lanes.p1.deal, lanes.p2.deal);
    room.host('lobby', now);
  }
  assert.equal(seen.size, 6);
  const t = table('Nora', 'Villads'); t.start();
  assert.deepEqual(t.lane(1).deal, dealFor(0, 1, 0), 'the seed is the only chance in it');
  assert.ok(!JSON.stringify(t.room.showSeat(1, t.now)).includes('edges'), 'a phone could otherwise lift by itself');
});
