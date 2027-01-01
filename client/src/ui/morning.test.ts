import { describe, expect, test } from "vitest";
import { EMPTY_TREE, type Tree } from "../../../shared/skills";
import { viewOf } from "../../../shared/snapshot";
import { EMPTY_TILE, type Farm, NO_CROPS, seatFarm } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { CROPS, CROWS_FROM_DAY, DISH_FROM_DAY } from "../../../shared/tuning";
import { NEW_BOOK } from "../../../shared/book";
import { bestFell, crowsSoon, dishSoon, fieldsNow, leftOver, skillsChanged } from "./morning";

const viewWith = (farm: Partial<Farm> = {}) => viewOf(testWorld({ farm: { phase: "morning", crops: NO_CROPS, ...farm } }), 0);
const lastTomatoDay = DISH_FROM_DAY.sauce - CROPS.tomato.days;

describe("the dish that joins the orders next", () => {
  test("is announced with the last day its crop can be planted in time", () => {
    expect(dishSoon(viewWith({ day: 1 }))).toBe(`Tomato Sauce from day ${DISH_FROM_DAY.sauce}. Plant 2 tomatoes by day ${lastTomatoDay}.`);
    expect(dishSoon(viewWith({ day: lastTomatoDay }))).toBe(`Tomato Sauce from day ${DISH_FROM_DAY.sauce}. Plant 2 tomatoes today.`);
    expect(dishSoon(viewWith({ day: lastTomatoDay + 1 }))).toContain("Plant 2 tomatoes now.");
  });

  test("moves on to the next dish once enough is planted or in store", () => {
    const tomato = { ...EMPTY_TILE, crop: "tomato" } as const;
    expect(dishSoon(viewWith({ day: 2, tiles: [tomato, tomato] }))).toContain("Pumpkin Pie from day");
    expect(dishSoon(viewWith({ day: 2, tiles: [tomato], crops: { ...NO_CROPS, tomato: 1 } }))).toContain("Plant 1 pumpkin");
    expect(dishSoon(viewWith({ day: 2, crops: { ...NO_CROPS, tomato: 2, pumpkin: 1, mushroom: 0 } }))).toBeNull();
  });

  test("is silent once every dish is on the menu", () => {
    expect(dishSoon(viewWith({ day: DISH_FROM_DAY.feast }))).toBeNull();
  });
});

test("crows are announced the day before and on the first day they come, and never again", () => {
  expect(crowsSoon({ day: CROWS_FROM_DAY - 2 })).toBeNull();
  expect(crowsSoon({ day: CROWS_FROM_DAY - 1 })).toBe(`Crows from day ${CROWS_FROM_DAY}. They fly over walls.`);
  expect(crowsSoon({ day: CROWS_FROM_DAY })).toBe("Crows from tonight. They fly over walls.");
  expect(crowsSoon({ day: CROWS_FROM_DAY + 1 })).toBeNull();
});

test("the fields get one line, only when some soil is tired", () => {
  const tired = { ...EMPTY_TILE, soil: 0 };
  expect(fieldsNow(viewWith({ tiles: [tired, tired, tired, EMPTY_TILE] }))).toBe("3 tiles are tired");
  expect(fieldsNow(viewWith({ tiles: [tired, EMPTY_TILE] }))).toBe("1 tile is tired");
  expect(fieldsNow(viewWith({ tiles: [EMPTY_TILE] }))).toBeNull();
});

describe("skill trees that changed", () => {
  const grit = (steps: number): Tree => ({ ...EMPTY_TREE, ranks: { ...EMPTY_TREE.ranks, grit: steps } });
  /** Round 10 as the second seat's own client holds it. */
  const mine = (own: Tree, partners: Tree, farm: Partial<Farm> = {}) => seatFarm(viewWith({ day: 10, skills: [partners, own], ...farm }), 1);

  test("a partner who took points back is named with the price, in one line", () => {
    expect(skillsChanged(mine(EMPTY_TREE, grit(4)), mine(EMPTY_TREE, grit(1)), 1)).toBe("One rebuilt their skills: 45.");
  });

  test("a player who took points back reads where the money went", () => {
    expect(skillsChanged(mine(grit(4), EMPTY_TREE), mine(grit(1), EMPTY_TREE), 1)).toBe("You rebuilt your skills: 45.");
  });

  test("whoever only spends gets no line", () => {
    expect(skillsChanged(mine(EMPTY_TREE, grit(1)), mine(EMPTY_TREE, grit(4)), 1)).toBeNull();
    expect(skillsChanged(mine(grit(1), EMPTY_TREE), mine(grit(4), EMPTY_TREE), 1)).toBeNull();
    expect(skillsChanged(mine(grit(4), grit(2)), mine(grit(4), grit(2), { money: 3 }), 1)).toBeNull();
  });

  test("a tree that dawn emptied is said to its own player, and not as something the partner paid for", () => {
    const night = { phase: "night", day: 9 } as const;

    expect(skillsChanged(mine(grit(4), EMPTY_TREE, night), mine(EMPTY_TREE, EMPTY_TREE), 1)).toBe("Skills changed in an update. All your points are free to spend again.");
    expect(skillsChanged(mine(EMPTY_TREE, grit(4), night), mine(EMPTY_TREE, EMPTY_TREE), 1)).toBeNull();
    expect(skillsChanged(mine(EMPTY_TREE, EMPTY_TREE, night), mine(EMPTY_TREE, EMPTY_TREE), 1)).toBeNull();
  });
});

test("a drop nobody walked over is told in the morning, with who got it", () => {
  const { players } = viewWith();
  const found = { type: "rareFound", slot: 1, drop: "wobbler", level: 1, left: true, x: 0, z: 0 } as const;

  expect(leftOver([found], players, 0)).toBe("A Pink Wobbler was left in the field. Two got it.");
  expect(leftOver([found], players, 1)).toBe("A Pink Wobbler was left in the field. You got it: press 3 to hold it.");
  expect(leftOver([{ ...found, level: 2 }], players, 1)).toBe("A Pink Wobbler was left in the field. You got it: yours is level 2 now.");
  expect(leftOver([], players, 0)).toBeNull();
});

test("a crate nobody opened is not told beside the weapon: the line of what was found tells it", () => {
  const { players } = viewWith();
  const found = { type: "rareFound", slot: 1, drop: "ribbonCrate", thing: "chickenSuit", left: true, x: 0, z: 0 } as const;
  const weapon = { type: "rareFound", slot: 0, drop: "wobbler", level: 1, left: true, x: 0, z: 0 } as const;

  expect(leftOver([found], players, 0)).toBeNull();
  expect(leftOver([weapon, found], players, 1)).toBe("A Pink Wobbler was left in the field. One got it.");
  expect(leftOver([{ ...weapon, left: false }], players, 1)).toBeNull();
});

describe("a best that fell", () => {
  const after = (bests: Farm["book"]["bests"], day = 5) => bestFell({ day, book: { ...NEW_BOOK, bests } });
  const yesterday = { day: 4, was: 1 };

  test("is named in the morning in one short line", () => {
    expect(after({ van: { ...yesterday, value: 412 } })).toBe("New best: the van paid 412.");
    expect(after({ orderStreak: { ...yesterday, value: 5 } })).toBe("New best: 5 full orders in a row.");
    expect(after({ pests: { ...yesterday, value: 31 } })).toBe("New best: 31 pests in one night.");
    expect(after({ cleanRun: { ...yesterday, value: 4 } })).toBe("New best: 4 nights in a row with the Field star.");
    expect(after({ threeStarRun: { ...yesterday, value: 3 } })).toBe("New best: 3 three-star nights in a row.");
    expect(after({ dish: { ...yesterday, value: 84, what: "pie" } })).toBe("New best: a Pumpkin Pie sold for 84.");
  });

  test("names the crop with its quality, and a plain one without", () => {
    expect(after({ crop: { ...yesterday, value: 20, what: "pumpkin.golden" } })).toBe("New best: a golden pumpkin picked.");
    expect(after({ crop: { ...yesterday, value: 14, what: "pumpkin.good" } })).toBe("New best: a good pumpkin picked.");
    expect(after({ crop: { ...yesterday, value: 10, what: "pumpkin.normal" } })).toBe("New best: a pumpkin picked.");
  });

  test("is not named when it was the first of its kind, or fell on an earlier day", () => {
    expect(after({ van: { value: 412, day: 4, was: 0 } })).toBeNull();
    expect(after({ van: { ...yesterday, value: 412 } }, 6)).toBeNull();
    expect(after({})).toBeNull();
  });

  test("is not named for a run of two, which the book still shows", () => {
    expect(after({ cleanRun: { ...yesterday, value: 2 } })).toBeNull();
    expect(after({ cleanRun: { ...yesterday, value: 3 } })).toBe("New best: 3 nights in a row with the Field star.");
  });

  test("only the first is named when more than one fell", () => {
    expect(after({ pests: { ...yesterday, value: 31 }, van: { ...yesterday, value: 412 } })).toBe("New best: the van paid 412.");
  });
});
