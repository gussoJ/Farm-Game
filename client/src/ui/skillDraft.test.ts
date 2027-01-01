import { describe, expect, test } from "vitest";
import { costOf, EMPTY_TREE, KNACKS, legalTree, type KnackId, type RankId, RANKS, type Tree } from "../../../shared/skills";
import { RESPEC } from "../../../shared/tuning";
import { NEW_BOOK, NEW_NIGHT } from "../../../shared/book";
import { closingOf, lineSays, moreFor, priceSays, startFrom, withKnack, withSteps } from "./skillDraft";

const tree = (ranks: Partial<Record<RankId, number>>, knacks: readonly KnackId[] = []): Tree => ({ ranks: { ...EMPTY_TREE.ranks, ...ranks }, knacks });

describe("the morning's line", () => {
  const night = (downs: number) => ({ ...NEW_BOOK, lastNight: { ...NEW_NIGHT, downs } });
  const sturdy = tree({ grit: 4, heavyHand: 4 });

  test("after a night someone went down adds what a point taken back costs today", () => {
    const { each } = closingOf(sturdy, sturdy, { day: 10, money: 0, isConnected: true });

    expect(each).toBe(15);
    expect(lineSays({ own: sturdy, points: 9 }, { day: 10, book: night(1) })).toBe("1 skill point to spend. A\u00a0point back costs 15.");
    expect(lineSays({ own: sturdy, points: 8 }, { day: 10, book: night(2) })).toBe("Sturdy. A\u00a0point back costs 15.");
  });

  test("on any other morning is as it was", () => {
    expect(lineSays({ own: sturdy, points: 9 }, { day: 10, book: night(0) })).toBe("1 skill point to spend");
    expect(lineSays({ own: sturdy, points: 8 }, { day: 10, book: NEW_BOOK })).toBe("Sturdy");
  });

  test("names no price to whoever has no point to take back", () => {
    expect(lineSays({ own: EMPTY_TREE, points: 2 }, { day: 3, book: night(1) })).toBe("2 skill points to spend");
  });
});

describe("a step of a rank in the draft", () => {
  test("is bought with a point, and the tree it came from stays as it was", () => {
    const { tree: next, why } = withSteps(EMPTY_TREE, "spring", 1, 3);

    expect(next?.ranks.spring).toBe(1);
    expect(why).toBeNull();
    expect(EMPTY_TREE.ranks.spring).toBe(0);
  });

  test("several at once cost a point each, and are refused when there are too few", () => {
    expect(withSteps(EMPTY_TREE, "wind", 4, 4).tree?.ranks.wind).toBe(4);
    expect(withSteps(EMPTY_TREE, "wind", 4, 3)).toEqual({ tree: null, why: "That takes 4 points. You have 3." });
  });

  test("is refused with no points left, in words that say where more come from", () => {
    expect(withSteps(tree({ grit: 2 }), "grit", 3, 2)).toEqual({ tree: null, why: "No points left. Each night brings more." });
  });

  test("never goes past the last or below none", () => {
    expect(withSteps(tree({ grit: 4 }), "grit", 5, 80).why).toBe("Grit is as far as it goes.");
    expect(withSteps(EMPTY_TREE, "grit", -1, 80)).toEqual({ tree: null, why: "There is nothing to take back." });
  });

  test("cannot be taken back from under a knack, and the refusal names it", () => {
    const standing = tree({ wind: 3 }, ["runAndGun"]);

    expect(withSteps(standing, "wind", 2, 80)).toEqual({ tree: null, why: "Run and gun stands on this. Take Run and gun back first." });
    expect(withSteps(tree({ wind: 4 }, ["runAndGun"]), "wind", 3, 80).tree?.ranks.wind).toBe(3);
  });
});

describe("a knack in the draft", () => {
  test("stays closed until its branch holds enough points, and says how many more", () => {
    expect(moreFor(EMPTY_TREE, "runAndGun")).toBe(3);
    expect(moreFor(tree({ wind: 2 }), "runAndGun")).toBe(1);
    expect(withKnack(tree({ wind: 2 }), "runAndGun", 80)).toEqual({ tree: null, why: "1 more point in agility opens this." });
    expect(withKnack(EMPTY_TREE, "vault", 80)).toEqual({ tree: null, why: "7 more points in agility open this." });
  });

  test("is bought with two points", () => {
    const open = tree({ wind: 3 });

    expect(withKnack(open, "runAndGun", 5).tree?.knacks).toEqual(["runAndGun"]);
    expect(withKnack(open, "runAndGun", 4)).toEqual({ tree: null, why: "That takes 2 points. You have 1." });
  });

  test("is taken back by choosing it again, but not while a later one stands on it", () => {
    const both = tree({ wind: 4, spring: 1 }, ["runAndGun", "vault"]);

    expect(withKnack(both, "runAndGun", 80)).toEqual({ tree: null, why: "Vault stands on this. Take Vault back first." });
    expect(withKnack(both, "vault", 80).tree?.knacks).toEqual(["runAndGun"]);
  });

  test("a full branch comes apart from its last knack to its first", () => {
    let left = tree({ wind: 4, spring: 4, stride: 4 }, ["runAndGun", "vault", "flow", "sweep"]);

    for (const id of ["sweep", "flow", "vault", "runAndGun"] as const) {
      const { tree: next } = withKnack(left, id, 80);
      expect(next, id).not.toBeNull();
      left = next ?? left;
    }

    expect(costOf(left)).toBe(12);
  });
});

test("whatever is clicked, the draft is always a tree the server would take", () => {
  let draft = EMPTY_TREE;
  let seed = 7;
  const roll = (sides: number): number => (seed = (seed * 48_271) % 2_147_483_647) % sides;

  for (let click = 0; click < 4000; click += 1) {
    const rank = RANKS[roll(RANKS.length)] ?? "wind";
    const knack = KNACKS[roll(KNACKS.length)] ?? "vault";
    const { tree: next, why } = roll(2) ? withSteps(draft, rank, roll(7) - 1, 40) : withKnack(draft, knack, 40);
    expect((next === null) !== (why === null)).toBe(true);
    draft = next ?? draft;
    if (!legalTree(draft, 40)) throw new Error(`Click ${click} made a tree the server refuses: ${JSON.stringify(draft)}`);
  }

  expect(costOf(draft)).toBeGreaterThan(0);
});

describe("closing the page", () => {
  const own = tree({ grit: 3 });
  const on = { day: 10, money: 100, points: 10, isConnected: true };
  const each = RESPEC.base + 10 * RESPEC.perRound;

  test("with the draft as it came costs nothing and sends nothing", () => {
    expect(closingOf(own, tree({ grit: 3 }), on)).toEqual({ isChanged: false, back: 0, price: 0, each, why: null });
  });

  test("shows what is taken back and its price", () => {
    expect(closingOf(own, tree({ grit: 1, wind: 5 }), on)).toEqual({ isChanged: true, back: 2, price: 2 * each, each, why: null });
  });

  test("is refused while the farm cannot pay, and says so", () => {
    const { why } = closingOf(own, EMPTY_TREE, { ...on, money: 44 });

    expect(why).toBe("Taking 3 points back costs 45, and the farm has 44.");
    expect(closingOf(own, EMPTY_TREE, { ...on, money: 45 }).why).toBeNull();
  });

  test("has one line about money: free, a price against what the farm has, or why not", () => {
    const line = (draft: Tree, money = 100) => priceSays(closingOf(own, draft, { ...on, money }), money);

    expect(line(own)).toBe("Spending is free. A point taken back costs 15.");
    expect(line(tree({ grit: 2 }))).toBe("Taking 1 point back costs 15 of the farm's 100.");
    expect(line(EMPTY_TREE)).toBe("Taking 3 points back costs 45 of the farm's 100.");
    expect(line(EMPTY_TREE, 44)).toBe("Taking 3 points back costs 45, and the farm has 44.");
  });

  test("beside the partner's tree, where nothing can be spent, it speaks only of what this player's own draft costs", () => {
    const line = (draft: Tree) => priceSays(closingOf(own, draft, { ...on, money: 100 }), 100, false);

    expect(line(own)).toBe("");
    expect(line(tree({ grit: 2 }))).toBe("Taking 1 point back costs 15 of the farm's 100.");
  });

  test("waits for a lost connection, but only with something to send", () => {
    const lost = { ...on, isConnected: false };

    expect(closingOf(own, tree({ grit: 4 }), lost).why).toBe("The connection is lost. Your draft waits here until it is back.");
    expect(closingOf(own, own, lost).why).toBeNull();
  });
});

describe("opening the page again", () => {
  const own = tree({ grit: 1 });
  const sent = { tree: tree({ grit: 2 }), over: own };

  test("starts from the tree just sent while the server has not answered, so nothing is taken back by mistake", () => {
    expect(startFrom(own, sent)).toBe(sent.tree);
  });

  test("starts from the seat's own tree once that is another", () => {
    const told = tree({ grit: 2 });

    expect(startFrom(told, sent)).toBe(told);
    expect(startFrom(own, null)).toBe(own);
  });
});
