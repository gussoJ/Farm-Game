import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { cleanLook, DEFAULT_LOOKS, extraOf, isOpen, type Look, LOOKS, looksAlike, needsRare, type Part, plainLook, RARES, type RareId } from "./looks";
import type { Farm } from "./state";
import { playerIn, testWorld } from "./testWorld";

type List = "heads" | "tops" | "trousers";
const rowOf = (body: 0 | 1, list: List, id: string): number => LOOKS.bodies[body][list].findIndex((part) => part.id === id);
const extra = (id: RareId): number => LOOKS.extras.findIndex((part) => part.id === id);
/** A chicken from head to foot with a horn, in red and blue under the feathers. */
const chicken = (body: 0 | 1): Look => [body, rowOf(body, "heads", "chickenSuit"), rowOf(body, "tops", "chickenSuit"), rowOf(body, "trousers", "chickenSuit"), 2, 3, 1, 5, extra("unicornHorn")];
const changed = (look: Look, place: number, value: number): Look => {
  const next: readonly number[] = look.with(place, value);
  return next as Look;
};
const EVERYTHING = { found: RARES };

describe("the rows of rare things", () => {
  test("every one of them can be worn, as rows of both bodies or as an extra", () => {
    for (const body of LOOKS.bodies) {
      const rows: readonly Part[] = [...body.heads, ...body.tops, ...body.trousers, ...LOOKS.extras];
      const opened = rows.flatMap(({ rare }) => rare ?? []);

      expect(new Set(opened)).toEqual(new Set(RARES));
    }
  });

  test("come after every free one, because a row's number stays in browsers", () => {
    for (const { heads, tops, trousers } of LOOKS.bodies) {
      for (const rows of [heads, tops, trousers] as readonly (readonly Part[])[]) {
        const firstRare = rows.findIndex(({ rare }) => rare);
        expect(rows.slice(firstRare).every(({ rare }) => rare)).toBe(true);
      }
    }
  });

  test("the extras begin with none", () => {
    expect(LOOKS.extras[0].id).toBe("none");
    expect(extraOf(DEFAULT_LOOKS[0])).toBeNull();
    expect(extraOf(chicken(0))).toBe("unicornHorn");
  });
});

describe("what a farm makes of a look with rare things", () => {
  test.each([0, 1] as const)("takes it whole from the seat that found them, body %i", (body) => {
    expect(cleanLook(chicken(body), 0, EVERYTHING)).toEqual(chicken(body));
    expect(cleanLook(chicken(body), 0, { found: ["chickenSuit", "unicornHorn"] })).toEqual(chicken(body));
  });

  test.each([0, 1] as const)("on a seat that has not found them a part becomes the first of that body's own, an extra none, and the rest stays, body %i", (body) => {
    expect(cleanLook(chicken(body), 1, {})).toEqual([body, 0, 0, 0, 2, 3, 1, 5, 0]);
    expect(cleanLook(chicken(body), 1, { found: ["unicornHorn"] })).toEqual([body, 0, 0, 0, 2, 3, 1, 5, extra("unicornHorn")]);
  });

  test("a look of eight, from an older client, wears no extra and is taken as it is", () => {
    const eight = DEFAULT_LOOKS[1].slice(0, 8);

    expect(cleanLook(eight, 1, EVERYTHING)).toEqual([...eight, 0]);
  });

  test("a bad ninth number is no extra", () => {
    for (const bad of [-1, 0.5, 99, "3", null]) expect(cleanLook([...DEFAULT_LOOKS[0].slice(0, 8), bad], 0, EVERYTHING)).toEqual(DEFAULT_LOOKS[0]);
  });

  test("a first opens no rare part, and a find opens no earned one", () => {
    const [rare, earned]: readonly Part[] = [{ id: "a", name: "A", first: null, rare: "plunger" }, { id: "b", name: "B", first: "elite.queen" }];

    expect(isOpen(rare ?? {}, { firsts: { "found.plunger": 4 } })).toBe(false);
    expect(isOpen(rare ?? {}, { found: ["plunger"] })).toBe(true);
    expect(isOpen(earned ?? {}, EVERYTHING)).toBe(false);
  });
});

describe("at the mirror of a farm", () => {
  const found = (first: Farm["found"], second: Farm["found"]) => {
    const { farm, ...rest } = testWorld();
    return { ...rest, farm: { ...farm, found: first, second: { ...farm.second, found: second } } };
  };

  test("the finder wears the find, and the partner who sends the same look is given their own clothes", () => {
    const world = found(["chickenSuit", "unicornHorn"], []);

    const worn = ([0, 1] as const).map((slot) => playerIn(applyAction(world, slot, { type: "look", look: chicken(0) }), slot).look);

    expect(worn).toEqual([chicken(0), [0, 0, 0, 0, 2, 3, 1, 5, 0]]);
  });

  test("each seat goes by what it found itself, the second by its own list", () => {
    const world = found([], ["chickenSuit", "unicornHorn"]);

    expect(playerIn(applyAction(world, 1, { type: "look", look: chicken(1) }), 1).look).toEqual(chicken(1));
    expect(playerIn(applyAction(world, 0, { type: "look", look: chicken(1) }), 0).look).toEqual([1, 0, 0, 0, 2, 3, 1, 5, 0]);
  });
});

describe("two farmers side by side", () => {
  test("in the same head and the same rare top are alike whatever their color numbers say, on either body", () => {
    const [one, other] = [chicken(0), changed(chicken(1), 6, 7)];

    expect(looksAlike(one, other)).toBe(true);
    expect(looksAlike(one, changed(one, 1, 0))).toBe(false);
  });
});

test("a look needs the file of rare shapes only if it wears one, and can be shown without them until it is there", () => {
  expect(needsRare(DEFAULT_LOOKS[0])).toBe(false);
  expect(needsRare(chicken(1))).toBe(true);
  expect(needsRare(changed(DEFAULT_LOOKS[0], 8, 1))).toBe(true);
  expect(plainLook(chicken(1))).toEqual([1, 0, 0, 0, 2, 3, 1, 5, 0]);
});
