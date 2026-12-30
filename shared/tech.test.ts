import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { squareAt, squareCenter, tileCenter } from "./field";
import { stoveStage } from "./kitchen";
import { EMPTY_TILE, type TechId, NO_TECH } from "./state";
import { heatPot, nextPrice, sprinkledTiles, techTier } from "./tech";
import { aStructure, bareFarm, playerIn, run, testWorld } from "./testWorld";
import { CAN_USES, COOK_SECONDS, DONE_SECONDS, QUICK_STOVE_SPEED, SOIL, TECH, TURRET_CEILING, TURRET_PURSE, WARNING_SECONDS, WELL } from "./tuning";

const none = NO_TECH;
const IDS = Object.keys(TECH) as TechId[];
/** A morning late enough for everything to be on sale, with the material a first one costs. */
const morning = (money: number, tech = none, day = 30) => testWorld({ farm: { phase: "morning", secondsLeft: 0, day, money, tech, materials: { slime: 3, feathers: 3, shell: 3 } } });
/** What has no limit: the next one only costs more. */
const BUILT = ["sprinkler", "turret", "mortarTurret", "boltThrower", "crowRattle"] as const;

describe("what the next one costs", () => {
  // docs/PHASE17.md, section 2, row by row: the next one for a farm that owns 0 to 9 already.
  test.each([
    ["turret", [375, 375, 430, 495, 570, 655, 755, 865, 1000, 1145]],
    ["sprinkler", [500, 500, 575, 660, 760, 875, 1005, 1155, 1330, 1530]],
    ["mortarTurret", [500, 575, 660, 760, 875, 1005, 1155, 1330, 1530, 1760]],
    ["boltThrower", [450, 520, 595, 685, 785, 905, 1040, 1195, 1375, 1585]],
    ["crowRattle", [275, 315, 365, 420, 480, 555, 635, 730, 840, 965]],
  ] as const)("the %s, for a farm that owns 0 to 9: %j", (id, prices) => {
    expect(prices.map((_, owned) => nextPrice(id, owned))).toEqual(prices);
  });

  test("the twentieth scarecrow turret costs 4,640 and the thirtieth 18,775, each dearer than the one before", () => {
    const prices = Array.from({ length: 30 }, (_, owned) => nextPrice("turret", owned));

    expect([prices[19], prices[29]]).toEqual([4640, 18_775]);
    expect(prices.slice(2).every((price, index) => price > (prices[index + 1] ?? 0))).toBe(true);
  });

  test("the first and the second scarecrow turret and sprinkler cost what they always did", () => {
    expect([nextPrice("turret", 0), nextPrice("turret", 1)]).toEqual([TECH.turret.price, TECH.turret.price]);
    expect([nextPrice("sprinkler", 0), nextPrice("sprinkler", 1)]).toEqual([TECH.sprinkler.price, TECH.sprinkler.price]);
  });

  test("the big can and the quick stove cost their one price", () => {
    expect([nextPrice("bigCan", 0), nextPrice("quickStove", 0)]).toEqual([TECH.bigCan.price, TECH.quickStove.price]);
    // The second seat's can is asked for while the first seat's is counted.
    expect(nextPrice("bigCan", 1)).toBe(TECH.bigCan.price);
  });
});

// docs/PHASE17.md, section 1: the rule for prices. No farm is refused a turret, so the prices alone keep it under what the game can carry.
describe("the prices against the ceiling", () => {
  const TURRETS = ["turret", "mortarTurret", "boltThrower", "crowRattle"] as const;
  /** How many of each a farm ends with that spends this much on turrets, always on the cheapest next one. */
  const boughtWith = (purse: number) => {
    let [left, owned] = [purse, { turret: 0, mortarTurret: 0, boltThrower: 0, crowRattle: 0 }];
    // No more turns than coins, so a price that is no number ends the sum and does not hang it.
    for (let turn = 0; turn < purse; turn += 1) {
      const cheapest = TURRETS.reduce((best, each) => (nextPrice(each, owned[each]) < nextPrice(best, owned[best]) ? each : best));
      const price = nextPrice(cheapest, owned[cheapest]);
      if (!(price <= left)) return owned;
      [left, owned] = [left - price, { ...owned, [cheapest]: owned[cheapest] + 1 }];
    }
    return owned;
  };
  const count = (owned: Readonly<Record<string, number>>) => Object.values(owned).reduce((sum, each) => sum + each, 0);

  test("a farm that puts 30,000 into turrets, always the cheapest next, ends with 39", () => {
    expect(TURRET_PURSE).toBe(30_000);
    expect(boughtWith(TURRET_PURSE)).toEqual({ turret: 11, mortarTurret: 8, boltThrower: 8, crowRattle: 12 });
    expect(count(boughtWith(TURRET_PURSE))).toBe(39);
  });

  test("and that is no more than the ceiling", () => {
    expect(count(boughtWith(TURRET_PURSE))).toBeLessThanOrEqual(TURRET_CEILING);
  });

  test("twice the money buys 16 more, not twice as many", () => {
    expect(count(boughtWith(TURRET_PURSE * 2))).toBe(55);
  });
});

describe("buying tech", () => {
  test("the quick stove costs its price, and the farm can own one", () => {
    const bought = applyAction(morning(10_000), 1, { type: "buyTech", tech: "quickStove" });

    expect(bought.farm).toMatchObject({ money: 10_000 - TECH.quickStove.price, tech: { quickStove: 1 } });
    expect(bought.events.at(-1)).toEqual({ type: "boughtTech", slot: 1, tech: "quickStove" });
    expect(applyAction(bought, 0, { type: "buyTech", tech: "quickStove" })).toBe(bought);
  });

  test.each(BUILT)("the %s is never refused for its number: each next one costs what the table says", (tech) => {
    let now = morning(1_000_000);
    for (let owned = 0; owned < 12; owned += 1) {
      const before = now.farm.money;
      now = applyAction(now, 1, { type: "buyTech", tech });
      expect(now.farm).toMatchObject({ money: before - nextPrice(tech, owned), tech: { [tech]: owned + 1 } });
      expect(now.events.at(-1)).toEqual({ type: "boughtTech", slot: 1, tech });
    }
  });

  test("the thirtieth scarecrow turret is sold to a farm that can pay for it, and not for one coin less", () => {
    const owning = { ...none, turret: 29 };

    expect(applyAction(morning(18_775, owning), 0, { type: "buyTech", tech: "turret" }).farm).toMatchObject({ money: 0, tech: { turret: 30 } });
    const poor = morning(18_774, owning);
    expect(applyAction(poor, 0, { type: "buyTech", tech: "turret" })).toBe(poor);
  });

  test("a farm that had its two turrets before the cap went pays the table's price for the third", () => {
    const old = morning(430, { ...none, turret: 2 });

    expect(applyAction(old, 0, { type: "buyTech", tech: "turret" }).farm).toMatchObject({ money: 0, tech: { turret: 3 } });
  });

  test.each([
    ["mortarTurret", "slime", 11],
    ["boltThrower", "shell", 14],
    ["crowRattle", "feathers", 18],
  ] as const)("the first %s also costs 3 %s, the next ones money alone, and none is sold before round %i", (tech, material, round) => {
    const buy = { type: "buyTech", tech } as const;
    const early = morning(10_000, none, round - 1);
    expect(applyAction(early, 0, buy)).toBe(early);

    const rich = morning(10_000, none, round);
    const short = { ...rich, farm: { ...rich.farm, materials: { ...rich.farm.materials, [material]: 2 } } };
    expect(applyAction(short, 0, buy)).toBe(short);

    const first = applyAction(rich, 0, buy);
    expect(first.farm).toMatchObject({ money: 10_000 - nextPrice(tech, 0), tech: { [tech]: 1 }, materials: { ...rich.farm.materials, [material]: 0 } });
    const second = applyAction(first, 0, buy);
    expect(second.farm).toMatchObject({ money: first.farm.money - nextPrice(tech, 1), tech: { [tech]: 2 }, materials: first.farm.materials });
  });

  test("needs enough money, and is not possible at night", () => {
    const poor = morning(TECH.turret.price - 1);
    expect(applyAction(poor, 0, { type: "buyTech", tech: "turret" })).toBe(poor);

    const night = testWorld({ farm: { phase: "night", money: 10_000 } });
    expect(applyAction(night, 0, { type: "buyTech", tech: "turret" })).toBe(night);
  });

  test("a turret bought by day can be placed at once", () => {
    const square = squareAt({ x: 0, z: -3 }) ?? -1;
    const beside = { x: squareCenter(square).x + 1.4, z: squareCenter(square).z };
    const day = testWorld({ farm: { money: 10_000, tech: none }, one: beside, two: { x: 11, z: 11 } });
    const bought = applyAction(day, 0, { type: "buyTech", tech: "turret" });
    const placed = applyAction(bought, 0, { type: "place", item: "turret", square });

    expect(bought.farm.tech.turret).toBe(1);
    expect(placed.farm.structures.some(({ kind }) => kind === "turret")).toBe(true);
  });

  test("the first one brings the farm to tier one, whichever seat bought it", () => {
    const { second } = bareFarm();
    expect(techTier({ tech: none, second })).toBe(0);
    for (const id of IDS) expect(techTier({ tech: { ...none, [id]: 1 }, second })).toBe(1);
    expect(techTier({ tech: none, second: { ...second, bigCan: 1 } })).toBe(1);
  });
});

test("the Big Watering Can holds twice as much", () => {
  const atWell = testWorld({ farm: { tech: { ...none, bigCan: 1 } }, one: { ...WELL, water: CAN_USES } });

  const after = applyAction(atWell, 0, { type: "interact", down: true, tile: null, dish: null });

  expect(playerIn(after, 0).water).toBe(CAN_USES * 2);
});

test("the Big Watering Can goes to the player who buys it, comes full for them only, and each seat can buy one", () => {
  const buy = { type: "buyTech", tech: "bigCan" } as const;
  const bought = applyAction(morning(10_000), 1, buy);

  expect(bought.farm).toMatchObject({ money: 10_000 - TECH.bigCan.price, tech: { bigCan: 0 }, second: { bigCan: 1 } });
  expect(bought.players.map(({ water }) => water)).toEqual([CAN_USES, CAN_USES * 2]);
  expect(applyAction(bought, 1, buy)).toBe(bought);
  expect(applyAction(bought, 0, buy).farm.tech.bigCan).toBe(1);
});

test("at the well only the owner of the Big Watering Can fills it twice as full", () => {
  const second = { ...bareFarm().second, bigCan: 1 };
  const atWell = testWorld({ farm: { tech: none, second }, one: { ...WELL, water: 0 }, two: { ...WELL, water: 0 } });
  const fill = (slot: 0 | 1) => playerIn(applyAction(atWell, slot, { type: "interact", down: true, tile: null, dish: null }), slot).water;

  expect([fill(0), fill(1)]).toEqual([CAN_USES, CAN_USES * 2]);
});

describe("the Quick Stove", () => {
  const quick = { ...none, quickStove: 1 };
  const secondsUntil = (stage: "done" | "warning" | null, tech: typeof none) => {
    let now = testWorld({ farm: { tech, stoves: [{ dish: "soup", seconds: 0 }, null] } });
    for (let passed = 0; passed < 60; passed += 0.05) {
      const pot = now.farm.stoves[0];
      if ((pot ? stoveStage(pot.seconds) : null) === stage) return passed;
      now = run(now, 0.05);
    }
    throw new Error(`never ${String(stage)}`);
  };

  test("cooks a quarter faster, and gives just as long to take the dish off", () => {
    expect(secondsUntil("done", none)).toBeCloseTo(COOK_SECONDS, 0);
    expect(secondsUntil("done", quick)).toBeCloseTo(COOK_SECONDS / QUICK_STOVE_SPEED, 0);
    expect(Math.abs(secondsUntil("warning", quick) - secondsUntil("done", quick) - DONE_SECONDS)).toBeLessThan(0.11);
    expect(Math.abs(secondsUntil(null, quick) - secondsUntil("warning", quick) - WARNING_SECONDS)).toBeLessThan(0.11);
  });

  test("heats the same in one long stretch as in many short ones, so clients can count along", () => {
    const pot = { dish: "pie", seconds: 0 } as const;
    let short = { ...pot, seconds: 0 };
    for (let tick = 0; tick < 300; tick += 1) short = { ...short, seconds: heatPot(short, 0.05, { tech: quick }).seconds };

    expect(heatPot(pot, 15, { tech: quick }).seconds).toBeCloseTo(short.seconds, 6);
  });
});

describe("the sprinkler", () => {
  const squareOf = (tile: number) => squareAt(tileCenter(tile)) ?? -1;
  const growing = { ...EMPTY_TILE, crop: "carrot", grown: 0, watered: false } as const;

  test("reaches nine tiles in the middle of a plot, and never past its edge", () => {
    const tiles = bareFarm().tiles.length;

    expect(sprinkledTiles(squareOf(5), tiles)).toEqual([0, 1, 2, 4, 5, 6, 8, 9, 10]);
    expect(sprinkledTiles(squareOf(3), tiles)).toEqual([2, 3, 6, 7]);
    expect(sprinkledTiles(squareAt({ x: 0, z: -0.7 }) ?? -1, tiles)).toEqual([]);
  });

  const sprinkled = () => {
    const farm = {
      phase: "morning" as const,
      secondsLeft: 0,
      tech: { ...none, sprinkler: 1 },
      structures: [aStructure({ kind: "sprinkler", square: squareOf(7), hp: 0 })],
      tiles: bareFarm().tiles.map((tile, index) => (index === 7 || index === 8 ? growing : tile)),
    };
    return run(testWorld({ farm, one: { ready: true }, two: { ready: true } }), 0.05);
  };

  test("waters everything in reach as the day begins, so it grows overnight", () => {
    const day = sprinkled();
    expect(day.farm.tiles[7]?.watered).toBe(true);
    expect(day.farm.tiles[8]?.watered).toBe(false);
    expect(day.events).toContainEqual({ type: "sprinkled", square: squareOf(7) });

    const next = run({ ...day, farm: { ...day.farm, phase: "night", secondsLeft: 0.01 } }, 0.05);
    expect(next.farm.tiles[7]).toEqual({ ...growing, grown: 1 });
    expect(next.farm.tiles[8]).toEqual({ ...growing, dry: true });
  });

  test("also waters what is planted there later that day, but bare soil is dry again by morning", () => {
    const day = sprinkled();
    const at = { ...day, players: day.players.map((player) => ({ ...player, ...tileCenter(2) })) };

    const planted = applyAction(at, 0, { type: "use", tool: "seeds", tile: 2, crop: "carrot" });
    expect(planted.farm.tiles[2]).toEqual({ ...growing, watered: true });

    const next = run({ ...planted, farm: { ...planted.farm, phase: "night", secondsLeft: 0.01 } }, 0.05);
    expect(next.farm.tiles[2]?.grown).toBe(1);
    expect(next.farm.tiles[3]).toEqual({ ...EMPTY_TILE, soil: SOIL.start + SOIL.rest });
  });
});
