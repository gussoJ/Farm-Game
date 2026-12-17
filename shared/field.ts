import type { Point, Tile } from "./state";
import { CROPS, FIELD_CENTER, FIELD_COLUMNS, FIELD_ROWS, GRID, STAGE_SHARES, TILE_SIZE } from "./tuning";

/** How many looks a crop has, from just planted to ready. */
export type GrowthStage = 1 | 2 | 3 | 4;

/** Middle of a cell, counted from the field's back left corner. Cells outside the field have numbers below 0 or past its size. */
function cellCenter(column: number, row: number): Point {
  return {
    x: FIELD_CENTER.x + (column - (FIELD_COLUMNS - 1) / 2) * TILE_SIZE,
    z: FIELD_CENTER.z + (row - (FIELD_ROWS - 1) / 2) * TILE_SIZE,
  };
}

function cellAt({ x, z }: Point): { readonly column: number; readonly row: number } {
  return {
    column: Math.floor((x - FIELD_CENTER.x) / TILE_SIZE + FIELD_COLUMNS / 2),
    row: Math.floor((z - FIELD_CENTER.z) / TILE_SIZE + FIELD_ROWS / 2),
  };
}

/** Tiles are numbered left to right, then back to front. */
export function tileCenter(index: number): Point {
  return cellCenter(index % FIELD_COLUMNS, Math.floor(index / FIELD_COLUMNS));
}

/** The tile under a point, or null if it is not on the field. */
export function tileAt(point: Point): number | null {
  const { column, row } = cellAt(point);
  if (column < 0 || column >= FIELD_COLUMNS || row < 0 || row >= FIELD_ROWS) return null;
  return row * FIELD_COLUMNS + column;
}

/** Squares cover the whole farm, soil included, and are numbered like tiles. */
export function squareCenter(square: number): Point {
  return cellCenter((square % GRID.columns) - GRID.left, Math.floor(square / GRID.columns) - GRID.back);
}

/** The square under a point, or null at the farm's very edge. */
export function squareAt(point: Point): number | null {
  const { column, row } = cellAt(point);
  const inside = column >= -GRID.left && column < GRID.columns - GRID.left && row >= -GRID.back && row < GRID.rows - GRID.back;
  return inside ? (row + GRID.back) * GRID.columns + column + GRID.left : null;
}

export function isReady(tile: Tile): boolean {
  return tile.crop !== null && tile.grown >= CROPS[tile.crop].days;
}

/** Today's watering counts as half a day, so a seedling perks up at once and even a two-day crop shows all four stages. */
export function growthStage(tile: Tile): GrowthStage {
  if (!tile.crop) return 1;
  if (isReady(tile)) return 4;
  const share = (tile.grown + (tile.watered ? STAGE_SHARES.watering : 0)) / CROPS[tile.crop].days;
  if (share >= STAGE_SHARES.third) return 3;
  return share >= STAGE_SHARES.second ? 2 : 1;
}
