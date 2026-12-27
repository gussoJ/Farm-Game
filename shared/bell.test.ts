import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { vanHasLeft } from "./bell";
import { tileBehind } from "./world";
import { tileCenter } from "./field";
import { type Farm, NO_DISHES } from "./state";
import { playerIn, run, testWorld } from "./testWorld";
import { BELL_SECONDS, CAN_USES, DAY_SECONDS, DISHES, KITCHEN, VAN_ARRIVES, WELL } from "./tuning";

const AFTER_VAN = DAY_SECONDS - VAN_ARRIVES - 5;
const press = { type: "interact", down: true, tile: null, dish: null } as const;
const letGo = { type: "interact", down: false, tile: null, dish: null } as const;
const atWell = { x: WELL.x + 1.5, z: WELL.z };
const orderDone: Partial<Farm> = { order: { soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 }, crate: { soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 } };

describe("the van", () => {
  const soupInHand = { x: KITCHEN.crate.x, z: KITCHEN.crate.z + 0.9, carrying: { dish: "soup", cooked: true } } as const;

  test("is not called early by a full order: it comes at its usual time and pays for every dish in the crate, extras too", () => {
    const extra = { ...orderDone, crate: { ...NO_DISHES, soup: 2 }, money: 0 };
    const early = run(testWorld({ farm: { secondsLeft: DAY_SECONDS - 30, ...extra } }), 10);
    expect(early.farm.money).toBe(0);
    expect(early.farm.report.vanComes).toBeNull();

    const arrived = run(early, VAN_ARRIVES - 40 + 0.1);
    expect(arrived.events.find((event) => event.type === "vanArrived")).toMatchObject({ paid: 2 * DISHES.soup.price });
    expect(arrived.farm.money).toBeGreaterThan(2 * DISHES.soup.price);
  });

  test("stays until the day ends, paying for dishes handed over after the order is full", () => {
    const here = run(testWorld({ farm: { secondsLeft: AFTER_VAN, ...orderDone, money: 0 }, one: soupInHand }), 0.1);
    expect(vanHasLeft(here.farm)).toBe(false);

    const handed = applyAction(here, 0, press);

    expect(handed.farm.money).toBeGreaterThan(0);
  });

  test("settles the order and the streak once, as the day ends", () => {
    const here = run(testWorld({ farm: { secondsLeft: AFTER_VAN, ...orderDone, streak: 1 } }), 0.1);
    expect(here.farm.report.orderMet).toBeNull();

    const dusk = run({ ...here, farm: { ...here.farm, secondsLeft: 0.01 } }, 0.1);
    expect(dusk.farm.streak).toBe(2);
    expect(dusk.events).toContainEqual({ type: "vanLeft", orderMet: true, raised: false });
    expect(run(dusk, 1).farm.streak).toBe(2);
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
