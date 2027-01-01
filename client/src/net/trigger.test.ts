import { expect, test } from "vitest";
import { type Action, applyAction } from "../../../shared/actions";
import { moveAll } from "../../../shared/movement";
import { bodyIn, EMPTY_TREE, type KnackId } from "../../../shared/skills";
import type { Player, World } from "../../../shared/state";
import { playerIn, QUIET_NIGHT, testWorld } from "../../../shared/testWorld";
import { PERFECT, SHOT_BUFFER, TICK_HZ } from "../../../shared/tuning";
import { gunOf, loadsInDodge, pullTriggers } from "../../../shared/weapons";
import { createTrigger } from "./trigger";
import { createWalker } from "./walker";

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

test("a weapon loaded in a dodge fires as soon as it may, and says it only if there was something left to load", () => {
  const trigger = createTrigger();
  trigger.press(0);
  run(trigger, 0, 20);

  expect(trigger.load(100)).toBe(true);
  expect(trigger.load(120)).toBe(false);
  expect(trigger.frame(140, true, COOLDOWN)).toBe(true);
  // The rhythm starts over from that shot.
  expect(trigger.frame(140 + COOLDOWN * 1000 - 1, true, COOLDOWN)).toBe(false);
  expect(trigger.frame(140 + COOLDOWN * 1000, true, COOLDOWN)).toBe(true);
});

/** Milliseconds a message takes each way, and from one dodge to the next: enough for breath, and never the same place in the weapon's wait or between two ticks. */
const AWAY_MS = 40;
const dodgeGap = (count: number) => 2100 + ((count * 373) % 911);

/**
 * A player who walks to and fro with the trigger held and dodges 100 times. When each shot went off on their screen and on the server,
 * both by the player's clock. `perfect`: something misses the player on the second tick of every dodge, and the server says so as past.ts does.
 */
function dodgeHundredTimes(tool: "crossbow" | "mortar" | "blunderbuss", knacks: readonly KnackId[], perfect = true) {
  const TICK_MS = 1000 / TICK_HZ;
  const farm = { ...QUIET_NIGHT, weapons: { crossbow: 1, mortar: 1, blunderbuss: 1 }, byproducts: { carrot: 999, tomato: 999, pumpkin: 999, mushroom: 0 }, skills: [{ ...EMPTY_TREE, knacks }, EMPTY_TREE] } as const;
  let server: World = testWorld({ farm, one: { tool, firing: true, x: 0, z: -5 }, two: { x: 11, z: 11 } });
  const body = bodyIn(server.farm);
  const wait = gunOf(tool, server.farm)?.cooldown ?? 0;
  const inbox: { readonly at: number; readonly action: Action }[] = [];
  const outbox: { readonly at: number; readonly player: Player }[] = [];
  const own: number[] = [];
  const served: number[] = [];
  let now = 0;
  const walker = createWalker(playerIn(server, 0), 0, (action) => inbox.push({ at: now + AWAY_MS, action }));
  walker.body(body);
  walker.press({ x: 1, z: 0 }, 0);
  const trigger = createTrigger();
  trigger.press(0);
  let dodges = 0;
  let loads = 0;
  let nextDodge = 500;
  let nextTick = AWAY_MS;
  for (; dodges < 100 || now < nextDodge; now += FRAME_MS) {
    for (; nextTick <= now; nextTick += TICK_MS) {
      for (const { action } of inbox.splice(0, inbox.filter(({ at }) => at <= nextTick).length)) server = applyAction(server, 0, action);
      server = pullTriggers(moveAll({ ...server, shots: [], events: [] }, 1 / TICK_HZ), 1 / TICK_HZ);
      if (perfect && playerIn(server, 0).roll === 3) server = { ...server, players: server.players.map((each) => (each.slot === 0 ? { ...each, empowered: PERFECT.seconds } : each)) };
      if (server.events.some(({ type }) => type === "shot")) served.push(nextTick - AWAY_MS);
      outbox.push({ at: nextTick + AWAY_MS, player: playerIn(server, 0) });
    }
    for (const { player } of outbox.splice(0, outbox.filter(({ at }) => at <= now).length)) walker.reconcile(player, now);
    const { state } = walker.frame(now, []);
    if (loadsInDodge(state, body) && trigger.load(now)) loads += 1;
    if (trigger.frame(now, state.roll === 0, wait)) own.push(now);
    // A shot due as the dodge begins can go off on one side only, with this knack or without, so these keep two ticks away from it.
    const sinceShot = now - (own.at(-1) ?? 0);
    const isClose = sinceShot < 2 * TICK_MS || Math.abs(wait * 1000 - sinceShot) < 2 * TICK_MS;
    if (now < nextDodge || dodges === 100 || isClose) continue;
    walker.roll(0, now);
    dodges += 1;
    walker.press({ x: dodges % 2 === 0 ? 1 : -1, z: 0 }, now);
    nextDodge = now + dodgeGap(dodges);
  }
  return { own, served, loads };
}

test.each(["crossbow", "mortar", "blunderbuss"] as const)("Tumble load through 100 perfect dodges with the %s held: the player's trigger and the server's fire the same shots, never more than a tick and a frame apart", (tool) => {
  const { own, served, loads } = dodgeHundredTimes(tool, ["tumbleLoad"]);

  // Most dodges begin while the weapon is still being loaded, or this would prove nothing.
  expect(loads).toBeGreaterThan(60);
  expect(served).toHaveLength(own.length);
  expect(Math.max(...own.map((at, shot) => Math.abs(at - (served[shot] ?? 0))))).toBeLessThan(1000 / TICK_HZ + FRAME_MS + 0.01);
});

test("without Tumble load no dodge loads anything, and fewer shots go off", () => {
  const without = dodgeHundredTimes("mortar", []);

  expect(without.loads).toBe(0);
  expect(without.own.length).toBeLessThan(dodgeHundredTimes("mortar", ["tumbleLoad"]).own.length);
});

test("with it, 100 dodges that nothing was dodged with load nothing either, and both triggers stay in step", () => {
  const { own, served, loads } = dodgeHundredTimes("mortar", ["tumbleLoad"], false);

  expect(loads).toBe(0);
  expect(served).toHaveLength(own.length);
  expect(own).toHaveLength(dodgeHundredTimes("mortar", [], false).own.length);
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
