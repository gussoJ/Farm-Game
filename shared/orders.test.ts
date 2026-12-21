import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { orderFor, sendVanOff } from "./economy";
import { isWishMet, ownedByBoth, specialFor, streakReward } from "./orders";
import { type Farm, NO_DISHES, NO_LAND, type Special } from "./state";
import { testWorld } from "./testWorld";
import { DAY_SECONDS, DISHES, MAX_ORDER, MAX_ORDER_WITH_LAND, SPECIAL, VAN_ARRIVES } from "./tuning";

const total = (order: Farm["order"]) => Object.values(order).reduce((sum, count) => sum + count, 0);
const EVERY = { south: true, east: true, west: true, north: true } as const;

describe("orders and land", () => {
  test("grow by one dish for each piece of land bought, up to five", () => {
    expect(total(orderFor(30, 1)[0])).toBe(MAX_ORDER);
    expect(total(orderFor(30, 1, { ...NO_LAND, south: true })[0])).toBe(MAX_ORDER + 1);
    expect(total(orderFor(30, 1, EVERY)[0])).toBe(MAX_ORDER_WITH_LAND);
  });

  test("ask for mushroom dishes only once the woodland is bought, and a feast from day 12", () => {
    const seen = (land: Farm["land"], days: number) =>
      new Set(Array.from({ length: 300 }, (_, random) => orderFor(days, random, land)[0]).flatMap((order) => Object.entries(order).filter(([, n]) => n > 0).map(([dish]) => dish)));
    expect(seen(NO_LAND, 20).has("skillet")).toBe(false);
    expect(seen({ ...NO_LAND, west: true }, 20).has("skillet")).toBe(true);
    expect(seen({ ...NO_LAND, west: true }, 11).has("feast")).toBe(false);
    expect(seen({ ...NO_LAND, west: true }, 12).has("feast")).toBe(true);
  });
});

describe("a special order", () => {
  const special: Special = { customer: "Old Tom", wish: "fine", order: { ...NO_DISHES, pie: 2 }, gift: { kind: "blueprint", blueprint: "rapid" }, spoiled: false };
  const day = (farm: Partial<Farm> = {}) => testWorld({ farm: { phase: "day", day: 5, order: { ...NO_DISHES, soup: 2 }, special, ...farm } });

  test("is offered from day three", () => {
    expect(specialFor(testWorld().farm, SPECIAL.fromDay - 1, 7)[0]).toBeNull();
    expect(specialFor(testWorld().farm, SPECIAL.fromDay, 7)[0]).toMatchObject({ spoiled: false });
  });

  test("taken, its order changes places with the regular one, and back again; not once a dish is in the crate", () => {
    const taken = applyAction(day(), 0, { type: "chooseOrder", special: true });
    expect(taken.farm).toMatchObject({ takingSpecial: true, order: special.order, special: { order: { ...NO_DISHES, soup: 2 } } });
    expect(applyAction(taken, 1, { type: "chooseOrder", special: false }).farm.order).toEqual({ ...NO_DISHES, soup: 2 });
    expect(applyAction(day({ crate: { ...NO_DISHES, soup: 1 } }), 0, { type: "chooseOrder", special: true }).farm.takingSpecial).toBe(false);
  });

  test("met with its wish, pays half its worth again and brings its gift", () => {
    const met = day({ takingSpecial: true, order: special.order, crate: special.order, money: 0 });
    const after = sendVanOff(met).farm;
    expect(after.money).toBe(Math.round(2 * DISHES.pie.price * (SPECIAL.pay - 1)));
    expect(after.report.orderMet).toBe(true);
  });

  test("a weapon blueprint as a gift goes to both seats, earned together; any other to the farm", () => {
    const met = (gift: Special["gift"]) => sendVanOff(day({ takingSpecial: true, order: special.order, crate: special.order, special: { ...special, gift } })).farm;
    const weapon = met({ kind: "blueprint", blueprint: "rapid" });
    expect([weapon.blueprints, weapon.outfit.blueprints, weapon.second.outfit.blueprints]).toEqual([[], ["rapid"], ["rapid"]]);
    const kitchen = met({ kind: "blueprint", blueprint: "bigPot" });
    expect([kitchen.blueprints, kitchen.outfit.blueprints, kitchen.second.outfit.blueprints]).toEqual([["bigPot"], [], []]);
  });

  test("a wish for it by noon needs the van to come early, before the middle of the day", () => {
    const early = { ...special, wish: "early" } as const;
    const vanAt = (vanComes: number | null) => isWishMet(day({ special: early, report: { ...testWorld().farm.report, vanComes } }).farm);
    expect(vanAt(null)).toBe(false);
    expect(vanAt(VAN_ARRIVES)).toBe(false);
    expect(vanAt(DAY_SECONDS / 2)).toBe(true);
  });

  test("a dish of plain crops spoils the wish: no pay, no gift, and the streak ends", () => {
    const spoiled = day({ takingSpecial: true, order: special.order, crate: special.order, money: 0, streak: 2, special: { ...special, spoiled: true } });
    const after = sendVanOff(spoiled).farm;
    expect(after).toMatchObject({ money: 0, blueprints: [], outfit: { blueprints: [] }, streak: 0, report: { orderMet: false } });
  });
});

test("every third full order in a row brings a raise and a blueprint in turn", () => {
  const farm = testWorld().farm;
  const first = streakReward(farm);
  expect(first.farm.raises).toBe(farm.raises + 1);
  const second = streakReward(first.farm);
  expect(second.farm.raises).toBe(first.farm.raises);
  expect(ownedByBoth(second.farm)).toHaveLength(1);
});
