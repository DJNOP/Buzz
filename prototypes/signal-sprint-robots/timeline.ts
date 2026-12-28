// Den faste optagelsesrunde. Reglerne kommer fra spillets egen server: runTimeline kører de rigtige
// RoomManager og SignalSprintGame i virtuel tid. Her står kun, hvornår der trykkes.
//   node --import tsx prototypes/signal-sprint-robots/timeline.ts    -> skriver tape.js
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runTimeline, type ReferenceTimeline, type TraceEntry } from "../../apps/server/tests/signal-sprint-reference.js";
import { CONTROLLER_BUTTONS } from "@party-game/shared";

type Beat = [at: number, player: number, act: "hit" | "miss" | "disconnect" | "reconnect" | { again: number }];

// Ét træk pr. linje i historien: jævnbyrdig start, fejl og 600 ms pause, udfald og genkomst, afgørelse til sidst.
export const recordingBeats: Beat[] = [
  [3700, 2, "hit"], [4500, 1, "hit"], [5900, 2, "hit"],
  [6900, 1, "miss"], [7200, 1, "hit"], [7350, 2, "hit"], [7500, 1, "hit"], // 7200 er blokeret, 7500 er præcis 600 ms
  [9000, 2, "hit"], [9900, 1, "hit"], [11000, 2, "hit"], [11400, 2, { again: 11000 }], // genleveret pakke
  [12300, 1, "hit"], [13500, 1, "hit"], [14300, 2, "miss"], [15100, 1, "hit"], [16100, 2, "hit"],
  [17000, 2, "disconnect"], [17900, 1, "hit"], [19300, 1, "hit"], [20000, 2, "reconnect"],
  [21000, 2, "hit"], [22000, 1, "miss"], [22900, 2, "hit"], [24100, 2, "hit"], [24700, 1, "hit"],
  [26000, 1, "hit"], [26000, 2, "hit"], [27400, 2, "hit"], [28600, 1, "hit"], [29500, 2, "miss"],
  [30300, 1, "hit"], [31000, 2, "hit"], [32400, 1, "hit"],
  [33000, 2, "hit"], // for sent
];
// Hurtig sejr: 15 rigtige før tiden.
export const earlyWinBeats: Beat[] = [...Array.from({ length: 15 }, (_, k): Beat => [3500 + k * 700, 1, "hit"]), [14200, 1, "hit"], [5000, 2, "hit"]].sort((a, b) => a[0] - b[0]) as Beat[];

export function play(id: string, beats: Beat[]): TraceEntry[] {
  const events: ReferenceTimeline["events"] = [{ id: "start", at: 0, type: "start" }];
  const run = () => {
    let seed = 7; // fast række, så målene skifter mellem alle fem knapper og er ens hver gang
    return runTimeline({ id, roomCode: "TEST", players: ["Orange", "Blå"], events, get randomValue() { seed = (seed * 48271) % 2147483647; return seed / 2147483647; } });
  };
  for (const [at, player, act] of beats) {
    const name = `p${player}-${at}`;
    if (act === "disconnect" || act === "reconnect") events.push({ id: name, at, type: act, player });
    else if (typeof act === "object") events.push({ id: `${name}-igen`, at, type: "redeliver", player, pressId: `p${player}-${act.again}` });
    else {
      // spillerens mål lige nu, spurgt hos spillet selv: et tryk på en frakoblet port ændrer intet
      const last = run().findLast((entry) => "state" in entry);
      const target = last && "state" in last ? last.state.players[player - 1]?.target : undefined;
      if (!target) throw new Error(`Intet mål for ${name}`);
      events.push({ id: name, at, type: "press", player, button: act === "hit" ? target : CONTROLLER_BUTTONS[(CONTROLLER_BUTTONS.indexOf(target) + 2) % 5]! });
    }
  }
  events.push({ id: "slut", at: 33_500, type: "redeliver", player: 1, pressId: events.find((e) => e.type === "press")!.id });
  return run();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const trace = play("robot-optagelse", recordingBeats).filter((entry) => entry.type !== "timeline-event");
  writeFileSync(new URL("./tape.js", import.meta.url), `// Skrevet af timeline.ts fra spillets egne regler. Ret ikke i hånden.\nwindow.SIGNAL_TAPE = ${JSON.stringify(trace)};\n`);
  const end = trace.findLast((entry) => entry.type === "game-state")!;
  console.log(trace.length, "poster", end.at, JSON.stringify("state" in end ? end.state.players.map((p) => [p.score, p.mistakes]) : 0));
}
