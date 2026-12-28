import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import type {
  ControllerButton,
  ControllerGameStatus,
  ControllerInputPayload,
  HostPlayerInputEvent,
  SignalSprintState,
} from "@party-game/shared";
import { RoomManager } from "../src/room-manager.js";
import { SignalSprintGame } from "../src/signal-sprint-game.js";

type TimelineEvent = { id: string; at: number } & (
  | { type: "start" }
  | { type: "press"; player: number; button: ControllerButton }
  | { type: "redeliver"; player: number; pressId: string }
  | { type: "disconnect" | "reconnect"; player: number }
);

export interface ReferenceTimeline {
  id: string;
  roomCode: string;
  randomValue: number;
  players: string[];
  events: TimelineEvent[];
}

export type TraceEntry = { order: number; at: number } & (
  | { type: "accepted-input"; event: HostPlayerInputEvent }
  | { type: "game-state"; state: SignalSprintState }
  | {
      type: "timeline-event";
      id: string;
      state: SignalSprintState;
      controllerStatuses: ControllerGameStatus[];
    }
);

type TraceItem = TraceEntry extends infer Entry
  ? Entry extends TraceEntry
    ? Omit<Entry, "order" | "at">
    : never
  : never;

const HOST_SOCKET = "host";

export const referenceTimeline = JSON.parse(
  readFileSync(
    new URL("./fixtures/signal-sprint-reference.json", import.meta.url),
    "utf8",
  ),
) as ReferenceTimeline;

const createVirtualClock = () => {
  type Handle = ReturnType<typeof setTimeout>;
  let now = 0;
  let lastHandle = 0;
  const timers = new Map<number, { at: number; callback: () => void }>();

  return {
    options: {
      now: () => now,
      schedule: (callback: () => void, delay: number) => {
        timers.set((lastHandle += 1), { at: now + delay, callback });
        return lastHandle as unknown as Handle;
      },
      cancelSchedule: (handle: Handle) => {
        timers.delete(handle as unknown as number);
      },
    },
    // Timers due at `target` run before the caller applies input at `target`.
    advanceTo(target: number) {
      if (target < now) {
        throw new Error("Timeline events must be in time order.");
      }
      for (;;) {
        const next = [...timers]
          .filter(([, timer]) => timer.at <= target)
          .sort(([a, left], [b, right]) => left.at - right.at || a - b)[0];
        if (!next) {
          break;
        }
        timers.delete(next[0]);
        now = next[1].at;
        next[1].callback();
      }
      now = target;
    },
  };
};

/** Plays a timeline through the production room and game rules in virtual time. */
export const runTimeline = (timeline: ReferenceTimeline): TraceEntry[] => {
  const clock = createVirtualClock();
  const trace: TraceEntry[] = [];
  const record = (item: TraceItem) =>
    trace.push({ order: trace.length + 1, at: clock.options.now(), ...item });

  let playerIds = 0;
  let tokens = 0;
  const rooms = new RoomManager({
    ...clock.options,
    createRoomCode: () => timeline.roomCode,
    createPlayerId: () => `player-${(playerIds += 1)}`,
    createReconnectionToken: () => `synthetic-reconnection-${(tokens += 1)}`,
  });
  const game = new SignalSprintGame(timeline.roomCode, {
    ...clock.options,
    random: () => timeline.randomValue,
  });
  // Same wiring as create-server.ts, without the Socket.IO transport.
  rooms.subscribe((event) => {
    if (event.type === "room-updated") {
      game.syncPlayers(event.room.players);
    }
  });
  game.subscribe((state) => record({ type: "game-state", state }));

  rooms.createRoom(HOST_SOCKET);
  const controllers = timeline.players.map((displayName, index) => {
    const socketId = `controller-${index + 1}`;
    const result = rooms.joinRoom(socketId, {
      roomCode: timeline.roomCode,
      displayName,
    });
    if (!result.ok) {
      throw new Error(result.error.message);
    }
    return {
      socketId,
      playerId: result.session.player.id,
      token: result.session.reconnectionToken,
      sequence: result.session.lastInputSequence,
    };
  });
  const controllerFor = (player: number) => {
    const controller = controllers[player - 1];
    if (!controller) {
      throw new Error(`Unknown timeline player: ${player}`);
    }
    return controller;
  };
  const sentPackets = new Map<string, ControllerInputPayload[]>();
  const deliver = (socketId: string, packets: ControllerInputPayload[]) => {
    for (const packet of packets) {
      const accepted = rooms.acceptInput(socketId, packet);
      if (accepted) {
        record({ type: "accepted-input", event: accepted.event });
        game.acceptInput(accepted.event.playerId, accepted.event);
      }
    }
  };

  const apply = (event: TimelineEvent) => {
    if (event.type === "start") {
      game.start(rooms.getRoomForHost(HOST_SOCKET)?.players ?? []);
      return;
    }
    const controller = controllerFor(event.player);
    switch (event.type) {
      case "press": {
        const packets = (["down", "up"] as const).map((phase) => ({
          button: event.button,
          phase,
          clientTimestamp: event.at,
          inputSequence: (controller.sequence += 1),
        }));
        sentPackets.set(event.id, packets);
        deliver(controller.socketId, packets);
        break;
      }
      case "redeliver": {
        const packets = sentPackets.get(event.pressId);
        if (!packets) {
          throw new Error(`Unknown earlier press: ${event.pressId}`);
        }
        deliver(controller.socketId, packets);
        break;
      }
      case "disconnect":
        rooms.handleDisconnect(controller.socketId);
        break;
      case "reconnect": {
        controller.socketId += "-reconnected";
        const { result } = rooms.reconnectController(
          controller.socketId,
          controller.token,
        );
        if (!result.ok) {
          throw new Error(result.error.message);
        }
        // Like a refreshed page: the only sequence knowledge is the session's.
        controller.sequence = result.session.lastInputSequence;
        break;
      }
    }
  };

  for (const event of timeline.events) {
    clock.advanceTo(event.at);
    apply(event);
    record({
      type: "timeline-event",
      id: event.id,
      state: game.getState(),
      controllerStatuses: controllers.map(({ playerId }) =>
        game.getControllerStatus(playerId),
      ),
    });
  }
  game.dispose();
  rooms.dispose();
  return trace;
};

const measure = () => {
  const run = () => runTimeline(referenceTimeline);
  for (let index = 0; index < 100; index += 1) {
    run();
  }
  const batches = Array.from({ length: 7 }, () => {
    const startedAt = performance.now();
    for (let index = 0; index < 200; index += 1) {
      run();
    }
    return Math.round((1_000 * (performance.now() - startedAt)) / 200);
  }).sort((left, right) => left - right);
  return {
    node: process.version,
    medianMicrosecondsPerRound: batches[3],
    batchRange: [batches[0], batches[6]],
  };
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const output = process.argv.includes("--time")
    ? measure()
    : { timeline: referenceTimeline.id, trace: runTimeline(referenceTimeline) };
  console.log(JSON.stringify(output, null, 2));
}
