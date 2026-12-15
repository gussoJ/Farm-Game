import { expect, test } from "vitest";
import { movePlayers } from "../../../shared/movement";
import { type MoveInput, newPlayer, type Player } from "../../../shared/state";
import { PLAYER_SPEED, TICK_HZ } from "../../../shared/tuning";
import { createPrediction } from "./prediction";

const FRAME_MS = 1000 / 60;
const TICK_MS = 1000 / TICK_HZ;

/** Plays `inputs` (by start time) on a predicting client and on a server `oneWayMs` away, then reports the drawn path. */
function play(inputs: readonly [atMs: number, input: MoveInput][], oneWayMs: number, totalMs: number) {
  let server: Player = { ...newPlayer(0, "One"), x: 0, z: -8 };
  const prediction = createPrediction(server);
  const toServer: { at: number; input: MoveInput; seq: number }[] = [];
  const toClient: { at: number; player: Player }[] = [];
  const path: { at: number; x: number; z: number }[] = [];
  const pending = [...inputs];
  let nextTick = 0;
  for (let now = 0; now < totalMs; now += FRAME_MS) {
    while (pending[0] && pending[0][0] <= now) {
      const [, input] = pending.shift() ?? [0, { x: 0, z: 0 }];
      toServer.push({ at: now + oneWayMs, input, seq: prediction.setInput(input, now) });
    }
    while (nextTick <= now) {
      while (toServer[0] && toServer[0].at <= nextTick) {
        const move = toServer.shift();
        if (move) server = { ...server, input: move.input, moveSeq: move.seq, moveTicks: 0 };
      }
      server = movePlayers([server], 1 / TICK_HZ)[0] ?? server;
      toClient.push({ at: nextTick + oneWayMs, player: server });
      nextTick += TICK_MS;
    }
    while (toClient[0] && toClient[0].at <= now) {
      const update = toClient.shift();
      if (update) prediction.reconcile(update.player);
    }
    path.push({ at: now, ...prediction.step(now, FRAME_MS / 1000, PLAYER_SPEED) });
  }
  return { path, server };
}

const RIGHT = { x: 1, z: 0 } as const;
const STOP = { x: 0, z: 0 } as const;

test("responds on the very next frame, whatever the ping", () => {
  const { path } = play([[0, RIGHT]], 150, 100);

  expect(path[1]?.x).toBeGreaterThan(0);
});

test("ends exactly where the server says", () => {
  const { path, server } = play([[0, RIGHT], [333, { x: 1, z: 1 }], [710, STOP]], 40, 2500);

  expect(path.at(-1)?.x).toBeCloseTo(server.x, 3);
  expect(path.at(-1)?.z).toBeCloseTo(server.z, 3);
});

test("corrections never show as a jump, even on a slow connection", () => {
  const { path } = play([[0, RIGHT], [333, STOP], [480, { x: -1, z: 0 }], [901, STOP]], 120, 2500);
  const steps = path.slice(1).map((point, index) => Math.abs(point.x - (path[index]?.x ?? 0)));

  // A normal walking frame covers about 7.5 cm. Twice that would be visible as a hitch.
  expect(Math.max(...steps)).toBeLessThan(((PLAYER_SPEED * FRAME_MS) / 1000) * 2);
});
