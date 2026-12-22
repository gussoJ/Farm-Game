import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { beetleHp } from "./beetles";
import { stepCombat } from "./combat";
import { movePlayers } from "./movement";
import { slugHp } from "./phases";
import { type BlueprintId, type Farm, NO_OUTFIT, NOTHING_FITTED, type Player, type Point, type Weapon, type World } from "./state";
import { aBeetle, aSlug, playerIn, QUIET_NIGHT, testWorld } from "./testWorld";
import { BLUEPRINTS, MORTAR, TICK_HZ } from "./tuning";
import { flightDistance } from "./weapons";

const TICK = 1 / TICK_HZ;
const DAY = 8;
/** Every weapon at level 1, and more ammunition than any fight here needs. */
const ARMS = { weapons: { crossbow: 1, mortar: 1, blunderbuss: 1 }, byproducts: { carrot: 99, tomato: 99, pumpkin: 99, mushroom: 0 } };
/** Close enough for every weapon, the blunderbuss and a rapid Seed Shooter included. */
const SPOT = { x: 0, z: -2.5 };
const AWAY = 4;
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
function killTime(kit: Kit, target: Target, withPartner: boolean): number {
  const partner = withPartner ? { tool: "crossbow" as const, firing: true } : { x: -11, z: 11 };
  let world = testWorld({ farm: { ...QUIET_NIGHT, day: DAY, ...ARMS, outfit: outfitFor(kit), ...TARGETS[target] }, one: { ...SPOT, tool: kit.tool, firing: kit.blueprint !== "springStock" }, two: partner });
  const isSprung = kit.blueprint === "springStock";
  for (let tick = 1; tick <= LONGEST * TICK_HZ; tick += 1) {
    const middle = nearestTo(playerIn(world, 0), world.farm);
    const spot = { x: middle.x - AWAY, z: middle.z };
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

const ROWS = KITS.map((kit) => ({
  kit,
  name: `${kit.tool} ${kit.blueprint ?? "plain"}`,
  solo: { slug: killTime(kit, "slug", false), beetle: killTime(kit, "beetle", false), four: killTime(kit, "four", false) },
  duo: { slug: killTime(kit, "slug", true), beetle: killTime(kit, "beetle", true), four: killTime(kit, "four", true) },
  reach: reachOf(kit),
}));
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
