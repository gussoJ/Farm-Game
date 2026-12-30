// Spending skill points and taking them back: docs/PHASE16.md, sections 2 and 6.
import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { type Book, NEW_BOOK } from "./book";
import { nextRandom } from "./random";
import { costOf, EMPTY_TREE, KNACKS, legalTree, type RankId, RANKS, type Tree } from "./skills";
import { emptyUnpaid, respecPrice, skillsMessage, treeOf } from "./spending";
import type { Farm, Slot, World } from "./state";
import { playerIn, testWorld } from "./testWorld";
import { PLAYER_MAX_HP, SKILLS, STAMINA } from "./tuning";

const tree = (ranks: Partial<Record<RankId, number>> = {}, knacks: Tree["knacks"] = []): Tree => ({ ranks: { ...EMPTY_TREE.ranks, ...ranks }, knacks });
const FULL: Tree = { ranks: Object.fromEntries(RANKS.map((id) => [id, SKILLS.steps])) as Tree["ranks"], knacks: KNACKS };

const bookOf = (points: number): Book => ({ ...NEW_BOOK, threeStarNights: points });
const morning = (points: number, farm: Partial<Farm> = {}): World => testWorld({ farm: { phase: "morning", day: 10, money: 200, book: bookOf(points), ...farm } });
const spend = (world: World, slot: Slot, wanted: Tree): World => applyAction(world, slot, skillsMessage(wanted));

describe("the message", () => {
  test("carries a tree there and back, its knacks in the order of the list whatever order they were bought in", () => {
    const bought = tree({ wind: 3, mender: 4 }, ["shortRows", "runAndGun"]);

    expect(skillsMessage(bought)).toEqual({ type: "skills", r: [3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4], k: [0, 12] });
    expect(treeOf(skillsMessage(bought))).toEqual(tree({ wind: 3, mender: 4 }, ["runAndGun", "shortRows"]));
    expect(treeOf(skillsMessage(FULL))).toEqual(FULL);
  });
});

describe("spending", () => {
  test("is free, and the seat's tree is the one it sent while the partner's stays the very same", () => {
    const before = morning(5);

    for (const slot of [0, 1] as const) {
      const after = spend(before, slot, tree({ wind: 3 }, ["runAndGun"]));

      expect(after.farm.skills[slot]).toEqual(tree({ wind: 3 }, ["runAndGun"]));
      expect(after.farm.skills[1 - slot]).toBe(before.farm.skills[1 - slot]);
      expect(after.farm.money).toBe(200);
    }
  });

  test("only on the morning's screen", () => {
    for (const phase of ["day", "dusk", "night"] as const) {
      const before = morning(5, { phase });

      expect(spend(before, 0, tree({ wind: 1 }))).toBe(before);
    }
  });

  test.each([
    ["dearer than the farm's points", tree({ wind: 4, grit: 2 })],
    ["with a knack that is not open", tree({ wind: 2 }, ["runAndGun"])],
    ["the seat has already", EMPTY_TREE],
  ])("a tree %s changes nothing", (_which, wanted) => {
    const before = morning(5);

    expect(spend(before, 0, wanted)).toBe(before);
  });

  test("raises and lowers the seat's health and stamina to the new most at once, and nobody else's", () => {
    const before = morning(10);

    const stronger = spend(before, 1, tree({ grit: 4, wind: 2 }));
    const weaker = spend(stronger, 1, tree({ grit: 1 }));

    expect(playerIn(stronger, 1)).toMatchObject({ hp: PLAYER_MAX_HP + 20, stamina: STAMINA.max + 10 });
    expect(playerIn(weaker, 1)).toMatchObject({ hp: PLAYER_MAX_HP + 5, stamina: STAMINA.max });
    expect(playerIn(stronger, 0)).toBe(playerIn(before, 0));
  });
});

describe("taking points back", () => {
  const own = tree({ wind: 3, grit: 2 }, ["runAndGun"]);

  test("costs each point five and the round, and thirty at most", () => {
    expect(respecPrice(own, tree({ wind: 3, grit: 1 }, ["runAndGun"]), 10)).toBe(15);
    expect(respecPrice(own, tree({ wind: 3, grit: 2 }), 10)).toBe(30);
    expect(respecPrice(own, EMPTY_TREE, 20)).toBe(7 * 25);
    expect(respecPrice(own, EMPTY_TREE, 25)).toBe(7 * 30);
    expect(respecPrice(own, EMPTY_TREE, 80)).toBe(7 * 30);
  });

  test.each([
    [10, 17, 255],
    [20, 31, 775],
    [50, 61, 1830],
  ])("a whole tree on round %i, %i points, costs %i: between half a round and four rounds of an average pair's earning, about 470", (day, points, price) => {
    const knacks = KNACKS.slice(0, Math.max(0, Math.ceil((points - 48) / 2)));
    const steps = points - 2 * knacks.length;
    const ranks = Object.fromEntries(RANKS.map((id, place) => [id, Math.min(4, Math.max(0, steps - 4 * place))]));

    expect(respecPrice(tree(ranks, knacks), EMPTY_TREE, day)).toBe(price);
    expect(price).toBeGreaterThanOrEqual(470 / 2);
    expect(price).toBeLessThanOrEqual(470 * 4);
  });

  test("costs the same when the point goes somewhere else, and a point more costs nothing", () => {
    expect(respecPrice(own, tree({ wind: 3, grit: 1, spring: 1 }, ["runAndGun"]), 10)).toBe(15);
    expect(respecPrice(own, tree({ wind: 4, grit: 2 }, ["runAndGun"]), 10)).toBe(0);
  });

  test("is paid from the farm's money, without an event, which an older client could not take", () => {
    const after = spend(morning(7, { skills: [EMPTY_TREE, own] }), 1, tree({ sharpKnife: 2 }));

    expect(after.farm).toMatchObject({ money: 200 - 105, skills: [EMPTY_TREE, tree({ sharpKnife: 2 })] });
    expect(after.events).toEqual([]);
  });

  test("is refused whole when the farm cannot pay for all of it, and taken to the last coin", () => {
    const poor = morning(7, { skills: [own, EMPTY_TREE], money: 104 });
    const exact = morning(7, { skills: [own, EMPTY_TREE], money: 105 });

    expect(spend(poor, 0, EMPTY_TREE)).toBe(poor);
    expect(spend(exact, 0, EMPTY_TREE).farm.money).toBe(0);
  });
});

test("whatever two players send, both trees stay legal and the money falls by exactly the price of each step", () => {
  let random = 7;
  const below = (limit: number): number => {
    const [value, next] = nextRandom(random);
    random = next;
    return Math.floor(value * limit);
  };
  let world = morning(12, { money: 600 });
  let [taken, paid] = [0, 0];

  for (let turn = 0; turn < 3000; turn += 1) {
    const slot = below(2) === 0 ? 0 : 1;
    const own = world.farm.skills[slot];
    const rank = RANKS[below(RANKS.length)] ?? "wind";
    const knack = KNACKS[below(KNACKS.length)] ?? "vault";
    const ranks = { ...own.ranks, [rank]: below(SKILLS.steps + 1) };
    const wanted = { ranks, knacks: below(3) > 0 ? own.knacks : own.knacks.includes(knack) ? own.knacks.filter((id) => id !== knack) : [...own.knacks, knack] };
    const after = spend(world, slot, wanted);
    if (after === world) continue;
    taken += 1;
    paid += respecPrice(own, after.farm.skills[slot], world.farm.day);
    world = after;

    expect(world.farm.skills.every((each) => legalTree(each, 12))).toBe(true);
    expect(world.farm.money).toBe(600 - paid);
    expect(world.farm.money).toBeGreaterThanOrEqual(0);
  }
  expect(taken).toBeGreaterThan(20);
  expect(paid).toBeGreaterThan(0);
});

describe("at dawn", () => {
  const night = { phase: "night" } as const;
  const dear = tree({ grit: 4 });

  test("a tree with more spent than the farm has is emptied for free, and only that one", () => {
    const fine = tree({ wind: 3 });
    const dawn = morning(3, { skills: [fine, dear] });
    const woken = { ...dawn, players: dawn.players.map((each) => ({ ...each, hp: 120 })) };

    const after = emptyUnpaid({ ...dawn.farm, ...night }, woken);

    expect(after.farm.skills).toEqual([fine, EMPTY_TREE]);
    expect(after.farm.skills[0]).toBe(fine);
    expect(after.farm.money).toBe(dawn.farm.money);
    expect(playerIn(after, 1).hp).toBe(PLAYER_MAX_HP);
    expect(playerIn(after, 0).hp).toBe(120);
  });

  test("so is one whose knack lost what it stood on, though the farm has the points", () => {
    const dawn = morning(9, { skills: [tree({ wind: 1 }, ["runAndGun"]), EMPTY_TREE] });

    expect(emptyUnpaid({ ...dawn.farm, ...night }, dawn).farm.skills).toEqual([EMPTY_TREE, EMPTY_TREE]);
  });

  test("trees that are paid for stay, and at any other time so does one that is not", () => {
    const paid = morning(4, { skills: [dear, dear] });
    const unpaid = morning(3, { skills: [dear, dear] });

    expect(emptyUnpaid({ ...paid.farm, ...night }, paid)).toBe(paid);
    expect(emptyUnpaid(unpaid.farm, unpaid)).toBe(unpaid);
  });

  test("the points that are left can be spent again the same morning", () => {
    const dawn = morning(3, { skills: [dear, EMPTY_TREE], money: 0 });
    const emptied = emptyUnpaid({ ...dawn.farm, ...night }, dawn);

    const after = spend(emptied, 0, tree({ grit: 3 }));

    expect(costOf(after.farm.skills[0])).toBe(3);
  });
});
