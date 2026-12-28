// Regler, årsagsrækkefølge, silhuetter og geometri for begge baner, uden browser.
//   node --import tsx prototypes/signal-sprint-arenas/tests/arena.ts [--hz=60] [--alt] [--kontrol]   (--alt viser alle fund, --kontrol springer den langsomme gennemgang over)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { referenceTimeline, runTimeline, type TraceEntry } from "../../../apps/server/tests/signal-sprint-reference.js";
import { earlyWinBeats, play, recordingBeats } from "../timeline.js";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const { load, parts, hit, signed, sink, armLimit, LIMIT } = createRequire(import.meta.url)("../../robot-motion/tests/geometry.cjs");
load(here("../../robot-motion"));
for (const name of ["tape.js", "arena.js", "scene.js"]) vm.runInThisContext(readFileSync(here(`../${name}`), "utf8").replaceAll("R.mesh(m))", "R.mesh(m, n))"), { filename: name });
const { BA, BAS, BM, ARENA_TAPE } = globalThis as any, scene = BAS.build({ mesh: (m: any, name?: string) => ({ ...m, name }) });
const ok = (name: string) => console.log("ok  ", name), ARENAS = ["A", "B"] as const, hz = Number(process.argv.find((a) => a.startsWith("--hz="))?.slice(5)) || 60;
const feedOf = (trace: unknown[], repeat = 1) => { const feed = BA.reader(); for (const entry of trace) for (let k = 0; k < repeat; k += 1) feed.push(entry); return feed; };
const act = (arena: string, trace: unknown[], repeat = 1) => { const show = BA.performance(arena, feedOf(trace, repeat)); show.sync(); return show; };
const shown = (arena: string, trace: unknown[], repeat = 1) => act(arena, trace, repeat).shown.map(({ at, kind, button, player, sequence, score }: any) => ({ at, kind, button, player, sequence, score }));
/** Facit læst direkte i serverens spor, uafhængigt af arena.js. */
const truth = (trace: TraceEntry[]) => { const all = new Map<number, object>(); for (const e of trace) if (e.type === "game-state") for (const p of e.state.players) if (p.lastOutcome && !all.has(p.lastOutcome.sequence)) all.set(p.lastOutcome.sequence, { at: p.lastOutcome.occurredAt, kind: p.lastOutcome.kind, button: p.lastOutcome.button, player: p.playerNumber, sequence: p.lastOutcome.sequence, score: p.score }); return [...all.values()]; };
const last = (trace: TraceEntry[]) => { const e = trace.findLast((x) => x.type === "game-state")!; assert.ok("state" in e); return e; };

// ---------- regler og spor ----------
const recording = play("fire-robotter", recordingBeats), early = play("hurtig", earlyWinBeats), two = play("to", recordingBeats.filter((b) => b[1] < 3), ["Orange", "Blå"]), reference = runTimeline(referenceTimeline);
assert.deepEqual(ARENA_TAPE, JSON.parse(JSON.stringify(recording.filter((e) => e.type !== "timeline-event")))); assert.deepEqual(play("fire-robotter", recordingBeats), recording); ok("tape.js er serverens eget spor med fire spillere, og to kørsler er ens");
for (const [name, trace] of [["fast runde", recording], ["hurtig sejr", early], ["to spillere", two], ["reference", reference]] as const) {
  const expected = truth(trace); assert.ok(expected.length); for (const arena of ARENAS) { assert.deepEqual(shown(arena, trace), expected); assert.deepEqual(shown(arena, trace, 3), expected); }
  ok(`${name}: ${expected.length} udfald, ens i A og B, vist én gang også ved gensendte beskeder; slut ${last(trace).state.players.map((p) => p.score).join("–")} ved ${last(trace).at} ms`);
}
const oldTape = vm.runInNewContext(readFileSync(here("../../signal-sprint-robots/tape.js"), "utf8") + ";window.SIGNAL_TAPE", { window: {} });
for (const arena of ARENAS) assert.equal(shown(arena, oldTape).length, 29); assert.deepEqual([...last(oldTape).state.players].map((p: any) => p.score), [13, 12]); ok("tidligere 2-spillerrunde: 29 udfald og 13–12 i begge baner");
assert.deepEqual(last(recording).state.players.map((p) => p.score), [14, 14, 11, 12]); assert.equal(last(recording).at, 33000);
const at = (ms: number, player: number) => BA.stateAt(feedOf(recording), ms).players[player - 1];
assert.equal(at(6850, 1).stunnedUntil, 7450); assert.equal(at(7449, 1).score, at(6850, 1).score); assert.equal(at(7450, 1).score, at(6850, 1).score + 1); assert.equal(at(12100, 2).score, at(11800, 2).score);
assert.equal(at(20000, 3).connectionState, "disconnected"); assert.equal(at(23800, 3).connectionState, "connected"); assert.equal(at(23800, 3).score, at(19999, 3).score); ok("600 ms pause, genlevering uden point, genforbindelse med bevaret stilling, 3 s + 30 s");

// blokeret, for tidligt og for sent tryk: kun den neutrale kvittering
for (const arena of ARENAS) { const s = act(arena, recording); for (const [w, t] of [["orange", 7.1], ["fjeder", 33]] as const) { assert.ok(s.tap[w].includes(t)); assert.ok(!s.cue[w].some((c: any) => c.t === t && ["correct", "wrong"].includes(c.kind))); } }
// første besked efter genindlæsning afspiller ikke gamle udfald
{ const mid = recording.filter((e) => e.type === "game-state" && e.at > 15000); assert.equal(shown("A", mid)[0].at > 15000, true); assert.equal(shown("A", mid.slice(0, 1)).length, 0); ok("blokerede og sene tryk ligner hverken rigtigt eller forkert; første øjebliksbillede er tavst"); }

// ny runde i samme rum: mekanikken nulstilles, og gamle udfald tæller ikke med
{ const g = structuredClone(last(early).state) as any, second = [...early.filter((e) => e.type !== "timeline-event"), { type: "game-state", at: 12000, state: { ...g, phase: "countdown", roundId: 2, countdownEndsAt: 15000, winnerPlayerIds: [], players: g.players.map((p: any) => ({ ...p, score: 0, lastOutcome: null })) } }];
  for (const arena of ARENAS) { const s = act(arena, second); assert.ok(s.state(11.9).list[3].value === 15); assert.ok(s.state(13.5).list.every((r: any) => r.value === 0 && r.score === 0)); } ok("Spil igen: slusen åbner, og modtageren slukkes, før runde to går i gang"); }

const view = (s: any) => JSON.stringify(s.list.map((r: any) => [r.value, r.stroke, r.b?.chest, r.b?.head, r.b?.arms]));
for (const arena of ARENAS) { const whole = act(arena, recording); for (const t of [0, 3.95, 6.9, 7.12, 7.5, 10.65, 14.85, 20.3, 23.9, 32.9, 33.5, 36]) assert.equal(view(BA.performance(arena, feedOf(recording.filter((e) => e.at <= t * 1000))).state(t)), view(whole.state(t)), `${arena} ${t}`); }
{ const a = act("A", recording), b = act("B", recording); for (let t = 0; t < 36.5; t += 0.1) for (let n = 0; n < 4; n++) { const x = a.state(t).list[n], y = b.state(t).list[n]; assert.equal(x.value, y.value); const p = BA.stateAt(feedOf(recording), t * 1000).players[n]; assert.equal(x.score, p.score); } }
ok("ingen forudviden; mekanikkens trin følger serverens point ens i A og B");

// ---------- læsbarhed: rigtigt, forkert og neutralt tryk er tre forskellige ting, også med nedsat bevægelse ----------
for (const arena of ARENAS) for (const [i, w] of BA.ROBOTS.entries()) for (const still of [false, true]) {
  const base = recording.find((e) => e.type === "game-state" && e.state.phase === "playing") as any, P = (o: any) => ({ ...base, at: 5000, state: { ...base.state, players: base.state.players.map((p: any, k: number) => (k === i ? { ...p, ...o } : p)) } });
  const run = (extra: any[]) => BA.performance(arena, feedOf([recording[0], base, ...extra])), pose = (s: any, t: number) => s.state(t, still).list[i], none = run([]);
  const good = run([P({ score: 1, lastOutcome: { sequence: 1, kind: "correct", button: "secondary1", occurredAt: 5000 } })]), bad = run([P({ stunnedUntil: 5600, lastOutcome: { sequence: 1, kind: "wrong", button: "secondary1", occurredAt: 5000 } })]), tap = run([{ type: "accepted-input", at: 5000, event: { phase: "down", button: "secondary1", playerNumber: i + 1 } }]);
  const move = (s: any, t: number) => Math.max(...["N", "F"].map((q) => BM.len(BM.sub(pose(s, t).b.arms[q].end, pose(none, t).b.arms[q].end)))), head = (s: any, t: number) => BM.len(BM.sub(BM.tp(pose(s, t).b.head, [0, 0.4, 0]), BM.tp(pose(none, t).b.head, [0, 0.4, 0])));
  assert.equal(pose(good, 5.25).value, 1); assert.equal(pose(bad, 5.25).value, 0); assert.ok(pose(good, 5.16).stroke > 0.9 && Math.max(...[5.06, 5.08, 5.1, 5.16, 5.2, 5.3].map((t) => pose(bad, t).stroke)) <= BA.STOP, `${arena} ${w}: håndtaget ved fejl`);
  assert.ok(move(good, 5.16) > 0.25 && move(bad, 5.25) > 0.35, `${arena} ${w}: ${move(good, 5.16)} ${move(bad, 5.25)}`); assert.ok(move(tap, 5.08) < 0.06 && head(tap, 5.08) < 0.05); assert.ok(move(bad, 5.62) < 0.06, `${arena} ${w}: klar igen efter 600 ms, ${move(bad, 5.62)}`);
}
ok("rigtigt fører slaget igennem, forkert standser og slipper, modtaget tryk er et lille dyk; alle er klar igen ved 600 ms");

// ---------- robothandling: den faktiske knap bestemmer, hvor robotten slår ----------
const BUTTONS = Object.keys(BA.SPOT), STEP = 700;
/** Alle fire robotter prøver alle fem knapper, først rigtigt og så forkert; målet er bevidst et andet end den trykkede knap ved fejl. */
const allButtons = (() => { const P = (o: any) => [1, 2, 3, 4].map((n) => ({ playerNumber: n, playerId: `p${n}`, displayName: "", score: 0, mistakes: 0, target: "primary", stunnedUntil: null, connectionState: "connected", lastOutcome: null, ...o(n) })), out: any[] = [{ type: "game-state", at: 0, state: { phase: "countdown", roundId: 1, winnerPlayerIds: [], players: P(() => ({})) } }];
  [...BUTTONS.map((b) => ["correct", b]), ...BUTTONS.map((b) => ["wrong", b])].forEach(([kind, button], k) => { const at = 3500 + k * STEP; out.push({ type: "game-state", at, state: { phase: "playing", roundId: 1, winnerPlayerIds: [], players: P((n: number) => ({ score: Math.min(k + 1, 5), target: BUTTONS[(BUTTONS.indexOf(button!) + 1) % 5], lastOutcome: { sequence: k * 4 + n, kind, button, occurredAt: at } })) } }); });
  return out; })();
for (const arena of ARENAS) { const s = act(arena, allButtons); let least = 9, x0 = 1, x1 = 0;
  for (const [i, w] of BA.ROBOTS.entries()) for (const k0 of [0, 5]) { const hands = BUTTONS.map((b, k) => { const t = 3.5 + (k0 + k) * STEP / 1000, r = s.state(t + 0.085).list[i], { dev } = r;
      const knob = [dev.x + dev.r * r.knob[0], dev.H + dev.r * r.knob[1]], near = BUTTONS.toSorted((a, c) => Math.hypot(...BA.spotAt(dev, a).slice(0, 2).map((v: number, j: number) => v - knob[j]!)) - Math.hypot(...BA.spotAt(dev, c).slice(0, 2).map((v: number, j: number) => v - knob[j]!)))[0];
      assert.equal(near, b, `${arena} ${w}: knoppen ved ${near}, trykket var ${b}`); assert.equal(r.act, b); if (k0) assert.equal(s.state(t + 0.5).list[i].value, 5); const q = dev.hands[0], g = r.b.arms[q]; assert.ok(g.w > 0.999, `${arena} ${w}: hånden slap før kontakt`); return g.end; });
    for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) least = Math.min(least, BM.len(BM.sub(hands[a], hands[b]))); }
  assert.ok(least > 0.1, `${arena}: to knapper giver næsten samme greb, ${least}`);
  for (let t = 3.5; t < 10.5; t += 0.07) { const f = scene.frame(s.state(t)); for (const it of f.items) if (it.robot || ["orange", "teal", "device", "ratchet", "mirror", "bar"].includes(it.tag)) for (let k = 0; k < it.mesh.p.length; k += 9) { const [x] = scene.project(BM.tp(it.m, it.mesh.p.slice(k, k + 3)), f.view); x0 = Math.min(x0, x); x1 = Math.max(x1, x); } }
  assert.ok(x0 > 0.02 && x1 < 0.98, `${arena}: for tæt på billedkanten ${x0} ${x1}`); ok(`${arena}: fem knapper giver fem greb hos alle fire robotter, også ved fejl (mindste håndafstand ${least.toFixed(2)}); fejl flytter ikke mekanikken; billedkant ${(x0 * 100).toFixed(1)}–${(x1 * 100).toFixed(1)} %`); }

// ---------- silhuetter uden farve ----------
{ const mask = (r: any, items: any[], v: any) => { // hver robot rasteres for sig, sat på samme fodlinje i samme målestok
    const own = robotItems(r, items), pts: number[][] = []; for (const it of own) for (let k = 0; k < it.mesh.p.length; k += 3) { const [x, y] = scene.project(BM.tp(it.m, it.mesh.p.slice(k, k + 3)), v); pts.push([x * 16, y * 9]); }
    const mx = (Math.min(...pts.map((p) => p[0]!)) + Math.max(...pts.map((p) => p[0]!))) / 2, y1 = Math.max(...pts.map((p) => p[1]!)); return new Set(pts.map(([x, y]) => `${Math.round((x! - mx) / 0.12)},${Math.round((y! - y1) / 0.12)}`)); };
  for (const arena of ARENAS) { const s = act(arena, recording).state(3.4), f = scene.frame(s), m = s.list.map((r: any) => mask(r, [...f.items], f.view)), found: string[] = [];
    for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) { const both = [...m[a]].filter((x) => m[b].has(x)).length, iou = both / (m[a].size + m[b].size - both); found.push(iou.toFixed(2)); assert.ok(iou < 0.6, `${arena}: ${a + 1} og ${b + 1} ligner hinanden, ${iou}`); }
    ok(`${arena}: silhuetternes parvise overlap ${found.join(" ")} (grænse 0,60)`); } }

// ---------- geometri på de rigtige trekantsnet ----------
function robotItems(r: any, items: any[]) { return items.filter((x) => x.robot === r.who || x.tag === r.who); }
type Group = { arms: Record<string, any[]>; body: any[]; head: any[]; legs: any[]; soles: any[]; all: any[] };
function split(s: any, items: any[]): Record<string, Group> {
  const out: Record<string, Group> = {}, by = (w: string) => items.filter((x) => x.tag === w), o = by("orange"), t = by("teal"), fake = { mesh: { name: "" }, mat: { k: 8 } };
  for (const r of s.list) if (r.present) {
    if (r.who === "orange" || r.who === "teal") { const list = r.who === "orange" ? [...o, { mesh: { name: "tTorso" }, mat: {} }] : [...t, fake], p = parts(r.who === "orange" ? list : [{ mesh: { name: "oTorso" }, mat: {} }, ...list], r.who);
      const arms: Group["arms"] = {}; for (const q of ["N", "F"]) { const a = p.arms[q]; arms["up" + q] = a.up; arms["fore" + q] = [...a.elbow, ...a.fore]; arms["hand" + q] = [...a.palm, ...a.digits]; }
      out[r.who] = { arms, body: p.torso, head: p.head, legs: p.legs, soles: p.own.filter((x: any) => /Sole$/.test(x.mesh.name)), all: p.own };
    } else { const own = items.filter((x) => x.robot === r.who), pick = (...k: string[]) => own.filter((x) => k.includes(x.tag)), arms: Group["arms"] = {}; for (const q of ["N", "F"]) { arms["up" + q] = pick("up" + q); arms["fore" + q] = pick("elbow" + q, "fore" + q); arms["hand" + q] = pick("hand" + q); }
      out[r.who] = { arms, body: pick("torso", "waist"), head: pick("head"), legs: pick("tread", "legs", "spring"), soles: own.filter((x) => ["uLug", "fPad"].includes(x.mesh.name)), all: own }; }
  }
  return out;
}
const lowest = (it: any) => { const { m, mesh: { p } } = it; let y = Infinity; for (let k = 0; k < p.length; k += 3) y = Math.min(y, m[1] * p[k] + m[5] * p[k + 1] + m[9] * p[k + 2] + m[13]); return y; };
const SEAM: Record<string, number> = { orange: 0.255, teal: 0.33, bulder: 0.3, fjeder: 0.25 }, found = new Map<string, { d: number; t: number; h: any; n: number }>(), floor: Record<string, number> = {}, hover: Record<string, number> = {}; let grip = 0, gripAt = "", slip = 0, slipAt = "";
const legs = (id: string, t: number, g: Group) => { for (const [part, list] of Object.entries(g.arms)) note(`${id} ${part} > ben`, t, hit(list, g.legs)); };
const note = (key: string, t: number, h: any) => { if (!h) return; const r = found.get(key); if (!r) found.set(key, { d: h.d, t, h, n: 1 }); else { r.n++; if (h.d > r.d) Object.assign(r, { d: h.d, t, h }); } };
/** Arm mod egen krop og eget hoved. Skulderskålens undtagelse gælder kun overarmen mod kroppen, aldrig hånd, underarm eller hoved. */
const ownBody = (id: string, t: number, r: any, g: Group) => { for (const [part, list] of Object.entries(g.arms)) { const seam = part.startsWith("up") ? { a: r.b.arms[part.at(-1)!].a, r: SEAM[r.who] } : undefined;
  note(`${id} ${part} > krop`, t, hit(list, g.body, seam)); note(`${id} ${part} > hoved`, t, hit(list, g.head)); } };
const measure = () => [...found].map(([key, r]) => ({ key, ...r, d: -signed(r.h.solid.mesh, r.h.l) * r.h.scale, what: `${r.h.mesh} i ${r.h.into}` })).sort((a, b) => b.d - a.d), limit = (key: string) => armLimit(key.replace(/ up[NF] /, " up ")), exceeded = () => measure().filter((r) => r.d > limit(r.key));

// negativ kontrol: hvert armstykke lagt i robottens eget ben skal afvises med samme måling og grænse
{ found.clear(); let n = 0; const show = act("A", recording), s = show.state(3.4), G = split(s, scene.frame(s).items); for (const [w, g] of Object.entries(G)) legs(`ren ${w}`, 0, g); assert.deepEqual(exceeded(), []);
  for (const [w, g] of Object.entries(G)) for (const part of Object.keys(g.arms)) for (const depth of part.startsWith("up") ? [0, 0.03] : [0]) { found.clear(); const leg = g.legs.find((x) => /Shin|uBelt/.test(x.mesh.name)) ?? g.legs[3]; legs(w, 0, { ...g, arms: { [part]: [sink(g.arms[part]![0], leg, depth)] } }); assert.ok(exceeded().length, `${w} ${part} i eget ben blev ikke afvist`); n++; }
  ok(`negativ kontrol: ${n} arm-i-ben-overlap afvist, urørt billede godkendt`); }
// negativ kontrol: oranges nære håndflade flyttet ind i egen krop tæt ved skulderen, inden for den gamle undtagelses radius
for (const arena of ARENAS) { const s = act(arena, recording).state(3.4), G = split(s, scene.frame(s).items), r = s.list.find((x: any) => x.who === "orange"), g = G.orange!, key = `${arena} orange handN > krop`;
  found.clear(); for (const q of s.list) ownBody(`${arena} ${q.who}`, 3.4, q, G[q.who]!); assert.deepEqual(exceeded(), [], `${arena}: urørt billede`);
  const torso = g.body.find((x) => x.mesh.name === "oTorso"), [palm, ...rest] = g.arms.handN!, inside = { ...palm, m: [...palm.m.slice(0, 12), ...BM.tp(torso.m, [-0.62, 0.66, 0.04]), 1] }, seam = { a: r.b.arms.N.a, r: SEAM.orange };
  assert.equal(hit([inside], g.body, seam), null, `${arena}: skulderskålen skal kunne skjule dette overlap, ellers prøver kontrollen ikke undtagelsen`);
  found.clear(); ownBody(`${arena} orange`, 3.4, r, { ...g, arms: { ...g.arms, handN: [inside, ...rest] } }); const bad = exceeded(); assert.deepEqual(bad.map((x) => x.key), [key], `${arena}: håndflade i egen krop ved skulderen blev ikke afvist`);
  assert.ok(bad[0]!.h.shoulder === 9 && BM.len(BM.sub(bad[0]!.h.w, seam.a)) < seam.r, `${arena}: fundet ligger uden for skulderskålen`);
  ok(`${arena}: håndflade i egen krop ved skulderen afvist, dybde ${bad[0]!.d.toFixed(6)} (grænse ${limit(key)}), ${BM.len(BM.sub(bad[0]!.h.w, seam.a)).toFixed(6)} fra skulderen; urørt billede godkendt`); }
found.clear();

const quick = process.argv.includes("--kontrol"), clips = quick ? [] : ARENAS.flatMap((arena) => [["fast", arena, recording, 36.5], ["hurtig", arena, early, 11], ["alle", arena, allButtons, 11]] as const);
for (const [name, arena, trace, duration] of clips) {
  const show = act(arena, trace), was: Record<string, any> = {};
  for (let i = 0; i <= duration * hz; i++) {
    const t = i / hz, s = show.state(t), { items } = scene.frame(s), G = split(s, items), where = `${arena} ${name}`;
    for (const r of s.list) {
      const g = G[r.who]!, id = `${where} ${r.who}`;
      const low = Math.min(...g.all.map(lowest)); floor[r.who] = Math.min(floor[r.who] ?? 9, low); const feet = r.b.feet; if (!feet || feet.N.contact || feet.F.contact) hover[r.who] = Math.max(hover[r.who] ?? 0, Math.min(...g.soles.map(lowest))); // begge fødder i luften er et hop
      const others = s.list.filter((q: any) => q !== r && Math.abs(q.n - r.n) === 1).flatMap((q: any) => [...G[q.who]!.body, ...G[q.who]!.head]), stage = items.filter((x: any) => (x.tag === "stage" || x.tag === "sign" || ["device", "ratchet", "mirror", "gate", "receiver"].includes(x.tag)) && Math.abs(x.m[12] - r.st.x) < 3 && x.mesh.name !== "b34,0.3,17,0.02");
      ownBody(id, t, r, g);
      for (const [part, list] of Object.entries(g.arms)) { note(`${id} ${part} > nabo`, t, hit(list, others)); note(`${id} ${part} > bane`, t, hit(list, stage)); }
      legs(id, t, g);
      note(`${id} krop > bane`, t, hit([...g.body, ...g.head], stage));
      for (const q of r.dev.hands) { const a = r.b.arms[q], k = r.who === "orange" ? 1.12 : 1.08, gap = BM.len(BM.sub(BM.tp(a.hand, [0, 0.2 * k, 0.1 * k]), a.bar)); if (a.w > 0.999 && gap > grip) { grip = gap; gripAt = `${id}.${q}@${t.toFixed(2)}`; } }
      // plantede kontaktpunkter står stille
      const points: [string, number[]][] = r.b.feet ? ["N", "F"].filter((q) => r.b.feet[q].contact).map((q) => [q, r.b.feet[q].m]) : r.b.tri ? r.b.tri.map((l: any, k: number) => [k, l]).filter(([, l]: any) => l.up === 0).map(([k, l]: any) => [String(k), [...Array(12).fill(0), ...l.foot]]) : [];
      const now = Object.fromEntries(points); for (const [k, m] of points) { const p = was[r.who]?.[k]; if (p) { const d = Math.hypot(m[12]! - p[12], m[14]! - p[14]); if (d > slip) { slip = d; slipAt = `${id}.${k}@${t.toFixed(2)}`; } } } was[r.who] = now;
      if (r.b.legs) for (const q of ["N", "F"]) assert.ok(r.b.legs[q].short < 0.001, `${id} ben når ikke foden @${t}`);
      if (r.b.tri) for (const l of r.b.tri) assert.ok(l.short < 0.001, `${id} ben når ikke foden @${t}`);
    }
  }
}
const list = measure(), over = exceeded();
if (process.argv.includes("--alt")) { for (const r of list.slice(0, 60)) console.log(r.d > limit(r.key) ? "OVER" : "    ", r.key, r.d.toFixed(3), `@${r.t.toFixed(2)}`, r.what, r.n); console.log({ floor, hover, grip, gripAt, slip, slipAt }); }
assert.deepEqual(over.map((r) => `${r.key} ${r.d.toFixed(3)} @${r.t.toFixed(2)} (${r.what})`), []);
for (const [w, y] of Object.entries(floor)) assert.ok(y > -LIMIT.floor, `${w} under dæk ${y}`); for (const [w, y] of Object.entries(hover)) assert.ok(y < 0.006, `${w} svæver ${y}`);
assert.ok(grip < 0.06, `hånd slipper stangen: ${grip} ${gripAt}`); assert.ok(slip < 0.001, `plantet fod glider ${slip} ${slipAt}`);
if (!quick) ok(`geometri ${hz} Hz, begge baner: laveste punkt ${Math.min(...Object.values(floor)).toFixed(4)}, højeste laveste sål ${Math.max(...Object.values(hover)).toFixed(4)}, hånd til stang højst ${grip.toFixed(3)}, største fund ${list[0] ? `${list[0].key} ${list[0].d.toFixed(3)}` : "ingen"}`);
