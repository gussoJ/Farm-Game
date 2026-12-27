import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { orderFor, payRate, vanIsHere } from "./economy";
import { isReady } from "./field";
import { type DishCounts, type Farm, newFarm, NO_SEEDS, total } from "./state";
import { run, testWorld } from "./testWorld";
import {
  CROPS,
  DAY_SECONDS,
  DISH_FROM_DAY,
  DISHES,
  FIELD_COLUMNS,
  FIELD_ROWS,
  FINDS,
  FREE_SEEDS,
  KITCHEN,
  MAX_ORDER,
  MAX_RAISES,
  PAY_FALL_SECONDS,
  PAY_FLOOR,
  START_SEEDS,
  START_TOMATO_SEEDS,
  VAN_ARRIVES,
} from "./tuning";

const AT_ARRIVAL = DAY_SECONDS - VAN_ARRIVES;
const none: DishCounts = { soup: 0, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 };
const deliver = { type: "interact", down: true, tile: null, dish: null } as const;
const soupInHand = { x: KITCHEN.crate.x, z: KITCHEN.crate.z + 0.9, carrying: { dish: "soup", cooked: true } } as const;

/** One tick before the van arrives. */
const vanSoon = (farm: Partial<Farm>) => testWorld({ farm: { secondsLeft: AT_ARRIVAL + 0.01, money: 0, ...farm } });
/** One tick before the day ends. */
const dayEnds = (farm: Partial<Farm>) => run(testWorld({ farm: { secondsLeft: 0.01, ...farm } }), 0.1).farm;

describe("what the van pays", () => {
  test("is full until it arrives, then falls evenly to half over ninety seconds", () => {
    expect(payRate(DAY_SECONDS)).toBe(1);
    expect(payRate(AT_ARRIVAL)).toBe(1);
    expect(payRate(AT_ARRIVAL - PAY_FALL_SECONDS / 2)).toBeCloseTo(0.75);
    expect(payRate(AT_ARRIVAL - PAY_FALL_SECONDS)).toBeCloseTo(PAY_FLOOR);
    expect(vanIsHere({ phase: "day", secondsLeft: AT_ARRIVAL })).toBe(true);
    expect(vanIsHere({ phase: "day", secondsLeft: AT_ARRIVAL + 1 })).toBe(false);
    expect(vanIsHere({ phase: "night", secondsLeft: 10 })).toBe(false);
  });

  test("arrives with full pay for the crate, plus a fifth of the order as a tip when all of it is there", () => {
    const order = { soup: 2, sauce: 1, pie: 0, stew: 0, skillet: 0, feast: 0 };
    const crate = { soup: 3, sauce: 1, pie: 0, stew: 0, skillet: 0, feast: 0 };

    const { farm, events } = run(vanSoon({ order, crate }), 0.1);

    const full = 3 * DISHES.soup.price + DISHES.sauce.price;
    const tip = 0.2 * (2 * DISHES.soup.price + DISHES.sauce.price);
    expect(farm.money).toBe(full + tip);
    expect(farm.report).toMatchObject({ earned: full, tips: tip });
    expect(events).toContainEqual({ type: "vanArrived", paid: full, tip });
  });

  test("gives no tip when a single dish is missing", () => {
    const { farm } = run(vanSoon({ order: { soup: 2, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 }, crate: { soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 } }), 0.1);

    expect(farm.money).toBe(DISHES.soup.price);
    expect(farm.report.tips).toBe(0);
  });

  test("pays only once for what was in the crate", () => {
    const paid = run(vanSoon({ order: none, crate: { soup: 2, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 } }), 0.1);

    expect(run(paid, 20).farm.money).toBe(paid.farm.money);
  });

  test("never comes back to pay again once it has left, even if a saved clock puts it on the road again", () => {
    const crate = { soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 };
    const report = { ...testWorld().farm.report, vanComes: 40, orderMet: true };
    const beforeIt = testWorld({ farm: { order: crate, crate, report, money: 0, secondsLeft: DAY_SECONDS - 39.5 } });
    const twiceRung = { ...beforeIt, players: beforeIt.players.map((each) => ({ ...each, ready: true })) };

    expect(run(beforeIt, 1).farm.money).toBe(0);
    expect(run(twiceRung, 0.1).farm.money).toBe(0);
  });

  test("pays late dishes as they are delivered, at the rate of that moment", () => {
    const halfway = AT_ARRIVAL - PAY_FALL_SECONDS / 2;
    const late = testWorld({ farm: { secondsLeft: halfway, money: 0 }, one: soupInHand });

    const after = applyAction(late, 0, deliver);

    expect(after.farm.money).toBe(15);
    expect(after.events).toContainEqual({ type: "delivered", slot: 0, dish: "soup", paid: 15, worth: 15 });
  });

  test("early dishes wait in the crate and are not paid yet", () => {
    const after = applyAction(testWorld({ farm: { money: 0 }, one: soupInHand }), 0, deliver);

    expect(after.farm.money).toBe(0);
    expect(after.events).toContainEqual({ type: "delivered", slot: 0, dish: "soup", paid: 0, worth: DISHES.soup.price });
  });

  test("every raise adds a tenth to the base price", () => {
    const { farm } = run(vanSoon({ order: none, crate: { soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 }, raises: 3 }), 0.1);

    expect(farm.report.earned).toBe(26);
  });
});

describe("the streak", () => {
  const order = { soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 };
  const met = { order, crate: { soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 } };
  const missed = { order, crate: none };

  test("grows with each full order, even when it was finished late", () => {
    expect(dayEnds({ ...met, streak: 0 })).toMatchObject({ streak: 1, raises: 0, report: { orderMet: true } });
  });

  test("three in a row earn a raise and start the count again", () => {
    expect(dayEnds({ ...met, streak: 2, raises: 1 })).toMatchObject({ streak: 0, raises: 2 });
  });

  test("a missed order resets the count but never takes a raise away", () => {
    expect(dayEnds({ ...missed, streak: 2, raises: 2 })).toMatchObject({ streak: 0, raises: 2, report: { orderMet: false } });
  });

  test("raises stop at the cap", () => {
    expect(dayEnds({ ...met, streak: 2, raises: MAX_RAISES }).raises).toBe(MAX_RAISES);
  });
});

test("when the day ends, everything left in the kitchen is gone and pays nothing", () => {
  const before = testWorld({
    farm: { secondsLeft: 0.01, money: 7, crate: none, stoves: [{ dish: "pie", seconds: 13 }, null] },
    one: { carrying: { dish: "soup", cooked: true } },
    two: { chopping: { dish: "soup", seconds: 1 } },
  });

  const after = run(before, 0.1);

  expect(after.farm).toMatchObject({ phase: "dusk", money: 7, stoves: [null, null, null], crate: none });
  expect(after.players.map(({ carrying, chopping }) => ({ carrying, chopping }))).toEqual([
    { carrying: null, chopping: null },
    { carrying: null, chopping: null },
  ]);
});

describe("orders", () => {
  const size = (order: DishCounts) => Object.values(order).reduce((sum, count) => sum + count, 0);

  test("start with one soup, grow gently, and never pass the cap", () => {
    expect(orderFor(1, 5)[0]).toEqual({ soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 });
    let previous = 0;
    for (let day = 1; day <= 40; day += 1) {
      const total = size(orderFor(day, day * 17)[0]);
      expect(total).toBeGreaterThanOrEqual(previous);
      expect(total - previous).toBeLessThanOrEqual(1);
      expect(total).toBeLessThanOrEqual(MAX_ORDER);
      previous = total;
    }
    expect(previous).toBe(MAX_ORDER);
  });

  test("never ask for more than three quarters of what the whole field can grow", () => {
    const tiles = FIELD_COLUMNS * FIELD_ROWS;
    // A crop that takes three days keeps three tiles busy for each one harvested per day.
    const tilesFor = (order: DishCounts) =>
      (Object.keys(order) as (keyof DishCounts)[]).reduce((sum, dish) => {
        const perDish = (Object.entries(DISHES[dish].needs) as [keyof typeof CROPS, number][]).reduce(
          (tilesUsed, [crop, count]) => tilesUsed + CROPS[crop].days * count,
          0,
        );
        return sum + order[dish] * perDish;
      }, 0);

    for (let day = 1; day <= 60; day += 1) {
      for (let random = 0; random < 20; random += 1) expect(tilesFor(orderFor(day, random)[0])).toBeLessThanOrEqual(tiles * 0.75);
    }
  });

  test("a new farm has finds to pick up on day 1, and tomato seeds so carrots can have the neighbor they like", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const farm = newFarm(seed);
      expect(farm.finds.length).toBeGreaterThanOrEqual(FINDS.least);
      expect(farm.finds.length).toBeLessThanOrEqual(FINDS.most);
      expect(farm.finds.every(({ id }) => id < farm.nextId)).toBe(true);
      expect(farm.seeds).toMatchObject({ carrot: START_SEEDS, tomato: START_TOMATO_SEEDS });
    }
    expect(START_TOMATO_SEEDS).toBeGreaterThan(0);
  });

  test("the row a new farm starts with is enough for the second day's order", () => {
    let farm = newFarm(1);
    expect(total(farm.order)).toBe(1);
    // Day 1: water the row that is already growing. Day 2: harvest it.
    farm = run(testWorld({ farm: { ...farm, phase: "night", secondsLeft: 0.01, tiles: farm.tiles.map((tile) => (tile.crop ? { ...tile, watered: true } : tile)) } }), 0.1).farm;
    expect(farm.tiles.filter(isReady).length).toBeGreaterThanOrEqual(farm.order.soup * DISHES.soup.needs.carrot);
  });

  test("never ask for a dish before its crop can be grown, and ask for each dish eventually", () => {
    const seen = new Set<string>();
    for (let random = 0; random < 200; random += 1) {
      for (let day = 1; day <= 12; day += 1) {
        const [order] = orderFor(day, random);
        for (const [dish, from] of Object.entries(DISH_FROM_DAY) as [keyof DishCounts, number][]) {
          if (order[dish] > 0) seen.add(dish);
          if (day < from) expect(order[dish]).toBe(0);
        }
      }
    }
    expect([...seen].sort()).toEqual(["pie", "sauce", "soup", "stew"]);
  });

  test("never ask for a dish sooner than its crop can ripen when bought on the second morning", () => {
    for (const dish of ["sauce", "pie"] as const) {
      const slowest = Math.max(...(Object.keys(DISHES[dish].needs) as (keyof typeof CROPS)[]).map((crop) => CROPS[crop].days));
      expect(DISH_FROM_DAY[dish]).toBeGreaterThanOrEqual(2 + slowest);
    }
  });

  test("a new one is ready each morning, and stays the same all day", () => {
    const morning = run(testWorld({ farm: { phase: "night", secondsLeft: 0.01, day: 8 } }), 0.1);
    expect(size(morning.farm.order)).toBeGreaterThan(1);

    const ready = applyAction(applyAction(morning, 0, { type: "ready", ready: true }), 1, { type: "ready", ready: true });
    expect(run(ready, 5).farm).toMatchObject({ phase: "day", order: morning.farm.order, crate: none });
  });
});

describe("the shop", () => {
  const morning = (money: number) => testWorld({ farm: { phase: "morning", secondsLeft: 0, money } });

  test("sells seeds from the shared purse", () => {
    const before = morning(50);
    const after = applyAction(before, 1, { type: "buy", crop: "pumpkin", count: 3 });

    expect(after.farm.money).toBe(50 - 3 * CROPS.pumpkin.seedPrice);
    expect(after.farm.seeds.pumpkin).toBe(before.farm.seeds.pumpkin + 3);
    expect(after.events).toContainEqual({ type: "bought", slot: 1, crop: "pumpkin", count: 3 });
  });

  test("never lets money go below zero, even when both players buy at once", () => {
    const buy = { type: "buy", crop: "pumpkin", count: 1 } as const;
    const after = applyAction(applyAction(morning(CROPS.pumpkin.seedPrice), 0, buy), 1, buy);

    expect(after.farm.money).toBe(0);
    expect(after.farm.seeds.pumpkin).toBe(1);
  });

  test.each([0, -1, 1.5, NaN, Infinity, 1000])("refuses to sell %d seeds", (count) => {
    const before = morning(1_000_000);
    expect(applyAction(before, 0, { type: "buy", crop: "carrot", count })).toBe(before);
  });

  test("never sells mushroom seeds, which cost nothing and grow only in the woodland", () => {
    const before = morning(0);
    expect(applyAction(before, 0, { type: "buy", crop: "mushroom", count: 10 })).toBe(before);
  });

  test("stays open by day and at dusk, and is closed at night", () => {
    const buy = { type: "buy", crop: "carrot", count: 1 } as const;
    for (const phase of ["day", "dusk"] as const) {
      expect(applyAction(testWorld({ farm: { phase, money: 100 } }), 0, buy).farm.seeds.carrot).toBe(testWorld().farm.seeds.carrot + 1);
    }
    const night = testWorld({ farm: { phase: "night", money: 100 } });
    expect(applyAction(night, 0, buy)).toBe(night);
  });

  test("a farm with no money and no seeds still gets a few carrot seeds", () => {
    const broke = testWorld({ farm: { phase: "night", secondsLeft: 0.01, money: 0, seeds: NO_SEEDS } });

    expect(run(broke, 0.1).farm.seeds).toMatchObject({ carrot: FREE_SEEDS, tomato: 0, pumpkin: 0, mushroom: 0 });
  });
});
