import { tileCenter } from "./field";
import { clampToFarm } from "./movement";
import { nextRandom } from "./random";
import { distance, EMPTY_TILE, type Farm, type GameEvent, type Point } from "./state";
import { FARM_HALF_SIZE, NIGHT_LULL_SECONDS, NIGHT_SECONDS, NIGHT_SPAWN_SECONDS, PAIR_SPREAD, WAVE_GAP_SECONDS } from "./tuning";

/** What is left of a night after moving some enemies. */
export interface Moved {
  readonly farm: Farm;
  readonly events: readonly GameEvent[];
}

/** A random spot on the farm's edge. */
export function edgeSpot(random: number): readonly [spot: Point, random: number] {
  const [side, afterSide] = nextRandom(random);
  const [along, next] = nextRandom(afterSide);
  const offset = (along * 2 - 1) * FARM_HALF_SIZE;
  const edge = side % 0.5 < 0.25 ? -FARM_HALF_SIZE : FARM_HALF_SIZE;
  return [side < 0.5 ? { x: edge, z: offset } : { x: offset, z: edge }, next];
}

/** Seconds until the next arrival. Waves are spread evenly over what is left of the spawning time. */
export function nextArrival(secondsLeft: number, toCome: number, waveSize = 1): number {
  if (toCome === 0) return 0;
  if (toCome % waveSize !== 0) return WAVE_GAP_SECONDS;
  return (Math.max(0, secondsLeft - (NIGHT_SECONDS - NIGHT_SPAWN_SECONDS)) * waveSize) / toCome;
}

/** Counts down to the next arrival. On an empty farm it never takes long. */
export function countDown({ slugs, crows }: Pick<Farm, "slugs" | "crows">, left: number, seconds: number): number {
  return (slugs.length + crows.length === 0 ? Math.min(left, NIGHT_LULL_SECONDS) : left) - seconds;
}

/** A spot on the edge near where the one before it came from. */
export function besideOnEdge(leader: Point, random: number): readonly [spot: Point, random: number] {
  const [value, next] = nextRandom(random);
  const { x, z } = nearestExit(leader);
  const offset = (value * 2 - 1) * PAIR_SPREAD;
  return [Math.abs(x) === FARM_HALF_SIZE ? { x, z: clampToFarm(z + offset) } : { x: clampToFarm(x + offset), z }, next];
}

/** The closest point on the farm's edge, or `beyond` meters outside it. */
export function nearestExit({ x, z }: Point, beyond = 0): Point {
  const far = FARM_HALF_SIZE + beyond;
  return Math.abs(x) > Math.abs(z) ? { x: Math.sign(x) * far, z } : { x, z: (Math.sign(z) || 1) * far };
}

export function moveToward(from: Point, to: Point, meters: number): Point {
  const gap = distance(from, to);
  if (gap <= meters) return { x: to.x, z: to.z };
  return { x: from.x + ((to.x - from.x) / gap) * meters, z: from.z + ((to.z - from.z) / gap) * meters };
}

export function plantedTiles({ tiles }: Farm): readonly (Point & { readonly tile: number })[] {
  return tiles.flatMap(({ crop }, tile) => (crop ? [{ ...tileCenter(tile), tile }] : []));
}

export function loseCrop({ farm, events }: Moved, eaten: number): Moved {
  return {
    farm: {
      ...farm,
      tiles: farm.tiles.map((tile, index) => (index === eaten ? EMPTY_TILE : tile)),
      report: { ...farm.report, eaten: farm.report.eaten + 1 },
    },
    events: [...events, { type: "eaten", tile: eaten }],
  };
}
