import { existsSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { type Book, NEW_BOOK } from "../../../shared/book";
import { bestLines, farmLines, starsLastNight } from "./bookWords";

const book = (more: Partial<Book>): Book => ({ ...NEW_BOOK, ...more });
const words = (more: Partial<Book>): readonly string[] => farmLines(book(more)).map(({ text }) => text);

describe("the book's farm page", () => {
  test("says how many pests were beaten and how many of them with skill", () => {
    const counted = { beaten: { slug: 300, crow: 100, beetle: 12 }, finished: { slug: 50, beetle: 6 }, weakHits: { crow: 40 } };

    expect(words(counted)).toContain("412 pests beaten, 96 of them with skill");
  });

  test("counts one of a thing as one", () => {
    expect(words({ beaten: { slug: 1 }, weakHits: { slug: 1 }, nights: 1, standingNights: 1 })).toEqual(
      expect.arrayContaining(["1 pest beaten, 1 of them with skill", "1 night lived through, 1 with nobody down"]),
    );
  });

  test("on a new farm says only what there is to begin, with nothing counted as nought", () => {
    expect(words({})).toEqual(["No pests beaten yet", "No night lived through yet", "No crops picked yet", "No dishes sold yet"]);
  });

  test("puts every counter in a plain sentence", () => {
    const full = book({
      ...{ beaten: { slug: 30 }, finished: { slug: 4 }, weakHits: { slug: 2 }, elites: { ironback: 2, queen: 1 } },
      ...{ nights: 12, standingNights: 9, cleanNights: 7, threeStarNights: 3 },
      ...{ picked: { carrot: { normal: 20, good: 6 }, pumpkin: { golden: 2 } }, lost: 14 },
      ...{ served: { soup: 30, pie: 7 }, orders: 9, tipped: 4, earned: 2140 },
      ...{ built: { wall: 11, turret: 2 }, wrecked: { wall: 5 }, perfectDodges: 18, flipped: 6, revives: 3 },
    });

    expect(farmLines(full).map(({ text }) => text)).toEqual([
      "30 pests beaten, 6 of them with skill",
      "Old Ironback beaten twice",
      "The Magpie Queen beaten once",
      "12 nights lived through, 9 with nobody down",
      "7 nights with the Field star, 3 with all three stars",
      "28 crops picked, 8 of them good or golden",
      "14 crops lost to pests",
      "37 dishes sold",
      "9 full orders, 4 of them ready when the van came",
      "2140 paid by the van, tips included",
      "13 things built, 5 broken",
      "18 perfect dodges",
      "6 beetles turned over",
      "3 times helped back up",
    ]);
  });

  test("draws each sentence with one of the game's own icons", () => {
    const full = book({ beaten: { slug: 1 }, elites: { queen: 1 }, nights: 1, picked: { carrot: { normal: 1 } }, lost: 1, served: { soup: 1 }, orders: 1, earned: 1, built: { wall: 1 }, perfectDodges: 1, flipped: 1, revives: 1 });

    for (const { icon } of farmLines(full)) expect(existsSync(`client/public/assets/icons/${icon}.png`), icon).toBe(true);
  });
});

describe("the book's bests", () => {
  test("are all named, so a pair can see which ones are still to set", () => {
    expect(bestLines(book({}))).toEqual([
      { name: "van", label: "Most from one van", value: null, day: null, now: null },
      { name: "orderStreak", label: "Full orders in a row", value: null, day: null, now: null },
      { name: "pests", label: "Pests in one night", value: null, day: null, now: null },
      { name: "cleanRun", label: "Field stars in a row", value: null, day: null, now: null },
      { name: "threeStarRun", label: "Three stars in a row", value: null, day: null, now: null },
      { name: "dish", label: "Dearest dish", value: null, day: null, now: null },
      { name: "crop", label: "Dearest crop", value: null, day: null, now: null },
    ]);
  });

  test("carry their number and the day they were set", () => {
    const lines = bestLines(book({ bests: { van: { value: 340, day: 12, was: 300 }, pests: { value: 31, day: 8, was: 0 } } }));

    expect(lines[0]).toEqual({ name: "van", label: "Most from one van", value: "340", day: "Day 12", now: null });
    expect(lines[2]).toEqual({ name: "pests", label: "Pests in one night", value: "31", day: "Day 8", now: null });
  });

  test("that are runs also say where the pair stands now", () => {
    const bests = { orderStreak: { value: 3, day: 5, was: 2 }, cleanRun: { value: 6, day: 9, was: 5 }, threeStarRun: { value: 2, day: 4, was: 1 } };
    const lines = bestLines(book({ bests, runs: { orders: 2, clean: 0, threeStar: 1 } }));

    expect(lines[1]).toEqual({ name: "orderStreak", label: "Full orders in a row", value: "3", day: "Day 5", now: "now 2" });
    // A broken run is said by its best alone: "now 0" is nothing to chase.
    expect(lines[3]?.now).toBeNull();
    expect(lines[4]?.now).toBe("now 1");
  });

  test("say so plainly when the run going now is the best", () => {
    const bests = { orderStreak: { value: 3, day: 5, was: 2 }, cleanRun: { value: 1, day: 2, was: 0 } };
    const lines = bestLines(book({ bests, runs: { orders: 3, clean: 1, threeStar: 0 } }));

    expect(lines[1]?.now).toBe("now 3, your best");
    expect(lines[3]?.now).toBe("now 1, your best");
  });

  test("show a run of two as a best, though the morning did not announce it", () => {
    const lines = bestLines(book({ bests: { cleanRun: { value: 2, day: 2, was: 1 } }, runs: { orders: 0, clean: 2, threeStar: 0 } }));

    expect(lines[3]).toMatchObject({ value: "2", day: "Day 2", now: "now 2, your best" });
  });

  test("say nothing of now for a run never begun", () => {
    expect(bestLines(book({}))[4]?.now).toBeNull();
  });

  test("name the dearest dish with its price and the dearest crop by its quality", () => {
    const lines = bestLines(book({ bests: { dish: { value: 259.6, day: 9, was: 0, what: "feast" }, crop: { value: 20, day: 6, was: 0, what: "pumpkin.golden" } } }));

    expect(lines[5]?.value).toBe("Harvest Feast, 260");
    expect(lines[6]?.value).toBe("Golden pumpkin");
    expect(bestLines(book({ bests: { crop: { value: 2, day: 2, was: 0, what: "carrot.normal" } } }))[6]?.value).toBe("Carrot");
  });
});

describe("last night's stars in the book", () => {
  test("are not there before the first night", () => {
    expect(starsLastNight(book({}))).toBeNull();
  });

  test("are the three of the morning, earned or not", () => {
    const lastNight = { crops: 20, lost: 1, downs: 1, beaten: { slug: 9 }, byPlayers: 9, skilled: 3 };

    expect(starsLastNight(book({ lastNight }))).toEqual([
      { name: "Field", earned: true },
      { name: "Standing", earned: false },
      { name: "Craft", earned: true },
    ]);
  });
});
