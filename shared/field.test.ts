import { expect, test } from "vitest";
import { squareAt, squareCenter, tileAt, tileCenter } from "./field";
import { GRID, TILE_COUNT, TILE_SIZE } from "./tuning";
import { PLOTS, plotOf, tileBehind, WORLD_BOUNDS } from "./world";

const squares = Array.from({ length: GRID.columns * GRID.rows }, (_, square) => square);

test("every square is found again from its own middle, and lies in the world", () => {
  for (const square of squares) {
    const { x, z } = squareCenter(square);
    expect(squareAt({ x, z })).toBe(square);
    expect(Math.abs(x)).toBeLessThanOrEqual(WORLD_BOUNDS.maxX);
    expect(Math.abs(z)).toBeLessThanOrEqual(WORLD_BOUNDS.maxZ);
  }
});

test("the middle of column c is (c - 22.5) * 1.4, and of row r is (r - 19.5) * 1.4", () => {
  expect(squareCenter(0)).toEqual({ x: -22.5 * TILE_SIZE, z: -19.5 * TILE_SIZE });
  expect(squareCenter(GRID.columns * 3 + 5).x).toBeCloseTo((5 - 22.5) * TILE_SIZE);
  expect(squareCenter(GRID.columns * 3 + 5).z).toBeCloseTo((3 - 19.5) * TILE_SIZE);
});

test("all 48 soil tiles are squares too, in exactly the same places", () => {
  const onSoil = squares.filter((square) => tileAt(squareCenter(square)) !== null);

  expect(onSoil).toHaveLength(TILE_COUNT);
  for (const square of onSoil) {
    const center = squareCenter(square);
    const tile = tileAt(center) ?? -1;
    expect(tileCenter(tile).x).toBeCloseTo(center.x);
    expect(tileCenter(tile).z).toBeCloseTo(center.z);
  }
});

test("tiles go plot by plot, row by row from the back left", () => {
  expect(plotOf(0)?.id).toBe("A");
  expect(plotOf(12)?.id).toBe("B");
  expect(plotOf(47)?.id).toBe("D");
  expect(plotOf(48)?.id).toBe("E");
  expect(plotOf(120)).toBeUndefined();
  expect(tileCenter(0).x).toBeCloseTo(PLOTS[0].x - 1.5 * TILE_SIZE);
  expect(tileCenter(0).z).toBeCloseTo(PLOTS[0].z - TILE_SIZE);
  expect(tileCenter(1).x).toBeCloseTo(tileCenter(0).x + TILE_SIZE);
  expect(tileCenter(4).z).toBeCloseTo(tileCenter(0).z + TILE_SIZE);
});

test("there is no square beyond the world, and no tile in the lanes between plots", () => {
  for (const point of [{ x: 33, z: 0 }, { x: -33, z: 0 }, { x: 0, z: 29 }, { x: NaN, z: 0 }]) {
    expect(squareAt(point)).toBeNull();
  }
  expect(tileAt({ x: 0, z: -0.7 })).toBeNull();
  expect(tileAt({ x: -5.6, z: 3.5 })).toBeNull();
});

test("the tile behind is one further along the way the player points, and none past the plot's edge", () => {
  const west = { x: tileCenter(5).x - 2, z: tileCenter(5).z };
  const north = { x: tileCenter(5).x, z: tileCenter(5).z - 2 };

  expect(tileBehind(west, 5)).toBe(6);
  expect(tileBehind(north, 5)).toBe(9);
  expect(tileBehind(west, 7)).toBeNull();
});
