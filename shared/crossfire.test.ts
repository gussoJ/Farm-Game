import { describe, expect, test } from "vitest";
import { type Blow, strikeEnemy } from "./hits";
import { flyShots } from "./shots";
import { knownGuns } from "./testGuns";
import { type Farm, type Slot, type Slug, type Weapon } from "./state";
import { aBeetle, aCrow, aSlug, QUIET_NIGHT, testWorld } from "./testWorld";
import { CROSSBOW, CROSSFIRE, KNOCKBACK, POISE, SHOOTER, SKILLS, WOBBLER } from "./tuning";

const HARDY = { hp: 5000, maxHp: 5000 } as const;
const farmWith = (changes: Partial<Farm>): Farm => ({ ...testWorld({ farm: QUIET_NIGHT }).farm, ...changes });
const blow = (weapon: Weapon, slot: Slot | null = 0): Blow => ({ gun: knownGuns[weapon], angle: 0, slot, from: { x: -6, z: 0 } });
const later = (farm: Farm, seconds: number): Farm => ({ ...farm, secondsLeft: farm.secondsLeft - seconds });
const slugIn = ({ slugs }: Farm): Slug => slugs[0] ?? expect.fail("the slug is gone");

/** Poise the second blow takes, `gap` seconds after the first. */
function second(first: Blow, next: Blow, gap = 0.5, farm = farmWith({ slugs: [aSlug(HARDY)] })) {
  return strikeEnemy(later(strikeEnemy(farm, [], 1, first).farm, gap), [], 1, next);
}

describe("crossfire", () => {
  test("a second, different weapon inside the second takes double poise, whoever holds it, and the hit says so", () => {
    for (const slot of [0, 1] as const) {
      const struck = second(blow("shooter", 0), blow("crossbow", slot));

      expect(struck).toMatchObject({ poise: 2 * CROSSBOW.poise, crossed: true });
      expect(slugIn(struck.farm).staggered).toBe(POISE.stagger);
    }
  });

  test("damage stays what it was", () => {
    const alone = strikeEnemy(farmWith({ slugs: [aSlug(HARDY)] }), [], 1, blow("crossbow"));

    expect(second(blow("shooter"), blow("crossbow")).damage).toBe(alone.damage);
  });

  test("the same weapon in two pairs of hands is no crossfire, nor is another one too late", () => {
    expect(second(blow("shooter", 0), blow("shooter", 1))).toMatchObject({ poise: SHOOTER.poise });
    expect(second(blow("shooter", 0), blow("shooter", 1)).crossed).toBeUndefined();
    expect(second(blow("shooter"), blow("crossbow"), CROSSFIRE.seconds + 0.05)).toMatchObject({ poise: CROSSBOW.poise });
  });

  test("the first hit is never more than it was, so no single hit gains anything", () => {
    for (const weapon of Object.keys(knownGuns) as Weapon[]) {
      const struck = strikeEnemy(farmWith({ slugs: [aSlug(HARDY)] }), [], 1, blow(weapon));

      expect(struck.poise).toBe(knownGuns[weapon].poise);
      expect(struck.crossed).toBeUndefined();
    }
  });

  test("a turret starts none and takes part in none", () => {
    const { weapon: _weapon, ...pellet } = { ...knownGuns.shooter, poise: 0 };
    const turret: Blow = { gun: pellet, angle: 0, slot: null };

    expect(second(turret, blow("crossbow"))).toMatchObject({ poise: CROSSBOW.poise });
    expect(second(blow("shooter"), turret).crossed).toBeUndefined();
    // Between two weapons it does not break the pair either.
    const between = strikeEnemy(strikeEnemy(farmWith({ slugs: [aSlug(HARDY)] }), [], 1, blow("shooter")).farm, [], 1, turret).farm;
    expect(strikeEnemy(between, [], 1, blow("crossbow", 1)).crossed).toBe(true);
  });

  test("a shoulder's shove is no weapon", () => {
    const shove: Blow = { gun: { damage: 0, cooldown: 0, pierces: false, splash: 0, slowSeconds: 0, poise: SKILLS.knacks.shoulder.poise, push: KNOCKBACK.seed }, angle: 0, slot: 1 };

    expect(second(blow("crossbow"), shove).poise).toBe(SKILLS.knacks.shoulder.poise);
  });

  test("the Pink Wobbler counts as a weapon", () => {
    expect(second(blow("shooter"), blow("wobbler", 1))).toMatchObject({ poise: 2 * WOBBLER.poise, crossed: true });
  });

  test("a crow has no poise to lose, and one already stunned loses none, so neither says so", () => {
    const crows = farmWith({ crows: [aCrow({ id: 1, hp: 5000 })] });
    const stunned = farmWith({ slugs: [aSlug({ ...HARDY, staggered: 1 })] });

    expect(second(blow("shooter"), blow("crossbow"), 0.5, crows).crossed).toBeUndefined();
    expect(second(blow("shooter"), blow("crossbow"), 0.5, stunned).crossed).toBeUndefined();
  });

  test("armor still takes its share off the doubled poise", () => {
    // Head on, into the armor.
    const beetle = farmWith({ beetles: [aBeetle({ ...HARDY, id: 1, angle: Math.PI })] });

    expect(second(blow("shooter"), blow("mortar"), 0.5, beetle).poise).toBeCloseTo(2 * (knownGuns.mortar.poise ?? 0) * (knownGuns.mortar.armored ?? 1));
  });
});

test("two players' shots in one tick: the hit of the second weapon is told as crossed", () => {
  const start = testWorld({ farm: { ...QUIET_NIGHT, slugs: [aSlug({ ...HARDY, x: 1 })] } });
  const shot = (weapon: Weapon, slot: Slot) => ({ slot, gun: knownGuns[weapon], angle: 0, speed: 40, seconds: 1, x: 0, z: 0, from: { x: 0, z: 0 }, struck: [] });

  const { events } = flyShots({ ...start, shots: [shot("shooter", 0), shot("crossbow", 1)] }, 0.05);

  const hits = events.flatMap((event) => (event.type === "hit" ? [event] : []));
  expect(hits.map((hit) => [hit.slot, hit.crossed ?? false])).toEqual([[0, false], [1, true]]);
});
