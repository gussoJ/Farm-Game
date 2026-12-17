import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { tileCenter } from "./field";
import { enemiesTonight, slugHp, slugSpeed, slugWave } from "./phases";
import { stepWorld } from "./simulation";
import type { Crow, Farm, Slug, World } from "./state";
import { aCrow, aSlug, bareFarm, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { CROW, CROWS_FROM_DAY, DAWN_AFTER_LAST, FARM_HALF_SIZE, MAX_SLUG_WAVE, NIGHT_DAYS_PER_TIER, NIGHT_ENEMIES_PER_CROP, NIGHT_LULL_SECONDS, NIGHT_MAX_CROWS, NIGHT_SECONDS, PAIR_SPREAD, PLAYER_MAX_HP, SLUG, TICK_HZ, WAVE_GAP_SECONDS, WELL } from "./tuning";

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
    const start = haunted({ x: 2 * WELL.x - tileCenter(0).x, z: 2 * WELL.z - tileCenter(0).z }, 1);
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

  test("does not bother players, and leaves for good when there is nothing to eat, so dawn can come", () => {
    const start = haunted({ x: 0, z: 0 }, 0);

    const after = run({ ...start, players: start.players.map((player) => ({ ...player, x: 0, z: 0 })) }, 10);

    expect(playerIn(after, 0).hp).toBe(PLAYER_MAX_HP);
    expect(after.farm.crows).toEqual([]);
    expect(after.farm.secondsLeft).toBeLessThanOrEqual(DAWN_AFTER_LAST);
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

  test("grow gently: each night brings a little more of everything, up to a limit", () => {
    const { tech } = bareFarm();
    const night = (day: number) => {
      const { slugs, crows } = enemiesTonight({ day, tech }, 24);
      return [slugs + crows, crows, slugWave({ day, tech }), slugHp({ day, tech }) / SLUG.hpPerDay, slugSpeed({ day, tech }) / SLUG.speedPerDay];
    };
    for (let day = 1; day < 40; day += 1) {
      for (const [index, after] of night(day + 1).entries()) {
        const growth = after - (night(day)[index] ?? 0);
        expect(growth).toBeGreaterThanOrEqual(0);
        // Three more enemies is two slugs and the crow that comes every second day.
        expect(growth).toBeLessThanOrEqual(index === 0 ? 3 : 1 + 1e-9);
      }
    }
    expect(night(100)).toEqual([16, NIGHT_MAX_CROWS, MAX_SLUG_WAVE, SLUG.maxHp / SLUG.hpPerDay, SLUG.maxSpeed / SLUG.speedPerDay]);
  });

  test("are as hard as a few days later once the farm has tech, but never bring crows early", () => {
    const { tech } = bareFarm();
    const later = 4 + NIGHT_DAYS_PER_TIER;
    expect(enemiesTonight({ day: 4, tech: turrets }, 24)).toEqual(enemiesTonight({ day: later, tech }, 24));
    expect(slugHp({ day: 4, tech: turrets })).toBe(slugHp({ day: later, tech }));
    expect(enemiesTonight({ day: CROWS_FROM_DAY - 1, tech: turrets }, 24).crows).toBe(0);
  });

  test("come in waves of pairs, so two players have two sides to watch", () => {
    const day = 9;
    const dusk = testWorld({ farm: { phase: "dusk", secondsLeft: 0.01, day, tiles: planted(24) }, one: away, two: away });
    const arrivals = new Map<number, { readonly tick: number } & Slug>();
    for (const [tick, { farm }] of film(run(dusk, 0.05), NIGHT_SECONDS - 41).entries()) {
      for (const slug of farm.slugs) if (!arrivals.has(slug.id)) arrivals.set(slug.id, { ...slug, tick });
    }
    const slugs = [...arrivals.values()];

    const size = slugWave({ day, tech: bareFarm().tech });
    const lastWave = slugs.slice(-size);
    expect(size).toBeGreaterThan(3);
    expect(((lastWave.at(-1)?.tick ?? 0) - (lastWave[0]?.tick ?? 0)) / TICK_HZ).toBeCloseTo((size - 1) * WAVE_GAP_SECONDS, 0);
    const [first, second] = lastWave.slice(size % 2);
    expect(Math.hypot((first?.x ?? 0) - (second?.x ?? 0), (first?.z ?? 0) - (second?.z ?? 0))).toBeLessThan(PAIR_SPREAD + 0.5);
  });

  test("do not keep players waiting once the farm is clear, but come no sooner while some are left", () => {
    const later = { ...QUIET_NIGHT, slugsToCome: 4, nextSlugIn: 30, crowsToCome: 1, nextCrowIn: 30 };
    const arrived = ({ farm }: World) => farm.slugs.length + farm.crows.length;

    expect(arrived(run(testWorld({ farm: later, one: away, two: away }), NIGHT_LULL_SECONDS - 0.5))).toBe(0);
    expect(arrived(run(testWorld({ farm: later, one: away, two: away }), NIGHT_LULL_SECONDS + 0.5))).toBeGreaterThan(1);
    const busy = testWorld({ farm: { ...later, tiles: planted(1), slugs: [aSlug({ x: -12, z: -12 })] }, one: away, two: away });
    expect(arrived(run(busy, NIGHT_LULL_SECONDS + 0.5))).toBe(1);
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
