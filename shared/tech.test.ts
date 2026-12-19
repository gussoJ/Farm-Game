import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { squareAt, squareCenter, tileCenter } from "./field";
import { stoveStage } from "./kitchen";
import { EMPTY_TILE, type TechId } from "./state";
import { heatPot, sprinkledTiles, techTier } from "./tech";
import { aStructure, bareFarm, playerIn, run, testWorld } from "./testWorld";
import { CAN_USES, COOK_SECONDS, DONE_SECONDS, QUICK_STOVE_SPEED, SOIL, TECH, WARNING_SECONDS, WELL } from "./tuning";

const none = { bigCan: 0, quickStove: 0, sprinkler: 0, turret: 0 };
const IDS = Object.keys(TECH) as TechId[];
const morning = (money: number, tech = none) => testWorld({ farm: { phase: "morning", secondsLeft: 0, money, tech } });

describe("buying tech", () => {
  test.each(IDS.filter((id) => id !== "bigCan"))("%s costs its price, and no more can be bought than its limit", (tech) => {
    let now = morning(10_000);
    for (let count = 1; count <= TECH[tech].limit; count += 1) {
      now = applyAction(now, 1, { type: "buyTech", tech });
      expect(now.farm).toMatchObject({ money: 10_000 - count * TECH[tech].price, tech: { [tech]: count } });
      expect(now.events.at(-1)).toEqual({ type: "boughtTech", slot: 1, tech });
    }

    expect(applyAction(now, 0, { type: "buyTech", tech })).toBe(now);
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
