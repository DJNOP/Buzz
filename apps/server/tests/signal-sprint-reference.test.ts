import { describe, expect, it } from "vitest";
import { referenceTimeline, runTimeline } from "./signal-sprint-reference.js";

const trace = runTimeline(referenceTimeline);

const after = (id: string) => {
  const entry = trace.find(
    (candidate) => candidate.type === "timeline-event" && candidate.id === id,
  );
  if (entry?.type !== "timeline-event") {
    throw new Error(`Missing timeline event: ${id}`);
  }
  const [p1, p2] = entry.state.players;
  return { ...entry, p1, p2 };
};

describe("Signal Sprint 30-second reference", () => {
  it("scores a correct press", () => {
    expect(after("p1-correct").p1).toMatchObject({
      score: 1,
      mistakes: 0,
      target: "secondary1",
      lastOutcome: { sequence: 1, kind: "correct", occurredAt: 3_100 },
    });
    expect(after("p2-correct").p2).toMatchObject({ score: 1, mistakes: 0 });
  });

  it("records a wrong press and stuns", () => {
    expect(after("p1-wrong").p1).toMatchObject({
      score: 1,
      mistakes: 1,
      target: "secondary1",
      stunnedUntil: 3_800,
    });
  });

  it("ends the stun exactly at its boundary", () => {
    expect(after("p1-still-stunned").p1).toMatchObject({
      score: 1,
      mistakes: 1,
      stunnedUntil: 3_800,
    });
    expect(after("p1-stun-over").p1).toMatchObject({
      score: 2,
      target: "primary",
      stunnedUntil: null,
    });
    // The due timer clears the stun before the equal-time press is applied.
    expect(
      trace
        .filter((entry) => entry.at === 3_800)
        .map((entry) =>
          entry.type === "game-state"
            ? `score ${entry.state.players[0]?.score}`
            : entry.type,
        ),
    ).toEqual([
      "score 1",
      "accepted-input",
      "score 2",
      "accepted-input",
      "timeline-event",
    ]);
  });

  it("finishes at the deadline with one winner and no remaining stun", () => {
    const phaseStart = (phase: string) =>
      trace.find(
        (entry) => entry.type === "game-state" && entry.state.phase === phase,
      )?.at;
    expect(phaseStart("playing")).toBe(3_000);
    expect(phaseStart("results")).toBe(33_000);
    expect(after("p2-late-wrong").p2?.stunnedUntil).toBe(33_500);
    expect(after("p1-last-point").p1?.score).toBe(3);

    const { state } = after("p1-too-late");
    expect(state).toMatchObject({
      phase: "results",
      winnerPlayerIds: ["player-1"],
      players: [
        { score: 3, mistakes: 1, stunnedUntil: null },
        { score: 1, mistakes: 1, stunnedUntil: null },
      ],
    });
  });

  it("produces an identical, ordered, token-free trace on every run", () => {
    const serialized = JSON.stringify(trace);
    expect(JSON.stringify(runTimeline(referenceTimeline))).toBe(serialized);
    expect(trace.map((entry) => entry.order)).toEqual(
      trace.map((_, index) => index + 1),
    );
    expect(trace.every((entry, i) => entry.at >= (trace[i - 1]?.at ?? 0))).toBe(
      true,
    );
    expect(serialized).not.toMatch(/reconnection|inputSequence/i);
  });

  it("restores the same player, score, target and stun on reconnect", () => {
    const before = after("p1-wrong");
    expect(after("p1-disconnect").p1).toEqual({
      ...before.p1,
      connectionState: "disconnected",
    });
    const restored = after("p1-reconnect");
    expect(restored.p1).toEqual(before.p1);
    expect(restored.controllerStatuses).toEqual(before.controllerStatuses);
    expect(restored.controllerStatuses[0]).toMatchObject({
      status: "stunned",
      stunnedUntil: 3_800,
    });
  });

  it("ignores redelivery of an old press but scores a fresh one", () => {
    // The old button is the current target again, so a leak would score.
    expect(after("p1-stun-over").p1?.target).toBe("primary");
    expect(after("p1-redelivery").state).toEqual(after("p1-stun-over").state);
    expect(
      trace.filter((entry) => entry.at === 3_900).map((entry) => entry.type),
    ).toEqual(["timeline-event"]);
    expect(after("p1-last-point").p1).toMatchObject({
      score: 3,
      lastOutcome: { button: "primary", kind: "correct" },
    });
  });
});
