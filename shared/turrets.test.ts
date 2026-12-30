// The four makes of turret, docs/PHASE17.md section 3, row by row: whom each aims at, what one shot does, and what it cannot do.
import { describe, expect, test } from "vitest";
import { stepCombat } from "./combat";
import { squareAt, squareCenter, tileAt } from "./field";
import { strikeEnemy } from "./hits";
import { type Farm, type GameEvent, type Shot, type Structure, type World } from "./state";
import { aBeetle, aCrow, aSlug, aSpitter, aStructure, QUIET_NIGHT, testWorld } from "./testWorld";
import { CROSSBOW, CROW, KNOCKBACK, MORTAR, SHOOTER, SPITTER, TICK_HZ, TURRET } from "./tuning";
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
