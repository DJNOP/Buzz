import test from 'node:test';
import assert from 'node:assert/strict';
import { DIAL, FIELD, ROUND_OF, RULES, burstAt, createRace, dealFor, input, middleOf, needleAt, redAt, tick, untouched, zoneAt } from '../race.mjs';

const SEED = 4;                  // the first lane gets a 7 in its first hold and none in its second
const FIRST = dealFor(SEED, 0, 0), E = FIRST.edges, RED = redAt(FIRST), GAP = Math.round((E[1] + E[2]) / 2);
const PAYS = ['safe', 'sweet', 'top', 'seven'];

// Drives one or more lanes with an automatic input sequence per player.
function rig(...players) {
  let state = createRace(players, SEED);
  const seq = {};
  return {
    get state() { return state; },
    lane: (p = players[0]) => state.lanes[p],
    send(type, at, player = players[0], n = (seq[player] = (seq[player] ?? -1) + 1)) {
      const result = input(state, { type, player, seq: n, at });
      state = result.state;
      return result.rejected;
    },
    tick(at) { state = tick(state, at); },
    hold(at, ms, player = players[0]) {
      assert.equal(this.send('down', at, player), null);
      this.send('up', at + ms, player);
      return state.lanes[player].outcome;
    },
  };
}

/** A lane that has made `attempt` attempts and has `fuel` in the tank, without playing its way there. */
function lane(attempt, fuel) {
  const r = rig('a', 'b');
  Object.assign(r.lane('a'), { attempt, fuel, deal: dealFor(SEED, 0, attempt) });
  return r;
}
/** Every deal of many rounds, for all four lanes. */
function* deals(rounds = 400, pulls = 16) { for (let seed = 0; seed < rounds; seed += 1) for (let slot = 0; slot < 4; slot += 1) for (let n = 0; n < pulls; n += 1) yield { ...dealFor(seed * 7919, slot, n), seed, slot, n }; }

test('every edge is exact to the ms, with and without a 7, from an empty tank to a nearly full one', () => {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const deal = dealFor(SEED, 0, attempt), kinds = [['tap', 0], ['safe', 1], ['gap', -1], ['sweet', 3], ['gap', -1], ['top', 5], ...(deal.seven ? [['gap', -1], ['seven', 7]] : []), ['red', -2]];
    assert.equal(deal.edges.length, deal.seven ? 8 : 6);
    deal.edges.forEach((edge, i) => { for (const [ms, [kind, worth]] of [[edge - 1, kinds[i]], [edge, kinds[i + 1]]]) {
      assert.equal(zoneAt(ms, deal), kind);
      for (const fuel of [0, 1, 2, 20, 33, 35, 39]) {
        const r = lane(attempt, fuel), o = r.hold(5000, ms), left = Math.max(0, Math.min(40, fuel + worth));
        assert.deepEqual([o.kind, o.units, r.lane().fuel, r.lane().fuelBefore], [kind, left - fuel, left, fuel], `attempt ${attempt}, ${ms} ms, ${fuel} in the tank`);
        assert.equal(r.lane().restUntil, 5000 + ms + (kind === 'red' ? 900 : 450));
        assert.equal(r.lane().attempt, attempt + (kind === 'tap' ? 0 : 1));
        assert.deepEqual(r.lane().deal, dealFor(SEED, 0, r.lane().attempt), 'the next deal is ready');
        assert.deepEqual(o.deal, deal, 'and the judged one is kept for the picture');
        assert.equal(r.state.winner, left === 40 ? 'a' : null);
        r.tick(60_000); assert.equal(r.send('up', 60_001), left === 40 ? 'finished' : 'not-holding');
        assert.equal(r.lane().fuel, left, 'one release counts once');
      }
    } });
  }
});

test('luck is even: in every four pulls each lane gets the same four cards, two of them with a 7, and no two lanes the same one at once', () => {
  const card = ({ seven, pace, turns, wave, marks }) => JSON.stringify([seven, pace, turns, wave, marks]);
  for (let seed = 0; seed < 300; seed += 1) for (let hand = 0; hand < 4; hand += 1) {
    const four = [0, 1, 2, 3].map((slot) => Array.from({ length: ROUND_OF }, (_, i) => dealFor(seed, slot, hand * ROUND_OF + i)));
    for (const mine of four) {
      assert.deepEqual(mine.map(card).sort(), four[0].map(card).sort(), `round ${seed}, hand ${hand}`);
      assert.equal(mine.filter((d) => d.seven).length, 2);
    }
    for (let i = 0; i < ROUND_OF; i += 1) assert.equal(new Set(four.map((mine) => card(mine[i]))).size, 4);
  }
  // and nobody is favoured by when the sevens come
  const first = [0, 0, 0, 0]; for (const d of deals(1500, 1)) if (d.seven) first[d.slot] += 1;
  for (const n of first) assert.ok(Math.abs(n / 1500 - 0.5) < 0.05, `${first}`);
});

test('a round can be played again to the ms, and the next round is another one', () => {
  assert.deepEqual(createRace(['a', 'b'], 77), createRace(['a', 'b'], 77));
  const seen = new Set(); for (let seed = 0; seed < 200; seed += 1) seen.add(JSON.stringify(createRace(['a'], seed).lanes.a.deal.edges));
  assert.equal(seen.size, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(FIRST)), FIRST, 'nothing is lost on the way to the TV');
});

test('no rhythm pays: a finger that always lifts after the same time never does well, not even on 1 in the first hold', () => {
  const all = [...deals()], rate = (list, ms, ok) => list.filter((d) => ok.includes(zoneAt(ms, d))).length / list.length;
  assert.equal(rate(all, 600, ['tap', ...PAYS]), 1); assert.equal(rate(all, 600, PAYS), 0, '600 ms used to be a sure 1');
  let most = 0; for (let ms = 400; ms < 4000; ms += 10) { most = Math.max(most, rate(all, ms, ['safe'])); assert.ok(rate(all, ms, PAYS) < 0.72, `${ms}`); }
  assert.ok(most < 0.62, `a blind 1: ${most}`);
  const start = all.filter((d) => d.n === 0).map((d) => d.edges[0]); assert.ok(Math.max(...start) - Math.min(...start) > 400, 'the first field of the first hold moves too');
  // a steady finger loses to one that looks, over a whole round
  const blind = (ms) => { let sum = 0; for (const d of all) sum += RULES.units[zoneAt(ms, d)]; return sum / all.length; }, looks = all.reduce((n, d) => n + RULES.units[zoneAt(middleOf(d, 'top'), d)], 0) / all.length;
  for (let ms = 500; ms < 4000; ms += 50) assert.ok(blind(ms) < 0.55 * looks, `${ms}: ${blind(ms)} against ${looks}`);
});

/** Every stretch of time that ends in a paying field on all of these deals, worked out from the edges alone. */
const common = (list) => list.reduce((open, { edges }) => open.flatMap(([a, b]) => edges.flatMap((from, i) => (i % 2 ? [] : [[Math.max(a, from), Math.min(b, edges[i + 1])]]))).filter(([a, b]) => a < b), [[0, Infinity]]);

test('no single time pays on all four cards of a hand, in any round, so a fixed hold never goes unbroken', () => {
  for (let seed = 0; seed < 2048; seed += 1) for (let hand = 0; hand < 4; hand += 1) assert.deepEqual(common([0, 1, 2, 3].map((i) => dealFor(seed, 0, hand * ROUND_OF + i))), [], `round ${seed}, hand ${hand}`);
  for (let i = 0; i < 300; i += 1) assert.deepEqual(common([4, 5, 6, 7].map((n) => dealFor(2 ** 31 - 1 - i * 6_700_417, i % 4, n))), [], 'and in the large numbers the server draws');
  assert.ok(common([0, 1].map((n) => dealFor(0, 0, n))).length > 0, 'control: two cards do have such times');
  // and played with real presses, for every such finger that could pay at all
  for (const seed of [137, 23]) for (let ms = 610; ms < 2700; ms += 23) {
    let state = createRace(['a', 'b'], seed), seq = 0, at = 0; const kinds = [];
    for (let n = 0; n < 12 && !state.winner; n += 1) {
      state = input(state, { type: 'down', player: 'a', seq: seq++, at }).state; state = input(state, { type: 'up', player: 'a', seq: seq++, at: at + ms }).state;
      kinds.push(state.lanes.a.outcome.kind); at = state.lanes.a.restUntil;
    }
    for (const from of [0, 4, 8]) assert.ok(kinds.slice(from, from + 4).some((k) => !PAYS.includes(k)), `round ${seed}, ${ms} ms: ${kinds}`);
    assert.equal(state.winner, null, `round ${seed}`);
  }
});

/** One lane of a real race for four, pressed again the moment each rest is over. aim(deal, nr): ms to hold. Returns every outcome, and when its tank was full. */
function play(seed, slot, holds, aim) {
  const players = ['a', 'b', 'c', 'd'], player = players[slot], outcomes = []; let state = createRace(players, seed), seq = 0, at = 0;
  while (outcomes.length < holds && !state.winner) {
    const ms = aim(state.lanes[player].deal, outcomes.length);
    state = input(state, { type: 'down', player, seq: seq++, at }).state; state = input(state, { type: 'up', player, seq: seq++, at: at + ms }).state;
    outcomes.push(state.lanes[player].outcome); at = state.lanes[player].restUntil;
  }
  return { outcomes, full: state.winner ? outcomes.at(-1).at : Infinity };
}

test('round 356601: where the small differences between four cards all add up, one time still does not pay on all of them', () => {
  for (let ms = 1700; ms <= 1760; ms += 1) {
    const kinds = play(356_601, 0, 12, (deal, n) => (n < 8 ? middleOf(deal, 'safe') : ms)).outcomes.map((o) => o.kind);
    assert.deepEqual(kinds.slice(0, 8), Array(8).fill('safe')); assert.equal(kinds.length, 12);
    assert.ok(kinds.slice(8).some((k) => !PAYS.includes(k)), `${ms} ms: ${kinds.slice(8)}`);
  }
  assert.deepEqual(common([8, 9, 10, 11].map((n) => dealFor(356_601, 0, n))), []);
  // every gap is longer than the way from one card to the next there, so the gaps reach into each other: with the sum of all small differences to spare
  for (const seed of [356_601, ...Array.from({ length: 1500 }, (_, i) => i * 7919)]) for (const hand of [0, 1, 2]) {
    const four = [0, 1, 2, 3].map((n) => dealFor(seed, 0, hand * ROUND_OF + n)).sort((a, b) => a.edges[0] - b.edges[0]);
    for (const end of [1, 3, 5]) four.slice(0, 3).forEach((d, i) => { if (d.edges.length > end + 1) assert.ok(four[i + 1].edges[end] < d.edges[end + 1], `round ${seed}, hand ${hand}, after field ${(end + 1) / 2}`); });
  }
});

test('looking pays better than any steady rhythm: the best fixed time of all, over whole rounds, is no quicker than careful ones and wins fewer of them', () => {
  const rounds = Array.from({ length: 256 }, (_, i) => Array.from({ length: 64 }, (_, n) => dealFor(i * 7919, i % 4, n)));
  /** ms to a full tank, lifting after aim(deal) every time. It always presses again the moment the rest is over. A tap keeps the card, so the same time is a tap for ever. */
  const fill = (deals, aim) => { let fuel = 0, ms = 0; for (const d of deals) { const held = Math.min(aim(d), redAt(d) + RULES.burstMs), kind = zoneAt(held, d); if (kind === 'tap') return Infinity; ms += held; fuel = Math.max(0, fuel + RULES.units[kind]); if (fuel >= RULES.tank) return ms; ms += RULES.restMs[kind]; } return Infinity; };
  // the sum above against real presses: the same time to the ms, also for a finger that gets stuck on a card
  assert.deepEqual(play(7919, 1, 2, () => 890).outcomes.map((o) => o.kind), ['tap', 'tap']);
  for (const [seed, slot, ms] of [[7919, 1, 890], [7919, 1, 1110], [0, 0, 1110], [15_838, 2, 1380], [23_757, 3, 1480], [31_676, 0, 1750]]) {
    assert.equal(fill(Array.from({ length: 128 }, (_, n) => dealFor(seed, slot, n)), () => ms), play(seed, slot, 128, () => ms).full, `round ${seed}, lane ${slot}, ${ms} ms`);
  }
  const mean = (list) => list.reduce((a, b) => a + b) / list.length, ones = rounds.map((r) => fill(r, (d) => middleOf(d, 'safe'))), eyes = rounds.map((r) => fill(r, (d) => middleOf(d, d.seven ? 'seven' : 'top')));
  let best = { ms: 0, mean: Infinity, wins: 0 }, most = 0;
  for (let ms = 610; ms < 2700; ms += 10) { const blind = rounds.map((r) => Math.min(150_000, fill(r, () => ms))), wins = blind.filter((t, i) => t < ones[i]).length / rounds.length; most = Math.max(most, wins); if (mean(blind) < best.mean) best = { ms, mean: mean(blind), wins }; }
  assert.ok(best.mean > mean(ones) && most < 0.5, `${JSON.stringify(best)}, at most ${most}, ones ${mean(ones)}`);
  assert.ok(mean(eyes) < 0.4 * best.mean, `${mean(eyes)}`);
  // Control: the same finger when every hand is the first hand over again. Then a rhythm that suits it pays all the way.
  const same = rounds.map((r) => r.map((_, n) => r[n % ROUND_OF])); let easy = 0;
  same.forEach((r, i) => { for (let ms = 850; ms < 2200; ms += 50) if (fill(r, () => ms) < ones[i]) { easy += 1; break; } });
  assert.ok(easy / rounds.length > 0.8, `${easy / rounds.length}`);
});

test('a hand is the same whoever asks first and however often', () => {
  const ask = (order) => Object.fromEntries(order.map((n) => [n, JSON.stringify(dealFor(41, 2, n))])), list = Array.from({ length: 24 }, (_, n) => n), first = ask(list);
  for (let seed = 1000; seed < 1200; seed += 1) dealFor(seed, 0, 0);
  assert.deepEqual(ask(list.toReversed()), first);
});

test('the countdown shows the very deals that will be played, and nobody at them, also with a finger already down', () => {
  for (const [seed, players] of [[63, ['p1', 'p2', 'p3', 'p4']], [5, ['p2', 'p4']]]) {
    const start = { ...createRace(players, seed), now: -3000 }, early = input(start, { type: 'down', player: 'p2', seq: 0, at: -900 }).state, go = tick(early, 0), shown = untouched(early);
    assert.equal(go.lanes.p2.pressedAt, 0);
    for (const id of players) { assert.deepEqual(shown.lanes[id].deal, go.lanes[id].deal); for (const race of [shown, untouched(go)]) assert.deepEqual([race.lanes[id].pressedAt, race.lanes[id].waiting, race.lanes[id].outcome, race.lanes[id].fuel], [null, false, null, 0]); }
    assert.deepEqual(Object.keys(shown.lanes), players);
  }
  assert.notDeepEqual(createRace(['p1'], 63).lanes.p1.deal.marks, createRace(['p1'], 0).lanes.p1.deal.marks, 'control: round 0 is another dial');
});

test('fields are narrower the more they pay, to the finger and to the eye, never shorter than FIELD says, and the speed changes from hold to hold, inside each, and up to the finish', () => {
  const seen = PAYS.map(() => []), pace = [[], [], []];
  for (const d of deals(120)) {
    for (const list of [d.marks, d.edges]) for (let i = 3; i < list.length; i += 2) assert.ok(list[i] - list[i - 1] < list[i - 2] - list[i - 3], `round ${d.seed}, pull ${d.n}: ${list}`);
    d.marks.forEach((m, i) => { if (i % 2) { const k = (i - 1) / 2, ms = d.edges[i] - d.edges[i - 1]; assert.ok(ms >= FIELD[PAYS[k]] - 1, `${k}: ${ms}`); seen[k].push(m - d.marks[i - 1]); } else if (i) assert.ok(m - d.marks[i - 1] > 0.044, 'a gap that can be seen'); });
    assert.ok(d.marks[0] >= 0.17 && d.marks.at(-1) < 0.945, `${d.marks}`);
    // speed in dial per second, five places in the part that is always there
    const at = [0.10, 0.25, 0.40, 0.55].map((v) => { let ms = 400; while (needleAt(ms, d) < v) ms += 2; return ms; }), speed = at.slice(1).map((ms, i) => 150 / (ms - at[i]));
    assert.ok(Math.max(...speed) / Math.min(...speed) > 1.12, `round ${d.seed}, pull ${d.n}: ${speed}`);
    pace[Math.min(2, Math.floor(d.n / 4))].push(d.pace);
  }
  seen.forEach((w, k) => assert.ok(Math.max(...w) - Math.min(...w) > 0.02, `${PAYS[k]} varies`));
  const mean = (l) => l.reduce((a, b) => a + b) / l.length; assert.ok(mean(pace[0]) > 1.12 * mean(pace[1]) && mean(pace[1]) > 1.05 * mean(pace[2]), `${pace.map(mean)}`);
  for (const l of pace) assert.ok(Math.max(...l) / Math.min(...l) > 1.2);
});

test('there is time: to aim at every field with a TV and a phone in between, and to choose after the hatch has answered', () => {
  // Everything is measured from the press as the server hears it, so only the picture's delay and the way of the release count.
  let hint = Infinity; const least = { safe: Infinity, sweet: Infinity, top: Infinity, seven: Infinity };
  for (const d of deals()) {
    PAYS.slice(0, d.seven ? 4 : 3).forEach((k, i) => { least[k] = Math.min(least[k], d.edges[i * 2 + 1] - d.edges[i * 2]); });
    hint = Math.min(hint, d.edges[4] - d.edges[1]);                                                  // from the hatch, as the needle leaves 1, to the first ms of 5
    const slack = d.edges[5] - 1 - middleOf(d, 'top');
    assert.ok(slack >= 74, `let go on the middle of 5: ${slack} ms`);
    for (const late of [0, 40, 60]) for (const k of d.seven ? PAYS : PAYS.slice(0, 3)) assert.equal(zoneAt(middleOf(d, k) + late, d), k, `${k}, ${late} ms late`);
  }
  assert.ok(least.safe >= 200 && least.sweet >= 180 && least.top >= 150 && least.seven >= 120, JSON.stringify(least));
  assert.ok(hint >= 450, `the answer comes ${hint} ms before 5 begins, when 1 can no longer be had`);
});

test('it is quick, and quicker towards the finish: the first field, a hold for 1 and the longest worthwhile hold with its rest', () => {
  const middle = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)], hand = (n) => [...deals(120)].filter((d) => Math.min(2, Math.floor(d.n / 4)) === n), best = (d) => middleOf(d, d.seven ? 'seven' : 'top') + RULES.restMs.top;
  const [first, second, last] = [0, 1, 2].map((n) => middle(hand(n).map(best)));
  assert.ok(first < 2500 && last < 2250 && last < 0.93 * first && second < first && last < second, `${first} ${second} ${last}`);
  for (const n of [0, 1, 2]) { const start = hand(n).map((d) => d.edges[0]); assert.ok(Math.min(...start) > 600 && middle(start) < 850, `${Math.min(...start)} ${middle(start)}`); }
  assert.ok(middle(hand(2).map((d) => middleOf(d, 'safe') + RULES.restMs.safe)) < 1350);
});

test('daring pays: two fives and two misses beat what the same time gives in ones', () => {
  const run = (seed, from, aims) => { let ms = 0, fuel = 0; aims.forEach((aim, i) => { const d = dealFor(seed, 1, from + i), held = aim === 'miss' ? d.edges[4] - 1 : middleOf(d, aim); ms += held + 450; fuel += RULES.units[zoneAt(held, d)]; }); return { ms, fuel }; };
  const margins = [];
  for (let seed = 0; seed < 2000; seed += 1) for (const from of [0, 4, 8]) {
    const bold = run(seed, from, ['top', 'miss', 'top', 'miss']); assert.equal(bold.fuel, 8);
    let ones = 0, ms = 0; for (let n = from; ; n += 1) { ms += middleOf(dealFor(seed, 1, n), 'safe') + 450; if (ms > bold.ms) break; ones += 1; }
    margins.push(8 - ones); if (seed < 200) assert.ok(ones >= 5, `${ones}`);
    const once = run(seed, from, ['top', 'miss', 'top']); let few = 0; ms = 0; for (let n = from; ; n += 1) { ms += middleOf(dealFor(seed, 1, n), 'safe') + 450; if (ms > once.ms) break; few += 1; } assert.ok(once.fuel >= few + 2, 'with one miss it is clear');
  }
  assert.ok(Math.min(...margins) >= 0 && margins.filter((m) => m >= 1).length / margins.length > 0.97, `${Math.min(...margins)}`);
  assert.ok(margins.reduce((a, b) => a + b) / margins.length > 1.3);
});

test('passing a field pays nothing: only where the finger is lifted counts', () => {
  const r = rig('a');
  r.send('down', 0);
  for (let t = 0; t < RED + 340; t += 7) { r.tick(t); assert.equal(r.lane().fuel, 0); }
});

test('a burst costs two units once, whoever wakes the clock and however often the finger is lifted afterwards', () => {
  const gone = RED + 350;
  for (const wakes of [[], [gone - 1, gone, gone + 1], [RED, gone + 94], [9000]]) {
    const r = lane(0, 4);
    r.send('down', 0);
    for (const t of wakes) r.tick(t);
    for (const t of [9000, 9001, 9002]) assert.equal(r.send('up', t), 'not-holding');
    const o = r.lane().outcome;
    assert.deepEqual([o.kind, o.at, o.units, r.lane().fuel, r.lane().restUntil], ['red', gone, -2, 2, gone + 900], `${wakes}`);
  }
  const red = lane(0, 4); red.hold(0, gone - 1);
  assert.deepEqual([red.lane().outcome.kind, red.lane().fuel], ['red', 2], 'let go one ms before it goes by itself');
  red.tick(gone); assert.equal(red.lane().fuel, 2);
});

test('two at once: each is judged alone, and at the same ms the first to arrive wins', () => {
  const deal = dealFor(SEED, 0, 2), five = middleOf(deal, 'top');
  for (const [first, second] of [['a', 'b'], ['b', 'a']]) {
    const r = rig('a', 'b');
    for (const id of ['a', 'b']) { Object.assign(r.lane(id), { attempt: 2, fuel: 35, deal }); r.send('down', 1000, id); }
    assert.equal(r.send('up', 1000 + five, first), null);
    assert.equal(r.send('up', 1000 + five, second), 'finished');
    assert.equal(r.state.winner, first);
    assert.deepEqual([r.lane(first).fuel, r.lane(second).fuel, r.lane(second).outcome.kind, r.lane(second).outcome.units], [40, 35, 'cancel', 0]);
  }
  // one takes five while the other misses, and while a third one's hose lets go at that very ms
  const r = rig('a', 'b', 'c'), end = redAt(deal) + 350, miss = Math.round((deal.edges[3] + deal.edges[4]) / 2);
  for (const id of ['a', 'b', 'c']) Object.assign(r.lane(id), { attempt: 2, fuel: 35, deal });
  r.send('down', 0, 'c'); r.send('down', end - five, 'a'); r.send('down', end - miss, 'b');
  assert.equal(r.send('up', end, 'b'), null);
  assert.equal(r.send('up', end, 'a'), null);
  assert.deepEqual(['a', 'b', 'c'].map((id) => [r.lane(id).outcome.kind, r.lane(id).fuel]), [['top', 40], ['gap', 34], ['red', 33]]);
});

test('idle time never adds fuel', () => {
  const r = rig('a', 'b');
  r.tick(3_600_000);
  assert.equal(r.lane('a').fuel, 0);
  assert.equal(r.state.winner, null);
});

test('holding too long bursts at the exact limit, however late the tick is', () => {
  const r = rig('a');
  r.send('down', 100);
  const limit = burstAt(r.lane());
  assert.equal(limit, 100 + RED + 350);
  r.tick(limit - 1);
  assert.equal(r.lane().outcome, null);
  r.tick(limit + 5000);
  assert.equal(r.lane().outcome.kind, 'red');
  assert.equal(r.lane().outcome.at, limit);
  assert.equal(r.lane().restUntil, limit + 900);
  assert.equal(r.send('up', limit + 5001), 'not-holding');
  assert.equal(r.lane().fuel, 0);
});

test('rest is 450 ms, and 900 ms after red; a press at the exact end counts', () => {
  for (const [ms, rest] of [[100, 450], ...PAYS.map((k) => [middleOf(FIRST, k), 450]), [GAP, 450], [RED + 10, 900]]) {
    const r = rig('a');
    r.hold(0, ms);
    assert.equal(r.send('down', ms + rest - 1), 'resting');
    assert.equal(r.send('up', ms + rest - 1), 'not-holding');
    assert.equal(r.send('down', ms + rest), null);
  }
});

test('a cancelled pointer neither pays nor costs, wherever the needle is', () => {
  for (const ms of [100, ...PAYS.map((k) => middleOf(FIRST, k)), GAP, RED + 10]) {
    const r = lane(0, 5);
    r.send('down', 0);
    r.send('cancel', ms);
    assert.deepEqual([r.lane().outcome.kind, r.lane().outcome.units, r.lane().fuel], ['cancel', 0, 5]);
  }
});

test('a tap, a cancel and a finger that lifts before 1 keep the deal; real attempts get a new one', () => {
  const r = rig('a');
  assert.deepEqual([r.hold(0, 100).kind, r.hold(1000, E[0] - 1).kind], ['tap', 'tap']);
  r.send('down', 4000); r.send('cancel', 4000 + E[1]);
  assert.deepEqual([r.lane().attempt, r.lane().deal], [0, FIRST]);
  r.hold(8000, middleOf(FIRST, 'safe'));
  r.hold(11_000, dealFor(SEED, 0, 1).edges[1] + 5);
  r.hold(15_000, 9000);
  assert.equal(r.lane().attempt, 3, 'a one, a miss and a burst');
  assert.deepEqual(r.lane().deal, dealFor(SEED, 0, 3));
});

test('repeated, stale and malformed input changes nothing', () => {
  const r = rig('a');
  assert.equal(r.send('down', 0, 'a', 5), null);
  assert.equal(r.send('down', 10, 'a', 5), 'stale');
  const three = middleOf(FIRST, 'sweet');
  assert.equal(r.send('up', three - 50, 'a', 4), 'stale');
  assert.equal(r.lane().pressedAt, 0);
  assert.equal(r.send('down', three - 30, 'a', 6), 'already-holding');
  assert.equal(r.send('jump', three - 20, 'a', 7), 'invalid');
  assert.equal(r.send('up', three - 20, 'a', 1.5), 'invalid');
  assert.equal(r.send('up', three - 20, 'toString', 8), 'unknown-player');
  assert.equal(r.lane().pressedAt, 0);
  assert.equal(r.send('up', three, 'a', 7), null);
  assert.equal(r.send('up', three + 10, 'a', 7), 'stale');
  assert.equal(r.lane().fuel, 3);
});

test('the tank keeps the rest after a mistake, never overfills and never goes below empty', () => {
  const r = rig('a'); let at = 0;
  const next = (aim) => { const d = r.lane().deal, ms = aim === 'gap' ? d.edges[1] + 5 : aim === 'red' ? redAt(d) + 5 : middleOf(d, aim); const o = r.hold(at, ms); at += ms + 1000; return o.units; };
  assert.deepEqual([next('gap'), next('red')], [0, 0], 'nothing to lose');
  r.lane().fuel = 1; assert.equal(next('red'), -1, 'only what is there');
  assert.deepEqual([next('top'), next('gap'), next('red')], [5, -1, -2]);
  assert.equal(r.lane().fuel, 2);
  r.lane().fuel = 38;
  assert.equal(next('sweet'), 2, 'only what fits');
  assert.deepEqual([r.lane().fuel, r.state.winner], [RULES.tank, 'a']);
});

test('a lost unit is never a win, and a full tank ends everything once', () => {
  const r = rig('a', 'b');
  Object.assign(r.lane('a'), { fuel: 39 }); Object.assign(r.lane('b'), { fuel: 39 });
  r.hold(0, GAP, 'a'); r.send('down', 3000, 'b'); r.tick(9000);
  assert.deepEqual([r.lane('a').fuel, r.lane('b').fuel, r.state.winner], [38, 37, null]);
  r.hold(10_000, middleOf(r.lane('a').deal, 'sweet'), 'a');
  assert.deepEqual([r.lane('a').fuel, r.state.winner], [40, 'a']);
  assert.equal(r.send('down', 20_000, 'b'), 'finished');
});

test('the clock never runs backwards and inputs leave the old state untouched', () => {
  const before = createRace(['a']);
  const { state } = input(before, { type: 'down', player: 'a', seq: 0, at: 500 });
  assert.equal(before.lanes.a.pressedAt, null);
  assert.equal(input(state, { type: 'up', player: 'a', seq: 1, at: 100 }).state.lanes.a.outcome.heldMs, 0);
});

test('the needle stands on every painted edge at the ms the rules change, never stops and never jumps', () => {
  for (const deal of deals(25, 8)) {
    const { edges, marks } = deal, red = redAt(deal);
    assert.equal(needleAt(0, deal), 0); assert.ok(Math.abs(needleAt(RULES.seatMs, deal) - DIAL.seat) < 1e-9);
    edges.forEach((ms, i) => assert.ok(Math.abs(needleAt(ms, deal) - marks[i]) < 0.0004, `${needleAt(ms, deal)} ${marks[i]}`));      // less than one ms of its way: a tenth of a degree
    assert.deepEqual([needleAt(red + 350, deal), needleAt(99_999, deal)], [1, 1]);
    for (let t = 1; t < red + 400; t += 1) {
      const d = needleAt(t, deal) - needleAt(t - 1, deal);
      assert.ok(d >= -1e-6 && d < 0.002, `${t}: ${d}`);
      if (t > RULES.seatMs + 1 && t < red) assert.ok(d > 0.00018, `it stands still at ${t}: ${d}`);
    }
  }
});
