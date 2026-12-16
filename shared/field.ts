import type { Point, Tile } from "./state";
import { CROPS, FIELD_CENTER, FIELD_COLUMNS, FIELD_ROWS, TILE_SIZE } from "./tuning";

/** How many looks a crop has, from just planted to ready. */
export type GrowthStage = 1 | 2 | 3 | 4;

/** Tiles are numbered left to right, then back to front. */
export function tileCenter(index: number): Point {
  const column = index % FIELD_COLUMNS;
  const row = Math.floor(index / FIELD_COLUMNS);
  return {
    x: FIELD_CENTER.x + (column - (FIELD_COLUMNS - 1) / 2) * TILE_SIZE,
    z: FIELD_CENTER.z + (row - (FIELD_ROWS - 1) / 2) * TILE_SIZE,
  };
}

/** The tile under a point, or null if it is not on the field. */
export function tileAt({ x, z }: Point): number | null {
  const column = Math.floor((x - FIELD_CENTER.x) / TILE_SIZE + FIELD_COLUMNS / 2);
  const row = Math.floor((z - FIELD_CENTER.z) / TILE_SIZE + FIELD_ROWS / 2);
  if (column < 0 || column >= FIELD_COLUMNS || row < 0 || row >= FIELD_ROWS) return null;
  return row * FIELD_COLUMNS + column;
}

export function isReady(tile: Tile): boolean {
  return tile.crop !== null && tile.grown >= CROPS[tile.crop].days;
}

/** A first watering already makes the seedling perk up, so even a two-day crop shows all four stages. */
export function growthStage(tile: Tile): GrowthStage {
  if (isReady(tile)) return 4;
  if (tile.grown > 0) return 3;
  return tile.watered ? 2 : 1;
}
