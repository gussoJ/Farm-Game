import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { vanHasLeft } from "./bell";
import { tileBehind } from "./world";
import { tileCenter } from "./field";
import type { Farm } from "./state";
import { playerIn, run, testWorld } from "./testWorld";
import { BELL_SECONDS, CAN_USES, DAY_SECONDS, DISHES, KITCHEN, VAN_ARRIVES, VAN_EARLY_SECONDS, WELL } from "./tuning";

const AFTER_VAN = DAY_SECONDS - VAN_ARRIVES - 5;
const press = { type: "interact", down: true, tile: null, dish: null } as const;
const letGo = { type: "interact", down: false, tile: null, dish: null } as const;
const atWell = { x: WELL.x + 1.5, z: WELL.z };
const orderDone: Partial<Farm> = { order: { soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 }, crate: { soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 } };

describe("the van", () => {
  test("leaves as soon as the whole order is in the crate, and settles it once", () => {
    const here = run(testWorld({ farm: { secondsLeft: AFTER_VAN, ...orderDone, streak: 1 } }), 0.1);

    expect(vanHasLeft(here.farm)).toBe(true);
    expect(here.farm.report.orderMet).toBe(true);
    expect(here.farm.streak).toBe(2);
    expect(here.events).toContainEqual({ type: "vanLeft", orderMet: true, raised: false });
    const dusk = run({ ...here, farm: { ...here.farm, secondsLeft: 0.01 } }, 0.1);
    expect(dusk.farm.streak).toBe(2);
  });

  test("comes early for an order that is full before its time: pays in full, tips, takes it and leaves", () => {
    const early = testWorld({ farm: { secondsLeft: DAY_SECONDS - 30, ...orderDone } });
    const called = run(early, 0.1);
    expect(called.farm.report.vanComes).toBe(30 + VAN_EARLY_SECONDS);
    expect(vanHasLeft(called.farm)).toBe(false);

    const gone = run(called, VAN_EARLY_SECONDS);
    const tip = gone.events.find((event) => event.type === "vanArrived");
    expect(tip).toMatchObject({ type: "vanArrived", paid: DISHES.soup.price });
    expect(tip?.type === "vanArrived" && tip.tip).toBeGreaterThan(0);
    expect(gone.events).toContainEqual({ type: "vanLeft", orderMet: true, raised: false });
    expect(vanHasLeft(gone.farm)).toBe(true);
    expect(Math.abs((gone.farm.report.vanLeaves ?? 0) - (called.farm.report.vanComes ?? 0))).toBeLessThanOrEqual(1);
  });

  test("waits until the day ends while the order is not complete", () => {
    const waiting = run(testWorld({ farm: { secondsLeft: AFTER_VAN, order: { soup: 2, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 }, crate: orderDone.crate } }), 0.1);

    expect(vanHasLeft(waiting.farm)).toBe(false);
  });
});

describe("the bell at the well", () => {
  const left = () => run(testWorld({ farm: { secondsLeft: AFTER_VAN, ...orderDone }, one: atWell }), 0.1);
  const ready = { type: "ready", ready: true } as const;

  test("held for a second, it says its ringer is ready for night, and does not end the day alone", () => {
    const ringing = applyAction(left(), 0, press);

    const almost = run(ringing, BELL_SECONDS - 0.1);
    expect(playerIn(almost, 0).ready).toBe(false);
    const rung = run(almost, 0.2);
    expect(playerIn(rung, 0).ready).toBe(true);
    expect(rung.farm).toMatchObject({ phase: "day", bell: null });
  });

  test("rung while the partner is ready, it starts dusk", () => {
    const ringing = applyAction(applyAction(left(), 1, ready), 0, press);

    expect(run(ringing, BELL_SECONDS + 0.1).farm.phase).toBe("dusk");
  });

  test("letting go too early stops it", () => {
    const ringing = run(applyAction(left(), 0, press), BELL_SECONDS / 2);

    const later = run(applyAction(ringing, 0, letGo), BELL_SECONDS);

    expect(later.farm).toMatchObject({ phase: "day", bell: null });
    expect(playerIn(later, 0).ready).toBe(false);
  });

  test("works at any time of day, also before the van has come", () => {
    const early = testWorld({ farm: { secondsLeft: DAY_SECONDS - 10 }, one: atWell });

    const rung = run(applyAction(applyAction(early, 1, ready), 0, press), BELL_SECONDS + 0.2);

    expect(rung.farm.phase).toBe("dusk");
  });

  test("does nothing from far away", () => {
    const far = { ...left(), players: left().players.map((each) => ({ ...each, ...KITCHEN.board, z: KITCHEN.board.z + 1 })) };

    expect(run(applyAction(far, 0, press), BELL_SECONDS + 0.2).farm.phase).toBe("day");
  });

  test("a can that is not full is refilled first", () => {
    const thirsty = { ...left(), players: left().players.map((each) => ({ ...each, water: 0 })) };

    const refilled = applyAction(thirsty, 0, press);

    expect(playerIn(refilled, 0).water).toBe(CAN_USES);
    expect(refilled.farm.bell).toBeNull();
  });
});

describe("the watering can", () => {
  test("holds ten pours, and each also waters the tile behind the one pointed at", () => {
    const tiles = testWorld().farm.tiles.map((tile, index) => (index === 5 || index === 6 ? { ...tile, crop: "carrot" as const } : tile));
    const from = { x: tileCenter(5).x - 1.5, z: tileCenter(5).z };
    const world = testWorld({ farm: { tiles }, one: { ...from, tool: "can" } });

    const poured = applyAction(world, 0, { type: "use", tool: "can", tile: 5 });

    expect(CAN_USES).toBe(10);
    expect(tileBehind(from, 5)).toBe(6);
    expect(poured.farm.tiles[5]?.watered).toBe(true);
    expect(poured.farm.tiles[6]?.watered).toBe(true);
    expect(playerIn(poured, 0).water).toBe(CAN_USES - 1);
  });
});
