import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { beetleHp } from "./beetles";
import { stepCombat } from "./combat";
import { movePlayers } from "./movement";
import { slugHp } from "./phases";
import { type BlueprintId, type Farm, NO_OUTFIT, NOTHING_FITTED, type Player, type Point, type Weapon, type World } from "./state";
import { aBeetle, aSlug, playerIn, QUIET_NIGHT, testWorld } from "./testWorld";
import { BLUEPRINTS, BLUNDERBUSS, CROSSBOW, MORTAR, TICK_HZ } from "./tuning";
import { flightDistance } from "./weapons";

const TICK = 1 / TICK_HZ;
const DAY = 8;
/** Every weapon at one level, and more ammunition than any fight here needs. */
const armsAt = (level: number) => ({ weapons: { crossbow: level, mortar: level, blunderbuss: level, wobbler: level }, byproducts: { carrot: 99, tomato: 99, pumpkin: 99, mushroom: 0 } });
const ARMS = armsAt(1);
/** The partner's kit never changes, so a row measures its own weapon only. */
const PARTNER = { ...ARMS, bigCan: 0, outfit: NO_OUTFIT };
/** Close enough for every weapon, the blunderbuss and a rapid Seed Shooter included. */
const SPOT = { x: 0, z: -2.5 };
const AWAY = 4;
/** Up close for the blunderbuss: up to 1.2 m every seed of its cone lands. Past 1.4 m the outer ones miss a slug, and the Pink Wobbler can be the quicker one. */
const CLOSE = 1;
const LONGEST = 40;
const TARGET = { x: SPOT.x + AWAY, z: SPOT.z };

interface Kit {
  readonly tool: Weapon;
  readonly blueprint: BlueprintId | null;
}
const SLUG_HP = slugHp({ ...testWorld().farm, day: DAY });
const BEETLE_HP = beetleHp(DAY);
/** What each kill time is against: a day-8 slug, a day-8 beetle facing the shooter, and four slugs bunched together. */
const TARGETS = {
  slug: { slugs: [aSlug({ ...TARGET, hp: SLUG_HP, maxHp: SLUG_HP, angle: Math.PI })] },
  beetle: { beetles: [aBeetle({ ...TARGET, hp: BEETLE_HP, maxHp: BEETLE_HP, angle: Math.PI })] },
  four: { slugs: [-1, 1].flatMap((dx, row) => [-1, 1].map((dz, column) => aSlug({ id: 10 + row * 2 + column, x: TARGET.x + dx * 0.35, z: TARGET.z + dz * 0.35, hp: SLUG_HP, maxHp: SLUG_HP, angle: Math.PI }))) },
} as const;
type Target = keyof typeof TARGETS;

/** The first seat's own outfit with this weapon's blueprint fitted. */
const outfitFor = ({ tool, blueprint }: Kit): Farm["outfit"] =>
  blueprint ? { ...NO_OUTFIT, blueprints: [blueprint], fitted: { ...NO_OUTFIT.fitted, [tool]: blueprint } } : NO_OUTFIT;

const isClear = (farm: Farm) => farm.slugs.length + farm.beetles.length === 0;
/** What a player would aim at next: the nearest enemy left, wherever hits pushed it. */
function nearestTo(from: Point, { slugs, beetles }: Farm): Point {
  const [first, ...rest] = [...slugs, ...beetles];
  return rest.reduce<Point>((best, each) => (Math.hypot(each.x - from.x, each.z - from.z) < Math.hypot(best.x - from.x, best.z - from.z) ? each : best), first ?? from);
}
const aimAt = (player: Player, middle: Point) => ({ angle: Math.atan2(middle.z - player.z, middle.x - player.x), aimDistance: Math.hypot(middle.x - player.x, middle.z - player.z) });

/** A spring stock fires as a throw, and its shooter walks back to `spot` before the next. */
function springOn(world: World, seq: number, spot: Point, middle: Point): World {
  const me = playerIn(world, 0);
  if (me.roll > 0) return world;
  if (me.x < spot.x - 0.05) return me.input.x === 1 ? world : applyAction(world, 0, { type: "move", seq, x: 1, z: 0 });
  return applyAction(world, 0, { type: "spring", seq, angle: aimAt(me, middle).angle });
}

/**
 * Seconds until everything in `target` is dead, with the trigger held and perfect aim, the shooters stepping after what
 * their hits push back, since nothing here walks; the partner adds a plain crossbow.
 */
function killTime(kit: Kit, target: Target, withPartner: boolean, level = 1, away = AWAY): number {
  const partner = withPartner ? { tool: "crossbow" as const, firing: true } : { x: -11, z: 11 };
  let world = testWorld({ farm: { ...QUIET_NIGHT, day: DAY, ...armsAt(level), outfit: outfitFor(kit), second: PARTNER, ...TARGETS[target] }, one: { ...SPOT, tool: kit.tool, firing: kit.blueprint !== "springStock" }, two: partner });
  const isSprung = kit.blueprint === "springStock";
  for (let tick = 1; tick <= LONGEST * TICK_HZ; tick += 1) {
    const middle = nearestTo(playerIn(world, 0), world.farm);
    const spot = { x: middle.x - away, z: middle.z };
    const stand = (each: Player) => (each.slot === 1 ? (withPartner ? { x: spot.x, z: spot.z + 1 } : each) : isSprung ? each : spot);
    world = { ...world, players: world.players.map((each) => ({ ...each, ...stand(each), ...aimAt({ ...each, ...stand(each) }, middle) })) };
    if (isSprung) world = springOn(world, tick, spot, middle);
    const moved = isSprung ? { ...world, players: movePlayers(world.players, TICK) } : world;
    const fought = stepCombat(moved, TICK);
    world = { ...fought, events: [], farm: { ...fought.farm, secondsLeft: fought.farm.secondsLeft - TICK } };
    if (isClear(world.farm)) return tick * TICK;
  }
  return Infinity;
}

const KITS: readonly Kit[] = (["crossbow", "mortar", "blunderbuss", "shooter"] as const).flatMap((tool) => [
  { tool, blueprint: null },
  ...(Object.keys(BLUEPRINTS) as BlueprintId[]).filter((id) => BLUEPRINTS[id].holder === tool).map((blueprint) => ({ tool, blueprint })),
]);
/** Meters a kit reaches: a blueprint that trades reach away pays for it here. */
const reachOf = (kit: Kit) => flightDistance(kit.tool, MORTAR.range, { ...ARMS, fitted: NOTHING_FITTED, outfit: outfitFor(kit) });
const seconds = (value: number) => (Number.isFinite(value) ? value.toFixed(2) : "never");

const rowOf = (kit: Kit, level = 1) => ({
  kit,
  name: `${kit.tool} ${kit.blueprint ?? "plain"}`,
  solo: { slug: killTime(kit, "slug", false, level), beetle: killTime(kit, "beetle", false, level), four: killTime(kit, "four", false, level) },
  duo: { slug: killTime(kit, "slug", true, level), beetle: killTime(kit, "beetle", true, level), four: killTime(kit, "four", true, level) },
  reach: reachOf(kit),
});
const ROWS = KITS.map((kit) => rowOf(kit));
type Row = (typeof ROWS)[number];

/** Everything a row is judged on, lower is better: the kill times alone and with a partner, and reach turned around. */
const measures = ({ solo, duo, reach }: Row) => [solo.slug, solo.beetle, solo.four, duo.slug, duo.beetle, duo.four, -reach];
const isSimplyBetter = (one: Row, other: Row) => {
  const [mine, theirs] = [measures(one), measures(other)];
  return mine.every((value, index) => value <= (theirs[index] ?? 0) + 0.05) && mine.some((value, index) => value < (theirs[index] ?? 0) - 0.05);
};

describe("time to kill on day 8, level-1 weapons, from 4 m (seconds; alone, then with a partner's plain crossbow)", () => {
  // Each row is a test so the table shows in the test report; a pair can always kill a slug.
  for (const { name, solo, duo, reach } of ROWS) {
    const times = [solo.slug, solo.beetle, solo.four].map(seconds).join(", ");
    test(`${name}: slug, beetle, four slugs ${times} | with partner ${[duo.slug, duo.beetle, duo.four].map(seconds).join(", ")} | reach ${reach.toFixed(1)} m`, () => {
      expect(Number.isFinite(duo.slug)).toBe(true);
    });
  }

  test("no blueprint is simply better than its sibling", () => {
    const blueprinted = ROWS.filter(({ kit }) => kit.blueprint !== null);
    const dominated = blueprinted.flatMap((one) => blueprinted.filter((other) => other !== one && other.kit.tool === one.kit.tool && isSimplyBetter(one, other)).map((other) => `${one.name} beats ${other.name}`));

    expect(dominated).toEqual([]);
  });

});

const times = ({ solo, duo }: Row) => [solo.slug, solo.beetle, solo.four, duo.slug, duo.beetle, duo.four];
const MEASURES = ["a slug", "a beetle", "four slugs", "a slug with a partner", "a beetle with a partner", "four slugs with a partner"] as const;
/** The same six times on phase 5, the game as it was live before phase 21, measured by this file's own steps on that code. */
const BEFORE: Readonly<Record<number, Readonly<Record<string, readonly number[]>>>> = {
  2: {
    "crossbow plain": [3.8, 18.75, 9.2, 2, 9.95, 4.75],
    "crossbow twinBolts": [2.6, 12.75, 3.25, 1.4, 7.95, 2.6],
    "crossbow barbed": [3.2, 11, 6.8, 2, 7.35, 4.1],
    "mortar plain": [6, 13.8, 8.6, 2.15, 8.6, 4.7],
    "mortar sticky": [6.8, 5.5, 11.2, 2.9, 4.2, 4.2],
    "mortar triple": [4.7, 6, 8.6, 2.1, 4.7, 4.8],
    "blunderbuss plain": [5.7, 16.7, 16.7, 2.4, 9.95, 6.8],
    "blunderbuss slugShot": [3.5, 5.65, 18.9, 2.15, 4.55, 5.7],
    "blunderbuss springStock": [6, 16.8, 14.95, 2.8, 9.95, 7.45],
  },
  3: {
    "crossbow plain": [2.4, 12.8, 5.75, 1.5, 8, 4.05],
    "crossbow twinBolts": [1.85, 8.95, 2.45, 1.3, 6.2, 2.15],
    "crossbow barbed": [2.4, 9, 4.65, 1.5, 6.2, 3],
    "mortar plain": [3.2, 8, 3.2, 2, 5.6, 4.1],
    "mortar sticky": [4, 4, 6.4, 2.8, 2.8, 3.45],
    "mortar triple": [2, 3.2, 4.4, 2, 3.2, 3.2],
    "blunderbuss plain": [4.6, 13.4, 12.3, 2.15, 8.65, 5.7],
    "blunderbuss slugShot": [3.5, 4.55, 16.7, 1.5, 3.45, 5.7],
    "blunderbuss springStock": [4.85, 13.5, 12.7, 2.15, 8.65, 6.3],
  },
};
/** A quicker wait may speed a kill by a fifth and no more; half a tick is rounding. */
const QUICKEST = 0.8;

describe.each([2, 3])("time to kill on day 8 at level %i, from 4 m (seconds; the six times of the table above)", (level) => {
  for (const kit of KITS.filter(({ tool }) => tool !== "shooter")) {
    const row = rowOf(kit, level);
    const before = BEFORE[level]?.[row.name] ?? [];
    test(`${row.name}: ${times(row).map(seconds).join(", ")} | before ${before.map(seconds).join(", ")}; no kill is more than a fifth quicker`, () => {
      const tooQuick = times(row).flatMap((now, index) => (now < (before[index] ?? Infinity) * QUICKEST - TICK / 2 ? [`${MEASURES[index] ?? ""}: ${seconds(now)} s`] : []));

      expect(tooQuick).toEqual([]);
    });

    // With a partner, whom the bolts meet depends on where the throws scatter four slugs, so only the times alone are held.
    test(`${row.name}: crafting it up never makes it kill slower alone than level ${level - 1}`, () => {
      const under = Object.values(rowOf(kit, level - 1).solo);
      const slower = Object.values(row.solo).flatMap((now, index) => (now > (under[index] ?? Infinity) + TICK / 2 ? [`${MEASURES[index] ?? ""}: ${seconds(now)} s, was ${seconds(under[index] ?? 0)} s`] : []));

      expect(slower).toEqual([]);
    });
  }
});

describe(`the Pink Wobbler against the blunderbuss, both from ${CLOSE} m on day 8 (seconds; a slug, a beetle, four slugs)`, () => {
  const timesOf = (tool: Weapon, level: number) => (["slug", "beetle", "four"] as const).map((target) => killTime({ tool, blueprint: null }, target, false, level, CLOSE));

  for (const level of [1, 2, 3]) {
    const [toy, gun] = [timesOf("wobbler", level), timesOf("blunderbuss", level)];
    test(`level ${level}: ${toy.map(seconds).join(", ")} | the blunderbuss ${gun.map(seconds).join(", ")}; a lone slug never dies sooner to the toy`, () => {
      expect(toy[0]).toBeGreaterThanOrEqual(gun[0] ?? Infinity);
    });
  }

  test("each level kills a lone slug sooner than the one before", () => {
    const [first, second, third] = [1, 2, 3].map((level) => killTime({ tool: "wobbler", blueprint: null }, "slug", false, level, CLOSE));

    expect(second).toBeLessThan(first ?? 0);
    expect(third).toBeLessThan(second ?? 0);
  });

  test("a beetle that faces it is safe from it", () => {
    expect(killTime({ tool: "wobbler", blueprint: null }, "beetle", false, 3, CLOSE)).toBe(Infinity);
  });
});

describe("the wait between shots, levels 1 to 3", () => {
  test.each([
    ["crossbow", CROSSBOW, [0.65, 0.55, 0.45]],
    ["mortar", MORTAR, [1.4, 1.2, 1]],
    ["blunderbuss", BLUNDERBUSS, [1.1, 0.95, 0.9]],
  ] as const)("the %s gets clearly quicker with each level", (_name, weapon, waits) => {
    expect(weapon.levels.map(({ cooldown }) => cooldown)).toEqual(waits);
  });
});
