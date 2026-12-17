import { neighborsOf } from "../../../shared/soil";
import type { Tile } from "../../../shared/state";
import { LIKES } from "../../../shared/tuning";

/** Each liked pair sparks about this often after the first time, in seconds. */
const EVERY_SECONDS = 9;
/** A tile planted this long ago without a crop showing yet is forgotten, in seconds. */
const PENDING_SECONDS = 2;

/** Tiles whose crop likes what grows next to it: [the one that likes, the one it likes]. */
export function likedPairs(tiles: readonly Tile[]): readonly (readonly [number, number])[] {
  return tiles.flatMap((tile, index) => {
    if (!tile.crop) return [];
    const liked: string = LIKES[tile.crop];
    return neighborsOf(index)
      .filter((side) => tiles[side]?.crop === liked || tiles[side]?.guard?.kind === liked)
      .map((side) => [index, side] as const);
  });
}

/** A small spark from one plant to a neighbor it likes: when planted side by side, and now and then after. */
export function createBonds(spark: (from: number, to: number) => void, random: () => number = Math.random) {
  const pending = new Map<number, number>();
  return {
    /** Something was just sown on `tile`. It sparks as soon as the field shows it. */
    planted(tile: number): void {
      pending.set(tile, PENDING_SECONDS);
    },
    update(tiles: readonly Tile[], seconds: number): void {
      for (const [from, to] of likedPairs(tiles)) {
        if (pending.has(from) || pending.has(to) || random() < seconds / EVERY_SECONDS) spark(from, to);
      }
      for (const [tile, left] of pending) {
        const shown = tiles[tile]?.crop ?? tiles[tile]?.guard;
        if (shown || left <= seconds) pending.delete(tile);
        else pending.set(tile, left - seconds);
      }
    },
  };
}
