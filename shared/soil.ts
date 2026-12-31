// Soil, neighbors and quality: what a tile remembers, and how a crop is judged as it ripens.
import { plantedTiles } from "./enemies";
import { isReady } from "./field";
import { staler } from "./quality";
import { nextRandom } from "./random";
import { EMPTY_TILE, type Farm, type Quality, type Surprise, type Tile } from "./state";
import { CROPS, DEFENSES, FAR_GOLDEN_CHANCE, LIKES, PADDOCK_FASTER_DAYS, PLOT_COLUMNS, PLOT_ROWS, QUALITY, SOIL, SURPRISE_ODDS } from "./tuning";
import { zoneOfTile } from "./world";

const PER_PLOT = PLOT_COLUMNS * PLOT_ROWS;
const SURPRISES: readonly Surprise[] = ["twin", "giant", "golden"];

export { cleared } from "./field";

/** The tiles on the four sides of a tile, in its own plot. */
export function neighborsOf(tile: number): readonly number[] {
  const first = tile - (tile % PER_PLOT);
  const column = (tile - first) % PLOT_COLUMNS;
  const row = Math.floor((tile - first) / PLOT_COLUMNS);
  const sides = [
    [column - 1, row],
    [column + 1, row],
    [column, row - 1],
    [column, row + 1],
  ] as const;
  return sides.filter(([c, r]) => c >= 0 && c < PLOT_COLUMNS && r >= 0 && r < PLOT_ROWS).map(([c, r]) => first + r * PLOT_COLUMNS + c);
}

/** True if a neighbor is what the crop on this tile likes. */
export function hasLikedNeighbor(tiles: readonly Tile[], tile: number): boolean {
  const crop = tiles[tile]?.crop;
  if (!crop) return false;
  const liked: string = LIKES[crop];
  return neighborsOf(tile).some((side) => tiles[side]?.crop === liked || tiles[side]?.guard?.kind === liked);
}

/** Quality points of the crop on a tile, as things stand. */
export function qualityPoints(tiles: readonly Tile[], tile: number, bees = false): number {
  const here = tiles[tile];
  if (!here) return 0;
  const soil = QUALITY.soilPoints[here.soil] ?? 0;
  // With beehives every crop counts as having a good neighbor.
  return soil + (here.dry ? 0 : QUALITY.wateredPoint) + (bees || hasLikedNeighbor(tiles, tile) ? QUALITY.neighborPoint : 0);
}

/** Judges a crop that has just ripened: its quality, and once in a while a surprise. Takes random numbers. */
export function ripen(tiles: readonly Tile[], tile: number, random: number, bees = false): readonly [Tile, number] {
  const here = tiles[tile] ?? EMPTY_TILE;
  const [surpriseRoll, afterSurprise] = nextRandom(random);
  const [kindRoll, afterKind] = nextRandom(afterSurprise);
  const rolled = surpriseRoll < 1 / SURPRISE_ODDS ? (SURPRISES[Math.floor(kindRoll * SURPRISES.length)] ?? null) : null;
  const surprise = here.golden ? "golden" : rolled;
  const points = qualityPoints(tiles, tile, bees);
  const [goldenRoll, next] = nextRandom(afterKind);
  // Far plots are harder to defend, so their luck is better.
  const chance = QUALITY.goldenChance + (zoneOfTile(tile) === "home" ? 0 : FAR_GOLDEN_CHANCE);
  const judged: Quality = points >= QUALITY.golden && goldenRoll < chance ? "golden" : points >= QUALITY.good ? "good" : "normal";
  return [{ ...here, quality: surprise === "golden" ? "golden" : judged, surprise }, next];
}

/** The quality a ripe crop is picked at. Crops that ripened before qualities existed are normal. */
export function qualityOf(tile: Tile): Quality {
  return tile.quality ?? "normal";
}

export function isGuardGrown(tile: Tile): boolean {
  return tile.guard !== null && tile.grown >= DEFENSES[tile.guard.kind].days;
}

/** One tile's night, before ripening is judged. Thornbushes and puffballs in the paddock grow a day faster. */
function grow(tile: Tile, index: number): Tile {
  const rested = { ...tile, watered: false, composted: false };
  if (tile.crop) {
    if (isReady(tile)) return { ...rested, quality: tile.quality && staler(tile.quality) };
    if (!tile.watered) return { ...rested, dry: true };
    return { ...rested, grown: Math.min(tile.grown + 1, CROPS[tile.crop].days) };
  }
  if (tile.guard) {
    const days = DEFENSES[tile.guard.kind].days;
    const fast = zoneOfTile(index) === "south" && tile.guard.kind !== "marigold" && tile.grown === 0 ? PADDOCK_FASTER_DAYS : 0;
    return tile.watered && tile.grown < days ? { ...rested, grown: Math.min(days, tile.grown + 1 + fast) } : rested;
  }
  return { ...rested, soil: Math.min(SOIL.most, tile.soil + SOIL.rest) };
}

/** Dawn on the field: crops grow or go dry, ripe ones wait a day, empty soil rests, and what ripened is judged. */
export function dawnTiles(farm: Pick<Farm, "tiles" | "random"> & Partial<Pick<Farm, "fitted">>): Pick<Farm, "tiles" | "random"> {
  const bees = farm.fitted?.field === "beehives";
  const grown = farm.tiles.map((tile, index) => grow(tile, index));
  const ripened = grown.flatMap((tile, index) => (isReady(tile) && !isReady(farm.tiles[index] ?? EMPTY_TILE) ? [index] : []));
  return ripened.reduce(({ tiles, random }, index) => {
    const [judged, next] = ripen(tiles, index, random, bees);
    return { tiles: tiles.map((tile, at) => (at === index ? judged : tile)), random: next };
  }, { tiles: grown, random: farm.random });
}

/** The crops slugs will go for: not those right next to a grown marigold, unless there are no others. */
export function edibleTiles(farm: Pick<Farm, "tiles">): ReturnType<typeof plantedTiles> {
  const planted = plantedTiles(farm);
  const shunned = new Set(
    farm.tiles.flatMap((tile, index) => (tile.guard?.kind === "marigold" && isGuardGrown(tile) ? neighborsOf(index) : [])),
  );
  const welcome = planted.filter(({ tile }) => !shunned.has(tile));
  return welcome.length > 0 ? welcome : planted;
}
