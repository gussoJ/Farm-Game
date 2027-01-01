import { describe, expect, test } from "vitest";
import { BRANCHES, EMPTY_TREE, KNACKS, type KnackId, type RankId, RANKS, type Tree } from "../../../shared/skills";
import { NO_OUTFIT, NOTHING_FITTED } from "../../../shared/state";
import { SLUG } from "../../../shared/tuning";
import { asTheirs, buildSays, comingSays, knackSays, leftSays, lungesSay, rankSays, shapeSays, vineAt } from "./skillWords";

const tree = (ranks: Partial<Record<RankId, number>>, knacks: readonly KnackId[] = []): Tree => ({ ranks: { ...EMPTY_TREE.ranks, ...ranks }, knacks });
const bare = { weapons: { crossbow: 0, mortar: 0, blunderbuss: 0 }, fitted: NOTHING_FITTED, outfit: NO_OUTFIT };
const armed = { ...bare, weapons: { crossbow: 1, mortar: 2, blunderbuss: 0 } };

describe("the morning's line", () => {
  test("says how many points wait to be spent", () => {
    expect(leftSays(2, 9)).toBe("2 skill points to spend");
    expect(leftSays(1, 9)).toBe("1 skill point to spend");
  });

  test("says that all are spent, and when the first one comes", () => {
    expect(leftSays(0, 9)).toBe("All points spent");
    expect(leftSays(0, 0)).toBe("First point tomorrow");
  });
});

describe("the card of a rank", () => {
  test("gives the plain number of the next step beside today's", () => {
    expect(rankSays("spring", EMPTY_TREE, bare)).toBe("Dodge 4.05 m, not 3.9.");
    expect(rankSays("wind", tree({ wind: 1 }), bare)).toBe("Stamina 110, not 105.");
    expect(rankSays("grit", EMPTY_TREE, bare)).toBe("Health 102, not 100. Two lunges in a row still put you down.");
    expect(rankSays("grit", tree({ grit: 4 }), bare)).toBe("Health 108. This is as far as it goes. Two lunges in a row put you down.");
    expect(rankSays("sharpKnife", EMPTY_TREE, bare)).toBe("Chopping takes 2.75 s, not 3.");
    expect(rankSays("heavyHand", EMPTY_TREE, bare)).toBe("Your shots stagger pests 8% harder.");
    expect(rankSays("heavyHand", tree({ heavyHand: 1 }), bare)).toBe("Your shots stagger pests 16% harder, not 8%.");
  });

  test("counts the boots and the belt this seat wears", () => {
    const outfit = { ...NO_OUTFIT, worn: { boots: "grippy", belt: "chef" } } as const;

    expect(rankSays("spring", EMPTY_TREE, { ...bare, outfit })).toBe("Dodge 4.85 m, not 4.7.");
    expect(rankSays("sharpKnife", EMPTY_TREE, { ...bare, outfit })).toBe("Chopping takes 1.38 s, not 1.5.");
  });

  test("of a full rank says what it gives now", () => {
    expect(rankSays("spring", tree({ spring: 4 }), bare)).toBe("Dodge 4.5 m. This is as far as it goes.");
  });
});

describe("health in hits", () => {
  const { lungeDamage: one } = SLUG;

  test("says how many lunges it takes, and that more health changed nothing while it does not", () => {
    expect(lungesSay(2 * one, 2 * one - 1, false)).toBe("two lunges in a row still put you down");
    expect(lungesSay(2 * one, null, false)).toBe("two lunges in a row put you down");
    expect(lungesSay(one, one, false)).toBe("one lunge still puts you down");
  });

  test("says so once the numbers give a lunge more", () => {
    expect(lungesSay(2 * one + 1, 2 * one, false)).toBe("three lunges in a row put you down, not two");
  });

  test("leaves Last stand out of it for whoever has it, since that turns one hit away each night", () => {
    expect(lungesSay(2 * one, 2 * one, true)).toBe("Last stand aside, two lunges in a row still put you down");
    expect(rankSays("grit", tree({ grit: 1 }, ["lastStand"]), bare)).toBe("Health 104, not 102. Last stand aside, two lunges in a row still put you down.");
  });
});

describe("the card of quick hands", () => {
  test("says what the next step does for the weapons this seat owns", () => {
    expect(rankSays("quickHands", EMPTY_TREE, armed)).toBe("Carrot Crossbow: 0.6 s between shots, not 0.65.");
    expect(rankSays("quickHands", tree({ quickHands: 1 }), armed)).toBe("Tomato Mortar: 1.15 s between shots, not 1.2.");
  });

  test("says so when the next step does nothing for them, or when there are none", () => {
    expect(rankSays("quickHands", tree({ quickHands: 2 }), armed)).toBe("The next step changes nothing for the weapons you have.");
    expect(rankSays("quickHands", EMPTY_TREE, bare)).toBe("Quicker shots with weapons from the workbench. You have none yet.");
  });

  test("does not count the Pink Wobbler, which nobody crafts and no step makes quicker", () => {
    expect(rankSays("quickHands", EMPTY_TREE, { ...bare, weapons: { ...bare.weapons, wobbler: 1 } })).toBe("Quicker shots with weapons from the workbench. You have none yet.");
    expect(rankSays("quickHands", tree({ quickHands: 4 }), { ...armed, weapons: { ...armed.weapons, wobbler: 1 } })).not.toContain("Wobbler");
  });

  test("full, says what each weapon waits now", () => {
    expect(rankSays("quickHands", tree({ quickHands: 4 }), armed)).toBe("Carrot Crossbow 0.6 s, Tomato Mortar 1.1 s between shots. This is as far as it goes.");
  });
});

test("every card is short enough to read at a glance and leaves no number unrounded", () => {
  const cards = [...KNACKS.map(knackSays), ...RANKS.flatMap((id) => [0, 1, 2, 3, 4].map((steps) => rankSays(id, tree({ [id]: steps }), armed)))];

  for (const words of cards) {
    expect(words.split(/\s+/).length, words).toBeLessThanOrEqual(17);
    expect(words, words).not.toMatch(/\d\.\d{3}|NaN|undefined/);
    expect(words, words).toMatch(/\.$/);
  }
});

describe("the build", () => {
  test("is named by its devotions first and then what it leans to", () => {
    const dancer = tree({ wind: 4, spring: 4, stride: 4, quickHands: 4, steady: 4 }, ["runAndGun"]);

    expect(buildSays(dancer).name).toBe("Dancer, Sharp");
    expect(buildSays(dancer).hybrids).toBe("Skirmisher");
    expect(buildSays(EMPTY_TREE)).toEqual({ name: "", hybrids: "", gives: "", costs: "" });
  });

  test("says what it gives and what it costs, straight from the table", () => {
    const leaning = buildSays(tree({ wind: 4, spring: 4 }));
    const tank = buildSays(tree({ grit: 4, heavyHand: 4, secondWind: 4 }, ["lendAHand"]));

    expect(leaning.gives).toBe("Light weapons do 10% more damage. Light weapons are the Seed Shooter and the Carrot Crossbow.");
    expect(leaning.costs).toBe("Hits and recoil throw you 25% farther.");
    expect(tank.gives).toBe("Heavy weapons do 20% more damage. You have 2 more health. Two lunges in a row still put you down. Hits and recoil throw you 50% less far. Heavy weapons are the Tomato Mortar and the Pumpkin Blunderbuss.");
    expect(tank.costs).toBe("Your dodge is 0.6 m shorter. Your stamina comes back 15% slower.");
  });

  test("names the weapons of a weight where it speaks of them, and the Pink Wobbler only to whoever has found it", () => {
    const [light, sharp] = [tree({ wind: 4, spring: 4 }), tree({ quickHands: 4, steady: 4 })];

    expect(buildSays(light, true).gives).toContain("Light weapons are the Seed Shooter, the Pink Wobbler and the Carrot Crossbow.");
    expect(buildSays(light).gives).not.toContain("Wobbler");
    expect(buildSays(sharp).gives).not.toContain("weapons are");
  });

  test("lets opposite costs meet, as the rules do", () => {
    const both = buildSays(tree({ wind: 4, spring: 4, grit: 4, heavyHand: 4 }));

    expect(both.gives).toContain("throw you 6% less far");
    expect(both.costs).not.toContain("farther");
  });

  test("of a full tree names all four devotions and all six hybrids", () => {
    const full = tree(Object.fromEntries(RANKS.map((id) => [id, 4])), KNACKS);

    expect(buildSays(full).name).toBe("Dancer, Tank, Marksman, Homesteader");
    expect(buildSays(full).hybrids.split(", ")).toHaveLength(6);
    expect(comingSays(full)).toBeNull();
  });
});

describe("the build that is coming", () => {
  test("is seen before its points are spent, with what it will give and cost", () => {
    const near = comingSays(tree({ grit: 4, heavyHand: 4, secondWind: 4 }));

    expect(near?.title).toBe("2 more in strength: Tank");
    expect(near?.gives).toContain("20% more damage");
    expect(near?.gives).toContain("You have 2 more health. Two lunges in a row still put you down.");
    expect(near?.costs).toContain("dodge");
  });

  test("is the nearest one, and with none begun there is none", () => {
    expect(comingSays(tree({ wind: 2, grit: 3 }))?.title).toBe("5 more in strength: Sturdy");
    expect(comingSays(EMPTY_TREE)).toBeNull();
  });

  test("names the hybrid that comes with it", () => {
    const near = comingSays(tree({ wind: 4, spring: 4, quickHands: 4, steady: 3 }));

    expect(near?.title).toBe("1 more in aim: Sharp and Skirmisher");
    expect(near?.gives).toContain("of a dodge");
  });

  test("names a weight's weapons when it is the first to speak of them, and not again when the build of today has", () => {
    expect(comingSays(tree({ grit: 4, heavyHand: 3 }))?.gives).toContain("Heavy weapons are the Tomato Mortar and the Pumpkin Blunderbuss.");
    // Gunner comes to someone who leans to aim only: nothing has named the heavy weapons yet.
    expect(comingSays(tree({ quickHands: 4, steady: 4, grit: 4, heavyHand: 3 }))?.gives).toContain("Heavy weapons are");
    expect(comingSays(tree({ grit: 4, heavyHand: 4, quickHands: 4, steady: 3 }))?.gives).not.toContain("weapons are");
    expect(comingSays(tree({ grit: 4, heavyHand: 4, secondWind: 4 }))?.gives).not.toContain("weapons are");
  });
});

test("beside the partner's tree every word speaks of the partner, and not to the reader", () => {
  const full = tree(Object.fromEntries(RANKS.map((id) => [id, 4])), KNACKS);
  const builds = [full, tree({ grit: 4, heavyHand: 4, secondWind: 4 }, ["lastStand"]), tree({ wind: 4, spring: 4 })].flatMap((each) => [buildSays(each), comingSays(each)]);
  const words = [...KNACKS.map(knackSays), ...RANKS.flatMap((id) => [rankSays(id, EMPTY_TREE, bare), rankSays(id, full, armed)]), shapeSays(EMPTY_TREE), ...builds.flatMap((each) => [each?.gives ?? "", each?.costs ?? ""])];

  for (const said of words.map(asTheirs)) expect(said, said).not.toMatch(/\byou(r|rs)?\b|(throw|put|puts|makes) they/i);
  expect(asTheirs(buildSays(tree({ wind: 4, spring: 4 })).costs)).toBe("Hits and recoil throw them 25% farther.");
  expect(asTheirs("You have 2 more health. Your dodge is 0.6 m shorter.")).toBe("They have 2 more health. Their dodge is 0.6 m shorter.");
});

test("the body's change is told in plain shares, and what makes it when there is none", () => {
  expect(shapeSays(EMPTY_TREE)).toBe("Health makes you wider, agility taller.");
  expect(shapeSays(tree({ grit: 4 }))).toBe("24% wider");
  expect(shapeSays(tree({ grit: 4, wind: 4, spring: 4, stride: 4 }))).toBe("9% taller, 24% wider");
});

test("a branch's vine reaches each knack's plate at the very point that opens it", () => {
  expect(vineAt(0)).toBe(0);
  expect([3, 7, 11, 15].map(vineAt)).toEqual([0.125, 0.375, 0.625, 0.875]);
  expect(vineAt(20)).toBe(1);
  for (let spent = 1; spent <= 20; spent += 1) expect(vineAt(spent)).toBeGreaterThan(vineAt(spent - 1));
  expect(BRANCHES).toHaveLength(4);
});
