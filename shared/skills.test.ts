// The skill tree: docs/SKILLS.md, and docs/PHASE16.md section 1.
import { describe, expect, test } from "vitest";
import { NEW_BOOK } from "./book";
import { type Branch, BRANCHES, buildOf, costOf, EMPTY_TREE, KNACKS, legalTree, mostHpOf, pointsOf, type RankId, RANKS, shapeOf, spentIn, type Tree } from "./skills";
import { asSeat, type CraftedWeapon, newFarm, seatFarm } from "./state";
import { testWorld } from "./testWorld";
import { BLUNDERBUSS, CROSSBOW, MORTAR, SKILLS, TICK_HZ } from "./tuning";

const tree = (ranks: Partial<Record<RankId, number>> = {}, knacks: Tree["knacks"] = []): Tree => ({ ranks: { ...EMPTY_TREE.ranks, ...ranks }, knacks });
const ranksOf = (branch: Branch) => RANKS.filter((id) => SKILLS.ranks[id].branch === branch);
const knacksOf = (branch: Branch) => KNACKS.filter((id) => SKILLS.knacks[id].branch === branch);

/** A legal tree with this many points in each branch: its ranks from the left, and as few knacks as that leaves. */
function spend(points: Partial<Record<Branch, number>>): Tree {
  return BRANCHES.reduce((sum, branch) => {
    const all = points[branch] ?? 0;
    const knacks = Math.max(0, Math.ceil((all - 12) / 2));
    const steps = ranksOf(branch).map((id, index) => [id, Math.min(4, Math.max(0, all - 2 * knacks - 4 * index))] as const);
    return { ranks: { ...sum.ranks, ...Object.fromEntries(steps) }, knacks: [...sum.knacks, ...knacksOf(branch).slice(0, knacks)] };
  }, EMPTY_TREE);
}

test("the names stand in the order the saves and the skills message count on", () => {
  expect(RANKS).toEqual(["wind", "spring", "stride", "grit", "heavyHand", "secondWind", "quickHands", "steady", "keenEye", "sharpKnife", "longArm", "mender"]);
  expect(KNACKS).toEqual([
    ...["runAndGun", "vault", "flow", "sweep", "lendAHand", "strongBack", "lastStand", "shoulder"],
    ...["tumbleLoad", "spotter", "sharpShot", "followThrough", "shortRows", "longPour", "trapper", "greenThumb"],
  ]);
});

describe("each seat's own tree", () => {
  const [ann, bob] = [tree({ wind: 1 }), tree({ grit: 2 }, ["lendAHand"])];
  const farm = { ...newFarm(1), skills: [ann, bob] } as const;

  test("comes first on the farm as that seat has it, and turning the farm back puts both where they were", () => {
    const turned = seatFarm(farm, 1);

    expect(seatFarm(farm, 0).skills).toEqual([ann, bob]);
    expect(turned.skills[0]).toBe(bob);
    expect(turned.skills[1]).toBe(ann);
    expect(seatFarm(turned, 1)).toEqual(farm);
  });

  test("is what a rule run as that seat changes, and the partner's stays the very same", () => {
    const world = testWorld({ farm });
    const more = tree({ grit: 3 });

    const after = asSeat(world, 1, (seated) => ({ ...seated, farm: { ...seated.farm, skills: [more, seated.farm.skills[1]] } }));

    expect(after.farm.skills[0]).toBe(ann);
    expect(after.farm.skills[1]).toBe(more);
  });
});

describe("the table", () => {
  test("a branch holds twenty points and the tree eighty, and a branch's knacks open at 3, 7, 11 and 15", () => {
    const full = spend({ agility: 20, strength: 20, aim: 20, craft: 20 });

    expect(BRANCHES.map((branch) => spentIn(full, branch))).toEqual([20, 20, 20, 20]);
    expect(costOf(full)).toBe(80);
    expect(full.knacks).toHaveLength(KNACKS.length);
    for (const branch of BRANCHES) expect(knacksOf(branch).map((id) => SKILLS.knacks[id].opens)).toEqual([3, 7, 11, 15]);
  });

  test("every crafted weapon waits a whole number of ticks at every step of Quick hands, and as long as the plan says at the last", () => {
    const levels = { crossbow: CROSSBOW.levels, mortar: MORTAR.levels, blunderbuss: BLUNDERBUSS.levels };
    const waits = (weapon: CraftedWeapon) => levels[weapon].map(({ cooldown }) => SKILLS.ranks.quickHands.ticks[weapon].map((less) => cooldown * TICK_HZ - less));

    for (const wait of (["crossbow", "mortar", "blunderbuss"] as const).flatMap(waits).flat()) expect(wait).toBeCloseTo(Math.round(wait), 9);
    const last = (weapon: CraftedWeapon) => waits(weapon).map((steps) => Math.round(steps.at(-1) ?? 0) / TICK_HZ);
    expect([last("crossbow"), last("mortar"), last("blunderbuss")]).toEqual([[0.6, 0.5, 0.4], [1.3, 1.1, 0.9], [1, 0.85, 0.8]]);
  });
});

test("points in a branch are its steps and two for each of its knacks", () => {
  const some = tree({ wind: 4, spring: 1, grit: 2 }, ["runAndGun", "vault"]);

  expect(BRANCHES.map((branch) => spentIn(some, branch))).toEqual([9, 2, 0, 0]);
  expect(costOf(some)).toBe(11);
});

describe("what a build is", () => {
  test.each([
    [7, [], []],
    [8, ["agility"], []],
    [13, ["agility"], []],
    [14, [], ["agility"]],
    [20, [], ["agility"]],
  ])("%i points in a branch: leaning %j, devoted %j", (points, leaning, devoted) => {
    expect(buildOf(spend({ agility: points }))).toEqual({ leaning, devoted, hybrids: [] });
  });

  test("a hybrid takes eight points in each of its two branches", () => {
    expect(buildOf(spend({ agility: 8, strength: 7 })).hybrids).toEqual([]);
    expect(buildOf(spend({ agility: 8, strength: 8 })).hybrids).toEqual(["brawler"]);
    expect(buildOf(spend({ strength: 14, aim: 14 })).hybrids).toEqual(["gunner"]);
  });

  test("every pair of branches has one hybrid", () => {
    expect(buildOf(spend({ agility: 8, strength: 8, aim: 8, craft: 8 })).hybrids).toEqual(["brawler", "skirmisher", "runner", "gunner", "mason", "snare"]);
  });

  test("the five builds of the plan are what it says they are", () => {
    expect(buildOf(spend({ agility: 20, aim: 8 }))).toEqual({ devoted: ["agility"], leaning: ["aim"], hybrids: ["skirmisher"] });
    expect(buildOf(spend({ strength: 20, craft: 8 }))).toEqual({ devoted: ["strength"], leaning: ["craft"], hybrids: ["mason"] });
    expect(buildOf(spend({ strength: 14, aim: 14 }))).toEqual({ devoted: ["strength", "aim"], leaning: [], hybrids: ["gunner"] });
    expect(buildOf(spend({ craft: 20, strength: 8 }))).toEqual({ devoted: ["craft"], leaning: ["strength"], hybrids: ["mason"] });
    expect(buildOf(spend({ agility: 8, strength: 8, aim: 8, craft: 7 }))).toEqual({ devoted: [], leaning: ["agility", "strength", "aim"], hybrids: ["brawler", "skirmisher", "gunner"] });
  });
});

test.each([
  ["nobody's", {}, 1, 1],
  ["a full strength's", { strength: 20 }, 1.3, 1],
  ["a full agility's", { agility: 20 }, 1, 1.15],
  ["both together", { agility: 20, strength: 20 }, 1.3, 1.15],
])("the body, %s: wider with health and taller with agility", (_whose, points, wide, tall) => {
  const shape = shapeOf(spend(points));

  expect(shape.wide).toBeCloseTo(wide, 9);
  expect(shape.tall).toBeCloseTo(tall, 9);
});

test("Grit gives five health a step, and the Tank ten more", () => {
  expect([tree(), tree({ grit: 4 }), spend({ strength: 14 })].map(mostHpOf)).toEqual([100, 120, 130]);
});

describe("a legal tree", () => {
  const all = 80;

  test("may be empty, full, or anything the points pay for", () => {
    const full = spend({ agility: 20, strength: 20, aim: 20, craft: 20 });

    expect([legalTree(EMPTY_TREE, 0), legalTree(full, 80), legalTree(full, 79)]).toEqual([true, true, false]);
  });

  test.each([5, -1, 0.5, Number.NaN])("has no rank at %d steps", (steps) => {
    expect(legalTree(tree({ wind: steps }), all)).toBe(false);
  });

  test("holds a knack only where its branch has the points without it", () => {
    expect(legalTree(tree({ wind: 2 }, ["runAndGun"]), all)).toBe(false);
    expect(legalTree(tree({ wind: 3 }, ["runAndGun"]), all)).toBe(true);
    // Points in another branch open nothing here.
    expect(legalTree(tree({ wind: 2, grit: 4 }, ["runAndGun"]), all)).toBe(false);
  });

  test("counts an earlier knack toward a later one, and never a later one toward an earlier", () => {
    expect(legalTree(tree({ wind: 4, spring: 1 }, ["runAndGun", "vault"]), all)).toBe(true);
    expect(legalTree(tree({ wind: 4 }, ["runAndGun", "vault"]), all)).toBe(false);
    expect(legalTree(tree({ wind: 1 }, ["runAndGun", "vault", "flow", "sweep"]), all)).toBe(false);
  });

  test("cannot lose a knack that a later one stands on before the later one is gone", () => {
    const both = tree({ wind: 4, spring: 1 }, ["runAndGun", "vault"]);

    expect(legalTree({ ...both, knacks: ["vault"] }, all)).toBe(false);
    expect(legalTree({ ...both, knacks: ["runAndGun"] }, all)).toBe(true);
    // With seven steps the later one stands without it.
    expect(legalTree(tree({ wind: 4, spring: 3 }, ["vault"]), all)).toBe(true);
  });

  test("holds a knack once, and no name the game does not know", () => {
    expect(legalTree(tree({ wind: 4 }, ["runAndGun", "runAndGun"]), all)).toBe(false);
    expect(legalTree({ ranks: tree({ wind: 4 }).ranks, knacks: ["moonwalk"] } as unknown as Tree, all)).toBe(false);
    expect(legalTree({ ranks: { ...EMPTY_TREE.ranks, juggling: 1 }, knacks: [] } as Tree, all)).toBe(false);
    expect(legalTree({ ranks: { wind: 1 }, knacks: [] } as unknown as Tree, all)).toBe(false);
  });
});

describe("the points a book pays", () => {
  const after = (nights: number, threeStarNights = 0, firsts: readonly string[] = []) => pointsOf({ ...NEW_BOOK, nights, threeStarNights, firsts: Object.fromEntries(firsts.map((name) => [name, 1])) });

  test("one for each of the first twenty nights, then one for every second", () => {
    expect([0, 1, 19, 20, 21, 22, 23, 50].map((nights) => after(nights))).toEqual([0, 1, 19, 20, 20, 21, 21, 35]);
  });

  test("one for a three-star night, and one for the first of a pest, an elite, a held place and a building stage", () => {
    expect(after(4, 2)).toBe(6);
    expect(after(0, 0, ["beaten.slug", "beaten.crow", "elite.queen", "held:moon", "stage:shed:1", "stage:shed:2"])).toBe(6);
  });

  test("nothing for any other first", () => {
    expect(after(0, 0, ["served.soup", "picked.golden", "land.south", "blueprint.rapid", "built.wall", "weapon.crossbow", "tech.bigCan", "gear.light", "found.plunger", "goal.elite"])).toBe(0);
  });

  test("the plan's pair, with three stars one night in four and each pest beaten on its first round, has 8 on the morning of round 5, 17 on 10, 24 on 15 and 31 on 20", () => {
    const met = { "beaten.slug": 1, "beaten.crow": 3, "beaten.spitter": 4, "beaten.beetle": 5, "elite.ironback": 5, "beaten.mole": 9, "elite.queen": 10, "beaten.harvester": 18 };
    const metBy = (round: number) => Object.entries(met).filter(([, day]) => day < round).map(([name]) => name);
    const onMorning = (round: number, starry = 1 / 4) => after(round - 1, Math.floor((round - 1) * starry), metBy(round));

    expect([5, 10, 15, 20].map((round) => onMorning(round))).toEqual([8, 17, 24, 31]);
    // Without a single three-star night.
    expect(onMorning(20, 0)).toBe(27);
  });

  test("a farm on round 13 that kept no book before has a point for each night it lived through", () => {
    expect(after(12, 0, ["weapon.crossbow", "built.wall", "land.south"])).toBe(12);
  });
});
