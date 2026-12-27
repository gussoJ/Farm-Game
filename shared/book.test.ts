import { expect, test } from "vitest";
import { COUNTERS, fallen, isPageFinished, NEW_BOOK, NEW_NIGHT, starsOf, withSkill } from "./book";
import { BEST_NEWS } from "./tuning";

test("the book keeps the plan's nineteen counters under the plan's names", () => {
  const plan = ["beaten", "finished", "weakHits", "picked", "served", "elites", "built", "wrecked", "nights", "cleanNights"];
  const rest = ["standingNights", "orders", "earned", "lost", "revives", "perfectDodges", "flipped", "tipped", "threeStarNights"];

  expect(COUNTERS).toEqual([...plan, ...rest]);
  expect(Object.keys(NEW_BOOK)).toEqual([...plan, ...rest, "firsts", "bests", "runs", "night", "lastNight"]);
});

test("the Field star allows one crop in ten lost, rounded down", () => {
  expect(starsOf({ ...NEW_NIGHT, crops: 20, lost: 2 }).field).toEqual({ earned: true, lost: 2, allowed: 2 });
  expect(starsOf({ ...NEW_NIGHT, crops: 29, lost: 3 }).field.earned).toBe(false);
  expect(starsOf({ ...NEW_NIGHT, crops: 9, lost: 1 }).field).toEqual({ earned: false, lost: 1, allowed: 0 });
});

test("an empty field earns no Field star: with no crop standing there was nothing to keep", () => {
  expect(starsOf(NEW_NIGHT).field).toEqual({ earned: false, lost: 0, allowed: 0 });
  expect(starsOf({ ...NEW_NIGHT, crops: 1 }).field.earned).toBe(true);
});

test("the Standing star is for a night nobody went down", () => {
  expect(starsOf(NEW_NIGHT).standing).toEqual({ earned: true, downs: 0 });
  expect(starsOf({ ...NEW_NIGHT, downs: 1 }).standing.earned).toBe(false);
});

test("the Craft star needs a third of the players' kills by boot or weak point", () => {
  expect(starsOf({ ...NEW_NIGHT, byPlayers: 9, skilled: 3 }).craft).toEqual({ earned: true, skilled: 3, needed: 3 });
  expect(starsOf({ ...NEW_NIGHT, byPlayers: 10, skilled: 3 }).craft).toEqual({ earned: false, skilled: 3, needed: 4 });
});

test("a night on which the players killed no pest earns no Craft star", () => {
  expect(starsOf(NEW_NIGHT).craft.earned).toBe(false);
});

test("with skill means finished with the boot plus killed through a weak point", () => {
  const book = { ...NEW_BOOK, finished: { slug: 2, crow: 1 }, weakHits: { slug: 3 } };

  expect(withSkill(book, "slug")).toBe(5);
  expect(withSkill(book)).toBe(6);
});

test("a pest's page is finished at 25 beaten and one with skill", () => {
  expect(isPageFinished({ ...NEW_BOOK, beaten: { slug: 25 }, weakHits: { slug: 1 } }, "slug")).toBe(true);
  expect(isPageFinished({ ...NEW_BOOK, beaten: { slug: 24 }, weakHits: { slug: 1 } }, "slug")).toBe(false);
  expect(isPageFinished({ ...NEW_BOOK, beaten: { slug: 40 } }, "slug")).toBe(false);
});

test("a best fell if it was set yesterday and beat an older one", () => {
  const bests = { van: { value: 300, day: 4, was: 250 }, pests: { value: 12, day: 4, was: 0 }, dish: { value: 60, day: 3, was: 40, what: "pie" } };

  expect(fallen({ ...NEW_BOOK, bests }, 5)).toEqual(["van"]);
  expect(fallen({ ...NEW_BOOK, bests }, 4)).toEqual(["dish"]);
  expect(fallen(NEW_BOOK, 5)).toEqual([]);
});

test("a best that is a run is news only from a run of three, so the second night announces nothing", () => {
  const run = (value: number) => ({ value, day: 4, was: value - 1 });
  const runs = (value: number) => ({ ...NEW_BOOK, bests: { orderStreak: run(value), cleanRun: run(value), threeStarRun: run(value) } });

  expect(BEST_NEWS.runFrom).toBe(3);
  expect(fallen(runs(2), 5)).toEqual([]);
  expect(fallen(runs(3), 5)).toEqual(["orderStreak", "cleanRun", "threeStarRun"]);
});

test("a best that is no run is news whatever its number", () => {
  const bests = { pests: { value: 2, day: 4, was: 1 }, cleanRun: { value: 2, day: 4, was: 1 } };

  expect(fallen({ ...NEW_BOOK, bests }, 5)).toEqual(["pests"]);
});
