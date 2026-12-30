// The four makes of turret, docs/PHASE17.md section 3, row by row: whom each aims at, what one shot does, and what it cannot do.
import { describe, expect, test } from "vitest";
import { stepCombat } from "./combat";
import { squareAt, squareCenter, tileAt } from "./field";
import { strikeEnemy } from "./hits";
import { distance, type Farm, type GameEvent, type Point, type Shot, type Slug, type Structure, type World } from "./state";
import { aBeetle, aCrow, aSlug, aSpitter, aStructure, QUIET_NIGHT, testWorld } from "./testWorld";
import { BOLT_THROWER, CROSSBOW, CROW, KNOCKBACK, MORTAR, MORTAR_TURRET, SHOOTER, SLUG, SPITTER, TICK_HZ, TURRET, WEAK_DAMAGE } from "./tuning";
import { makeOf, TURRET_GUNS, type TurretMake } from "./turrets";

const TICK = 1 / TICK_HZ;
const SQUARE = squareAt({ x: 0, z: -4 }) ?? -1;
/** Where the turret under test stands: open ground with a clear line east and west. */
const post = squareCenter(SQUARE);
const east = (meters: number, south = 0) => ({ x: post.x + meters, z: post.z + south });
const FAR = { x: 11, z: 11 };
const MAKES: readonly TurretMake[] = ["scarecrow", "mortar", "bolt", "rattle"];
/** The makes that send something flying. */
const SHOOTING = ["scarecrow", "mortar", "bolt"] as const;
const aTurret = (make: TurretMake = "scarecrow", changes: Partial<Structure> = {}): Structure =>
  aStructure({ kind: "turret", hp: 0, square: SQUARE, ...(make !== "scarecrow" && { make }), ...changes });
/** A night that brings nobody, with both players out of the way. */
const night = (farm: Partial<Farm>): World => testWorld({ farm: { ...QUIET_NIGHT, ...farm }, one: FAR, two: FAR });
/** A spot, give or take what adding up a flight leaves. */
const near = ({ x, z }: Point) => ({ x: expect.closeTo(x, 6) as number, z: expect.closeTo(z, 6) as number });
const ofType = <T extends GameEvent["type"]>(world: World, type: T) => world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

/** Only the fight goes on: turrets fire and shots fly, while enemies stand where they are. */
function fight(start: World, seconds: number): World {
  let now = start;
  for (let tick = 0; tick < Math.round(seconds * TICK_HZ); tick += 1) {
    const fought = stepCombat(now, TICK);
    now = { ...fought, farm: { ...fought.farm, secondsLeft: fought.farm.secondsLeft - TICK } };
  }
  return now;
}

/** One shot of this make that lands on `spot` in this tick, as its turret fires it. */
const landing = (make: TurretMake, spot: { readonly x: number; readonly z: number }): Shot =>
  ({ ...(make === "mortar" ? spot : post), from: post, slot: null, gun: TURRET_GUNS[make], angle: Math.atan2(spot.z - post.z, spot.x - post.x), speed: make === "mortar" ? 0 : 400, seconds: make === "mortar" ? 0 : TICK, struck: [] });
const struckBy = (make: TurretMake, farm: Partial<Farm>, spot = east(4)): World => stepCombat({ ...night(farm), shots: [landing(make, spot)] }, TICK);

describe("every make of turret", () => {
  test("a structure with no make is a scarecrow turret, and the others say theirs", () => {
    expect(MAKES.map((make) => makeOf(aTurret(make)))).toEqual(MAKES);
    expect(aTurret("scarecrow")).not.toHaveProperty("make");
  });

  test("the mortar turret's shell and the bolt thrower's bolt are their weapons' at level 1, fired half as fast, as the scarecrow's is the Seed Shooter's", () => {
    const [shell] = MORTAR.levels;
    const [bolt] = CROSSBOW.levels;

    expect(TURRET_GUNS.mortar).toMatchObject({ damage: shell.damage, splash: shell.splash, slowSeconds: shell.slowSeconds, armored: MORTAR.armored, cooldown: shell.cooldown * 2, pierces: false });
    expect(TURRET_GUNS.bolt).toMatchObject({ damage: bolt.damage, cooldown: bolt.cooldown * 2, pierces: true, splash: 0 });
    expect(TURRET_GUNS.scarecrow.cooldown).toBe(SHOOTER.cooldown * 2);
  });

  test("armor does not count for a bolt thrower, and a rattle's clap takes no health", () => {
    expect(TURRET_GUNS.bolt.armored).toBe(1);
    expect(TURRET_GUNS.rattle.damage).toBe(0);
  });

  test.each(MAKES)("the %s takes no poise, so it never staggers anything", (make) => {
    expect(TURRET_GUNS[make].poise).toBe(0);
    const slug = aSlug({ ...east(4), hp: 5000, maxHp: 5000, poise: 0.01 });

    const struck = strikeEnemy(night({ slugs: [slug] }).farm, [], slug.id, { gun: TURRET_GUNS[make], angle: 0, slot: null });

    expect(struck.poise).toBe(0);
    expect(struck.events).toEqual([]);
    expect(struck.farm.slugs[0]?.staggered ?? 0).toBe(0);
  });

  test.each(SHOOTING)("the %s's shot is not heavy: a slug hit in its windup goes on winding up", (make) => {
    const slug = aSlug({ ...east(4), act: "windup", since: 0.3, temper: "bold", hp: 500, maxHp: 500 });

    const after = struckBy(make, { slugs: [slug] });

    expect(ofType(after, "hit")).toHaveLength(1);
    expect(after.farm.slugs[0]?.act).toBe("windup");
    expect(ofType(after, "interrupted")).toEqual([]);
  });

  test.each(SHOOTING)("the %s's shot does not stop a spitter's spit", (make) => {
    const spitter = aSpitter({ ...east(4), act: "swell", since: 0.2, hp: 500, maxHp: 500 });

    const after = struckBy(make, { spitters: [spitter] });

    expect(ofType(after, "hit")).toHaveLength(1);
    expect(after.farm.spitters[0]?.act).toBe("swell");
    expect(ofType(after, "interrupted")).toEqual([]);
  });

  test.each(SHOOTING)("the %s's kill through a weak point leaves no material: those stay with the players", (make) => {
    const flat = aSlug({ ...east(4), act: "recover", hp: 1 });
    const start = night({ slugs: [flat] });

    const after = stepCombat({ ...start, shots: [landing(make, east(4))] }, TICK);

    expect(ofType(after, "killed")).toEqual([expect.objectContaining({ slot: null, weak: true })]);
    expect(after.farm.materials).toEqual(start.farm.materials);
    expect(ofType(after, "gained")).toEqual([]);
  });

  test("a player's kill through a weak point still leaves its material", () => {
    const flat = aSlug({ ...east(4), act: "recover", hp: 1 });
    const start = night({ slugs: [flat] });

    const struck = strikeEnemy(start.farm, [], flat.id, { gun: TURRET_GUNS.scarecrow, angle: 0, slot: 0 });

    expect(struck.farm.materials.slime).toBe(start.farm.materials.slime + 1);
  });

  test.each(SHOOTING)("the %s shoves an eating slug no further than a seed does, so it stays on its crop with what it has eaten", (make) => {
    const tile = 13;
    const crop = { x: 4.9, z: -2.1 };
    expect(tileAt(crop)).toBe(tile);
    const eater = aSlug({ ...crop, act: "eat", meal: 3, hp: 500, maxHp: 500 });

    const after = struckBy(make, { slugs: [eater] }, crop);

    const [slug] = after.farm.slugs;
    expect(slug).toMatchObject({ act: "eat", meal: 3 });
    expect(Math.hypot((slug?.x ?? 0) - crop.x, (slug?.z ?? 0) - crop.z)).toBeCloseTo(KNOCKBACK.seed);
    expect(ofType(after, "thrownOff")).toEqual([]);
  });

  test("a turret's shell throws nobody out of its burst, where a player's shell throws them 2 m from its middle", () => {
    const slug = aSlug({ ...east(4, 0.1), hp: 500, maxHp: 500 });
    const players = { ...landing("mortar", east(4)), slot: 0 as const, gun: { ...TURRET_GUNS.mortar, push: undefined } };

    const byTurret = struckBy("mortar", { slugs: [slug] });
    const byPlayer = stepCombat({ ...night({ slugs: [slug] }), shots: [players] }, TICK);

    expect((byTurret.farm.slugs[0]?.z ?? 0) - slug.z).toBeCloseTo(KNOCKBACK.seed);
    expect((byPlayer.farm.slugs[0]?.z ?? 0) - slug.z).toBeGreaterThan(1.5);
  });
});

/** Seconds in which a turret that waits `cooldown` fires exactly `shots` times, whether or not a rounding leftover costs it a tick each time. */
const timeFor = (shots: number, cooldown: number): number => (shots - 1) * cooldown + shots * TICK;

describe("the scarecrow turret, as it is", () => {
  test("aims at the nearest slug, beetle or spitter", () => {
    const pests = { slugs: [aSlug({ ...east(5) })], beetles: [aBeetle({ ...east(0, 3) })], spitters: [aSpitter({ ...east(-6) })] };

    const [shot] = ofType(fight(night({ structures: [aTurret()], ...pests }), TICK), "turretShot");

    expect(shot).toEqual({ type: "turretShot", turret: aTurret().id, ...post, angle: Math.PI / 2 });
  });

  test("one shot takes 6 health, and a tenth of it through armor", () => {
    const slug = fight(night({ structures: [aTurret()], slugs: [aSlug({ ...east(4), hp: 500, maxHp: 500 })] }), 0.4);
    const beetle = fight(night({ structures: [aTurret()], beetles: [aBeetle({ ...east(4), angle: Math.PI })] }), 0.4);

    expect(ofType(slug, "hit")).toEqual([expect.objectContaining({ slot: null, damage: TURRET.damage, armored: false })]);
    expect(ofType(beetle, "hit")).toEqual([expect.objectContaining({ slot: null, damage: TURRET.damage * TURRET.armored, armored: true })]);
  });

  test("sees 7 m and no further, and waits 0.6 s between shots", () => {
    const shotsAt = (meters: number, seconds: number) => ofType(fight(night({ structures: [aTurret()], slugs: [aSlug({ ...east(meters), hp: 5000, maxHp: 5000 })] }), seconds), "turretShot");

    expect(shotsAt(TURRET.range - 0.1, TICK)).toHaveLength(1);
    expect(shotsAt(TURRET.range + 0.1, 2)).toEqual([]);
    expect(shotsAt(4, timeFor(3, TURRET.cooldown))).toHaveLength(3);
  });

  test("cannot hit crows: one flying low through its line of fire is not touched, and one alone is not shot at", () => {
    const crow = aCrow({ ...east(2), height: CROW.markHeight });

    const after = fight(night({ structures: [aTurret()], crows: [crow], slugs: [aSlug({ ...east(4), hp: 500, maxHp: 500 })] }), 1);

    expect(ofType(after, "hit").map(({ enemy }) => enemy)).toEqual(["slug", "slug"]);
    expect(after.farm.crows).toEqual([crow]);
    expect(ofType(fight(night({ structures: [aTurret()], crows: [crow] }), 1), "turretShot")).toEqual([]);
  });

  test("cannot reach a spitter that spits at it from 10 m", () => {
    const spitter = aSpitter({ ...east(SPITTER.spitRange) });

    expect(ofType(fight(night({ structures: [aTurret()], spitters: [spitter] }), 2), "turretShot")).toEqual([]);
  });
});

describe("the mortar turret", () => {
  const [shell] = MORTAR.levels;
  const mortar = aTurret("mortar");
  /** Slugs too tough to die, a column three abreast as they come in: `count` of them around `middle`. */
  const pack = (middle: Point, count = 3, firstId = 10): readonly Slug[] =>
    Array.from({ length: count }, (_, index) => aSlug({ id: firstId + index, x: middle.x + Math.floor(index / 3) * 0.9, z: middle.z + ((index % 3) - 1) * 0.9, hp: 5000, maxHp: 5000 }));
  const guarded = (farm: Partial<Farm>): World => night({ structures: [mortar], ...farm });
  const landed = MORTAR.flightSeconds + 2 * TICK;

  test("lobs its shell at the spot where most ground enemies stand", () => {
    const few = pack(east(-6), 3, 10);
    const many = pack(east(0, 6), 5, 20);

    const after = fight(guarded({ slugs: [...few, ...many] }), landed);

    const [burst] = ofType(after, "burst");
    expect(ofType(after, "burst")).toHaveLength(1);
    expect(many.filter((slug) => burst && distance(slug, burst) <= shell.splash)).toHaveLength(5);
    expect(ofType(after, "hit").map(({ id }) => id).toSorted()).toEqual(many.map(({ id }) => id));
  });

  test("counts beetles and spitters among them", () => {
    const mixed = { slugs: [aSlug({ id: 10, ...east(6) })], beetles: [aBeetle({ id: 11, ...east(6, 1) })], spitters: [aSpitter({ id: 12, ...east(6, -1) })] };

    expect(ofType(fight(guarded(mixed), TICK), "turretShot")).toHaveLength(1);
  });

  test("one shell is a level 1 mortar shell: 0.8 s in the air, then its damage to everything within its burst, slowed for 3 s, and 0.6 of it through armor", () => {
    const slugs = pack(east(6));
    const beetle = aBeetle({ id: 30, ...east(7), angle: Math.PI });
    const outside = aSlug({ id: 31, ...east(6, shell.splash + SLUG.radius + 0.9 + 0.1), hp: 5000, maxHp: 5000 });
    const start = guarded({ slugs: [...slugs, outside], beetles: [beetle] });

    const early = fight(start, MORTAR.flightSeconds - TICK);
    const after = fight(start, landed);

    expect(ofType(early, "burst")).toEqual([]);
    expect(ofType(after, "burst")).toEqual([{ type: "burst", slot: null, ...near(east(6)), radius: shell.splash }]);
    const hits = ofType(after, "hit");
    expect(hits.filter(({ enemy }) => enemy === "slug").map(({ id, damage, slot }) => [id, damage, slot])).toEqual(slugs.map(({ id }) => [id, shell.damage, null]));
    expect(hits.filter(({ enemy }) => enemy === "beetle").map(({ damage, armored }) => [damage, armored])).toEqual([[shell.damage * MORTAR.armored, true]]);
    expect(after.farm.slugs.map(({ slowed }) => slowed)).toEqual([shell.slowSeconds, shell.slowSeconds, shell.slowSeconds, 0]);
  });

  test("cannot hit one or two alone: it holds its fire until three stand inside one burst", () => {
    const two = pack(east(6), 2);
    const apart = [aSlug({ id: 40, ...east(-5) }), aSlug({ id: 41, ...east(-5, shell.splash + 0.2) }), aSlug({ id: 42, ...east(-5, -shell.splash - 0.2) })];

    expect(ofType(fight(guarded({ slugs: two }), MORTAR_TURRET.cooldown * 2), "turretShot")).toEqual([]);
    expect(ofType(fight(guarded({ slugs: [...two, ...apart] }), MORTAR_TURRET.cooldown * 2), "turretShot")).toEqual([]);
    expect(ofType(fight(guarded({ slugs: pack(east(6), MORTAR_TURRET.pack) }), TICK), "turretShot")).toHaveLength(1);
  });

  test("reaches 10 m and no further", () => {
    const shotsAt = (meters: number) => ofType(fight(guarded({ slugs: pack(east(meters)) }), TICK), "turretShot");

    expect(shotsAt(MORTAR_TURRET.range - 1)).toHaveLength(1);
    expect(shotsAt(MORTAR_TURRET.range + 0.1)).toEqual([]);
  });

  test("cannot hit anything nearer than 3 m: a pack at its foot is left alone, and its shell never lands closer", () => {
    const atItsFoot = pack(east(MORTAR_TURRET.nearest - 1.2));
    const straddling = [aSlug({ id: 50, ...east(MORTAR_TURRET.nearest - 0.5) }), aSlug({ id: 51, ...east(MORTAR_TURRET.nearest + 0.2) }), aSlug({ id: 52, ...east(MORTAR_TURRET.nearest - 0.2, 0.5) })];

    expect(ofType(fight(guarded({ slugs: atItsFoot }), MORTAR_TURRET.cooldown * 2), "turretShot")).toEqual([]);
    const [burst] = ofType(fight(guarded({ slugs: straddling.map((slug) => ({ ...slug, hp: 5000 })) }), landed), "burst");
    expect(burst && distance(post, burst)).toBeGreaterThanOrEqual(MORTAR_TURRET.nearest);
  });

  test("waits 2.8 s between shells", () => {
    const start = guarded({ slugs: pack(east(6)) });

    expect(ofType(fight(start, MORTAR_TURRET.cooldown - 2 * TICK), "turretShot")).toHaveLength(1);
    expect(ofType(fight(start, timeFor(2, MORTAR_TURRET.cooldown)), "turretShot")).toHaveLength(2);
  });

  test("cannot hit anything fast: the shell comes down where they stood when it left, and a pack that has moved on is missed", () => {
    const fired = fight(guarded({ slugs: pack(east(6)) }), TICK);
    const gone = { ...fired, farm: { ...fired.farm, slugs: fired.farm.slugs.map((slug) => ({ ...slug, z: slug.z + 2 * shell.splash + 1 })) } };

    const after = fight(gone, landed);

    expect(ofType(after, "burst")).toEqual([expect.objectContaining(near(east(6)))]);
    expect(ofType(after, "hit")).toEqual([]);
  });

  test("cannot hit crows: three flying low together are not shot at, and one inside a burst is not touched", () => {
    const low = (id: number, south: number) => aCrow({ id, ...east(6, south), height: 0.5, act: "peck" });
    const crows = [low(60, 0), low(61, 0.5), low(62, -0.5)];

    expect(ofType(fight(guarded({ crows }), MORTAR_TURRET.cooldown * 2), "turretShot")).toEqual([]);
    const after = fight(guarded({ crows, slugs: pack(east(6)) }), landed);
    expect(ofType(after, "hit").map(({ enemy }) => enemy)).toEqual(["slug", "slug", "slug"]);
    expect(after.farm.crows).toEqual(crows);
  });
});

describe("the bolt thrower", () => {
  const [bolt] = CROSSBOW.levels;
  const thrower = aTurret("bolt");
  const guarded = (farm: Partial<Farm>): World => night({ structures: [thrower], ...farm });
  const tough = { hp: 5000, maxHp: 5000 } as const;

  test("aims only at what stops turrets: the nearest beetle or spitter, whatever else is nearer", () => {
    const pests = { slugs: [aSlug({ ...east(2) })], beetles: [aBeetle({ ...east(0, 8) })], spitters: [aSpitter({ ...east(-5) })] };

    const [shot] = ofType(fight(guarded(pests), TICK), "turretShot");

    expect(shot?.angle).toBeCloseTo(Math.PI);
    expect(ofType(fight(guarded({ ...pests, spitters: [] }), TICK), "turretShot")[0]?.angle).toBeCloseTo(Math.PI / 2);
  });

  test("one bolt is a level 1 crossbow bolt that goes on through everything in its way, and does double to a beetle from behind", () => {
    const inLine = { slugs: [aSlug({ id: 10, ...east(3), ...tough })], spitters: [aSpitter({ id: 11, ...east(5), ...tough })], beetles: [aBeetle({ id: 12, ...east(8), angle: 0, ...tough })] };

    const after = fight(guarded(inLine), 0.6);

    expect(ofType(after, "hit").map(({ id, damage, slot }) => [id, damage, slot])).toEqual([[10, bolt.damage, null], [11, bolt.damage, null], [12, bolt.damage * WEAK_DAMAGE, null]]);
  });

  test("armor does not count: a beetle's shell from the front takes the whole bolt, where a scarecrow's seed loses nine tenths", () => {
    const beetle = aBeetle({ ...east(6), angle: Math.PI });

    const after = fight(guarded({ beetles: [beetle] }), 0.5);

    expect(ofType(after, "hit")).toEqual([expect.objectContaining({ enemy: "beetle", damage: bolt.damage, armored: false, through: true, weak: false })]);
    expect(after.farm.beetles[0]?.hp).toBe(beetle.hp - bolt.damage);
  });

  test("reaches 12 m, past where a spitter spits from, and no further", () => {
    const shotsAt = (meters: number) => ofType(fight(guarded({ spitters: [aSpitter({ ...east(meters) })] }), TICK), "turretShot");

    expect(BOLT_THROWER.range).toBeGreaterThan(SPITTER.spitRange);
    expect(shotsAt(SPITTER.spitRange)).toHaveLength(1);
    expect(shotsAt(BOLT_THROWER.range - 0.1)).toHaveLength(1);
    expect(shotsAt(BOLT_THROWER.range + 0.1)).toEqual([]);
    const far = fight(guarded({ spitters: [aSpitter({ ...east(BOLT_THROWER.range - 0.1), ...tough })] }), 1);
    expect(ofType(far, "hit")).toHaveLength(1);
  });

  test("waits 1.3 s between bolts", () => {
    const start = guarded({ beetles: [aBeetle({ ...east(6), ...tough })] });

    expect(ofType(fight(start, BOLT_THROWER.cooldown - 2 * TICK), "turretShot")).toHaveLength(1);
    expect(ofType(fight(start, timeFor(3, BOLT_THROWER.cooldown)), "turretShot")).toHaveLength(3);
  });

  test("cannot aim at slugs or crows: with only those about, it stands still", () => {
    const others = { slugs: [aSlug({ ...east(3) }), aSlug({ id: 20, ...east(-4) })], crows: [aCrow({ ...east(2), height: CROW.markHeight, act: "mark" })] };

    const after = fight(guarded(others), BOLT_THROWER.cooldown * 3);

    expect(ofType(after, "turretShot")).toEqual([]);
    expect(after.shots).toEqual([]);
  });

  test("cannot hit crows: one flying low through its line of fire is not touched", () => {
    const crow = aCrow({ ...east(3), height: CROW.markHeight, act: "mark" });

    const after = fight(guarded({ crows: [crow], spitters: [aSpitter({ ...east(6), ...tough })] }), 0.5);

    expect(ofType(after, "hit").map(({ enemy }) => enemy)).toEqual(["spitter"]);
    expect(after.farm.crows).toEqual([crow]);
  });
});
