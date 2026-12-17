import { tileCenter } from "./field";
import { type Box, isInside } from "./movement";
import { distance, EMPTY_TILE, type Farm, type GameEvent, type Hazard, type Point } from "./state";
import { solidsOf } from "./structures";
import { FARM_HALF_SIZE, SLUG } from "./tuning";

/** What is left of a night after moving some enemies, and the places their attacks hurt this tick. */
export interface Moved {
  readonly farm: Farm;
  readonly events: readonly GameEvent[];
  readonly hazards: readonly Hazard[];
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

/** A point `meters` along `angle`. */
export function along(from: Point, angle: number, meters: number): Point {
  return { x: from.x + Math.cos(angle) * meters, z: from.z + Math.sin(angle) * meters };
}

export function angleTo(from: Point, to: Point): number {
  return Math.atan2(to.z - from.z, to.x - from.x);
}

export function plantedTiles({ tiles }: Pick<Farm, "tiles">): readonly (Point & { readonly tile: number })[] {
  return tiles.flatMap(({ crop }, tile) => (crop ? [{ ...tileCenter(tile), tile }] : []));
}

/** Everything an enemy on the ground cannot be pushed into. Slugs find their own way around turrets. */
function solidsFor({ structures }: Pick<Farm, "structures">): readonly Box[] {
  return solidsOf({ structures: structures.filter(({ kind }) => kind === "wall") });
}

const isFree = (spot: Point, solids: readonly Box[]) =>
  Math.max(Math.abs(spot.x), Math.abs(spot.z)) <= FARM_HALF_SIZE && !solids.some((box) => isInside(spot, box, SLUG.clearance));

/**
 * Where a push from `from` toward `to` ends: as far as it goes, sliding along whatever is in the way, and never into it.
 * Something already inside may always move.
 */
export function pushed(farm: Pick<Farm, "structures">, from: Point, to: Point): Point {
  const solids = solidsFor(farm);
  if (!isFree(from, solids) || isFree(to, solids)) return to;
  const sideways = [{ x: to.x, z: from.z }, { x: from.x, z: to.z }].find((spot) => isFree(spot, solids));
  return sideways ?? from;
}

export function loseCrop({ farm, events, hazards }: Moved, eaten: number): Moved {
  return {
    farm: {
      ...farm,
      tiles: farm.tiles.map((tile, index) => (index === eaten ? EMPTY_TILE : tile)),
      report: { ...farm.report, eaten: farm.report.eaten + 1 },
    },
    events: [...events, { type: "eaten", tile: eaten }],
    hazards,
  };
}
