import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { squareAt, squareCenter, tileCenter } from "./field";
import { type Blow, finishable, strikeEnemy } from "./hits";
import { isInside } from "./movement";
import { takings } from "./stealing";
import { boxOf } from "./structures";
import { EMPTY_TILE, type Farm, type Gun } from "./state";
import { aCrow, aSlug, aStructure, bareFarm, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { CROW, KNOCKBACK, SLUG, STEALING, TILE_SIZE } from "./tuning";
import { FENCE } from "./world";

const SEED: Gun = { damage: 1, cooldown: 0.3, pierces: false, splash: 0, slowSeconds: 0 };
const TILE = 9;
const crop = tileCenter(TILE);
const carrot = { ...EMPTY_TILE, crop: "carrot", grown: 0, watered: false } as const;
const players = testWorld().players;
const away = { x: 11, z: -11 };
const farmWith = (changes: Partial<Farm>): Farm => ({ ...testWorld().farm, ...QUIET_NIGHT, tiles: bareFarm().tiles.map((tile, index) => (index === TILE ? carrot : tile)), ...changes });
const east = (slot: 0 | 1 | null = 0): Blow => ({ gun: SEED, angle: 0, slot });
const eater = (changes = {}) => aSlug({ ...crop, act: "eat", meal: 3, since: 3, ...changes });
const pecker = (changes = {}) => aCrow({ ...crop, act: "peck", target: TILE, height: 0, since: 0.4, hp: 50, ...changes });

describe("two slugs on one crop", () => {
  test("the slower one starts its next crop from nothing, so that crop's ring can still be answered", () => {
    const tiles = bareFarm().tiles.map((tile, index) => (index === TILE || index === TILE + 1 ? carrot : tile));
    const pack = [eater({ meal: SLUG.eatSeconds - 0.2 }), eater({ id: 7, meal: SLUG.eatSeconds - 0.7 })];
    const world = testWorld({ farm: farmWith({ tiles, slugs: pack }), one: away, two: away });

    const first = run(world, 0.3).farm;
    const second = run(world, SLUG.eatSeconds - 0.5).farm;

    expect(first.report.eaten).toBe(1);
    expect(first.slugs.find(({ id }) => id === 7)?.meal).toBe(0);
    expect(second.report.eaten).toBe(1);
  });
});

describe("a slug hit by a player while it eats", () => {
  test("is thrown straight away from the shot, far enough to see, and its meal starts over from nothing", () => {
    const struck = strikeEnemy(farmWith({ slugs: [eater()] }), players, 1, east());

    expect(struck.farm.slugs[0]).toMatchObject({ x: crop.x + STEALING.knock, z: crop.z, meal: 0, act: "hurt" });
    expect(STEALING.knock).toBeGreaterThan(KNOCKBACK.bolt);
    // Well over a tile, so it has a way to crawl before it can eat again.
    expect(STEALING.knock).toBeGreaterThan(1.5 * TILE_SIZE);
  });

  test("lies dazed where it landed before it crawls on, and only as long as any hurt slug if it was not a thief", () => {
    const thrown = strikeEnemy(farmWith({ slugs: [eater()] }), players, 1, east()).farm;
    const later = (seconds: number) => run(testWorld({ farm: thrown, one: away, two: away }), seconds).farm.slugs[0];

    expect(STEALING.dazeSeconds).toBeGreaterThan(SLUG.hurtSeconds);
    expect(later(STEALING.dazeSeconds - 0.1)).toMatchObject({ x: thrown.slugs[0]?.x, z: thrown.slugs[0]?.z, act: "hurt" });
    expect(later(STEALING.dazeSeconds + 0.1)?.act).toBe("crawl");
  });

  test("is dazed, not stunned: it cannot be kicked, keeps its poise and takes no more damage than any slug", () => {
    const thrown = strikeEnemy(farmWith({ slugs: [eater()] }), players, 1, east()).farm;
    const [slug] = thrown.slugs;
    const again = strikeEnemy(thrown, players, 1, east());

    expect(slug?.staggered ?? 0).toBe(0);
    expect(slug && finishable(thrown, slug)).toBeNull();
    expect(slug?.poise).toBe(strikeEnemy(farmWith({ slugs: [aSlug({ ...crop })] }), players, 1, east()).farm.slugs[0]?.poise);
    expect(again).toMatchObject({ damage: SEED.damage, weak: false });
  });

  test("hit again while it lies there, it is not dazed anew, so nobody can hold it down with seeds", () => {
    const thrown = strikeEnemy(farmWith({ slugs: [eater()] }), players, 1, east()).farm;
    const waited = run(testWorld({ farm: thrown, one: away, two: away }), STEALING.dazeSeconds - 0.2);
    const again = strikeEnemy(waited.farm, players, 1, east()).farm;

    expect(run(testWorld({ farm: again, one: away, two: away }), 0.3).farm.slugs[0]?.act).toBe("crawl");
  });

  test("says which crop it was thrown off, so its ring can burst", () => {
    const { events } = strikeEnemy(farmWith({ slugs: [eater()] }), players, 1, east());

    expect(events).toContainEqual({ type: "thrownOff", enemy: "slug", id: 1, tile: TILE });
  });

  test("crawls back and needs its whole eating time again", () => {
    const thrown = strikeEnemy(farmWith({ slugs: [eater({ meal: SLUG.eatSeconds - 0.2 })] }), players, 1, east()).farm;
    const world = testWorld({ farm: thrown, one: away, two: away });

    expect(run(world, SLUG.eatSeconds).farm.report.eaten).toBe(0);
    expect(run(world, SLUG.eatSeconds + 6).farm.report.eaten).toBe(1);
  });

  test("is not thrown by a turret, which cannot keep it from its meal", () => {
    const struck = strikeEnemy(farmWith({ slugs: [eater()] }), players, 1, east(null));

    expect(struck.farm.slugs[0]).toMatchObject({ x: crop.x + KNOCKBACK.seed, meal: 3, act: "eat" });
    expect(struck.events).toEqual([]);
  });

  test("is shoved by a turret and goes back to the meal it had", () => {
    const struck = strikeEnemy(farmWith({ slugs: [eater()] }), players, 1, east(null)).farm;

    const back = run(testWorld({ farm: struck, one: away, two: away }), 1).farm.slugs[0];

    expect(back).toMatchObject({ act: "eat" });
    expect(back?.meal).toBeGreaterThan(3);
  });

  test("is not thrown when it was only crawling", () => {
    const struck = strikeEnemy(farmWith({ slugs: [aSlug({ ...crop })] }), players, 1, east());

    expect(struck.farm.slugs[0]?.x).toBeCloseTo(crop.x + KNOCKBACK.seed);
  });

  test("stops at a wall in the way, and is never thrown into it or over it", () => {
    const square = squareAt({ x: crop.x + TILE_SIZE, z: crop.z }) ?? -1;
    const wall = aStructure({ square });
    const struck = strikeEnemy(farmWith({ slugs: [eater()], structures: [wall] }), players, 1, east());
    const [slug] = struck.farm.slugs;

    expect(slug?.x).toBeLessThan(squareCenter(square).x - TILE_SIZE / 2);
    expect(slug && isInside(slug, boxOf(wall), 0)).toBe(false);
    expect(slug?.meal).toBe(0);
  });

  test("stops at a turret too", () => {
    const square = squareAt({ x: crop.x + TILE_SIZE, z: crop.z }) ?? -1;
    const turret = aStructure({ kind: "turret", square });
    const [slug] = strikeEnemy(farmWith({ slugs: [eater()], structures: [turret] }), players, 1, east()).farm.slugs;

    expect(slug?.x).toBeLessThan(squareCenter(square).x);
    expect(slug && isInside(slug, boxOf(turret), 0)).toBe(false);
  });

  test("is never thrown over the fence, however thin it is", () => {
    const fence = FENCE.find((box) => box.x > 0 && box.halfDepth > 2 && box.halfWidth < 0.5);
    if (!fence) throw new Error("no fence on the east side");
    const inside = { x: fence.x - 0.6, z: fence.z };
    const [slug] = strikeEnemy(farmWith({ slugs: [eater(inside)] }), players, 1, east()).farm.slugs;

    expect(slug?.x).toBeLessThan(fence.x - fence.halfWidth);
  });
});

describe("a thief that a player takes off its crop for good", () => {
  const off = { type: "thrownOff", enemy: "slug", id: 1, tile: TILE };

  test("says so when the hit kills it, so its ring bursts all the same", () => {
    const { farm, events } = strikeEnemy(farmWith({ slugs: [eater({ hp: 1 })] }), players, 1, east());

    expect(farm.slugs).toEqual([]);
    expect(events).toContainEqual(off);
  });

  test("says so when the boot finishes it at its meal", () => {
    const world = testWorld({ farm: farmWith({ slugs: [eater({ staggered: 1 })] }), one: { x: crop.x - 1, z: crop.z }, two: away });

    const after = applyAction(world, 0, { type: "interact", down: true, tile: null, dish: null });

    expect(after.farm.slugs).toEqual([]);
    expect(after.events).toContainEqual(off);
  });

  test("says nothing when a turret kills it, or when it was not eating", () => {
    expect(strikeEnemy(farmWith({ slugs: [eater({ hp: 1 })] }), players, 1, east(null)).events).toEqual([]);
    expect(strikeEnemy(farmWith({ slugs: [aSlug({ ...crop, hp: 1 })] }), players, 1, east()).events).toEqual([]);
  });

  test("says so for a pecking crow that the hit kills", () => {
    const { farm, events } = strikeEnemy(farmWith({ crows: [pecker({ hp: 1 })] }), players, 2, east());

    expect(farm.crows).toEqual([]);
    expect(events).toContainEqual({ type: "thrownOff", enemy: "crow", id: 2, tile: TILE });
  });
});

describe("a crow hit by a player while it pecks", () => {
  test("is thrown further than a slug and up into the air, and flees to start its theft over", () => {
    const struck = strikeEnemy(farmWith({ crows: [pecker()] }), players, 2, east());

    expect(struck.farm.crows[0]).toMatchObject({ x: crop.x + STEALING.crowKnock, z: crop.z, height: STEALING.crowLift, act: "flee", since: 0, target: null });
    expect(STEALING.crowKnock).toBeGreaterThanOrEqual(2);
    expect(struck.events).toContainEqual({ type: "thrownOff", enemy: "crow", id: 2, tile: TILE });
  });

  test("leaves its crop in the ground", () => {
    const thrown = strikeEnemy(farmWith({ crows: [pecker({ since: CROW.peckSeconds - 0.05 })] }), players, 2, east()).farm;

    expect(run(testWorld({ farm: thrown, one: away, two: away }), 1).farm.tiles[TILE]?.crop).toBe("carrot");
  });

  test("is only shoved like any crow while it circles low", () => {
    const struck = strikeEnemy(farmWith({ crows: [aCrow({ ...crop, act: "mark", target: TILE, height: CROW.markHeight, hp: 50 })] }), players, 2, east());

    expect(struck.farm.crows[0]).toMatchObject({ x: crop.x + KNOCKBACK.seed, height: CROW.markHeight });
    expect(struck.events).toEqual([]);
  });
});

describe("the crops being taken right now", () => {
  test("are none on a quiet farm", () => {
    expect(takings(farmWith({ slugs: [aSlug()], crows: [aCrow()] }))).toEqual([]);
  });

  test("an eating slug's crop is as far gone as its meal", () => {
    expect(takings(farmWith({ slugs: [eater({ meal: SLUG.eatSeconds / 2, since: 1 })] }))).toEqual([{ tile: TILE, share: 0.5 }]);
  });

  test("a client that was not told the meal reads the time it has been eating", () => {
    expect(takings({ slugs: [eater({ meal: 0, since: SLUG.eatSeconds / 4 })], crows: [], harvesters: [] })).toEqual([{ tile: TILE, share: 0.25 }]);
  });

  test("a pecking crow's crop is as far gone as its pecking", () => {
    expect(takings(farmWith({ crows: [pecker({ since: CROW.peckSeconds / 2 })] }))).toEqual([{ tile: TILE, share: 0.5 }]);
  });

  test("two thieves on two crops are two crops, and two on one crop are one, as far gone as the further", () => {
    const other = tileCenter(TILE + 1);
    const two = takings(farmWith({ slugs: [eater({ meal: 1 }), eater({ id: 7, ...other, meal: 2, since: 2 })] }));
    const one = takings(farmWith({ slugs: [eater({ meal: 1, since: 1 })], crows: [pecker({ since: CROW.peckSeconds })] }));

    expect(two.map(({ tile }) => tile)).toEqual([TILE, TILE + 1]);
    expect(one).toEqual([{ tile: TILE, share: 1 }]);
  });

  test("never says more than the whole crop", () => {
    expect(takings(farmWith({ slugs: [eater({ meal: SLUG.eatSeconds * 2 })] }))[0]?.share).toBe(1);
  });
});
