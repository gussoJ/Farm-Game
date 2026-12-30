import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { movePlayers } from "./movement";
import { hurtPlayers } from "./past";
import { stepCombat } from "./combat";
import { squareAt, squareCenter } from "./field";
import { type BlueprintId, type Farm, type GameEvent, isWeaponHolder, NO_OUTFIT, NOTHING_FITTED, type Player, type World } from "./state";
import { aBeetle, aCrow, aSlug, aStructure, playerIn, QUIET_NIGHT, testWorld } from "./testWorld";
import { BLUEPRINT_EFFECTS, BLUEPRINTS, BLUNDERBUSS, CROSSBOW, CROW, GEAR_EFFECTS, KNOCKBACK, MORTAR, PLAYER_MAX_HP, POISE, REVIVE_SECONDS, REVIVED_HP, ROLL, SHOOTER, SLUG, TICK_HZ, TIMING, TURRET, WEAK_DAMAGE } from "./tuning";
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

  test("sticky: a shell that lands on a beetle clings to it, and bursts inside its armor, where it is soft", () => {
    const { seconds } = BLUEPRINT_EFFECTS.sticky;
    const start = tap(aimed(armed({ tool: "mortar" }, { beetles: [facing] }, "sticky"), 5.5));

    const clinging = fight(start, MORTAR.flightSeconds + 0.1);
    expect(ofType(clinging, "stuck")).toEqual([expect.objectContaining({ slot: 0, enemy: "beetle", id: facing.id, seconds })]);
    expect(ofType(clinging, "burst")).toEqual([]);
    expect(clinging.farm.beetles[0]?.hp).toBe(facing.hp);

    const after = fight(clinging, seconds);
    expect(ofType(after, "burst")).toEqual([expect.objectContaining({ x: facing.x, z: facing.z })]);
    expect(after.farm.beetles[0]?.hp).toBe(facing.hp - MORTAR.levels[0].damage * WEAK_DAMAGE);
    expect(ofType(after, "hit").slice(-1)).toEqual([expect.objectContaining({ enemy: "beetle", armored: false, weak: true })]);
  });

  test("sticky: the burst catches what stands around the one carrying it, and armor stops that as ever", () => {
    const beside = aBeetle({ id: 9, x: 7.2, z: origin.z, angle: Math.PI });
    const start = tap(aimed(armed({ tool: "mortar" }, { beetles: [facing, beside] }, "sticky"), 6));

    const after = fight(start, MORTAR.flightSeconds + BLUEPRINT_EFFECTS.sticky.seconds + 0.1);

    expect(after.farm.beetles[1]?.hp).toBeCloseTo(beside.hp - MORTAR.levels[0].damage * MORTAR.armored);
  });

  test("sticky: the burst pushes its host away from the shooter, on whichever side it stands", () => {
    const west = aSlug({ x: -6, z: origin.z, hp: 100, maxHp: 100 });
    const start = tap(applyAction(armed({ tool: "mortar" }, { slugs: [west] }, "sticky"), 0, { type: "aim", angle: Math.PI, distance: 6 }));

    const after = fight(start, MORTAR.flightSeconds + BLUEPRINT_EFFECTS.sticky.seconds + 0.1);

    const burst = after.events.filter((event) => event.type === "hit" || event.type === "killed").slice(-1)[0];
    expect(burst && "angle" in burst ? Math.cos(burst.angle) : 1).toBeLessThan(0);
  });

  test("sticky: the burst shoves its host less far than a shell clings from, so the shell already in the air still finds it", () => {
    const host = aSlug({ x: 6, z: origin.z, hp: 500, maxHp: 500 });
    const start = tap(aimed(armed({ tool: "mortar" }, { slugs: [host] }, "sticky"), 6));

    const after = fight(start, MORTAR.flightSeconds + BLUEPRINT_EFFECTS.sticky.seconds + 0.1);

    const thrown = (after.farm.slugs[0]?.x ?? 0) - host.x;
    expect(thrown).toBeGreaterThan(0);
    expect(thrown).toBeLessThan(BLUEPRINT_EFFECTS.sticky.reach);
  });

  test("sticky: a partner's bolt and the burst before it do not shove the host out of the next shell's reach", () => {
    expect(BLUEPRINT_EFFECTS.sticky.reach).toBeGreaterThan(KNOCKBACK.bolt + KNOCKBACK.edge);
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

describe("the blunderbuss's spring stock", () => {
  const aim = Math.PI / 4;
  const sprung = (one: Partial<Player> = {}, farm: Partial<Farm> = {}) => armed({ tool: "blunderbuss", x: 2, z: -6, ...one }, farm, "springStock");
  const spring = (world: World, seq = 1) => applyAction(world, 0, { type: "spring", seq, angle: aim });
  /** Players move and the fight goes on, tick by tick. */
  const ticks = (start: World, count: number) => {
    let now = start;
    for (let each = 0; each < count; each += 1) now = stepCombat({ ...now, players: movePlayers(now.players, TICK) }, TICK);
    return now;
  };

  test("fires the cone and throws the shooter 2.5 m back, away from the aim, for one pumpkin top", () => {
    const after = ticks(spring(sprung()), ROLL.ticks);

    const thrown = playerIn(after, 0);
    expect(ofType(after, "shot")).toEqual([expect.objectContaining({ weapon: "blunderbuss", angle: aim })]);
    expect(ofType(after, "thrown")).toEqual([expect.objectContaining({ slot: 0, angle: aim, meters: BLUEPRINT_EFFECTS.springStockMeters })]);
    expect(after.farm.byproducts.pumpkin).toBe(ammo.pumpkin - 1);
    expect(Math.hypot(thrown.x - 2, thrown.z + 6)).toBeCloseTo(BLUEPRINT_EFFECTS.springStockMeters);
    expect(Math.atan2(-6 - thrown.z, 2 - thrown.x)).toBeCloseTo(aim);
  });

  test("costs no stamina, kicks nothing more, and nothing can hurt the shooter in its first ticks", () => {
    const flying = ticks(spring(sprung()), 3);
    const hazard = { ...playerIn(flying, 0), radius: 1, damage: 30, by: 9, angle: 0 };

    const hit = hurtPlayers(flying, [hazard]);

    expect(playerIn(flying, 0)).toMatchObject({ stamina: playerIn(sprung(), 0).stamina, knock: { x: 0, z: 0 } });
    expect(playerIn(hit, 0).hp).toBe(playerIn(flying, 0).hp);
    expect(ofType(flying, "rolled")).toEqual([]);
  });

  test("does nothing without the blueprint, without a pumpkin top, or long before the blunderbuss is ready", () => {
    const plain = armed({ tool: "blunderbuss", x: 2, z: -6 });

    for (const world of [plain, sprung({}, { byproducts: { ...ammo, pumpkin: 0 } }), sprung({ cooldown: 0.5 })]) {
      expect(spring(world)).toBe(world);
    }
  });

  test("a flood of moves sent after it can never take its throw away from the shot", () => {
    const step = (seq: number) => ({ seq, x: 1 as const, z: 0 as const, roll: false, sprint: false });
    const waiting = Array.from({ length: TIMING.line - 2 }, (_, index) => step(index + 1));
    let world = spring(sprung({ roll: ROLL.ticks - 1, queued: waiting }), 99);
    for (let seq = 100; seq < 120; seq += 1) world = applyAction(world, 0, { type: "move", seq, x: 0, z: 1 });

    expect(ofType(world, "shot")).toHaveLength(1);
    expect(playerIn(world, 0).queued.filter(({ thrown }) => thrown)).toHaveLength(1);
    const full = sprung({ roll: ROLL.ticks - 1, queued: [...waiting, step(50)] });
    expect(spring(full, 99)).toBe(full);
  });

  test("a held trigger never fires it: each shot comes with its throw", () => {
    const held = applyAction(sprung(), 0, { type: "shoot", down: true });

    expect(ofType(ticks(held, 40), "shot")).toEqual([]);
  });

  test("sent a little early it still fires, and the time it came early is added to the next wait", () => {
    const early = spring(sprung({ cooldown: 0.15 }));

    expect(ofType(early, "shot")).toHaveLength(1);
    expect(playerIn(early, 0).cooldown).toBeCloseTo(BLUNDERBUSS.levels[0].cooldown + 0.15);
  });

  test("sent over and over, it fires no faster than the blunderbuss always did", () => {
    let world = sprung({}, { byproducts: { ...ammo, pumpkin: 99 } });
    for (let tick = 0; tick < 4 * TICK_HZ; tick += 1) world = ticks(spring({ ...world, events: [] }, tick + 1), 1);

    const fired = 99 - world.farm.byproducts.pumpkin;
    expect(fired).toBeLessThanOrEqual(Math.ceil(4 / BLUNDERBUSS.levels[0].cooldown) + 1);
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

describe("what each seat carries is its own", () => {
  const bare = { weapons: { crossbow: 1, mortar: 1, blunderbuss: 1 }, byproducts: ammo, bigCan: 0, outfit: NO_OUTFIT };

  test("a blueprint fights only for the seat that fitted it", () => {
    const start = armed({ tool: "crossbow" }, { second: bare }, "twinBolts");
    const partner = { ...start, players: start.players.map((each) => (each.slot === 1 ? { ...each, ...origin, tool: "crossbow" as const } : each)) };

    expect(ofType(fight(tap(partner, 1), 0.1), "shot")).toHaveLength(1);
    expect(ofType(fight(tap(partner, 0), 0.1), "shot")).toHaveLength(2);
  });

  test("the medic belt gets a partner up in 0.8 s with 30 health more, worn by the one who helps", () => {
    const downed = { x: 1, z: origin.z, hp: 0 };
    const medic = { ...NO_OUTFIT, gear: ["medic" as const], worn: { boots: null, belt: "medic" as const } };
    const helping = (outfit: Partial<Farm>) => applyAction(testWorld({ farm: { ...QUIET_NIGHT, ...outfit }, one: downed, two: { ...origin } }), 1, { type: "interact", down: true, tile: null, dish: null });
    const { seconds, extraHp } = GEAR_EFFECTS.medic;

    const quick = helping({ second: { ...bare, outfit: medic } });
    expect(playerIn(fight(quick, seconds - 0.1), 0).hp).toBe(0);
    expect(playerIn(fight(quick, seconds + 0.1), 0).hp).toBe(Math.min(PLAYER_MAX_HP, REVIVED_HP + extraHp));

    const wornByTheDowned = helping({ outfit: medic, second: bare });
    expect(playerIn(fight(wornByTheDowned, seconds + 0.1), 0).hp).toBe(0);
    expect(playerIn(fight(wornByTheDowned, REVIVE_SECONDS + 0.1), 0).hp).toBe(REVIVED_HP);
  });
});
