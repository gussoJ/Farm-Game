// Where the play script's player puts things: rows of one crop beside the crop it likes, a marigold among the crops, compost on poor soil.
import { isReady, tileCenter } from "../../shared/field";
import type { View } from "../../shared/snapshot";
import { neighborsOf } from "../../shared/soil";
import { type CropCounts, type CropId, nearest, type Point, type Sowable, type Tile } from "../../shared/state";
import { COMPOST, CROPS, LIKES, PLOT_COLUMNS, PLOT_ROWS, SOIL } from "../../shared/tuning";

/** Tops, vines or seeds of a kind the player keeps for a night's shooting before making compost of the rest. */
const TOPS_KEPT = 8;
const CROP_IDS = Object.keys(CROPS) as CropId[];
const PER_PLOT = PLOT_COLUMNS * PLOT_ROWS;

const kindOn = (tile: Tile | undefined): string | null => tile?.crop ?? tile?.guard?.kind ?? null;
const sameRow = (a: number, b: number) => Math.floor(a / PLOT_COLUMNS) === Math.floor(b / PLOT_COLUMNS);

function cropScore({ tiles }: View, tile: number, crop: CropId): number {
  const sides = neighborsOf(tile);
  const row = sides.some((side) => sameRow(side, tile) && tiles[side]?.crop === crop) ? 2 : 0;
  const liked = sides.some((side) => kindOn(tiles[side]) === LIKES[crop]) ? 2 : 0;
  const likedBy = sides.some((side) => { const other = tiles[side]?.crop; return other !== null && other !== undefined && LIKES[other] === crop; }) ? 1 : 0;
  return row + liked + likedBy - (tiles[tile]?.last === crop ? 3 : 0);
}

/** A marigold for a plot that has none yet, beside crops it keeps slugs off. */
function wantsMarigold({ tiles, seeds }: View, tile: number): boolean {
  const plot = tile - (tile % PER_PLOT);
  const hasOne = tiles.slice(plot, plot + PER_PLOT).some((each) => each.guard?.kind === "marigold");
  return seeds.marigold > 0 && !hasOne && neighborsOf(tile).some((side) => tiles[side]?.crop);
}

/** What to sow on a bare tile, or null with nothing to sow. */
export function sowableFor(view: View, tile: number): Sowable | null {
  if (wantsMarigold(view, tile)) return "marigold";
  const crops = CROP_IDS.filter((crop) => view.seeds[crop] > 0);
  return crops.sort((a, b) => cropScore(view, tile, b) - cropScore(view, tile, a) || view.seeds[b] - view.seeds[a])[0] ?? null;
}

/** Growing crops that compost would make richer today. */
function poorTiles({ tiles }: View): readonly number[] {
  return tiles.flatMap((tile, index) => (tile.crop !== null && !isReady(tile) && tile.soil < SOIL.most && !tile.composted ? [index] : []));
}

/** Days a growing crop still needs. */
const daysLeft = (tile: Tile | undefined): number => (tile?.crop ? CROPS[tile.crop].days - tile.grown : Infinity);

/**
 * The tile worth a basket of compost, if the farm has one: the youngest crop, then the closest one. Crows dive for the crops
 * grown furthest, and compost's half day of growth would put a nearly ripe one first in line.
 */
export function feedTarget(view: View, me: Point): number | null {
  if (view.compost === 0) return null;
  const poor = poorTiles(view);
  const youngest = Math.max(...poor.map((index) => daysLeft(view.tiles[index])));
  const first = poor.filter((index) => daysLeft(view.tiles[index]) === youngest);
  return nearest(me, first.map((index) => ({ ...tileCenter(index), index })))?.index ?? null;
}

/** Whether another basket is worth making now: more crops to put it on than baskets, and tops to spare. */
export const isCompostWanted = (view: View): boolean => poorTiles(view).length > view.compost && topsToSpare(view.byproducts);

export const topsToSpare = (byproducts: CropCounts): boolean => Object.values(byproducts).some((count) => count >= TOPS_KEPT + COMPOST.byproducts);
