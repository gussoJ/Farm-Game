// What a seat's boots, belt and ranks make of its body: docs/SKILLS.md section 2, and the table of docs/PHASE16.md section 3.
import { describe, expect, test } from "vitest";
import { type Body, bodyOf, type Branch, buildOf, EMPTY_TREE, KNACKS, legalTree, type RankId, RANKS, type Tree, USUAL_BODY } from "./skills";
import { bodyOfSeat, type GearId, newFarm, NO_OUTFIT, type Outfit } from "./state";
import { CHOP_SECONDS, CROSSBOW, FINISH, GEAR_EFFECTS, GLUE_TRAP, HEAVY_WALK, PERFECT, PLAYER_MAX_HP, POISE, ROLL, SKILLS, SLUG, STAMINA, TICK_HZ, TILE_REACH, WALL, WEAK_DAMAGE } from "./tuning";
import { gunOf } from "./weapons";

const tree = (ranks: Partial<Record<RankId, number>> = {}, knacks: Tree["knacks"] = []): Tree => ({ ranks: { ...EMPTY_TREE.ranks, ...ranks }, knacks });
const wearing = (boots: GearId | null, belt: GearId | null = null): Outfit => ({ ...NO_OUTFIT, worn: { boots, belt } });
const chopSeconds = (body: Body) => CHOP_SECONDS / body.chop;

describe("a body with no points", () => {
  test("is the usual one, number for number", () => {
    expect(bodyOf(NO_OUTFIT, EMPTY_TREE)).toEqual({
      ...{ hp: PLAYER_MAX_HP, stamina: STAMINA.max, regain: STAMINA.regain, sprintCost: STAMINA.sprint },
      ...{ dodge: ROLL.steps.reduce((sum, step) => sum + step, 0), speed: 1, heavyWalk: HEAVY_WALK, wades: false },
      ...{ ticksLess: { crossbow: 0, mortar: 0, blunderbuss: 0 }, poise: 1, weak: WEAK_DAMAGE, empowered: PERFECT.seconds },
      ...{ kickStamina: FINISH.stamina, thrown: 1, reach: TILE_REACH, chop: 1, mend: WALL.repairHp },
      ...{ damage: { light: 0, heavy: 0, far: 0, near: 0, slowed: 0 }, staggered: POISE.staggeredDamage, repairSeconds: WALL.repairSeconds },
      ...{ wallHp: 1, wallMore: 0, trapUses: GLUE_TRAP.uses, ammo: 1, cookSpeed: 1 },
      knacks: Object.fromEntries(KNACKS.map((id) => [id, false])),
      build: { devoted: [], leaning: [], hybrids: [] },
    });
    expect(USUAL_BODY).toEqual(bodyOf(NO_OUTFIT, EMPTY_TREE));
  });
});

describe("each rank", () => {
  // The number at no step, and at the fourth as the plan has it.
  test.each<[RankId, string, (body: Body) => number, number, number]>([
    ["wind", "most stamina", ({ stamina }) => stamina, 100, 120],
    ["spring", "meters of a dodge", ({ dodge }) => dodge, 3.9, 4.5],
    ["stride", "stamina a second of sprinting", ({ sprintCost }) => sprintCost, 16, 10],
    ["grit", "most health", ({ hp }) => hp, 100, 120],
    ["heavyHand", "poise a bolt takes", ({ poise }) => CROSSBOW.poise * poise, 9, 11.88],
    ["secondWind", "stamina of a finishing blow", ({ kickStamina }) => kickStamina, 25, 37],
    ["steady", "seconds the doubled shot keeps", ({ empowered }) => empowered, 2, 4],
    ["keenEye", "damage on a weak point", ({ weak }) => weak, 2, 2.4],
    ["sharpKnife", "seconds of chopping", chopSeconds, 3, 2],
    ["longArm", "meters of reach", ({ reach }) => reach, 2.4, 3],
    ["mender", "health one mend gives", ({ mend }) => mend, 10, 18],
  ])("%s: %s, and nothing else", (rank, _what, read, none, full) => {
    const at = (steps: number) => bodyOf(NO_OUTFIT, tree({ [rank]: steps }));

    expect(read(at(0))).toBeCloseTo(none, 9);
    expect(read(at(4))).toBeCloseTo(full, 9);
    expect(read(at(2))).toBeCloseTo((none + full) / 2, 9);
    const changed = (Object.keys(USUAL_BODY) as (keyof Body)[]).filter((key) => JSON.stringify(at(4)[key]) !== JSON.stringify(USUAL_BODY[key]));
    expect(changed).toHaveLength(1);
  });

  /** Eight points in strength and in aim without Quick hands: a Gunner. */
  const GUNNER = { grit: 4, heavyHand: 4, steady: 4, keenEye: 4 } as const;
  // docs/SKILLS.md, section 2: seconds between shots after no step, one, two, three and four.
  test.each<["crossbow" | "mortar" | "blunderbuss", number, "" | " with Gunner", readonly number[]]>([
    ["crossbow", 1, "", [0.65, 0.6, 0.6, 0.6, 0.6]],
    ["crossbow", 2, "", [0.55, 0.5, 0.5, 0.5, 0.5]],
    ["crossbow", 3, "", [0.45, 0.4, 0.4, 0.4, 0.4]],
    ["mortar", 1, "", [1.4, 1.4, 1.35, 1.35, 1.3]],
    ["mortar", 2, "", [1.2, 1.2, 1.15, 1.15, 1.1]],
    ["mortar", 3, "", [1, 1, 0.95, 0.95, 0.9]],
    ["blunderbuss", 1, "", [1.1, 1.1, 1.1, 1.05, 1]],
    ["blunderbuss", 2, "", [0.95, 0.95, 0.95, 0.9, 0.85]],
    ["blunderbuss", 3, "", [0.9, 0.9, 0.9, 0.85, 0.8]],
    ["crossbow", 1, " with Gunner", [0.65, 0.6, 0.6, 0.6, 0.6]],
    ["mortar", 1, " with Gunner", [1.35, 1.35, 1.3, 1.3, 1.25]],
    ["mortar", 2, " with Gunner", [1.15, 1.15, 1.1, 1.1, 1.05]],
    ["mortar", 3, " with Gunner", [0.95, 0.95, 0.9, 0.9, 0.85]],
    ["blunderbuss", 1, " with Gunner", [1.05, 1.05, 1.05, 1, 0.95]],
    ["blunderbuss", 2, " with Gunner", [0.9, 0.9, 0.9, 0.85, 0.8]],
    ["blunderbuss", 3, " with Gunner", [0.85, 0.85, 0.85, 0.8, 0.75]],
  ])("quickHands: the %s at level %i%s waits %j seconds, always a whole number of ticks", (weapon, level, hybrid, seconds) => {
    const waits = [0, 1, 2, 3, 4].map((quickHands) => {
      const farm = { ...newFarm(1), weapons: { crossbow: level, mortar: level, blunderbuss: level }, skills: [tree({ ...(hybrid && GUNNER), quickHands }), EMPTY_TREE] } as const;
      return gunOf(weapon, farm)?.cooldown ?? 0;
    });

    waits.forEach((wait, steps) => {
      expect(wait).toBeCloseTo(seconds[steps] ?? 0, 9);
      expect(wait * TICK_HZ).toBeCloseTo(Math.round(wait * TICK_HZ), 9);
    });
  });

  test("quickHands leaves the Seed Shooter its wait, which nobody crafted", () => {
    const farm = { ...newFarm(1), skills: [tree({ quickHands: 4 }), EMPTY_TREE] } as const;

    expect(gunOf("shooter", farm)).toEqual(gunOf("shooter", newFarm(1)));
  });
});

describe("boots and belts with ranks", () => {
  test("Spring and grippy boots add: 5.3 m at most", () => {
    expect(bodyOf(wearing("grippy"), EMPTY_TREE).dodge).toBeCloseTo(4.7, 9);
    expect(bodyOf(wearing("grippy"), tree({ spring: 4 })).dodge).toBeCloseTo(5.3, 9);
  });

  test("the chef belt halves what Sharp knife leaves", () => {
    expect(chopSeconds(bodyOf(wearing(null, "chef"), EMPTY_TREE))).toBeCloseTo(1.5, 9);
    expect(chopSeconds(bodyOf(wearing(null, "chef"), tree({ sharpKnife: 4 })))).toBeCloseTo(1, 9);
  });

  test("light boots walk 8% faster and muddy ones wade, and no rank does either", () => {
    const every = tree(Object.fromEntries(Object.keys(EMPTY_TREE.ranks).map((id) => [id, 4])));

    expect([bodyOf(wearing("light"), every).speed, bodyOf(wearing("muddy"), every).wades]).toEqual([1.08, true]);
    expect([bodyOf(NO_OUTFIT, every).speed, bodyOf(NO_OUTFIT, every).wades]).toEqual([1, false]);
  });
});

// docs/SKILLS.md, section 7. Only agility and strength reach a body's own numbers today; whoever builds the leanings and
// devotions finds them checked here too, with the least a dodge may be.
test("no legal tree, with any boots, breaks a ceiling: 130 health and three lunges down, three dodges a bar, 5.3 m a dodge, no speed, no slug staggered by one bolt", () => {
  const ways = (branch: Branch): readonly Tree[] =>
    RANKS.filter((id) => SKILLS.ranks[id].branch === branch).reduce<readonly Tree[]>(
      (trees, id) => trees.flatMap((each) => [0, 4].map((steps) => ({ ...each, ranks: { ...each.ranks, [id]: steps } }))),
      [0, 1, 2, 3, 4].map((count) => tree({}, KNACKS.filter((id) => SKILLS.knacks[id].branch === branch).slice(0, count))),
    );
  const both = ways("agility").flatMap((one) => ways("strength").map((other): Tree => {
    const ranks = RANKS.map((id) => [id, one.ranks[id] + other.ranks[id]]);
    return { ranks: Object.fromEntries(ranks) as Tree["ranks"], knacks: [...one.knacks, ...other.knacks] };
  }));
  const bodies = both.filter((each) => legalTree(each, 80)).flatMap((each) => ([null, "light", "grippy", "muddy"] as const).map((boots) => bodyOf(wearing(boots), each)));
  const most = (read: (body: Body) => number) => Math.max(...bodies.map(read));

  expect(bodies.length).toBeGreaterThan(1000);
  expect(most(({ hp }) => hp)).toBe(130);
  expect(3 * SLUG.lungeDamage).toBeGreaterThanOrEqual(130);
  expect(most(({ stamina }) => stamina)).toBeLessThan(4 * ROLL.cost - ROLL.leniency);
  expect(most(({ dodge }) => dodge)).toBeCloseTo(5.3, 9);
  expect(Math.min(...bodies.map(({ dodge }) => dodge))).toBeGreaterThan(3.3 - 1e-9);
  expect(most(({ speed }) => speed)).toBe(GEAR_EFFECTS.lightSpeed);
  expect(most(({ poise }) => poise) * CROSSBOW.poise).toBeLessThan(POISE.most.slug);
});

test("a body says yes or no for each knack, and what build its points add up to", () => {
  const some = tree({ wind: 4, spring: 4 }, ["runAndGun", "vault"]);

  const { knacks, build } = bodyOf(NO_OUTFIT, some);

  expect(Object.keys(knacks)).toEqual(KNACKS);
  expect(KNACKS.filter((id) => knacks[id])).toEqual(["runAndGun", "vault"]);
  expect(build).toEqual(buildOf(some));
});

test("each seat has a body of its own, from its own boots and tree", () => {
  const farm = { ...newFarm(1), outfit: wearing("light"), skills: [tree({ wind: 4 }), tree({ grit: 4 })] } as const;

  expect([bodyOfSeat(farm, 0), bodyOfSeat(farm, 1)].map(({ speed, stamina, hp }) => [speed, stamina, hp])).toEqual([[1.08, 120, 100], [1, 100, 120]]);
});
