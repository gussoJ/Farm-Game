import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { stepCombat } from "./combat";
import { squareAt, squareCenter } from "./field";
import { type BlueprintId, type Farm, type GameEvent, isWeaponHolder, NO_OUTFIT, NOTHING_FITTED, type Player, type World } from "./state";
import { aBeetle, aCrow, aSlug, aStructure, playerIn, QUIET_NIGHT, testWorld } from "./testWorld";
import { BLUEPRINT_EFFECTS, BLUEPRINTS, BLUNDERBUSS, CROSSBOW, CROW, MORTAR, POISE, SHOOTER, SLUG, TICK_HZ, TURRET } from "./tuning";
import { flightDistance, gunOf } from "./weapons";

const TICK = 1 / TICK_HZ;
const origin = { x: 0, z: -2.5, angle: 0 };
const away = { x: -11, z: 11 };
const ammo = { carrot: 10, tomato: 10, pumpkin: 10, mushroom: 0 };
/** The farm with these blueprints fitted: a weapon's to the first seat's own, the rest to the farm's. */
const fittings = (...ids: BlueprintId[]): Pick<Farm, "fitted" | "outfit"> =>
  ids.reduce(({ fitted, outfit }, id) => {
    const { holder } = BLUEPRINTS[id];
    if (!isWeaponHolder(holder)) return { fitted: { ...fitted, [holder]: id }, outfit };
    return { fitted, outfit: { ...outfit, blueprints: [...outfit.blueprints, id], fitted: { ...outfit.fitted, [holder]: id } } };
  }, { fitted: NOTHING_FITTED, outfit: NO_OUTFIT });
/** Player one ready to shoot to the right, every weapon at level 1, with these blueprints fitted. */
const armed = (one: Partial<Player>, farm: Partial<Farm> = {}, ...ids: BlueprintId[]) =>
  testWorld({ farm: { ...QUIET_NIGHT, weapons: { crossbow: 1, mortar: 1, blunderbuss: 1 }, byproducts: ammo, ...fittings(...ids), ...farm }, one: { ...origin, ...one }, two: away });
const tap = (world: World, slot: 0 | 1 = 0) => applyAction(applyAction(world, slot, { type: "shoot", down: true }), slot, { type: "shoot", down: false });
const ofType = <T extends GameEvent["type"]>(world: World, type: T) => world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

/** Only the fight goes on: shots fly and wounds bleed, while enemies stand where they are. */
function fight(start: World, seconds: number): World {
  let now = start;
  for (let tick = 0; tick < Math.round(seconds * TICK_HZ); tick += 1) {
    const fought = stepCombat(now, TICK);
    now = { ...fought, farm: { ...fought.farm, secondsLeft: fought.farm.secondsLeft - TICK } };
  }
  return now;
}

describe("the crossbow's blueprints", () => {
  test("twin bolts: two weaker bolts a narrow fan apart, for one carrot top", () => {
    const slug = aSlug({ x: 3, z: origin.z, hp: 100, maxHp: 100 });

    const after = fight(tap(armed({ tool: "crossbow" }, { slugs: [slug] }, "twinBolts")), 0.5);

    const half = BLUEPRINT_EFFECTS.twinBoltsFan / 2;
    expect(ofType(after, "shot").map(({ angle }) => angle)).toEqual([-half, half]);
    expect(after.farm.byproducts.carrot).toBe(ammo.carrot - 1);
    expect(after.farm.slugs[0]?.hp).toBeCloseTo(100 - 2 * CROSSBOW.levels[0].damage * BLUEPRINT_EFFECTS.twinBoltsShare);
  });

  test("barbed: what a bolt hits bleeds 4 a second for 3 seconds, and says so once", () => {
    const slug = aSlug({ x: 3, z: origin.z, hp: 100, maxHp: 100 });
    const { perSecond, seconds } = BLUEPRINT_EFFECTS.barbedBleed;

    const after = fight(tap(armed({ tool: "crossbow" }, { slugs: [slug] }, "barbed")), seconds + 1);

    expect(after.farm.slugs[0]?.hp).toBe(100 - CROSSBOW.levels[0].damage - perSecond * seconds);
    expect(ofType(after, "bleeding")).toEqual([expect.objectContaining({ enemy: "slug", id: 1, seconds })]);
    expect(ofType(after, "hit").map(({ damage, slot }) => [damage, slot])).toEqual([[CROSSBOW.levels[0].damage, 0], ...Array.from({ length: seconds }, () => [perSecond, 0])]);
  });

  test("barbed: bleeding goes through a beetle's armor", () => {
    const beetle = aBeetle({ x: 3, z: origin.z, angle: Math.PI });
    const { perSecond, seconds } = BLUEPRINT_EFFECTS.barbedBleed;

    const after = fight(tap(armed({ tool: "crossbow" }, { beetles: [beetle] }, "barbed")), seconds + 1);

    expect(after.farm.beetles[0]?.hp).toBeCloseTo(beetle.hp - CROSSBOW.levels[0].damage * CROSSBOW.armored - perSecond * seconds);
  });

  test("barbed: a second barb starts the three seconds again and bleeds no faster", () => {
    const slug = aSlug({ x: 3, z: origin.z, hp: 100, maxHp: 100 });
    const { perSecond, seconds } = BLUEPRINT_EFFECTS.barbedBleed;

    const once = fight(tap(armed({ tool: "crossbow" }, { slugs: [slug] }, "barbed")), 1);
    const after = fight(tap(once), seconds + 1);

    expect(after.farm.slugs[0]?.hp).toBe(100 - 2 * CROSSBOW.levels[0].damage - perSecond * (seconds + 1));
    expect(ofType(after, "bleeding")).toHaveLength(1);
  });

  test("barbed: a crow that bleeds to death is killed by whoever shot the barb, and drops what it carried", () => {
    const crow = aCrow({ x: 3, z: origin.z, height: CROW.carryHeight, act: "carry", loot: "carrot", full: true, hp: 14 });
    const start = armed({ tool: "crossbow" }, { crows: [{ ...crow, act: "leave", loot: "carrot" }] }, "barbed");

    const after = fight(tap(start), 3);

    expect(after.farm.crows).toEqual([]);
    expect(ofType(after, "killed")).toEqual([expect.objectContaining({ enemy: "crow", slot: 0, damage: 1 })]);
    expect(after.farm.materials).toEqual(start.farm.materials);
  });
});

describe("the mortar's blueprints", () => {
  const aimed = (world: World, distance: number) => applyAction(world, 0, { type: "aim", angle: 0, distance });
  const facing = aBeetle({ x: 6, z: origin.z, angle: Math.PI });

  test("sticky: a shell that lands on a beetle clings to it, and bursts inside its armor", () => {
    const { seconds } = BLUEPRINT_EFFECTS.sticky;
    const start = tap(aimed(armed({ tool: "mortar" }, { beetles: [facing] }, "sticky"), 5.5));

    const clinging = fight(start, MORTAR.flightSeconds + 0.1);
    expect(ofType(clinging, "stuck")).toEqual([expect.objectContaining({ slot: 0, enemy: "beetle", id: facing.id, seconds })]);
    expect(ofType(clinging, "burst")).toEqual([]);
    expect(clinging.farm.beetles[0]?.hp).toBe(facing.hp);

    const after = fight(clinging, seconds);
    expect(ofType(after, "burst")).toEqual([expect.objectContaining({ x: facing.x, z: facing.z })]);
    expect(after.farm.beetles[0]?.hp).toBe(facing.hp - MORTAR.levels[0].damage);
    expect(ofType(after, "hit").slice(-1)).toEqual([expect.objectContaining({ enemy: "beetle", armored: false, weak: false })]);
  });

  test("sticky: the burst catches what stands around the one carrying it, and armor stops that as ever", () => {
    const beside = aBeetle({ id: 9, x: 7.2, z: origin.z, angle: Math.PI });
    const start = tap(aimed(armed({ tool: "mortar" }, { beetles: [facing, beside] }, "sticky"), 6));

    const after = fight(start, MORTAR.flightSeconds + BLUEPRINT_EFFECTS.sticky.seconds + 0.1);

    expect(after.farm.beetles[1]?.hp).toBeCloseTo(beside.hp - MORTAR.levels[0].damage * MORTAR.armored);
  });

  test("sticky: a shell that lands on nobody bursts at once", () => {
    const start = tap(aimed(armed({ tool: "mortar" }, { beetles: [facing] }, "sticky"), 6 - BLUEPRINT_EFFECTS.sticky.reach - 0.2));

    const after = fight(start, MORTAR.flightSeconds + 0.1);

    expect(ofType(after, "stuck")).toEqual([]);
    expect(ofType(after, "burst")).toHaveLength(1);
  });

  test("sticky: when the one carrying it dies first, it bursts where it was", () => {
    const start = tap(aimed(armed({ tool: "mortar" }, { beetles: [facing] }, "sticky"), 6));
    const clinging = fight(start, MORTAR.flightSeconds + 0.1);

    const after = fight({ ...clinging, farm: { ...clinging.farm, beetles: [] } }, BLUEPRINT_EFFECTS.sticky.seconds);

    expect(ofType(after, "burst")).toEqual([expect.objectContaining({ x: facing.x, z: facing.z })]);
    expect(after.shots).toEqual([]);
  });

  test("triple: three small shells land in a row along the aim, for one vine, and the second staggers a slug for the third", () => {
    const slug = aSlug({ x: 6, z: origin.z, hp: 100, maxHp: 100 });
    const gap = BLUEPRINT_EFFECTS.tripleGap;
    const small = MORTAR.levels[0].damage * BLUEPRINT_EFFECTS.tripleShare;

    const after = fight(tap(aimed(armed({ tool: "mortar" }, { slugs: [slug] }, "triple"), 6)), MORTAR.flightSeconds + 0.1);

    expect(ofType(after, "shot").map(({ distance }) => distance)).toEqual([6 - gap, 6, 6 + gap]);
    ofType(after, "burst").forEach(({ x }, index) => {
      expect(x).toBeCloseTo(6 + (index - 1) * gap);
    });
    expect(ofType(after, "burst")).toHaveLength(3);
    expect(after.farm.byproducts.tomato).toBe(ammo.tomato - 1);
    expect(after.farm.slugs[0]?.hp).toBeCloseTo(100 - small * (2 + POISE.staggeredDamage));
  });

  test("triple: no shell lands behind the shooter or beyond the mortar's reach", () => {
    const distances = (distance: number) => ofType(fight(tap(aimed(armed({ tool: "mortar" }, {}, "triple"), distance)), 0.1), "shot").map((event) => event.distance);

    expect(distances(0)).toEqual([0, 0, BLUEPRINT_EFFECTS.tripleGap]);
    expect(distances(1e9)).toEqual([MORTAR.range - BLUEPRINT_EFFECTS.tripleGap, MORTAR.range, MORTAR.range]);
  });
});

describe("the blunderbuss's slug shot", () => {
  const ball = BLUNDERBUSS.levels[0].seeds * BLUNDERBUSS.levels[0].damage * BLUEPRINT_EFFECTS.slugShotShare;

  test("fires one heavy ball as far as a bolt, and armor does not stop it", () => {
    const beetle = aBeetle({ x: 8, z: origin.z, angle: Math.PI });

    const after = fight(tap(armed({ tool: "blunderbuss" }, { beetles: [beetle] }, "slugShot")), 0.6);

    expect(ofType(after, "shot")).toEqual([expect.objectContaining({ weapon: "blunderbuss", angle: 0, distance: CROSSBOW.range })]);
    expect(ofType(after, "hit")).toEqual([expect.objectContaining({ enemy: "beetle", damage: ball, armored: false })]);
    expect(after.farm.byproducts.pumpkin).toBe(ammo.pumpkin - 1);
  });

  test("stops in the first enemy it meets, where the cone would have reached three", () => {
    const row = [-0.8, 0, 0.8].map((z, index) => aSlug({ id: 10 + index, x: 3, z: origin.z + z }));
    const hurt = (...ids: BlueprintId[]) => ofType(fight(tap(armed({ tool: "blunderbuss" }, { slugs: row }, ...ids)), 0.4), "hit").map(({ id }) => id);

    expect(hurt("slugShot")).toEqual([11]);
    expect(new Set(hurt())).toEqual(new Set([10, 11, 12]));
  });
});

describe("the Seed Shooter's blueprints", () => {
  test("rapid: twice the seeds, half the reach", () => {
    const farm = armed({ tool: "shooter" }, {}, "rapid").farm;
    const far = aSlug({ x: SHOOTER.range * 0.75, z: origin.z });
    const held = applyAction(armed({ tool: "shooter" }, { slugs: [far] }, "rapid"), 0, { type: "shoot", down: true });

    const after = fight(held, 3);

    expect(gunOf("shooter", farm)?.cooldown).toBeCloseTo(SHOOTER.cooldown / 2);
    expect(flightDistance("shooter", 0, farm)).toBe(SHOOTER.range / 2);
    expect(ofType(after, "shot")).toHaveLength(2 * Math.floor(3 / SHOOTER.cooldown));
    expect(ofType(after, "shot")[0]?.distance).toBe(SHOOTER.range / 2);
    expect(after.farm.slugs[0]?.hp).toBe(SLUG.hp);
  });

  test("rapid: a seed takes off half the poise, so it staggers no sooner than before", () => {
    expect(gunOf("shooter", armed({}, {}, "rapid").farm)?.poise).toBe(SHOOTER.poise * BLUEPRINT_EFFECTS.rapid.poise);
  });

  test("marker: a marked enemy takes a fifth more from the partner, not from the one who marked it, and only for a while", () => {
    const slug = aSlug({ x: 3, z: origin.z, hp: 100, maxHp: 100 });
    const start = armed({ tool: "shooter" }, { slugs: [slug] }, "marker");
    const partner = { ...start, players: start.players.map((each) => (each.slot === 1 ? { ...each, x: 0, z: origin.z + 0.01, angle: 0, tool: "shooter" as const } : each)) };

    const marked = fight(tap(partner), 0.5);
    expect(ofType(marked, "tagged")).toEqual([expect.objectContaining({ enemy: "slug", id: 1, by: 0, seconds: BLUEPRINT_EFFECTS.markerSeconds })]);

    const again = fight(tap({ ...marked, events: [] }), 0.5);
    expect(ofType(again, "hit")).toEqual([expect.objectContaining({ slot: 0, damage: SHOOTER.damage })]);
    expect(ofType(again, "tagged")).toEqual([]);

    const byPartner = fight(tap({ ...marked, events: [] }, 1), 0.5);
    expect(ofType(byPartner, "hit")).toEqual([expect.objectContaining({ slot: 1, damage: SHOOTER.damage * BLUEPRINT_EFFECTS.markerShare })]);

    const later = fight(tap(fight({ ...marked, events: [] }, BLUEPRINT_EFFECTS.markerSeconds), 1), 0.5);
    expect(ofType(later, "hit").slice(-1)).toEqual([expect.objectContaining({ slot: 1, damage: SHOOTER.damage })]);
  });
});

describe("the turret's blueprints", () => {
  const post = { x: 4.9, z: -2.1 };
  const square = squareAt(post) ?? 0;
  const at = squareCenter(square);
  const turret = aStructure({ kind: "turret", square, hp: 0 });
  const guarded = (farm: Partial<Farm>, ...ids: BlueprintId[]) => armed({ x: -11, z: -11 }, { structures: [turret], ...farm }, ...ids);

  test("watchman: marks a crow overhead instead of shooting, and hurts nothing", () => {
    const slug = aSlug({ ...at, x: at.x + 2 });
    const crow = aCrow({ ...at, z: at.z + 3 });

    const after = fight(guarded({ slugs: [slug], crows: [crow] }, "watchman"), 2);

    expect(ofType(after, "turretShot")).toEqual([]);
    expect(after.farm.slugs[0]?.hp).toBe(slug.hp);
    expect(ofType(after, "tagged")).toEqual([expect.objectContaining({ enemy: "crow", id: crow.id, by: null, seconds: BLUEPRINT_EFFECTS.watchmanSeconds })]);
    expect(after.farm.crows[0]?.marked?.by).toBeNull();
    expect(after.farm.crows[0]?.marked?.until).toBeCloseTo(after.farm.secondsLeft + 2 - BLUEPRINT_EFFECTS.watchmanSeconds);
  });

  test("watchman: a crow it marked takes half again as much from either player", () => {
    const crow = aCrow({ x: 3, z: origin.z, height: CROW.markHeight, act: "mark", hp: 100 });
    const start = armed({ tool: "shooter" }, { crows: [{ ...crow, marked: { by: null, until: 0 } }] });

    const after = fight(tap(start), 0.5);

    expect(ofType(after, "hit")).toEqual([expect.objectContaining({ enemy: "crow", damage: SHOOTER.damage * BLUEPRINT_EFFECTS.watchmanShare })]);
  });

  test("watchman: leaves a crow out of its reach alone", () => {
    const crow = aCrow({ ...at, z: at.z + TURRET.range + 0.5 });

    expect(ofType(fight(guarded({ crows: [crow] }, "watchman"), 1), "tagged")).toEqual([]);
  });

  test("grumpy: shoots only what comes close, and shoves it back", () => {
    const { range, push } = BLUEPRINT_EFFECTS.grumpy;
    const shotAt = (meters: number) => fight(guarded({ slugs: [aSlug({ ...at, x: at.x + meters })] }, "grumpy"), 0.5);

    expect(ofType(shotAt(range + 0.5), "turretShot")).toEqual([]);
    const near = shotAt(range - 0.5);
    expect(ofType(near, "hit")).toEqual([expect.objectContaining({ slot: null, damage: TURRET.damage })]);
    expect(near.farm.slugs[0]?.x).toBeCloseTo(at.x + range - 0.5 + push);
  });

  test("with no blueprint it shoots as far as ever and shoves nothing", () => {
    const after = fight(guarded({ slugs: [aSlug({ ...at, x: at.x + 5 })] }), 0.6);

    expect(ofType(after, "hit")).toHaveLength(1);
    expect(after.farm.slugs[0]?.x).toBeLessThan(at.x + 5.2);
  });
});

describe("nothing a blueprint does is free", () => {
  const each: readonly (readonly [BlueprintId, Player["tool"]])[] = [["twinBolts", "crossbow"], ["barbed", "crossbow"], ["sticky", "mortar"], ["triple", "mortar"], ["slugShot", "blunderbuss"], ["rapid", "shooter"], ["marker", "shooter"]];

  test.each(each)("%s spends ammo as its weapon always did, and gives no health or stamina", (id, tool) => {
    const slugs = [aSlug({ x: 3, z: origin.z }), aSlug({ id: 7, x: 3.6, z: origin.z + 0.4 })];
    const tired = { tool, hp: 40, stamina: 20, rest: 1e6, aimDistance: 3 };
    const held = (...ids: BlueprintId[]) => fight(applyAction(armed(tired, { slugs }, ...ids), 0, { type: "shoot", down: true }), 6);

    const [after, usual] = [held(id), held()];

    expect(playerIn(after, 0)).toMatchObject({ hp: 40, stamina: 20 });
    expect(ofType(after, "shot").length).toBeGreaterThan(0);
    expect(after.farm.byproducts).toEqual(usual.farm.byproducts);
  });
});
