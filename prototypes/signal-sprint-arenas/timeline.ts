// Den faste runde med fire spillere. runTimeline kører spillets egne RoomManager og SignalSprintGame i virtuel tid;
// her står kun, hvornår der trykkes. Point, mål, pauser og vinder kommer fra reglerne.
//   node --import tsx prototypes/signal-sprint-arenas/timeline.ts    -> skriver tape.js
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runTimeline, type ReferenceTimeline, type TraceEntry } from "../../apps/server/tests/signal-sprint-reference.js";
import { CONTROLLER_BUTTONS } from "@party-game/shared";

type Act = "hit" | "miss" | "disconnect" | "reconnect" | { again: number };
type Beat = [at: number, player: number, act: Act];
const row = (player: number, hits: number[], misses: number[] = []): Beat[] => [...hits.map((at): Beat => [at, player, "hit"]), ...misses.map((at): Beat => [at, player, "miss"])];

export const recordingBeats: Beat[] = [
  // Åbning: én ad gangen, så hver robots eget slag kan ses. 7100 er i pausen, 7450 er præcis 600 ms efter fejlen.
  ...row(1, [3900, 5900, 7100, 7450, 9300, 11200, 13300, 15300, 17500, 19700, 21900, 24000, 26000, 30600, 32300], [6850, 23000]),
  ...row(2, [4400, 6400, 8200, 9900, 11800, 13900, 16000, 18100, 20300, 22300, 24500, 26000, 27600, 31200], [14800]),
  ...row(3, [5000, 7000, 9600, 12300, 14400, 16700, 25200, 27000, 28900, 30900, 32700], [10600, 18800]),
  ...row(4, [5450, 7800, 10300, 12800, 15000, 17000, 19200, 21300, 23500, 25500, 28000, 30000], [8700, 20600, 31700]),
  [12100, 2, { again: 11800 }], // genleveret pakke
  [20000, 3, "disconnect"], [23800, 3, "reconnect"],
  [33000, 4, "hit"], // for sent
].sort((a, b) => (a[0] as number) - (b[0] as number)) as Beat[];
/** Hurtig sejr ved 15 point, mens de andre stadig spiller. Tætte tryk prøver, om bevægelserne kan følge med. */
export const earlyWinBeats: Beat[] = [...row(4, Array.from({ length: 15 }, (_, k) => 3400 + k * 330)), ...row(3, Array.from({ length: 9 }, (_, k) => 3500 + k * 480)), ...row(1, [3600, 4300, 5000], [5400, 6010, 6620]), ...row(2, [3700, 4000, 4300, 4600], [5000, 5600, 6200, 6800])].sort((a, b) => a[0] - b[0]);

export function play(id: string, beats: Beat[], players = ["Orange", "Blå", "Oliven", "Violet"], end = 33_500): TraceEntry[] {
  const events: ReferenceTimeline["events"] = [{ id: "start", at: 0, type: "start" }];
  const run = () => {
    let seed = 11; // fast række, så målene skifter mellem alle fem knapper og er ens hver gang
    return runTimeline({ id, roomCode: "TEST", players, events, get randomValue() { seed = (seed * 48271) % 2147483647; return seed / 2147483647; } });
  };
  for (const [at, player, act] of beats) {
    const name = `p${player}-${at}`;
    if (act === "disconnect" || act === "reconnect") events.push({ id: name, at, type: act, player });
    else if (typeof act === "object") events.push({ id: `${name}-igen`, at, type: "redeliver", player, pressId: `p${player}-${act.again}` });
    else {
      // målet lige nu, spurgt hos spillet selv
      const last = run().findLast((entry) => "state" in entry), target = last && "state" in last ? last.state.players[player - 1]?.target : undefined;
      if (!target) throw new Error(`Intet mål for ${name}`);
      events.push({ id: name, at, type: "press", player, button: act === "hit" ? target : CONTROLLER_BUTTONS[(CONTROLLER_BUTTONS.indexOf(target) + 2) % 5]! });
    }
  }
  events.push({ id: "slut", at: end, type: "redeliver", player: 1, pressId: events.find((e) => e.type === "press" && e.player === 1)!.id });
  return run();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const trace = play("fire-robotter", recordingBeats).filter((entry) => entry.type !== "timeline-event");
  writeFileSync(new URL("./tape.js", import.meta.url), `// Skrevet af timeline.ts fra spillets egne regler. Ret ikke i hånden.\nwindow.ARENA_TAPE = ${JSON.stringify(trace)};\n`);
  const end = trace.findLast((entry) => entry.type === "game-state")!;
  console.log(trace.length, "poster", end.at, JSON.stringify("state" in end ? end.state.players.map((p) => [p.score, p.mistakes]) : 0));
}
