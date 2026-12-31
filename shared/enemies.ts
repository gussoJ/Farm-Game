import { cleared, tileCenter } from "./field";
import { type Box, isInside } from "./movement";
import { nearestByRoute } from "./route";
import { distance, type Farm, type GameEvent, type Hazard, type NightKind, type Player, type Point } from "./state";
import { solidsOf } from "./structures";
import { FARM_HALF_SIZE, SHOVE_STEP, SLUG } from "./tuning";
import { entrancesFor, fenceFor, HOME_ONLY, type Owned, WORLD_BOUNDS } from "./world";

/** What is left of a night after moving some enemies, and the places their attacks hurt this tick. */
export interface Moved {
  readonly farm: Farm;
  readonly events: readonly GameEvent[];
  readonly hazards: readonly Hazard[];
}

/** One tick of every pest of one kind. */
export type StepPests = (moved: Moved, players: readonly Player[], seconds: number) => Moved;

/** The closest point on the farm's edge, or `beyond` meters outside it. */
export function nearestExit({ x, z }: Point, beyond = 0): Point {
  const far = FARM_HALF_SIZE + beyond;
  return Math.abs(x) > Math.abs(z) ? { x: Math.sign(x) * far, z } : { x, z: (Math.sign(z) || 1) * far };
}

/** Where a slug that leaves is gone: out in the trees beyond the way in it can reach soonest. */
export function wayOut(from: Point, land: Owned = HOME_ONLY): Point {
  return nearestByRoute(from, entrancesFor(land).map(({ spawn }) => spawn), land)?.goal ?? nearestExit(from);
}

/** The closest point inside the world. */
export function clampToWorld({ x, z }: Point): Point {
  return { x: Math.min(WORLD_BOUNDS.maxX, Math.max(WORLD_BOUNDS.minX, x)), z: Math.min(WORLD_BOUNDS.maxZ, Math.max(WORLD_BOUNDS.minZ, z)) };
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

/** What of a farm decides where an enemy on the ground can be. */
type Grounds = Pick<Farm, "structures"> & Partial<Pick<Farm, "land">>;

/** Everything an enemy on the ground cannot be pushed into. Slugs find their own way around turrets. */
function solidsFor({ structures, land }: Grounds): readonly Box[] {
  return [...fenceFor(land), ...solidsOf({ structures: structures.filter(({ kind }) => kind === "wall") })];
}

const isFree = (spot: Point, solids: readonly Box[]) => {
  const { x, z } = clampToWorld(spot);
  return x === spot.x && z === spot.z && !solids.some((box) => isInside(spot, box, SLUG.clearance));
};

/**
 * Where a push from `from` toward `to` ends: as far as it goes, sliding along whatever is in the way, and never into it.
 * Something already too close may always move, but never with its middle into a solid.
 */
export function pushed(farm: Grounds, from: Point, to: Point, solids: readonly Box[] = solidsFor(farm)): Point {
  const sideways = [{ x: to.x, z: from.z }, { x: from.x, z: to.z }];
  // Something brushing a solid may move, sliding if need be, but never with its middle into it.
  const enters = (spot: Point) => solids.some((box) => isInside(spot, box, 0) && !isInside(from, box, 0));
  if (!isFree(from, solids)) return [to, ...sideways].find((spot) => !enters(spot)) ?? from;
  if (isFree(to, solids)) return to;
  return sideways.find((spot) => isFree(spot, solids)) ?? from;
}

/**
 * Where a hit that shoves `meters` along `angle` leaves an enemy on the ground. It is taken in short pieces and ends at the
 * first solid thing, a turret included, so a hard throw never skips over a wall or the fence.
 */
export function knockedTo(farm: Grounds, from: Point, angle: number, meters: number): Point {
  // Without the land: ground not bought is closed to players only, and enemies come in across it.
  const solids = [...fenceFor(farm.land), ...solidsOf({ structures: farm.structures })];
  const pieces = Math.max(1, Math.ceil(meters / SHOVE_STEP));
  let at = from;
  for (let piece = 0; piece < pieces; piece += 1) {
    const to = along(at, angle, meters / pieces);
    const reached = pushed(farm, at, to, solids);
    // `pushed` gives back `to` itself only when nothing was in the way.
    if (reached !== to) return reached;
    at = to;
  }
  return at;
}

export function loseCrop({ farm, events, hazards }: Moved, eaten: number): Moved {
  return {
    farm: {
      ...farm,
      tiles: farm.tiles.map((tile, index) => (index === eaten ? cleared(tile) : tile)),
      report: { ...farm.report, eaten: farm.report.eaten + 1 },
    },
    events: [...events, { type: "eaten", tile: eaten }],
    hazards,
  };
}

/** Tonight's kind, whose twist changes how enemies behave. Day one has none: it is for learning the lunge. */
export function twistOf(farm: Pick<Farm, "day" | "tonight">): NightKind | undefined {
  return farm.day > 1 ? farm.tonight?.kind : undefined;
}
