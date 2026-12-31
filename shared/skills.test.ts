// The skill tree: docs/SKILLS.md, and docs/PHASE16.md section 1.
import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { NEW_BOOK } from "./book";
import { isSafe, walkingSpeed } from "./movement";
import { hurtPlayers } from "./past";
import { type Body, bodyOf, type Branch, BRANCHES, buildOf, costOf, EMPTY_TREE, KNACKS, legalTree, mostHpOf, pointsOf, type RankId, RANKS, shapeOf, spentIn, type Tree } from "./skills";
import { asSeat, type CraftedWeapon, type EliteId, type EnemyKind, type GearId, newFarm, newPlayer, NO_OUTFIT, seatFarm, type World } from "./state";
import { cornersIn, cornerTrees, treesIn } from "./testTrees";
import { PLANNED, playerIn, QUIET_NIGHT, run, testWorld, treeWith as spend } from "./testWorld";
import { BLUNDERBUSS, CROSSBOW, MORTAR, POISE, ROLL, SKILLS, SLUG, STAMINA, TICK_HZ } from "./tuning";
import { gunOf } from "./weapons";

const tree = (ranks: Partial<Record<RankId, number>> = {}, knacks: Tree["knacks"] = []): Tree => ({ ranks: { ...EMPTY_TREE.ranks, ...ranks }, knacks });
const knacksOf = (branch: Branch) => KNACKS.filter((id) => SKILLS.knacks[id].branch === branch);

test("the names stand in the order the saves and the skills message count on", () => {
  expect(RANKS).toEqual(["wind", "spring", "stride", "grit", "heavyHand", "secondWind", "quickHands", "steady", "keenEye", "sharpKnife", "longArm", "mender"]);
  expect(KNACKS).toEqual([
    ...["runAndGun", "vault", "flow", "sweep", "lendAHand", "strongBack", "shoulder", "lastStand"],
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
    expect(buildOf(spend(PLANNED.dancer))).toEqual({ devoted: ["agility"], leaning: ["aim"], hybrids: ["skirmisher"] });
    expect(buildOf(spend(PLANNED.tank))).toEqual({ devoted: ["strength"], leaning: ["craft"], hybrids: ["mason"] });
    expect(buildOf(spend(PLANNED.gunner))).toEqual({ devoted: ["strength", "aim"], leaning: [], hybrids: ["gunner"] });
    expect(buildOf(spend(PLANNED.homesteader))).toEqual({ devoted: ["craft"], leaning: ["strength"], hybrids: ["mason"] });
    expect(buildOf(spend(PLANNED.allRounder))).toEqual({ devoted: [], leaning: ["agility", "strength", "aim"], hybrids: ["brawler", "skirmisher", "gunner"] });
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

test("Grit gives two health a step, and the Tank two more", () => {
  expect([tree(), tree({ grit: 4 }), spend({ strength: 14 })].map(mostHpOf)).toEqual([100, 108, 110]);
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

/**
 * There are far too many legal trees to try one by one, so these try the corners. What a branch does to a number of the body
 * comes from two things alone: the steps of its ranks, each of which moves a number one way only, and whether its points make
 * the seat lean, be devoted or neither. So within a branch the most and the least of every number stand where each rank is empty or
 * full, which the first test checks against every legal tree of each branch. What the four branches do to a number is then added or
 * multiplied, and a hybrid asks only whether two branches lean, so the most and the least of all trees stand where all four branches
 * are at a corner, and those are few enough to try with every pair of boots and belt.
 */
describe("the ceilings, whatever the build", () => {
  /** Every number of a body, in order. */
  const numbersOf = ({ knacks: _, build: __, ...body }: Body): readonly number[] => Object.values(body).flatMap((value) => (typeof value === "object" ? (Object.values(value) as number[]) : [Number(value)]));
  /** The least and the most of each number over these trees. */
  function rangeOf(trees: readonly Tree[]) {
    const all = trees.map((each) => numbersOf(bodyOf(NO_OUTFIT, each)));
    return (all[0] ?? []).map((_, place) => {
      const values = all.map((numbers) => numbers[place] ?? NaN);
      return [Math.min(...values), Math.max(...values)];
    });
  }
  const BOOTS = [null, "light", "grippy", "muddy"] as const;
  const BELTS = [null, "medic", "ammo", "chef", "builder"] as const;
  const wearing = (boots: GearId | null, belt: GearId | null = null) => ({ worn: { boots, belt } });
  const bodies = cornerTrees().flatMap((each) => BOOTS.flatMap((boots) => BELTS.map((belt) => ({ boots, body: bodyOf(wearing(boots, belt), each) }))));
  const most = (read: (body: Body) => number) => bodies.reduce((highest, { body }) => Math.max(highest, read(body)), -Infinity);
  const least = (read: (body: Body) => number) => -most((body) => -read(body));

  test.each(BRANCHES)("no legal tree of %s has a number beyond those at its corners", (branch) => {
    const [every, corners] = [treesIn(branch), cornersIn(branch)];

    expect(every.length).toBeGreaterThan(500);
    expect(new Set(corners.flatMap((each) => [...buildOf(each).leaning.map(() => "leaning"), ...buildOf(each).devoted.map(() => "devoted")]))).toEqual(new Set(["leaning", "devoted"]));
    expect(rangeOf(every)).toEqual(rangeOf(corners));
  });

  test("the corners are legal, and as many as four branches with all boots and belts make", () => {
    const corners = BRANCHES.reduce((count, branch) => count * cornersIn(branch).length, 1);

    expect(bodies).toHaveLength(corners * BOOTS.length * BELTS.length);
    expect(cornerTrees().every((each) => legalTree(each, 80))).toBe(true);
  });

  test("health is at most 110, and two lunges still put anyone down", () => {
    expect(most(({ hp }) => hp)).toBe(110);
    expect(2 * SLUG.lungeDamage).toBeGreaterThanOrEqual(most(({ hp }) => hp));
  });

  test("a full bar is three dodges and never four, and it never fills faster than anyone's", () => {
    expect(most(({ stamina }) => stamina)).toBe(120);
    expect(most(({ stamina }) => stamina)).toBeLessThan(4 * ROLL.cost - ROLL.leniency);
    expect(least(({ stamina }) => stamina)).toBeGreaterThanOrEqual(3 * ROLL.cost - ROLL.leniency);
    expect(most(({ regain }) => regain)).toBe(STAMINA.regain);
  });

  test("a dodge is at most 5.3 m and at least 3.3", () => {
    expect(most(({ dodge }) => dodge)).toBeCloseTo(5.3, 9);
    expect(least(({ dodge }) => dodge)).toBeCloseTo(3.3, 9);
  });

  test("no skill adds speed on foot, whatever is in hand", () => {
    const player = { ...newPlayer(0, "Ann"), input: { x: 1, z: 0 } } as const;
    for (const tool of ["shooter", "crossbow", "mortar", "blunderbuss", "can"] as const) {
      for (const sprinting of [true, false]) {
        const faster = bodies.filter(({ body, boots }) => walkingSpeed({ ...player, tool, sprinting }, body) > walkingSpeed({ ...player, tool: "can", sprinting }, bodyOf(wearing(boots), EMPTY_TREE)));
        expect(faster).toEqual([]);
      }
    }
  });

  test("one bolt never staggers a healthy slug, at any level and with any blueprint", () => {
    // Only Heavy hand changes poise, so a full strength takes the most there is.
    const strongest = spend({ strength: 20 });
    const bolts = [1, 2, 3].flatMap((crossbow) => ([null, "twinBolts", "barbed"] as const).map((id) => {
      const outfit = { ...NO_OUTFIT, fitted: { ...NO_OUTFIT.fitted, crossbow: id } };
      return gunOf("crossbow", { ...newFarm(1), weapons: { crossbow, mortar: 0, blunderbuss: 0 }, outfit, skills: [strongest, EMPTY_TREE] })?.poise ?? Infinity;
    }));

    expect(most(({ poise }) => poise)).toBe(bodyOf(NO_OUTFIT, strongest).poise);
    expect(Math.max(...bolts)).toBeCloseTo(11.88, 9);
    expect(Math.max(...bolts)).toBeLessThan(POISE.most.slug);
  });

  test("the most a build adds to one shot is half, and the least it leaves is 0.7 of it", () => {
    const shares = ({ damage }: Body) => [damage.light, damage.heavy].flatMap((always) => [damage.far, damage.near, 0].flatMap((reach) => [damage.slowed, 0].map((slowed) => always + reach + slowed)));

    expect(most((body) => Math.max(...shares(body)))).toBeCloseTo(0.5, 9);
    expect(least((body) => Math.min(...shares(body)))).toBeCloseTo(-0.3, 9);
  });

  test("no build touches a dodge's safe time, its length in time, its cost or the perfect dodge's window", () => {
    const one = { x: 0, z: -2.5, roll: 0 };
    /** What a dodge of this tree is, tick by tick: safe or not, and perfect or not if something would have hit just then. */
    function dodge(own: Tree) {
      const start = applyAction(testWorld({ farm: { ...QUIET_NIGHT, skills: [own, EMPTY_TREE] }, one: { ...one, stamina: 100 }, two: { x: 11, z: 11 } }), 0, { type: "roll", x: 1, z: 0, seq: 1 });
      const ticks = Array.from({ length: ROLL.ticks + 1 }, (_, tick) => run(start, (tick + 1) / TICK_HZ));
      const met = (world: World) => hurtPlayers(world, [{ ...playerIn(world, 0), radius: 0.1, damage: 1, by: 9, angle: 0 }]).events.at(-1)?.type;
      return { cost: 100 - playerIn(start, 0).stamina, rolling: ticks.map((world) => playerIn(world, 0).roll), safe: ticks.map((world) => isSafe(playerIn(world, 0))), met: ticks.map(met) };
    }
    const usual = dodge(EMPTY_TREE);

    expect(usual.met).toContain("perfectDodge");
    for (const branch of BRANCHES) for (const each of cornersIn(branch)) expect(dodge(each)).toEqual(usual);
    expect(dodge(spend({ agility: 20, strength: 20, aim: 20, craft: 20 }))).toEqual(usual);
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

  describe("the plan's pair, with three stars one night in four and each pest beaten on its first round", () => {
    // Only kinds the game has: the compiler refuses any other name here.
    const today: Readonly<Partial<Record<`beaten.${EnemyKind}` | `elite.${EliteId}`, number>>> = { "beaten.slug": 1, "beaten.crow": 3, "beaten.spitter": 4, "beaten.beetle": 5, "elite.ironback": 5, "elite.queen": 10 };
    const onMorning = (met: Readonly<Record<string, number>>, round: number, starry = 1 / 4) => {
      const metBy = Object.entries(met).filter(([, day]) => day < round).map(([name]) => name);
      return after(round - 1, Math.floor((round - 1) * starry), metBy);
    };

    test("has 8 on the morning of round 5, 16 on 10, 23 on 15 and 29 on 20 with the six pests the game has", () => {
      expect([5, 10, 15, 20].map((round) => onMorning(today, round))).toEqual([8, 16, 23, 29]);
      // Without a single three-star night.
      expect(onMorning(today, 20, 0)).toBe(25);
    });

    test("has the plan's 8, 17, 24 and 31 once phase 8 brings its two pests", () => {
      const later = { ...today, "beaten.mole": 9, "beaten.harvester": 18 };

      expect([5, 10, 15, 20].map((round) => onMorning(later, round))).toEqual([8, 17, 24, 31]);
      expect(onMorning(later, 20, 0)).toBe(27);
    });
  });

  test("a farm on round 13 that kept no book before has a point for each night it lived through", () => {
    expect(after(12, 0, ["weapon.crossbow", "built.wall", "land.south"])).toBe(12);
  });
});
