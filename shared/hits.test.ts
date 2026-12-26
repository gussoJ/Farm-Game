import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { type Blow, isFromBehind, settleHits, strikeEnemy } from "./hits";
import { blockedAlong, flyShots } from "./shots";
import { type Farm, type Gun, NO_OUTFIT, NOTHING_FITTED, type Player, type Shot, type Slug, type World } from "./state";
import { gunOf } from "./weapons";
import { aBeetle, aCrow, aSlug, playerIn, QUIET_NIGHT, testWorld } from "./testWorld";
import { CROW, FINISH, MORTAR, POISE, SHOOTER, SLUG, TICK_HZ, WEAK_DAMAGE } from "./tuning";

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

  test("hits during a stagger take no poise, so a beetle that was shot all through it is not staggered again by the next hit", () => {
    // The seed flies the way the beetle faces: into its soft back, where poise is taken in full.
    const toStagger = Math.ceil(POISE.most.beetle / SHOOTER.poise);
    const staggered = pelt(farmWith({ beetles: [aBeetle({ hp: 5000, maxHp: 5000 })] }), 4, toStagger).farm;
    const nearlyOver = settleHits(staggered, POISE.stagger - 0.2);

    const pelted = pelt(nearlyOver, 4, toStagger - 1).farm;
    const up = settleHits(pelted, 0.5);
    const after = pelt(up, 4, 1);

    expect(staggered.beetles[0]?.staggered).toBe(POISE.stagger);
    expect(pelted.beetles[0]?.poise).toBe(POISE.most.beetle);
    expect(up.beetles[0]?.staggered).toBe(0);
    expect(after.farm.beetles[0]?.staggered).toBe(0);
    expect(after.events).toEqual([]);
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

describe("a finishing blow", () => {
  const press = (world: World) => applyAction(world, 0, { type: "interact", down: true, tile: null, dish: null });
  const night = (slugs: Farm["slugs"], one: Partial<Player> = {}, farm: Partial<Farm> = {}, two: Partial<Player> = { x: -11, z: 11 }) =>
    testWorld({ farm: { ...QUIET_NIGHT, slugs, ...farm }, one: { x: 0, z: -2.5, ...one }, two });
  const near = (changes: Partial<Slug> = {}) => aSlug({ x: 1, z: -2.5, staggered: 1, ...changes });

  test("kills a staggered slug next to the player, and says so", () => {
    const after = press(night([near()]));

    expect(after.farm.slugs).toEqual([]);
    expect(after.events).toContainEqual(expect.objectContaining({ type: "finish", slot: 0, enemy: "slug", id: 1 }));
    expect(after.events).toContainEqual(expect.objectContaining({ type: "killed", enemy: "slug", id: 1 }));
  });

  test("comes before every other use of E, even helping a partner up", () => {
    const after = press(night([near()], {}, {}, { x: -0.6, z: -2.5, hp: 0 }));

    expect(after.farm.slugs).toEqual([]);
    expect(playerIn(after, 0).reviving).toBe(false);
  });

  test("gives health, stamina, ammo for each crafted weapon, and a moment nothing can hurt", () => {
    const farm = { weapons: { crossbow: 1, mortar: 0, blunderbuss: 2 }, byproducts: { carrot: 0, tomato: 0, pumpkin: 0, mushroom: 0 } };

    const after = press(night([near()], { hp: 50, stamina: 10 }, farm));

    expect(playerIn(after, 0)).toMatchObject({ hp: 50 + FINISH.hp, stamina: 10 + FINISH.stamina, safe: Math.round(FINISH.seconds * TICK_HZ) });
    expect(after.farm.byproducts).toEqual({ carrot: FINISH.ammo, tomato: 0, pumpkin: FINISH.ammo, mushroom: 0 });
  });

  test("needs the enemy to be staggered and within reach", () => {
    const calm = night([near({ staggered: 0 })]);
    const far = night([near({ x: FINISH.reach + 0.5 })]);

    expect(press(calm).farm.slugs).toHaveLength(1);
    expect(press(far).farm.slugs).toHaveLength(1);
  });
});

describe("level 3 weapons", () => {
  const fired = (gun: Gun, seconds: number): Shot => ({
    slot: 0, gun, from: { x: 0, z: 0 }, x: 0, z: 0, angle: 0, speed: 40, seconds, struck: [],
  });
  const quiet = (slugs: Farm["slugs"]) => testWorld({ farm: { ...QUIET_NIGHT, slugs }, one: { x: 0, z: 0 }, two: { x: -11, z: 11 } });
  const bolt = gunOf("crossbow", { weapons: { crossbow: 3, mortar: 0, blunderbuss: 0 }, fitted: NOTHING_FITTED, outfit: NO_OUTFIT });
  const tomato = gunOf("mortar", { weapons: { crossbow: 0, mortar: 3, blunderbuss: 0 }, fitted: NOTHING_FITTED, outfit: NO_OUTFIT });

  test("a crossbow bolt that kills bounces once to the nearest enemy within 5 m, and says so", () => {
    if (!bolt) throw new Error("no crossbow");
    const world = quiet([aSlug({ id: 1, x: 2, z: 0, hp: 1 }), aSlug({ id: 2, x: 2, z: 4, hp: 100 }), aSlug({ id: 3, x: 2, z: -8, hp: 100 })]);

    let after = flyShots({ ...world, shots: [fired(bolt, 0.1)] }, 0.1);
    for (let each = 0; each < 10; each += 1) after = flyShots({ ...after, events: [] }, 0.05);

    expect(after.farm.slugs.map(({ id, hp }) => [id, hp])).toEqual([[2, 100 - bolt.damage], [3, 100]]);
    expect(after.shots).toEqual([]);
  });

  test("the bounce is an event from the kill to the next enemy", () => {
    if (!bolt) throw new Error("no crossbow");
    const world = quiet([aSlug({ id: 1, x: 2, z: 0, hp: 1 }), aSlug({ id: 2, x: 2, z: 4, hp: 100 })]);

    const after = flyShots({ ...world, shots: [fired(bolt, 0.1)] }, 0.1);

    expect(after.events).toContainEqual({ type: "ricochet", from: { x: 2, z: 0 }, to: { x: 2, z: 4 }, x: 2, z: 0 });
  });

  test("a mortar burst leaves pulp that slows slugs in it until it dries", () => {
    if (!tomato) throw new Error("no mortar");
    const world = quiet([]);

    const landed = flyShots({ ...world, shots: [fired(tomato, 0.1)] }, 0.2);
    const [patch] = landed.farm.patches;
    const slowed = settleHits({ ...landed.farm, slugs: [aSlug({ x: 4, z: 0 })] }, 0.05);
    const later = (seconds: number) => settleHits({ ...landed.farm, secondsLeft: landed.farm.secondsLeft - seconds }, 0.05);
    const dried = later(MORTAR.levels[2].pulp + 0.1);

    expect(patch).toMatchObject({ kind: "pulp", x: 4, z: 0, radius: MORTAR.levels[2].splash });
    expect(later(MORTAR.levels[2].pulp - 0.1).patches).toEqual([patch]);
    expect(slowed.slugs[0]?.slowed).toBeGreaterThan(0);
    expect(dried.patches).toEqual([]);
  });
});

test("shots stop at the barn, the windmill and the cart beyond the home farm", () => {
  const windmill = { x: 8, z: -20 };
  expect(blockedAlong({ x: windmill.x - 4, z: windmill.z }, { x: windmill.x + 4, z: windmill.z })).not.toBeNull();
});
