// Quality pays: fine crops go into the dishes the order wants, and the van pays more for them.
import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { craft } from "./crafting";
import { qualities, store } from "./quality";
import { NO_CROPS, NO_FINE } from "./state";
import { playerIn, run, testWorld } from "./testWorld";
import { CHOP_SECONDS, DAY_SECONDS, DISHES, KITCHEN, QUALITY, VAN_ARRIVES, WORKBENCH } from "./tuning";

const kept = (...lots: readonly ["carrot" | "pumpkin", "normal" | "good" | "golden", number][]) =>
  lots.reduce((farm, [crop, quality, count]) => store(farm, crop, quality, count), { crops: NO_CROPS, fine: NO_FINE });
const atBoard = { x: KITCHEN.board.x, z: KITCHEN.board.z + 0.9 };
const press = { type: "interact", down: true, tile: null, dish: "soup" } as const;
const chopSoup = (farm: Parameters<typeof testWorld>[0]) => run(applyAction(testWorld({ ...farm, one: atBoard }), 0, press), CHOP_SECONDS + 0.1);

describe("dishes", () => {
  test("use the best crops while the order still wants the dish, carrying their bonus", () => {
    const done = chopSoup({ farm: { ...kept(["carrot", "normal", 2], ["carrot", "golden", 1], ["carrot", "good", 1]), order: { soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 } } });
    expect(playerIn(done, 0).carrying?.bonus).toBeCloseTo((QUALITY.bonus.golden + QUALITY.bonus.good) / 2);
    expect(qualities(done.farm, "carrot")).toEqual({ normal: 2, good: 0, golden: 0 });
  });

  test("use the plainest once the order has enough of the dish", () => {
    const farm = { ...kept(["carrot", "normal", 2], ["carrot", "golden", 2]), order: { soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 }, crate: { soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 } };
    const done = chopSoup({ farm });
    expect(playerIn(done, 0).carrying?.bonus).toBe(0);
    expect(qualities(done.farm, "carrot").golden).toBe(2);
  });
});

describe("the van", () => {
  const inHand = (bonus: number) => ({ x: KITCHEN.crate.x, z: KITCHEN.crate.z + 0.9, carrying: { dish: "soup", cooked: true, bonus } }) as const;
  const deliver = { type: "interact", down: true, tile: null, dish: null } as const;

  test("pays double for a dish of golden crops, when it is here", () => {
    const here = testWorld({ farm: { secondsLeft: DAY_SECONDS - VAN_ARRIVES, money: 0 }, one: inHand(QUALITY.bonus.golden) });
    expect(applyAction(here, 0, deliver).farm.money).toBe(DISHES.soup.price * 2);
  });

  test("pays for the quality of early dishes as it arrives", () => {
    // An order of nothing, so no tip.
    const early = applyAction(testWorld({ farm: { money: 0, order: { soup: 0, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 } }, one: inHand(QUALITY.bonus.good) }), 0, deliver);
    expect(early.farm.money).toBe(0);
    const arrived = run({ ...early, farm: { ...early.farm, secondsLeft: DAY_SECONDS - VAN_ARRIVES + 0.01 } }, 0.1);
    expect(arrived.farm.money).toBe(Math.round(DISHES.soup.price * (1 + QUALITY.bonus.good)));
    expect(arrived.farm.crateBonus).toBe(0);
  });
});

test("weapons and walls take the plainest crops first", () => {
  const world = testWorld({ farm: kept(["pumpkin", "golden", 1], ["pumpkin", "normal", 1]), one: { x: WORKBENCH.x, z: WORKBENCH.z + 0.9 } });
  const after = craft(world, playerIn(world, 0), "wall");
  expect(qualities(after.farm, "pumpkin")).toEqual({ normal: 0, good: 0, golden: 1 });
});
