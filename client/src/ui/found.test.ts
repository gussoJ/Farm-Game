import { expect, test } from "vitest";
import { NEW_BOOK } from "../../../shared/book";
import { viewOf } from "../../../shared/snapshot";
import type { Farm } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { findToday, foundSays } from "./found";

const viewWith = (farm: Partial<Farm> = {}) => viewOf(testWorld({ farm: { phase: "morning", day: 6, ...farm } }), 0);
const { players } = viewWith();
const find = { slot: 1, thing: "chickenSuit", left: false } as const;
const heard = { type: "rareFound", drop: "ribbonCrate", x: 0, z: 0, ...find } as const;

test("the finder is told to put it on, and the partner whose it is", () => {
  expect(foundSays(find, players, 1, true)).toBe("You found the chicken suit. Put\u00a0it\u00a0on.");
  expect(foundSays(find, players, 0, true)).toBe("Two found the chicken suit. Only Two can wear it.");
});

test("a thing that comes in a pair is spoken of as one", () => {
  expect(foundSays({ ...find, thing: "fallenTrousers" }, players, 1, true)).toBe("You found the fallen trousers. Put\u00a0them\u00a0on.");
  expect(foundSays({ ...find, thing: "haloWings" }, players, 0, true)).toBe("Two found the halo and wings. Only Two can wear them.");
});

test("a crate nobody opened by dawn says so first, in the same line", () => {
  expect(foundSays({ ...find, left: true }, players, 1, true)).toBe("A crate was left in the field. You got it: the chicken suit. Put\u00a0it\u00a0on.");
  expect(foundSays({ ...find, left: true }, players, 0, true)).toBe("A crate was left in the field. Two got it: the chicken suit.");
});

test("nobody is asked to put it on where there is no mirror, on a server from before looks", () => {
  expect(foundSays(find, players, 1, false)).toBe("You found the chicken suit.");
});

test("the night's find is the one heard of, and the player's own before the partner's", () => {
  const own = { ...heard, slot: 0, thing: "plunger" } as const;

  expect(findToday([heard], viewWith(), 0)).toMatchObject(find);
  expect(findToday([own, heard], viewWith(), 0)).toMatchObject({ slot: 0, thing: "plunger" });
  expect(findToday([], viewWith(), 0)).toBeNull();
});

test("whoever loads the page again in the morning still reads of it, from the farm's book", () => {
  const book = { ...NEW_BOOK, firsts: { "found.chickenSuit": 5 } };
  const mine = viewWith({ book, found: ["chickenSuit"] });
  const older = viewWith({ book: { ...NEW_BOOK, firsts: { "found.chickenSuit": 4 } }, found: ["chickenSuit"] });

  expect(findToday([], mine, 0)).toEqual({ slot: 0, thing: "chickenSuit", left: false });
  expect(findToday([], viewWith({ book }), 0)).toEqual({ slot: 1, thing: "chickenSuit", left: false });
  expect(findToday([], older, 0)).toBeNull();
});
