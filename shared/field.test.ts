import { expect, test } from "vitest";
import { squareAt, squareCenter, tileAt, tileCenter } from "./field";
import { FARM_HALF_SIZE, FIELD_COLUMNS, FIELD_ROWS, GRID, TILE_SIZE } from "./tuning";

const squares = Array.from({ length: GRID.columns * GRID.rows }, (_, square) => square);

test("every square is found again from its own middle, and lies on the farm", () => {
  for (const square of squares) {
    const { x, z } = squareCenter(square);
    expect(squareAt({ x, z })).toBe(square);
    expect(Math.max(Math.abs(x), Math.abs(z)) + TILE_SIZE / 2).toBeLessThanOrEqual(FARM_HALF_SIZE + 1e-9);
  }
});

test("soil tiles are squares too, in exactly the same places", () => {
  const onSoil = squares.filter((square) => tileAt(squareCenter(square)) !== null);

  expect(onSoil).toHaveLength(FIELD_COLUMNS * FIELD_ROWS);
  for (const square of onSoil) {
    const center = squareCenter(square);
    expect(tileCenter(tileAt(center) ?? -1)).toEqual(center);
  }
});

test("there is no square beyond the grid", () => {
  for (const point of [{ x: FARM_HALF_SIZE, z: 0 }, { x: -FARM_HALF_SIZE, z: 0 }, { x: 0, z: FARM_HALF_SIZE }, { x: NaN, z: 0 }]) {
    expect(squareAt(point)).toBeNull();
  }
});
