import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { beetleHp } from "./beetles";
import { stepCombat } from "./combat";
import { canRoll, moveAll, movePlayers } from "./movement";
import { slugHp } from "./phases";
import { bodyOf, EMPTY_TREE, type Tree } from "./skills";
import { type BlueprintId, type Farm, NO_OUTFIT, type Player, type Point, type Weapon, type World } from "./state";
import { cornerTrees } from "./testTrees";
import { aBeetle, aSlug, aSpitter, PLANNED, playerIn, QUIET_NIGHT, testWorld, treeWith } from "./testWorld";
import { solidsOf } from "./structures";
import { BLUEPRINTS, BLUNDERBUSS, CROSSBOW, MORTAR, ROLL, TICK_HZ } from "./tuning";
import { flightDistance, gunOf } from "./weapons";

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
const reachOf = (kit: Kit) => flightDistance(kit.tool, MORTAR.range, { ...testWorld().farm, outfit: outfitFor(kit) });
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

/** A steady pest of each kind facing the shooter, `away` meters off: no shot stuns it, and none kills it. */
const STEADY = { hp: 1e6, maxHp: 1e6, poise: 1e6, sinceHit: 0, angle: Math.PI, z: SPOT.z } as const;
const PESTS = {
  slug: (x: number, slowed: number) => ({ slugs: [aSlug({ ...STEADY, x, slowed })] }),
  spitter: (x: number, slowed: number) => ({ spitters: [aSpitter({ ...STEADY, x, slowed })] }),
  beetle: (x: number, slowed: number) => ({ beetles: [aBeetle({ ...STEADY, x, slowed })] }),
} as const;
/** Beyond SKILLS.far, and within SKILLS.near but not so close that a level 3 blunderbuss stuns. */
const PLACES = { far: 7, near: 2.5 } as const;
/** Within the Pink Wobbler's reach, which is all it ever hits. */
const AT_ARMS_LENGTH = 1.5;
const WEAPONS = ["shooter", "wobbler", "crossbow", "mortar", "blunderbuss"] as const;
const LEVELS = [1, 2, 3] as const;

interface Shooting {
  readonly tool: Weapon;
  readonly level: number;
  readonly away: number;
}
/** The shooter's own farm. The blunderbuss reaches beyond its cone only with slug shot. */
const armedFor = ({ tool, level, away }: Shooting, tree: Tree) => ({ ...QUIET_NIGHT, ...armsAt(level), outfit: outfitFor({ tool, blueprint: tool === "blunderbuss" && away > BLUNDERBUSS.range ? "slugShot" : null }), skills: [tree, EMPTY_TREE] }) as const;

/** Damage a second: what one pull of the trigger does to the pest, over the wait until the next. Whole shots to a kill would call one shot less on a weak pest a kill twice as quick. */
function damageASecond(shooting: Shooting, pest: keyof typeof PESTS, tree: Tree, slowed = 0): number {
  const { tool, away } = shooting;
  const own = armedFor(shooting, tree);
  const start = testWorld({ farm: { ...own, ...PESTS[pest](SPOT.x + away, slowed) }, one: { ...SPOT, tool, angle: 0, aimDistance: away }, two: { x: -11, z: 11 } });
  let world = applyAction(applyAction(start, 0, { type: "shoot", down: true }), 0, { type: "shoot", down: false });
  for (let tick = 0; tick < TICK_HZ; tick += 1) world = stepCombat(world, TICK);
  const damage = world.events.reduce((sum, event) => sum + (event.type === "hit" ? event.damage : 0), 0);
  return damage / (gunOf(tool, { ...testWorld().farm, ...own })?.cooldown ?? NaN);
}

/** How many times the damage a second of a seat with no points this tree does, at best, over every level, pest and place. */
function mostTimes(tool: Weapon, tree: Tree): number {
  const isToy = tool === "wobbler";
  // The toy does nothing to a beetle that faces it, with a build or without.
  const pests = (Object.keys(PESTS) as (keyof typeof PESTS)[]).filter((pest) => !isToy || pest !== "beetle");
  const cases = LEVELS.flatMap((level) => pests.flatMap((pest) => (isToy ? [AT_ARMS_LENGTH] : Object.values(PLACES)).map((away) => ({ shooting: { tool, level, away }, pest }))));
  return Math.max(...cases.map(({ shooting, pest }) => damageASecond(shooting, pest, tree) / damageASecond(shooting, pest, EMPTY_TREE)));
}

// docs/SKILLS.md, section 7. What is earned in the moment is not in these sums: a stun, a weak point, a Skirmisher's shot after a dodge.
describe("the builds the owner named, against a seat with no points and the same weapon (times the damage a second, at best)", () => {
  const QUICK = ["quickHands"] as const;
  /** Without a step of Quick hands and with all four, for which the tank has to spend past its 31 points. */
  const TREES = {
    dancer: [treeWith(PLANNED.dancer, QUICK), treeWith(PLANNED.dancer)],
    tank: [treeWith(PLANNED.tank), treeWith({ ...PLANNED.tank, aim: 4 })],
    gunner: [treeWith(PLANNED.gunner, QUICK), treeWith(PLANNED.gunner)],
  } as const;
  const MOST = { slow: 1.5, quick: 1.75 } as const;

  for (const [name, [slow, quick]] of Object.entries(TREES)) {
    const table = WEAPONS.map((tool) => ({ tool, slow: mostTimes(tool, slow), quick: mostTimes(tool, quick) }));
    test(`the ${name}: ${table.map((row) => `${row.tool} ${row.slow.toFixed(2)}, with Quick hands ${row.quick.toFixed(2)}`).join("; ")}`, () => {
      expect([slow.ranks.quickHands, quick.ranks.quickHands]).toEqual([0, 4]);
      for (const row of table) {
        expect(row.slow).toBeLessThanOrEqual(MOST.slow);
        expect(row.quick).toBeLessThanOrEqual(MOST.quick);
      }
    });
  }

  test("each is worth its points with the weapons it is built for", () => {
    const best = (tree: Tree) => Math.max(...WEAPONS.map((tool) => mostTimes(tool, tree)));

    expect([best(TREES.dancer[0]), best(TREES.tank[0]), best(TREES.gunner[0])].map((times) => Number(times.toFixed(2)))).toEqual([1.3, 1.15, 1.48]);
  });

  test("no legal tree does twice, and the most is 1.8 times: a Gunner devoted to strength and aim who is Handy, on a slowed pest", () => {
    // Every number here only grows with the steps of a rank, so the corners stand for all trees: see skills.test.ts.
    const rate = (tool: Weapon, level: number, tree: Tree): number => {
      const gun = gunOf(tool, { ...testWorld().farm, ...armedFor({ tool, level, away: 0 }, tree) });
      const { always, far, near, slowed } = gun?.shares ?? { always: NaN, far: NaN, near: NaN, slowed: NaN };
      return ((gun?.damage ?? NaN) * (1 + always + Math.max(far, near, 0) + slowed)) / (gun?.cooldown ?? NaN);
    };
    const corners = cornerTrees();
    const most = WEAPONS.flatMap((tool) => LEVELS.map((level) => corners.reduce((highest, tree) => Math.max(highest, rate(tool, level, tree)), 0) / rate(tool, level, EMPTY_TREE)));
    const fullest = treeWith({ strength: 14, aim: 14, craft: 8 });
    const shooting = { tool: "blunderbuss", level: 3, away: PLACES.far } as const;

    expect(Math.max(...most)).toBeCloseTo(1.8, 9);
    expect(damageASecond(shooting, "slug", fullest, 5) / damageASecond(shooting, "slug", EMPTY_TREE, 5)).toBeCloseTo(1.8, 9);
  });
});

/**
 * Damage in twenty seconds by a player who holds the trigger from 7 m and, with `dodging`, dodges across the line of fire whenever
 * the wait left is longer than a dodge and the breath is there. The wait divides nothing here, so a dodge that loaded a weapon would show.
 */
function damageInTwentySeconds(tool: Weapon, level: number, tree: Tree, dodging: boolean): number {
  const shooting = { tool, level, away: PLACES.far };
  const pest = () => PESTS.slug(SPOT.x + PLACES.far, 5);
  const body = bodyOf(NO_OUTFIT, tree);
  let world: World = testWorld({ farm: { ...armedFor(shooting, tree), ...pest() }, one: { ...SPOT, tool, hp: body.hp, stamina: body.stamina }, two: { x: -11, z: 11 } });
  world = applyAction(world, 0, { type: "shoot", down: true });
  let damage = 0;
  for (let tick = 1; tick <= 20 * TICK_HZ; tick += 1) {
    const before = playerIn(world, 0);
    const isFree = before.roll === 0 && before.queued.length === 0;
    // Recoil walks a shooter back and a person steps forward again: between dodges the shooter is put back on the line, and the pest where it was.
    world = { ...world, farm: { ...world.farm, ...pest() }, players: world.players.map((each) => (each.slot === 0 && isFree ? { ...each, x: SPOT.x, knock: { x: 0, z: 0 } } : each)) };
    const me = playerIn(world, 0);
    world = applyAction(world, 0, { type: "aim", angle: Math.atan2(SPOT.z - me.z, SPOT.x + PLACES.far - me.x), distance: Math.hypot(SPOT.x + PLACES.far - me.x, SPOT.z - me.z) });
    if (dodging && isFree && me.cooldown > ROLL.ticks * TICK && canRoll(me, body)) world = applyAction(world, 0, { type: "roll", x: 0, z: me.z <= SPOT.z ? 1 : -1, seq: tick });
    world = stepCombat(moveAll({ ...world, events: [] }, TICK, solidsOf(world.farm)), TICK);
    damage += world.events.reduce((sum, event) => sum + (event.type === "hit" && event.slot === 0 ? event.damage : 0), 0);
  }
  return damage;
}

// docs/SKILLS.md, section 7 counts damage with the trigger held. A knack that made a dodge a reload did up to 2.5 times with "shoot, dodge, shoot", for as long as anyone liked.
describe("shoot, dodge, shoot: twenty seconds on a slowed slug from 7 m, against a seat with no points that holds the trigger", () => {
  const TREES = { "Tumble load alone, 5 points": { ...EMPTY_TREE, ranks: { ...EMPTY_TREE.ranks, steady: 3 }, knacks: ["tumbleLoad"] }, "the plan's gunner": treeWith(PLANNED.gunner), "the tree of the 1.8 ceiling": treeWith({ strength: 14, aim: 14, craft: 8 }) } as const;
  const HEAVY = (["mortar", "blunderbuss"] as const).flatMap((tool) => LEVELS.map((level) => ({ tool, level })));

  for (const [name, tree] of Object.entries(TREES)) {
    const table = HEAVY.map(({ tool, level }) => {
      const plain = damageInTwentySeconds(tool, level, EMPTY_TREE, false);
      return { tool, level, held: damageInTwentySeconds(tool, level, tree, false) / plain, loop: damageInTwentySeconds(tool, level, tree, true) / plain };
    });
    test(`${name}: ${table.map((row) => `${row.tool} ${row.level} held ${row.held.toFixed(2)}, dodging ${row.loop.toFixed(2)}`).join("; ")}`, () => {
      expect(tree.knacks).toContain("tumbleLoad");
      for (const row of table) {
        // Whole pulls in twenty seconds put a held trigger a few hundredths either side of the exact 1.8.
        expect(row.held).toBeLessThan(1.9);
        expect(row.loop).toBeLessThan(2);
      }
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
