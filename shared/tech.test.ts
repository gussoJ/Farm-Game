import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { squareAt, tileCenter } from "./field";
import { stoveStage } from "./kitchen";
import { EMPTY_TILE, type TechId } from "./state";
import { heatPot, sprinkledTiles, techTier } from "./tech";
import { aStructure, bareFarm, playerIn, run, testWorld } from "./testWorld";
import { CAN_USES, COOK_SECONDS, DONE_SECONDS, FIELD_COLUMNS, QUICK_STOVE_SPEED, TECH, TILE_SIZE, WARNING_SECONDS, WELL } from "./tuning";

const none = { bigCan: 0, quickStove: 0, sprinkler: 0, turret: 0 };
const IDS = Object.keys(TECH) as TechId[];
const morning = (money: number, tech = none) => testWorld({ farm: { phase: "morning", secondsLeft: 0, money, tech } });

describe("buying tech", () => {
  test.each(IDS)("%s costs its price, and no more can be bought than its limit", (tech) => {
    let now = morning(10_000);
    for (let count = 1; count <= TECH[tech].limit; count += 1) {
      now = applyAction(now, 1, { type: "buyTech", tech });
      expect(now.farm).toMatchObject({ money: 10_000 - count * TECH[tech].price, tech: { [tech]: count } });
      expect(now.events.at(-1)).toEqual({ type: "boughtTech", slot: 1, tech });
    }

    expect(applyAction(now, 0, { type: "buyTech", tech })).toBe(now);
  });

  test("is only possible in the morning, with enough money", () => {
    const poor = morning(TECH.turret.price - 1);
    expect(applyAction(poor, 0, { type: "buyTech", tech: "turret" })).toBe(poor);

    const day = testWorld({ farm: { money: 10_000 } });
    expect(applyAction(day, 0, { type: "buyTech", tech: "turret" })).toBe(day);
  });

  test("the first one brings the farm to tier one", () => {
    expect(techTier({ tech: none })).toBe(0);
    for (const id of IDS) expect(techTier({ tech: { ...none, [id]: 1 } })).toBe(1);
  });
});

test("the Big Watering Can holds twice as much", () => {
  const atWell = testWorld({ farm: { tech: { ...none, bigCan: 1 } }, one: { ...WELL, water: CAN_USES } });

  const after = applyAction(atWell, 0, { type: "interact", down: true, tile: null, dish: null });

  expect(playerIn(after, 0).water).toBe(CAN_USES * 2);
});

test("the Big Watering Can comes full, for both players", () => {
  const after = applyAction(morning(10_000), 0, { type: "buyTech", tech: "bigCan" });

  expect(after.players.map(({ water }) => water)).toEqual([CAN_USES * 2, CAN_USES * 2]);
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
  const growing = { crop: "carrot", grown: 0, watered: false } as const;

  test("reaches nine tiles in the middle of the field, and never wraps around its edge", () => {
    const tiles = bareFarm().tiles.length;

    expect(sprinkledTiles(squareOf(FIELD_COLUMNS + 1), tiles)).toEqual([0, 1, 2, 6, 7, 8, 12, 13, 14]);
    expect(sprinkledTiles(squareOf(FIELD_COLUMNS - 1), tiles)).toEqual([4, 5, 10, 11]);
    expect(sprinkledTiles(squareAt({ x: 0, z: 2 - 4 * TILE_SIZE }) ?? -1, tiles)).toEqual([]);
  });

  const sprinkled = () => {
    const farm = {
      phase: "morning" as const,
      secondsLeft: 0,
      tech: { ...none, sprinkler: 1 },
      structures: [aStructure({ kind: "sprinkler", square: squareOf(7), hp: 0 })],
      tiles: bareFarm().tiles.map((tile, index) => (index === 7 || index === 10 ? growing : tile)),
    };
    return run(testWorld({ farm, one: { ready: true }, two: { ready: true } }), 0.05);
  };

  test("waters everything in reach as the day begins, so it grows overnight", () => {
    const day = sprinkled();
    expect(day.farm.tiles[7]?.watered).toBe(true);
    expect(day.farm.tiles[10]?.watered).toBe(false);
    expect(day.events).toContainEqual({ type: "sprinkled", square: squareOf(7) });

    const next = run({ ...day, farm: { ...day.farm, phase: "night", secondsLeft: 0.01 } }, 0.05);
    expect(next.farm.tiles[7]).toEqual({ ...growing, grown: 1 });
    expect(next.farm.tiles[10]).toEqual(growing);
  });

  test("also waters what is planted there later that day, but bare soil is dry again by morning", () => {
    const day = sprinkled();
    const at = { ...day, players: day.players.map((player) => ({ ...player, ...tileCenter(1) })) };

    const planted = applyAction(at, 0, { type: "use", tool: "seeds", tile: 1, crop: "carrot" });
    expect(planted.farm.tiles[1]).toEqual({ ...growing, watered: true });

    const next = run({ ...planted, farm: { ...planted.farm, phase: "night", secondsLeft: 0.01 } }, 0.05);
    expect(next.farm.tiles[1]?.grown).toBe(1);
    expect(next.farm.tiles[2]).toEqual(EMPTY_TILE);
  });
});
