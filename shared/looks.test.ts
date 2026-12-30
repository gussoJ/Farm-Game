import { expect, test } from "vitest";
import { cleanLook, DEFAULT_LOOKS, isOpen, type Look, LOOKS, looksAlike, type Part } from "./looks";

const WITCH: Look = [1, 7, 6, 5, 4, 3, 2, 1, 0];

test("a look is nine small whole numbers, and each has its list", () => {
  expect(LOOKS.bodies).toHaveLength(2);
  for (const { heads, tops, trousers } of LOOKS.bodies) {
    for (const rows of [heads, tops, trousers]) {
      expect(rows.length).toBeGreaterThanOrEqual(8);
      expect(new Set(rows.map(({ id }) => id)).size).toBe(rows.length);
      expect(new Set(rows.map(({ name }) => name)).size).toBe(rows.length);
      // A bad number falls back to the first row, so the first row must be free.
      expect(rows[0].first).toBeNull();
    }
  }
  expect([LOOKS.skins, LOOKS.hairs, LOOKS.topColors, LOOKS.trousersColors].map((rows) => rows.length)).toEqual([6, 6, 10, 10]);
});

test("the farmers of today are the carrot farmer on seat one and the blueberry farmer on seat two", () => {
  const read = ([body, head, top, trousers, skin, hair, topColor, trousersColor]: Look) => {
    const { id, heads, tops, trousers: legs } = LOOKS.bodies[body] ?? LOOKS.bodies[0];
    return [id, heads[head]?.id, tops[top]?.id, legs[trousers]?.id, LOOKS.skins[skin]?.id, LOOKS.hairs[hair]?.id, LOOKS.topColors[topColor]?.id, LOOKS.trousersColors[trousersColor]?.id];
  };
  expect(read(DEFAULT_LOOKS[0])).toEqual(["man", "farmer", "farmer", "farmer", "peach", "ink", "carrot", "slate"]);
  expect(read(DEFAULT_LOOKS[1])).toEqual(["man", "farmer", "farmer", "farmer", "peach", "ink", "blue", "wood"]);
});

test("a look whose every number is in its list is taken as it is", () => {
  expect(cleanLook(WITCH, 0, {})).toEqual(WITCH);
  for (const slot of [0, 1] as const) expect(cleanLook(DEFAULT_LOOKS[slot], slot, {})).toEqual(DEFAULT_LOOKS[slot]);
});

test("no look, or something that is no list of eight, becomes the seat's own default", () => {
  for (const bad of [undefined, null, "suit", 7, {}, [], [0, 1, 2], { length: 8 }]) {
    expect(cleanLook(bad, 0, {})).toEqual(DEFAULT_LOOKS[0]);
    expect(cleanLook(bad, 1, {})).toEqual(DEFAULT_LOOKS[1]);
  }
});

test("a number that is not in its list becomes the seat's own, and the others stay", () => {
  for (const bad of [-1, 0.5, 99, Infinity, NaN, "3", null, [1], true]) {
    expect(cleanLook([bad, 2, 3, 4, 5, 1, 7, 9, 0], 1, {})).toEqual([0, 2, 3, 4, 5, 1, 7, 9, 0]);
    expect(cleanLook([1, bad, 3, 4, 5, 1, 7, 9, 0], 1, {})).toEqual([1, 0, 3, 4, 5, 1, 7, 9, 0]);
    expect(cleanLook([1, 2, 3, 4, 5, 1, bad, 9, 0], 1, {})).toEqual([1, 2, 3, 4, 5, 1, DEFAULT_LOOKS[1][6], 9, 0]);
  }
});

test("a longer look from a newer client is read as far as this game knows it", () => {
  expect(cleanLook([...WITCH, 4], 0, {})).toEqual(WITCH);
});

test("an earned part is open once the book has its first", () => {
  const crown: Part = { id: "crown", name: "Crown", first: "elite.queen" };
  expect(isOpen(crown, {})).toBe(false);
  expect(isOpen(crown, { firsts: { "elite.queen": 20 } })).toBe(true);
  expect(isOpen({ ...crown, first: null }, {})).toBe(true);
});

test("two looks are alike when head, top and top color are the same, which is what shows from above", () => {
  const [one] = [DEFAULT_LOOKS[0]];
  expect(looksAlike(one, DEFAULT_LOOKS[1])).toBe(false);
  expect(looksAlike(one, one)).toBe(true);
  // Trousers, skin and hair hide under the hat.
  expect(looksAlike(one, [0, 0, 0, 3, 5, 5, one[6], 2, 0])).toBe(true);
  expect(looksAlike(one, [0, 1, 0, 0, 1, 0, one[6], one[7], 0])).toBe(false);
  expect(looksAlike(one, [0, 0, 1, 0, 1, 0, one[6], one[7], 0])).toBe(false);
});

test("a man and a woman in the same hat and vest are alike too", () => {
  const hardHat = (body: 0 | 1): Look => {
    const { heads, tops } = LOOKS.bodies[body];
    const row = (rows: readonly Part[]) => rows.findIndex(({ id }) => id === "worker");
    return [body, row(heads), row(tops), 0, 1, 0, 4, 4, 0];
  };
  expect(looksAlike(hardHat(0), hardHat(1))).toBe(true);
});
