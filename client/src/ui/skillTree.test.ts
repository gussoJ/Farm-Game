import { describe, expect, test } from "vitest";
import { EMPTY_TREE, KNACKS, type KnackId, type RankId, RANKS, type Tree } from "../../../shared/skills";
import { COLUMNS, neighborOf, pipsOf, plateOf, stepsAfter } from "./skillTree";

const tree = (ranks: Partial<Record<RankId, number>>, knacks: readonly KnackId[] = []): Tree => ({ ranks: { ...EMPTY_TREE.ranks, ...ranks }, knacks });

test("the four columns hold every rank and every knack once, ranks above knacks", () => {
  expect(COLUMNS.map(({ branch }) => branch)).toEqual(["agility", "strength", "aim", "craft"]);
  expect(COLUMNS.flatMap(({ skills }) => skills).toSorted()).toEqual([...RANKS, ...KNACKS].toSorted());
  expect(COLUMNS[0]?.skills).toEqual(["wind", "spring", "stride", "runAndGun", "vault", "flow", "sweep"]);
});

describe("the arrow keys", () => {
  test("go up and down a column and across to the same row of the next", () => {
    expect(neighborOf("wind", "ArrowDown")).toBe("spring");
    expect(neighborOf("stride", "ArrowDown")).toBe("runAndGun");
    expect(neighborOf("spring", "ArrowRight")).toBe("heavyHand");
    expect(neighborOf("tumbleLoad", "ArrowLeft")).toBe("lendAHand");
  });

  test("stop at the edges, and other keys go nowhere", () => {
    expect(neighborOf("wind", "ArrowUp")).toBeNull();
    expect(neighborOf("sweep", "ArrowDown")).toBeNull();
    expect(neighborOf("wind", "ArrowLeft")).toBeNull();
    expect(neighborOf("greenThumb", "ArrowRight")).toBeNull();
    expect(neighborOf("wind", "KeyD")).toBeNull();
  });
});

describe("a click on a rank", () => {
  test("on its name or by a key goes one step on", () => {
    expect(stepsAfter(2, null)).toBe(3);
  });

  test("on an empty seed fills up to it, and on a full one takes that and those after it back", () => {
    expect(stepsAfter(1, 3)).toBe(3);
    expect(stepsAfter(3, 3)).toBe(2);
    expect(stepsAfter(4, 1)).toBe(0);
  });
});

test("the seeds of a rank show what was had, what the draft adds and what it takes back", () => {
  expect(pipsOf(2, 2)).toEqual(["had", "had", "none", "none"]);
  expect(pipsOf(1, 3)).toEqual(["had", "new", "new", "none"]);
  expect(pipsOf(3, 1)).toEqual(["had", "back", "back", "none"]);
});

describe("the plate of a knack", () => {
  test("says how many more points open it, until it is open", () => {
    expect(plateOf(EMPTY_TREE, EMPTY_TREE, "runAndGun")).toEqual({ state: "shut", says: "3 more points here" });
    expect(plateOf(EMPTY_TREE, tree({ wind: 2 }), "runAndGun")).toEqual({ state: "shut", says: "1 more point here" });
    expect(plateOf(EMPTY_TREE, tree({ wind: 3 }), "runAndGun")).toEqual({ state: "open", says: "2 points" });
  });

  test("tells what was learned before from what the draft adds and takes back", () => {
    const with3 = tree({ wind: 3 });
    const learned = tree({ wind: 3 }, ["runAndGun"]);

    expect(plateOf(learned, learned, "runAndGun")).toEqual({ state: "had", says: "Learned" });
    expect(plateOf(with3, learned, "runAndGun")).toEqual({ state: "new", says: "New" });
    expect(plateOf(learned, with3, "runAndGun")).toEqual({ state: "back", says: "Taken back" });
  });
});
