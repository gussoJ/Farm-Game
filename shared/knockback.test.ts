import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { stepCombat } from "./combat";
import { strikeEnemy } from "./hits";
import { flyShots } from "./shots";
import { distance, type Gun, NO_OUTFIT, NOTHING_FITTED, type Player, type Point, type Shot, type Slug, type World } from "./state";
import { aBeetle, aCrow, aSlug, aSpitter, QUIET_NIGHT, testWorld } from "./testWorld";
import { BLUNDERBUSS, CROW, HIT, KNOCKBACK, MORTAR, PUFFBALL, STEALING, TICK_HZ } from "./tuning";
import { gunOf } from "./weapons";

const away = { x: -11, z: 11 };
const ammo = { carrot: 10, tomato: 10, pumpkin: 10, mushroom: 0 };
const origin = { x: 0, z: -2.5, angle: 0 };
/** Tough enough to stand a whole volley, so only the shove is seen. */
const tough = (changes: Partial<Slug>) => aSlug({ hp: 1000, maxHp: 1000, z: origin.z, ...changes });
const armed = (farm: Partial<World["farm"]>, one: Partial<Player> = {}, level = 1) =>
  testWorld({ farm: { ...QUIET_NIGHT, weapons: { crossbow: level, mortar: level, blunderbuss: level }, byproducts: ammo, ...farm }, one: { ...origin, tool: "blunderbuss", ...one }, two: away });
const tap = (world: World) => applyAction(applyAction(world, 0, { type: "shoot", down: true }), 0, { type: "shoot", down: false });
/** One pull of the blunderbuss, and every seed landed. Only the fight goes on: enemies stand where they are. */
function blasted(world: World): World {
  let now = tap(world);
  for (let tick = 0; tick < 0.4 * TICK_HZ; tick += 1) now = stepCombat(now, 1 / TICK_HZ);
  return now;
}
const moved = (world: World, id: number, from: Point) => distance(world.farm.slugs.find((each) => each.id === id) ?? from, from);

describe("what a shot shoves", () => {
  test("a seed a little, a bolt far enough to see, and a thief further than either", () => {
    expect(KNOCKBACK.seed).toBeLessThan(KNOCKBACK.bolt);
    expect(KNOCKBACK.bolt).toBeLessThan(STEALING.knock);
    expect(KNOCKBACK.bolt).toBeGreaterThanOrEqual(0.8);
  });

  test("a pest's hit knocks a player a whole meter", () => {
    expect(HIT.knock).toBe(1);
  });
});

describe("a mortar's burst", () => {
  const gun = gunOf("mortar", { weapons: { crossbow: 0, mortar: 1, blunderbuss: 0 }, fitted: NOTHING_FITTED, outfit: NO_OUTFIT });
  const landing = (): Shot => {
    if (!gun) throw new Error("no mortar");
    return { slot: 0, gun, x: 0, z: 0, from: { x: -6, z: 0 }, angle: 0, speed: 0, seconds: 0.01, struck: [] };
  };
  const splash = MORTAR.levels[0].splash;
  const burstOn = (slugs: readonly Slug[]) => flyShots({ ...testWorld({ farm: { ...QUIET_NIGHT, slugs }, one: away, two: away }), shots: [landing()] }, 0.05);

  test("throws what stands in its middle two meters, and less and less toward its edge", () => {
    const after = burstOn([tough({ id: 1, x: 0.01, z: 0 }), tough({ id: 2, x: 0, z: splash / 2 }), tough({ id: 3, x: -(splash - 0.01), z: 0 })]);

    expect(moved(after, 1, { x: 0.01, z: 0 })).toBeCloseTo(KNOCKBACK.burst, 1);
    expect(moved(after, 2, { x: 0, z: splash / 2 })).toBeCloseTo((KNOCKBACK.burst + KNOCKBACK.edge) / 2);
    expect(moved(after, 3, { x: -(splash - 0.01), z: 0 })).toBeCloseTo(KNOCKBACK.edge, 1);
    expect(KNOCKBACK.burst).toBe(2);
  });

  test("throws everything away from its middle, so a pack is scattered", () => {
    const after = burstOn([tough({ id: 1, x: 0.5, z: 0 }), tough({ id: 2, x: -0.5, z: 0 }), tough({ id: 3, x: 0, z: 0.5 })]);
    const at = (id: number) => after.farm.slugs.find((each) => each.id === id) ?? { x: 0, z: 0 };

    expect(at(1).x).toBeGreaterThan(1.5);
    expect(at(2).x).toBeLessThan(-1.5);
    expect(at(3).z).toBeGreaterThan(1.5);
  });

  test("does not move a beetle, charging or not", () => {
    const world = testWorld({ farm: { ...QUIET_NIGHT, beetles: [aBeetle({ x: 0.5, z: 0, act: "charge" })] }, one: away, two: away });

    expect(flyShots({ ...world, shots: [landing()] }, 0.05).farm.beetles[0]).toMatchObject({ x: 0.5, z: 0 });
  });

  test("a puffball's burst shoves as it always did", () => {
    const puff: Gun = { damage: PUFFBALL.damage, cooldown: 0, pierces: false, splash: PUFFBALL.radius, slowSeconds: 0 };
    const world = testWorld({ farm: { ...QUIET_NIGHT, slugs: [tough({ x: 0, z: 0 })] } });

    expect(strikeEnemy(world.farm, world.players, 1, { gun: puff, angle: 0, slot: null }).farm.slugs[0]?.x).toBeCloseTo(KNOCKBACK.edge);
  });
});

describe("the blunderbuss", () => {
  const near = [0.9, 1.2, 1.5, 1.7, 2, 2.3, 2.6, 2.9];

  test.each(near)("throws a slug %f m from the muzzle back a meter and a half, once, however many seeds land", (meters) => {
    const from = { x: origin.x + meters, z: origin.z };

    const after = blasted(armed({ slugs: [tough({ x: from.x })] }));

    expect(moved(after, 1, from)).toBeCloseTo(BLUNDERBUSS.blast);
    expect(after.farm.slugs[0]?.z).toBeCloseTo(origin.z);
    expect(BLUNDERBUSS.blast).toBe(1.5);
  });

  test("throws each thing straight away from the muzzle, not along the seed that found it", () => {
    const from = { x: origin.x + 1.5, z: origin.z + 0.4 };

    const after = blasted(armed({ slugs: [tough({ ...from })] }));
    const [slug] = after.farm.slugs;

    expect(moved(after, 1, from)).toBeCloseTo(BLUNDERBUSS.blast);
    expect(Math.atan2((slug?.z ?? 0) - origin.z, (slug?.x ?? 0) - origin.x)).toBeCloseTo(Math.atan2(0.4, 1.5));
  });

  test("throws everything close in front of it, a spitter and a low crow too", () => {
    const slug = { x: origin.x + 1.5, z: origin.z - 0.5 };
    const spitter = { x: origin.x + 1.5, z: origin.z + 0.5 };
    const crow = { x: origin.x + 2.5, z: origin.z };
    const world = armed({ slugs: [tough({ ...slug })], spitters: [aSpitter({ ...spitter, hp: 1000 })], crows: [aCrow({ ...crow, hp: 1000, height: CROW.carryHeight, act: "leave", full: true })] });

    const after = blasted(world);

    expect(moved(after, 1, slug)).toBeCloseTo(BLUNDERBUSS.blast);
    expect(distance(after.farm.spitters[0] ?? spitter, spitter)).toBeGreaterThan(BLUNDERBUSS.blast * 0.9);
    expect((after.farm.crows[0]?.x ?? 0) - crow.x).toBeGreaterThan(BLUNDERBUSS.blast * 0.9);
  });

  test("beyond its blast its seeds only shove like seeds", () => {
    const from = { x: origin.x + BLUNDERBUSS.blastReach + 0.8, z: origin.z };

    const after = blasted(armed({ slugs: [tough({ x: from.x })] }));

    expect(moved(after, 1, from)).toBeGreaterThan(0);
    expect(moved(after, 1, from)).toBeLessThan(BLUNDERBUSS.blast / 2);
  });

  test("does not move a beetle in its face", () => {
    const after = blasted(armed({ beetles: [aBeetle({ x: origin.x + 1.5, z: origin.z, hp: 1000 })] }));

    expect(after.farm.beetles[0]).toMatchObject({ x: origin.x + 1.5, z: origin.z });
  });

  test("throws once with a slug shot's single ball too", () => {
    const from = { x: origin.x + 2, z: origin.z };

    const after = blasted(armed({ slugs: [tough({ x: from.x })], outfit: { ...NO_OUTFIT, blueprints: ["slugShot"], fitted: { ...NO_OUTFIT.fitted, blunderbuss: "slugShot" } } }));

    expect(moved(after, 1, from)).toBeCloseTo(BLUNDERBUSS.blast);
  });

  test("throws a slug off its crop a meter and a half, not once for the blast and once more for the meal", () => {
    const from = { x: origin.x + 1.5, z: origin.z };

    const after = blasted(armed({ slugs: [tough({ x: from.x, act: "eat", meal: 2 })] }));

    expect(moved(after, 1, from)).toBeCloseTo(Math.max(BLUNDERBUSS.blast, STEALING.knock));
  });
});
