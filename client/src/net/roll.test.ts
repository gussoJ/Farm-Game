import { describe, expect, test, vi } from "vitest";
import { type Action, applyAction } from "../../../shared/actions";
import { solidsOf } from "../../../shared/structures";
import type { MoveInput, Player, Point, Structure, World } from "../../../shared/state";
import { squareAt, squareCenter } from "../../../shared/field";
import { playerIn, run, testWorld } from "../../../shared/testWorld";
import { PLAYER_SPEED, ROLL, TICK_HZ, WELL } from "../../../shared/tuning";
import { createWalker } from "./walker";

const FRAME_MS = 1000 / 60;
const TICK_MS = 1000 / TICK_HZ;
const ROLL_MS = ROLL.ticks * TICK_MS;
const STOP = { x: 0, z: 0 } as const;
const GROUND = { speed: PLAYER_SPEED, solids: solidsOf({ structures: [] }) } as const;
const RIGHT = { x: 1, z: 0 } as const;
const OPEN = { x: 0, z: -5 } as const;

type Key = readonly [atMs: number, key: MoveInput | "roll"];

interface Options {
  readonly from?: Point;
  /** Delay of each message, so the connection can be uneven. Messages still arrive in order. */
  readonly delay: (count: number) => number;
  /** Milliseconds between the client's first frame and the server's first tick. */
  readonly offset?: number;
  readonly structures?: readonly Structure[];
}

/** Plays `keys` on a predicting client and a real server. Returns the drawn path, and what it is without any server. */
function play(keys: readonly Key[], totalMs: number, { from = OPEN, delay, offset = 0, structures = [] }: Options) {
  let server: World = testWorld({ farm: { structures }, one: from, two: { x: 11, z: 11 } });
  const inbox: { at: number; action: Action }[] = [];
  const outbox: { at: number; player: Player }[] = [];
  let count = 0;
  let sentAt = 0;
  const walker = createWalker(playerIn(server, 0), 0, (action) => {
    count += 1;
    inbox.push({ at: Math.max(sentAt + delay(count), inbox.at(-1)?.at ?? 0), action });
  });
  const alone = createWalker(playerIn(server, 0), 0, () => undefined);
  const ground = { ...GROUND, solids: solidsOf({ structures }) };
  const path: { at: number; drawn: Point; alone: Point }[] = [];
  const pending = [...keys];
  let nextTick = offset;
  for (let now = 0; now < totalMs; now += FRAME_MS) {
    sentAt = now;
    for (const [, key] of pending.splice(0, pending.filter(([at]) => at <= now).length)) {
      for (const each of [walker, alone]) {
        if (key === "roll") each.roll(Math.PI / 2, now);
        else each.press(key, now);
      }
    }
    for (; nextTick <= now; nextTick += TICK_MS) {
      for (const { action } of inbox.splice(0, inbox.filter(({ at }) => at <= nextTick).length)) server = applyAction(server, 0, action);
      server = run(server, 1 / TICK_HZ);
      count += 1;
      outbox.push({ at: Math.max(nextTick + delay(count), outbox.at(-1)?.at ?? 0), player: playerIn(server, 0) });
    }
    for (const { player } of outbox.splice(0, outbox.filter(({ at }) => at <= now).length)) walker.reconcile(player);
    path.push({ at: now, drawn: walker.frame(now, ground), alone: alone.frame(now, ground) });
  }
  return { path, server: playerIn(server, 0), rolled: server.events.filter((event) => event.type === "rolled").length };
}

const even = (ms: number) => () => ms;
/** Up to 50 ms more or less, differently for each message. */
const uneven = (ms: number) => (count: number) => ms + ((count * 37) % 100) - 50;
const error = (path: readonly { readonly drawn: Point; readonly alone: Point }[]) =>
  Math.max(...path.map(({ drawn, alone }) => Math.hypot(drawn.x - alone.x, drawn.z - alone.z)));

describe("a predicted roll", () => {
  test.each([
    ["a fast connection", even(15), 0],
    ["a slow connection", even(150), 13],
    ["an uneven connection", uneven(90), 31],
  ])("from standing still never needs a correction on %s", (_name, delay, offset) => {
    const { path, server, rolled } = play([[100, "roll"]], 1500, { delay, offset });

    expect(rolled).toBe(1);
    expect(error(path)).toBeLessThan(1e-9);
    // Facing a quarter turn, which is toward the camera.
    expect(server.z).toBeCloseTo(OPEN.z + (ROLL_MS / 1000) * ROLL.speed);
    expect(path.at(-1)?.drawn.z).toBeCloseTo(server.z, 9);
  });

  test("shows on the very next frame", () => {
    const { path } = play([[0, "roll"]], 60, { delay: even(150) });

    expect((path[1]?.drawn.z ?? 0) - OPEN.z).toBeCloseTo((FRAME_MS / 1000) * ROLL.speed);
  });

  test("walks on right after landing, in the direction of the keys held by then, and still needs no correction", () => {
    const keys: readonly Key[] = [[100, "roll"], [180, RIGHT], [260, { x: 1, z: -1 }]];

    for (const offset of [0, 13, 31]) {
      const { path } = play(keys, 1200, { delay: uneven(90), offset });
      expect(error(path)).toBeLessThan(1e-9);
      expect(path.at(-1)?.drawn.x).toBeGreaterThan(OPEN.x + 1);
    }
  });

  test("against the well ends in the same spot on both sides, though the client takes smaller steps", () => {
    const from = { x: WELL.x + 0.2, z: WELL.z - 2.2 };

    const { path, server } = play([[100, "roll"]], 1500, { from, delay: uneven(90), offset: 13 });

    expect(error(path)).toBeLessThan(1e-9);
    expect(path.at(-1)?.drawn.z).toBeCloseTo(server.z, 9);
    expect(server.z).toBeLessThan(WELL.z);
  });

  test("out of a run adds no more correction than a turn does", () => {
    const correction = (then: Key) => error(play([[0, RIGHT], then, [1100, STOP]], 2500, { delay: even(80), offset: 13 }).path);
    const oneTickOfWalking = (TICK_MS / 1000) * PLAYER_SPEED;

    expect(correction([333, { x: 0, z: 1 }])).toBeLessThan(oneTickOfWalking * 1.5);
    expect(correction([333, "roll"])).toBeLessThan(oneTickOfWalking * 1.5);
  });

  test("again as soon as the client's own clock allows is never refused, even if the second message is faster", () => {
    const keys: readonly Key[] = [[0, "roll"], [ROLL.cooldown * 1000, "roll"]];
    // The first message takes long, the next ones do not.
    const delay = (count: number) => (count === 1 ? 180 : 40);

    const { path, rolled } = play(keys, 3000, { delay });

    expect(rolled).toBe(2);
    expect(error(path)).toBeLessThan(1e-9);
  });

  test("stops at a wall someone built, without ever being pulled back out of it", () => {
    const square = squareAt({ x: OPEN.x, z: OPEN.z - 2.5 });
    if (square === null) throw new Error("no square there");
    const wall: Structure = { id: 1, kind: "wall", square, hp: 100, cooldown: 0 };
    const up = { x: 0, z: -1 } as const;

    const { path, server } = play([[0, up], [1200, "roll"]], 2500, { delay: even(80), offset: 13, structures: [wall] });

    expect(server.z).toBeGreaterThan(squareCenter(square).z);
    expect(error(path)).toBeLessThan(1e-9);
  });

  test("a second roll waits until the first has been rested off", () => {
    const { rolled } = play([[0, "roll"], [ROLL.cooldown * 500, "roll"]], 2500, { delay: even(40) });

    expect(rolled).toBe(1);
  });

  test("right after rejoining still waits for the breath the server remembers", () => {
    const send = vi.fn();
    const walker = createWalker({ ...playerIn(testWorld(), 0), rollCooldown: ROLL.cooldown }, 5000, send);

    walker.roll(0, 5100);
    expect(send).not.toHaveBeenCalled();

    walker.roll(0, 5000 + ROLL.cooldown * 1000);
    expect(send).toHaveBeenCalledOnce();
  });
});
