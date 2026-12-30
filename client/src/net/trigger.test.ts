import { expect, test } from "vitest";
import { EMPTY_TREE } from "../../../shared/skills";
import type { World } from "../../../shared/state";
import { QUIET_NIGHT, testWorld } from "../../../shared/testWorld";
import { SHOT_BUFFER, TICK_HZ } from "../../../shared/tuning";
import { gunOf, pullTriggers } from "../../../shared/weapons";
import { createTrigger } from "./trigger";

const FRAME_MS = 1000 / 60;
const COOLDOWN = 0.3;

/** Frames from `from` to `to`, returning when shots went off. */
function run(trigger: ReturnType<typeof createTrigger>, from: number, to: number): number[] {
  const fired: number[] = [];
  for (let now = from; now < to; now += FRAME_MS) if (trigger.frame(now, true, COOLDOWN)) fired.push(now);
  return fired;
}

test("held, it fires at once and then at the weapon's full rhythm, without drifting late frame by frame", () => {
  const trigger = createTrigger();
  trigger.press(0);

  const fired = run(trigger, 0, 3000);

  expect(fired[0]).toBe(0);
  expect(fired).toHaveLength(10);
  expect(fired.at(-1)).toBeLessThan(9 * COOLDOWN * 1000 + FRAME_MS);
});

test("a tap shorter than a frame still fires once", () => {
  const trigger = createTrigger();
  trigger.press(5);
  trigger.release();

  expect(run(trigger, 10, 1000)).toHaveLength(1);
});

test("a click just before the weapon is ready is remembered, an earlier one is not", () => {
  const trigger = createTrigger();
  trigger.press(0);
  trigger.release();
  run(trigger, 0, 20);

  trigger.press(COOLDOWN * 1000 - SHOT_BUFFER * 1000 - 40);
  trigger.release();
  expect(run(trigger, COOLDOWN * 1000 - 100, 1000)).toEqual([]);

  const again = createTrigger();
  again.press(0);
  again.release();
  run(again, 0, 20);
  again.press(COOLDOWN * 1000 - SHOT_BUFFER * 1000 + 10);
  again.release();
  expect(run(again, COOLDOWN * 1000 - 100, 1000)).toHaveLength(1);
});

test("fires nothing while it cannot, such as in the middle of a dodge", () => {
  const trigger = createTrigger();
  trigger.press(0);

  expect(trigger.frame(0, false, COOLDOWN)).toBe(false);
  expect(trigger.frame(FRAME_MS, true, COOLDOWN)).toBe(true);
});

test("a forgotten click never fires, but a trigger that is still held does", () => {
  const trigger = createTrigger();
  trigger.press(0);
  trigger.release();
  trigger.forget();
  expect(run(trigger, 0, 1000)).toEqual([]);

  trigger.press(1000);
  trigger.forget();
  expect(run(trigger, 1000, 1100)).toHaveLength(1);
});

// Every row and step of the table in docs/SKILLS.md, section 2. Gunner's rows are one more kind of tree here.
const WAITS = (["crossbow", "mortar", "blunderbuss"] as const).flatMap((weapon) => [1, 2, 3].flatMap((level) => [0, 1, 2, 3, 4].map((steps) => [weapon, level, steps] as const)));

test.each(WAITS)("a %s at level %i with %i steps of Quick hands, held for 100 shots: the player's trigger and the server's stay in step", (tool, level, steps) => {
  const TICK_MS = 1000 / TICK_HZ;
  const quick = { ...EMPTY_TREE, ranks: { ...EMPTY_TREE.ranks, quickHands: steps } };
  const farm = { ...QUIET_NIGHT, weapons: { crossbow: level, mortar: level, blunderbuss: level }, byproducts: { carrot: 101, tomato: 101, pumpkin: 101, mushroom: 0 }, skills: [quick, EMPTY_TREE] } as const;
  let server: World = testWorld({ farm, one: { tool, firing: true } });
  const wait = gunOf(tool, server.farm)?.cooldown ?? 0;
  const trigger = createTrigger();
  trigger.press(0);
  const own: number[] = [];
  const served: number[] = [];

  for (let now = 0; own.length < 100; now += FRAME_MS) if (trigger.frame(now, true, wait)) own.push(now);
  for (let tick = 0; served.length < 100; tick += 1) {
    server = pullTriggers({ ...server, shots: [], events: [] }, 1 / TICK_HZ);
    if (server.events.length > 0) served.push(tick * TICK_MS);
  }

  // Never a tick apart, or the player would see a shot the server has not fired: a wait rounded up once is five seconds late by the last shot.
  expect(Math.max(...own.map((at, shot) => Math.abs(at - (served[shot] ?? 0))))).toBeLessThan(TICK_MS);
});
