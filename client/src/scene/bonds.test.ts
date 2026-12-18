import { expect, test } from "vitest";
import { EMPTY_TILE, type Tile } from "../../../shared/state";
import { FIELD_COLUMNS, FIELD_ROWS } from "../../../shared/tuning";
import { createBonds, likedPairs } from "./bonds";

const field = (plants: Readonly<Record<number, Partial<Tile>>>): readonly Tile[] =>
  Array.from({ length: FIELD_COLUMNS * FIELD_ROWS }, (_, index) => ({ ...EMPTY_TILE, ...plants[index] }));

test("a crop and the neighbor it likes make a pair, from the one that likes to the one it likes", () => {
  const tiles = field({ 0: { crop: "carrot" }, 1: { crop: "tomato" }, 2: { guard: { kind: "marigold", uses: 1 } } });

  expect(likedPairs(tiles)).toEqual([
    [0, 1],
    [1, 2],
  ]);
});

test("crops that do not care for each other make no pair", () => {
  expect(likedPairs(field({ 0: { crop: "pumpkin" }, 1: { crop: "tomato" }, 2: { crop: "pumpkin" }, 3: { crop: "tomato" } }))).toEqual([]);
});

test("planting next to a liked neighbor sparks at once, once", () => {
  const sparks: number[][] = [];
  const bonds = createBonds((from, to) => sparks.push([from, to]), () => 1);
  const before = field({ 1: { crop: "tomato" } });
  const after = field({ 0: { crop: "carrot" }, 1: { crop: "tomato" } });

  bonds.planted(0);
  bonds.update(before, 0.01);
  bonds.update(after, 0.01);
  bonds.update(after, 0.01);

  expect(sparks).toEqual([[0, 1]]);
});
