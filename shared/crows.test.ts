import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { tileCenter } from "./field";
import { biggestWave, slugHp } from "./phases";
import { stepWorld } from "./simulation";
import type { Crow, Farm, World } from "./state";
import { aCrow, bareFarm, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { CROW, CROWS_FROM_DAY, FARM_HALF_SIZE, NIGHT_ENEMIES_PER_CROP, NIGHT_MAX_CROWS, NIGHT_SECONDS, PLAYER_MAX_HP, SLUG, TICK_HZ, WELL } from "./tuning";

const away = { x: 11, z: 11 };
const planted = (count: number): Farm["tiles"] => bareFarm().tiles.map((tile, index) => (index < count ? { ...tile, crop: "carrot", grown: 1 } : tile));
const haunted = (crow: Partial<Crow>, crops = 3) =>
  testWorld({ farm: { ...QUIET_NIGHT, tiles: planted(crops), crows: [aCrow({ x: -12, z: -12, ...crow })] }, one: away, two: away });
const crowIn = (world: World): Crow => {
  const [crow] = world.farm.crows;
  if (!crow) throw new Error("no crow");
  return crow;
};
/** Every tick of the next `seconds`. */
function film(start: World, seconds: number): readonly World[] {
  const frames = [start];
  for (let tick = 0; tick < seconds * TICK_HZ; tick += 1) frames.push(stepWorld(frames.at(-1) ?? start, 1 / TICK_HZ));
  return frames;
}

describe("a crow", () => {
  test("flies straight over the well, lands on a crop, eats it faster than a slug, and leaves for good", () => {
    const start = haunted({ x: 2 * WELL.x - tileCenter(0).x, z: 2 * WELL.z - tileCenter(0).z });
    const frames = film(start, 20);

    const overWell = frames.some(({ farm }) => farm.crows.some((crow) => Math.hypot(crow.x - WELL.x, crow.z - WELL.z) < 0.9 && crow.height === CROW.height));
    expect(overWell).toBe(true);
    const eating = frames.filter(({ farm }) => (farm.crows[0]?.eating ?? 0) > 0);
    expect(eating.every(({ farm }) => farm.crows[0]?.height === 0)).toBe(true);
    expect(eating.length / TICK_HZ).toBeCloseTo(CROW.eatSeconds, 0);
    expect(CROW.eatSeconds).toBeLessThan(SLUG.eatSeconds);
    expect(frames.at(-1)?.farm).toMatchObject({ crows: [], report: { eaten: 1 } });
  });

  test("flees off the farm when hit, waits, and comes back for its crop", () => {
    const meal = tileCenter(0);
    const eating = haunted({ ...meal, height: 0, eating: CROW.eatSeconds - 0.5 });
    const armed = { ...eating, players: eating.players.map((player) => (player.slot === 0 ? { ...player, x: meal.x + 3, z: meal.z, angle: Math.PI, tool: "shooter" as const } : player)) };

    const hit = run(applyAction(applyAction(armed, 0, { type: "shoot", down: true }), 0, { type: "shoot", down: false }), 0.3);
    expect(crowIn(hit)).toMatchObject({ hp: CROW.hp - 5, eating: 0 });
    expect(crowIn(hit).scared).toBeGreaterThan(0);

    const gone = run(hit, CROW.scaredSeconds - 1);
    const { x, z } = crowIn(gone);
    expect(Math.max(Math.abs(x), Math.abs(z))).toBeGreaterThan(FARM_HALF_SIZE);
    expect(gone.farm.report.eaten).toBe(0);

    expect(run(gone, 12).farm.report.eaten).toBe(1);
  });

  test("does not bother players, and waits outside while there is nothing to eat", () => {
    const start = haunted({ x: 0, z: 0 }, 0);

    const after = run({ ...start, players: start.players.map((player) => ({ ...player, x: 0, z: 0 })) }, 10);

    expect(playerIn(after, 0).hp).toBe(PLAYER_MAX_HP);
    expect(Math.max(Math.abs(crowIn(after).x), Math.abs(crowIn(after).z))).toBeCloseTo(FARM_HALF_SIZE + CROW.hideDistance);
    expect(run(after, 1).farm.crows[0]).toBe(after.farm.crows[0]);
  });
});

describe("a night's enemies", () => {
  const count = (day: number, crops: number, tech: Farm["tech"] = bareFarm().tech) => {
    const dusk = testWorld({ farm: { phase: "dusk", secondsLeft: 0.01, day, tiles: planted(crops), tech }, one: away, two: away });
    const { slugsToCome, crowsToCome } = run(dusk, 0.05).farm;
    return { slugs: slugsToCome, crows: crowsToCome };
  };
  const turrets = { bigCan: 0, quickStove: 0, sprinkler: 0, turret: 2 };

  test("include crows every night from day three on, even on a nearly empty farm", () => {
    for (let day = 1; day <= 40; day += 1) {
      for (const crops of [0, 1, 6, 24]) {
        if (day < CROWS_FROM_DAY) expect(count(day, crops).crows).toBe(0);
        else expect(count(day, crops).crows).toBeGreaterThan(0);
      }
    }
  });

  test("never outnumber two for every three crops, however late or well equipped the farm is", () => {
    for (let day = 1; day <= 40; day += 1) {
      for (let crops = 3; crops <= 24; crops += 1) {
        const { slugs, crows } = count(day, crops, turrets);
        expect(slugs + crows).toBeLessThanOrEqual(crops * NIGHT_ENEMIES_PER_CROP);
        expect(slugs).toBeGreaterThanOrEqual(crows);
      }
    }
  });

  test("grow gently: from one night to the next at most two slugs, one crow and a little health more", () => {
    const { tech } = bareFarm();
    for (let day = 1; day < 40; day += 1) {
      const [today, tomorrow] = [biggestWave({ day, tech }), biggestWave({ day: day + 1, tech })];
      for (const [before, after, most] of [
        [today.slugs, tomorrow.slugs, 2],
        [today.crows, tomorrow.crows, 1],
        [slugHp({ day, tech }), slugHp({ day: day + 1, tech }), 2],
      ] as const) {
        expect(after - before).toBeGreaterThanOrEqual(0);
        expect(after - before).toBeLessThanOrEqual(most);
      }
    }
    expect(biggestWave({ day: 100, tech }).crows).toBe(NIGHT_MAX_CROWS);
    expect(slugHp({ day: 100, tech })).toBe(SLUG.maxHp);
  });

  test("are a little harder once the farm has tech", () => {
    const { tech } = bareFarm();
    expect(biggestWave({ day: 4, tech: turrets }).slugs).toBeGreaterThan(biggestWave({ day: 4, tech }).slugs);
    expect(slugHp({ day: 4, tech: turrets })).toBeGreaterThan(slugHp({ day: 4, tech }));
  });

  test("have all arrived before the night ends", () => {
    const dusk = testWorld({ farm: { phase: "dusk", secondsLeft: 0.01, day: 12, tiles: planted(24) }, one: away, two: away });
    const expected = count(12, 24);
    const seen = { slugs: new Set<number>(), crows: new Set<number>() };
    for (const { farm } of film(run(dusk, 0.05), NIGHT_SECONDS - 1)) {
      for (const { id } of farm.slugs) seen.slugs.add(id);
      for (const { id } of farm.crows) seen.crows.add(id);
    }

    expect({ slugs: seen.slugs.size, crows: seen.crows.size }).toEqual(expected);
  });
});
