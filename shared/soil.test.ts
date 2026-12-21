import { describe, expect, test } from "vitest";
import { cleared, dawnTiles, hasLikedNeighbor, neighborsOf, qualityPoints, ripen } from "./soil";
import { EMPTY_TILE, type Tile } from "./state";
import { CROPS, SOIL, TILE_COUNT } from "./tuning";

const field = (...placed: readonly [number, Partial<Tile>][]): readonly Tile[] =>
  Array.from({ length: TILE_COUNT }, (_, index) => ({ ...EMPTY_TILE, ...placed.find(([at]) => at === index)?.[1] }));
const carrot = (change: Partial<Tile> = {}): Partial<Tile> => ({ crop: "carrot", ...change });

describe("neighbors", () => {
  test("are the four sides within the plot, never across to another plot", () => {
    expect([...neighborsOf(5)].sort((a, b) => a - b)).toEqual([1, 4, 6, 9]);
    expect([...neighborsOf(0)].sort((a, b) => a - b)).toEqual([1, 4]);
    // Tile 11 is the front right corner of plot A; 12 starts plot B.
    expect([...neighborsOf(11)].sort((a, b) => a - b)).toEqual([7, 10]);
  });

  test("carrots like tomatoes, tomatoes like marigolds, pumpkins like carrots", () => {
    expect(hasLikedNeighbor(field([0, carrot()], [1, { crop: "tomato" }]), 0)).toBe(true);
    expect(hasLikedNeighbor(field([0, carrot()], [1, { crop: "tomato" }]), 1)).toBe(false);
    expect(hasLikedNeighbor(field([0, { crop: "tomato" }], [4, { guard: { kind: "marigold", uses: 1 } }]), 0)).toBe(true);
    expect(hasLikedNeighbor(field([0, { crop: "pumpkin" }], [1, carrot()]), 0)).toBe(true);
    expect(hasLikedNeighbor(field([0, carrot()], [5, { crop: "tomato" }]), 0)).toBe(false);
  });
});

describe("quality", () => {
  test("points: rich soil 2, plain soil 1, watered every day 1, a liked neighbor 1", () => {
    expect(qualityPoints(field([0, carrot({ soil: 3 })], [1, { crop: "tomato" }]), 0)).toBe(4);
    expect(qualityPoints(field([0, carrot({ soil: 2 })]), 0)).toBe(2);
    expect(qualityPoints(field([0, carrot({ soil: 1, dry: true })]), 0)).toBe(0);
  });

  test("three points (dark soil, never dry, a liked neighbor) make a good crop, four golden about one time in four", () => {
    const dark = field([0, carrot({ soil: 2 })], [1, { crop: "tomato" }]);
    const best = field([0, carrot({ soil: 3 })], [1, { crop: "tomato" }]);
    const alone = field([0, carrot({ soil: 2 })]);
    const judge = (tiles: readonly Tile[], seed: number) => ripen(tiles, 0, seed)[0];
    const seeds = Array.from({ length: 400 }, (_, seed) => seed * 7919 + 1);
    const unsurprised = (tiles: readonly Tile[]) => seeds.map((seed) => judge(tiles, seed)).filter(({ surprise }) => surprise === null);
    expect(unsurprised(alone).every(({ quality }) => quality === "normal")).toBe(true);
    expect(unsurprised(dark).every(({ quality }) => quality === "good")).toBe(true);
    expect(unsurprised(best).filter(({ quality }) => quality === "normal")).toEqual([]);
    const golden = seeds.filter((seed) => judge(best, seed).quality === "golden").length / seeds.length;
    expect(golden).toBeGreaterThan(0.15);
    expect(golden).toBeLessThan(0.35);
  });

  test("one crop in forty or so is a surprise", () => {
    const plain = field([0, carrot()]);
    const surprises = Array.from({ length: 4000 }, (_, seed) => ripen(plain, 0, seed * 104729 + 3)[0].surprise);
    const share = surprises.filter((each) => each !== null).length / surprises.length;
    expect(share).toBeGreaterThan(0.015);
    expect(share).toBeLessThan(0.04);
    expect(new Set(surprises)).toEqual(new Set([null, "twin", "giant", "golden"]));
  });
});

describe("dawn on the field", () => {
  const days = CROPS.carrot.days;

  test("a watered crop grows, an unwatered one waits and goes dry", () => {
    const { tiles } = dawnTiles({ tiles: field([0, carrot({ watered: true })], [1, carrot()]), random: 1 });
    expect(tiles[0]).toMatchObject({ grown: 1, watered: false, dry: false });
    expect(tiles[1]).toMatchObject({ grown: 0, dry: true });
  });

  test("a crop that ripens is judged, and each later day it waits costs a step", () => {
    const tiles = field([0, carrot({ soil: 3, grown: days - 1, watered: true })], [1, { crop: "tomato", grown: 0 }]);
    const ripe = dawnTiles({ tiles, random: 5 }).tiles[0];
    expect(ripe?.quality === "good" || ripe?.quality === "golden").toBe(true);
    const later = dawnTiles({ tiles: field([0, carrot({ grown: days, quality: "golden" })]), random: 1 }).tiles[0];
    expect(later?.quality).toBe("good");
    const after = dawnTiles({ tiles: field([0, carrot({ grown: days, quality: "good" })]), random: 1 }).tiles[0];
    expect(after?.quality).toBe("normal");
  });

  test("empty soil rests and gets richer, up to the most", () => {
    const { tiles } = dawnTiles({ tiles: field([0, { soil: 0 }], [1, { soil: SOIL.most }]), random: 1 });
    expect(tiles[0]?.soil).toBe(SOIL.rest);
    expect(tiles[1]?.soil).toBe(SOIL.most);
  });

  test("a defensive plant grows with water, and once grown it needs none", () => {
    const marigold = { kind: "marigold", uses: 1 } as const;
    const { tiles } = dawnTiles({ tiles: field([0, { guard: marigold, watered: true }], [1, { guard: marigold }]), random: 1 });
    expect(tiles[0]?.grown).toBe(1);
    expect(tiles[1]?.grown).toBe(0);
    expect(tiles[1]?.soil).toBe(SOIL.start);
  });

  test("clearing a tile keeps what the ground remembers", () => {
    expect(cleared({ ...EMPTY_TILE, crop: "carrot", grown: 2, soil: 1, last: "carrot", quality: "good" })).toEqual({ ...EMPTY_TILE, soil: 1, last: "carrot" });
  });
});
