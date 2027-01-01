import { describe, expect, test } from "vitest";
import { cleanLook, DEFAULT_LOOKS, type Look, LOOKS, type Part } from "../../../shared/looks";
import { inBody, isDyed, keptLook, nextOpen, withPlace } from "./lookChoice";

const MAN: Look = [0, 7, 1, 2, 4, 3, 1, 9, 0];
const idOf = (rows: readonly Part[], place: number) => rows[place]?.id;

test("choosing one thing changes that number and leaves the look it came from alone", () => {
  expect(withPlace(MAN, 6, 4)).toEqual([0, 7, 1, 2, 4, 3, 4, 9, 0]);
  expect(MAN[6]).toBe(1);
});

test("a color is offered only where it shows: not under a rare suit, which keeps its own", () => {
  const { heads, tops, trousers } = LOOKS.bodies[0];
  const at = (rows: readonly Part[]) => rows.findIndex(({ id }) => id === "chickenSuit");
  const places = [4, 5, 6, 7];

  expect(places.map((place) => isDyed(MAN, place))).toEqual([true, true, true, true]);
  expect(places.map((place) => isDyed(withPlace(MAN, 1, at(heads)), place))).toEqual([true, false, true, true]);
  expect(places.map((place) => isDyed(withPlace(MAN, 2, at(tops)), place))).toEqual([true, true, false, true]);
  expect(places.map((place) => isDyed(withPlace(MAN, 3, at(trousers)), place))).toEqual([true, true, true, false]);
});

test("the other body keeps every color, and the clothes both bodies have", () => {
  const woman = inBody(MAN, 1, null);
  const { heads, tops, trousers } = LOOKS.bodies[1];

  expect(woman[0]).toBe(1);
  expect(woman.slice(4)).toEqual(MAN.slice(4));
  expect(idOf(tops, woman[2])).toBe("worker");
  expect(idOf(trousers, woman[3])).toBe("punk");
  expect(heads[woman[1]]).toBeDefined();
});

test("clothes the other body does not have become its first", () => {
  const spiky = LOOKS.bodies[0].heads.findIndex(({ id }) => id === "beach");

  expect(inBody(withPlace(DEFAULT_LOOKS[0], 1, spiky), 1, null).slice(0, 4)).toEqual([1, 0, 0, 0]);
});

test("going back to a body puts its own clothes on again, in the colors chosen since", () => {
  const woman = withPlace(inBody(MAN, 1, null), 5, 0);

  expect(inBody(woman, 0, MAN)).toEqual([0, 7, 1, 2, 4, 0, 1, 9, 0]);
});

describe("what the browser keeps after a visit to a mirror", () => {
  const chicken = LOOKS.bodies[0].heads.findIndex(({ id }) => id === "chickenSuit");
  /** A chicken's hood and a horn, on a farm where neither was found: straw hat, no horn. */
  const wished: Look = [0, chicken, 1, 2, 4, 3, 1, 9, 1];
  const came = cleanLook(wished, 0, {});

  test("a new color on a friend's farm takes nothing found at home away", () => {
    expect(came).toEqual([0, 0, 1, 2, 4, 3, 1, 9, 0]);
    expect(keptLook(wished, came, withPlace(came, 6, 5))).toEqual(withPlace(wished, 6, 5));
  });

  test("another hat chosen there is the new choice", () => {
    expect(keptLook(wished, came, withPlace(came, 1, 3))).toEqual(withPlace(wished, 1, 3));
  });

  test("the other body brings its own clothes, and the horn stays", () => {
    const woman = inBody(came, 1, null);

    expect(keptLook(wished, came, woman)).toEqual([1, ...woman.slice(1, 8), 1]);
    // And back again, nothing was chosen after all.
    expect(keptLook(wished, came, inBody(woman, 0, came))).toEqual(wished);
  });

  test("on the finder's own farm it is simply what was chosen", () => {
    expect(keptLook(wished, wished, withPlace(wished, 8, 0))).toEqual(withPlace(wished, 8, 0));
  });
});

test("the next one goes round at either end, and skips what is not open on this farm", () => {
  const rows: readonly Part[] = [
    { id: "straw", name: "Straw hat", first: null },
    { id: "crown", name: "Crown", first: "elite.queen" },
    { id: "pot", name: "Pot", first: null },
  ];

  expect(nextOpen(rows, 0, 1, {})).toBe(2);
  expect(nextOpen(rows, 2, 1, {})).toBe(0);
  expect(nextOpen(rows, 0, -1, {})).toBe(2);
  expect(nextOpen(rows, 0, 1, { firsts: { "elite.queen": 20 } })).toBe(1);
  expect(nextOpen(rows.slice(0, 2), 0, 1, {})).toBe(0);
});
