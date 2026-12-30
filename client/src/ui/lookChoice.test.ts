import { expect, test } from "vitest";
import { DEFAULT_LOOKS, type Look, LOOKS, type Part } from "../../../shared/looks";
import { inBody, nextOpen, withPlace } from "./lookChoice";

const MAN: Look = [0, 7, 1, 2, 4, 3, 1, 9];
const idOf = (rows: readonly Part[], place: number) => rows[place]?.id;

test("choosing one thing changes that number and leaves the look it came from alone", () => {
  expect(withPlace(MAN, 6, 4)).toEqual([0, 7, 1, 2, 4, 3, 4, 9]);
  expect(MAN[6]).toBe(1);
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

  expect(inBody(woman, 0, MAN)).toEqual([0, 7, 1, 2, 4, 0, 1, 9]);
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
  expect(nextOpen(rows, 0, 1, { "elite.queen": 20 })).toBe(1);
  expect(nextOpen(rows.slice(0, 2), 0, 1, {})).toBe(0);
});
