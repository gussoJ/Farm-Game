import { describe, expect, test } from "vitest";
import { type Blow, isFromBehind, settleHits, strikeEnemy } from "./hits";
import type { Farm, Gun } from "./state";
import { aCrow, aSlug, testWorld } from "./testWorld";
import { CROW, MORTAR, POISE, SHOOTER, SLUG, WEAK_DAMAGE } from "./tuning";

const SEED: Gun = { damage: SHOOTER.damage, cooldown: SHOOTER.cooldown, pierces: false, splash: 0, slowSeconds: 0, poise: SHOOTER.poise, armored: SHOOTER.armored };
const seed: Blow = { gun: SEED, angle: 0, slot: 0, from: { x: -3, z: 0 } };
const farmWith = (changes: Partial<Farm>): Farm => ({ ...testWorld().farm, ...changes });
const players = testWorld().players;

/** `count` seeds in a row on the enemy with this id. */
function pelt(farm: Farm, id: number, count: number, blow: Blow = seed) {
  let now = { farm, events: [] as unknown[] };
  for (let index = 0; index < count; index += 1) {
    const struck = strikeEnemy(now.farm, players, id, blow);
    now = { farm: struck.farm, events: [...now.events, ...struck.events] };
  }
  return now;
}

describe("poise", () => {
  const seedsToStagger = Math.ceil(POISE.most.slug / SHOOTER.poise);

  test("a slug staggers once its poise is gone, and says so once", () => {
    const { farm, events } = pelt(farmWith({ slugs: [aSlug()] }), 1, seedsToStagger);

    expect(farm.slugs[0]?.staggered).toBe(POISE.stagger);
    expect(events.filter((event) => (event as { type: string }).type === "staggered")).toHaveLength(1);
  });

  test("one seed short of it does not stagger", () => {
    const { farm } = pelt(farmWith({ slugs: [aSlug()] }), 1, seedsToStagger - 1);

    expect(farm.slugs[0]?.staggered ?? 0).toBe(0);
  });

  test("a staggered slug takes half again as much damage", () => {
    const struck = strikeEnemy(farmWith({ slugs: [aSlug({ staggered: 1 })] }), players, 1, seed);

    expect(struck.damage).toBe(SHOOTER.damage * POISE.staggeredDamage);
  });

  test("comes back in full after a while without a hit, and not before", () => {
    const { farm } = pelt(farmWith({ slugs: [aSlug()] }), 1, 2);

    expect(settleHits(farm, POISE.back - 0.1).slugs[0]?.poise).toBeLessThan(POISE.most.slug);
    expect(settleHits(farm, POISE.back).slugs[0]?.poise ?? POISE.most.slug).toBe(POISE.most.slug);
  });

  test("a stagger wears off", () => {
    const farm = farmWith({ slugs: [aSlug({ staggered: 0.5 })] });

    expect(settleHits(farm, 0.5).slugs[0]?.staggered ?? 0).toBe(0);
  });

  test("a crow never staggers", () => {
    const { farm } = pelt(farmWith({ crows: [aCrow({ hp: 1000 })] }), 2, 20);

    expect(farm.crows[0]?.staggered ?? 0).toBe(0);
  });

  test("a heavier weapon takes more poise: one mortar burst staggers a slug", () => {
    const burst: Gun = { ...SEED, ...MORTAR.levels[0], poise: MORTAR.poise, armored: MORTAR.armored };

    const struck = strikeEnemy(farmWith({ slugs: [aSlug({ hp: 500, maxHp: 500 })] }), players, 1, { ...seed, gun: burst });

    expect(struck.poise).toBe(MORTAR.poise);
    expect(struck.farm.slugs[0]?.staggered).toBe(POISE.stagger);
  });

  test("a weapon that staggers up close does so at once within its reach, and not beyond", () => {
    const close: Gun = { ...SEED, staggersWithin: 2 };
    const at = (x: number) => strikeEnemy(farmWith({ slugs: [aSlug()] }), players, 1, { ...seed, gun: close, from: { x, z: 0 } });

    expect(at(-1.5).farm.slugs[0]?.staggered).toBe(POISE.stagger);
    expect(at(-3).farm.slugs[0]?.staggered ?? 0).toBe(0);
  });
});

describe("weak points", () => {
  test("a slug lying flat after its lunge takes double damage, and the hit says so", () => {
    const struck = strikeEnemy(farmWith({ slugs: [aSlug({ act: "recover" })] }), players, 1, seed);

    expect(struck.damage).toBe(SHOOTER.damage * WEAK_DAMAGE);
    expect(struck.weak).toBe(true);
  });

  test("a crow is weak while it pecks or carries, and not while it flies about", () => {
    const hit = (act: "peck" | "carry" | "circle") => strikeEnemy(farmWith({ crows: [aCrow({ act, hp: CROW.hp * 10 })] }), players, 2, seed);

    expect([hit("peck").weak, hit("carry").weak, hit("circle").weak]).toEqual([true, true, false]);
    expect(hit("peck").damage).toBe(SHOOTER.damage * WEAK_DAMAGE);
  });

  test("a plain hit is neither weak nor armored", () => {
    const struck = strikeEnemy(farmWith({ slugs: [aSlug()] }), players, 1, seed);

    expect(struck).toMatchObject({ damage: SHOOTER.damage, poise: SHOOTER.poise, weak: false, armored: false });
    expect(struck.farm.slugs[0]?.hp).toBe(SLUG.hp - SHOOTER.damage);
  });

  test("from behind means within the arc around the way it faces away", () => {
    // Facing +x; a shot flying +x came from behind it.
    expect(isFromBehind(0, 0, Math.PI / 3)).toBe(true);
    expect(isFromBehind(0, Math.PI, Math.PI / 3)).toBe(false);
    expect(isFromBehind(0, Math.PI / 2, Math.PI / 3)).toBe(false);
  });
});
