import { EMPTY_TILE, type Tile } from "./state";
import { CROPS, DEFENSES, STAGE_SHARES } from "./tuning";

export { squareAt, squareCenter, tileAt, tileCenter } from "./world";

/** How many looks a crop has, from just planted to ready. */
export type GrowthStage = 1 | 2 | 3 | 4;

export function isReady(tile: Tile): boolean {
  return tile.crop !== null && tile.grown >= CROPS[tile.crop].days;
}

/** A tile with nothing on it that keeps what the ground remembers: soil, last crop, compost and today's water. */
export function cleared({ soil, last, composted, watered }: Tile): Tile {
  return { ...EMPTY_TILE, soil, last, composted, watered };
}

/** A growing crop, or a defensive plant still growing, that has had no water today. */
export function isThirsty(tile: Tile | undefined): boolean {
  if (!tile || tile.watered) return false;
  if (tile.crop) return !isReady(tile);
  return tile.guard !== null && tile.grown < DEFENSES[tile.guard.kind].days;
}

/** Today's watering counts as half a day, so a seedling perks up at once and even a two-day crop shows all four stages. */
export function growthStage(tile: Tile): GrowthStage {
  if (!tile.crop) return 1;
  if (isReady(tile)) return 4;
  const share = (tile.grown + (tile.watered ? STAGE_SHARES.watering : 0)) / CROPS[tile.crop].days;
  if (share >= STAGE_SHARES.third) return 3;
  return share >= STAGE_SHARES.second ? 2 : 1;
}
