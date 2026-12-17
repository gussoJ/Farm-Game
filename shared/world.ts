// The fixed world: zones, plots, the fence and its ways in, and what stands where. x runs east, z runs south, in meters.
import type { Box } from "./movement";
import type { Point } from "./state";
import { GRID, OBSTACLES, type ObstacleKind, PLOT_COLUMNS, PLOT_ROWS, TILE_COUNT, TILE_SIZE } from "./tuning";

export { OBSTACLES, type ObstacleKind } from "./tuning";

export type ZoneId = "home" | "east" | "south" | "west" | "north";
export interface Zone {
  readonly id: ZoneId;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  /** Can be walked on and built on. Only the home farm in phase 1. */
  readonly open: boolean;
}

const HOME: Zone = { id: "home", minX: -18, maxX: 18, minZ: -15, maxZ: 15, open: true };

export const ZONES: readonly Zone[] = [
  HOME,
  { id: "east", minX: 18, maxX: 32, minZ: -15, maxZ: 15, open: false },
  { id: "south", minX: -18, maxX: 18, minZ: 15, maxZ: 28, open: false },
  { id: "west", minX: -32, maxX: -18, minZ: -15, maxZ: 15, open: false },
  { id: "north", minX: -32, maxX: 32, minZ: -28, maxZ: -15, open: false },
];

/** The whole world, closed zones included. Enemies walk all of it. */
export const WORLD_BOUNDS = { minX: -32, maxX: 32, minZ: -28, maxZ: 28 } as const;

export type PlotId = "A" | "B" | "C" | "D";
export interface Plot extends Point {
  readonly id: PlotId;
  /** Index of its first tile. */
  readonly first: number;
}

/** Four plots of 4 by 3 tiles. A and B hold the 24 tiles old farms had, in the same order. */
export const PLOTS: readonly [Plot, Plot, Plot, Plot] = [
  { id: "A", x: -5.6, z: -0.7, first: 0 },
  { id: "B", x: 5.6, z: -0.7, first: 12 },
  { id: "C", x: -5.6, z: 7.7, first: 24 },
  { id: "D", x: 5.6, z: 7.7, first: 36 },
];

const PER_PLOT = PLOT_COLUMNS * PLOT_ROWS;

export function plotOf(tile: number): Plot | undefined {
  return Number.isInteger(tile) && tile >= 0 && tile < TILE_COUNT ? PLOTS[Math.floor(tile / PER_PLOT) as 0 | 1 | 2 | 3] : undefined;
}

/** Tiles go row by row from the back left of their plot. */
export function tileCenter(tile: number): Point {
  const plot = plotOf(tile) ?? PLOTS[0];
  const index = tile - plot.first;
  return {
    x: plot.x + ((index % PLOT_COLUMNS) - (PLOT_COLUMNS - 1) / 2) * TILE_SIZE,
    z: plot.z + (Math.floor(index / PLOT_COLUMNS) - (PLOT_ROWS - 1) / 2) * TILE_SIZE,
  };
}

/** The tile under a point, or null if it is not on soil. */
export function tileAt({ x, z }: Point): number | null {
  for (const plot of PLOTS) {
    const column = Math.floor((x - plot.x) / TILE_SIZE + PLOT_COLUMNS / 2);
    const row = Math.floor((z - plot.z) / TILE_SIZE + PLOT_ROWS / 2);
    if (column >= 0 && column < PLOT_COLUMNS && row >= 0 && row < PLOT_ROWS) return plot.first + row * PLOT_COLUMNS + column;
  }
  return null;
}

/** The tile one step further away from `from`, beyond `tile`, along the way it mostly points. Null off the soil. */
export function tileBehind(from: Point, tile: number): number | null {
  const center = tileCenter(tile);
  const dx = center.x - from.x;
  const dz = center.z - from.z;
  const step = Math.abs(dx) >= Math.abs(dz) ? { x: Math.sign(dx) * TILE_SIZE, z: 0 } : { x: 0, z: Math.sign(dz) * TILE_SIZE };
  if (step.x === 0 && step.z === 0) return null;
  const behind = tileAt({ x: center.x + step.x, z: center.z + step.z });
  return behind === tile ? null : behind;
}

export const SQUARE_COUNT = GRID.columns * GRID.rows;

/** Squares are numbered row by row from the world's north west corner. */
export function squareCenter(square: number): Point {
  return {
    x: ((square % GRID.columns) - (GRID.columns - 1) / 2) * TILE_SIZE,
    z: (Math.floor(square / GRID.columns) - (GRID.rows - 1) / 2) * TILE_SIZE,
  };
}

/** The square under a point, or null outside the world. */
export function squareAt({ x, z }: Point): number | null {
  const column = Math.floor(x / TILE_SIZE + GRID.columns / 2);
  const row = Math.floor(z / TILE_SIZE + GRID.rows / 2);
  const inside = column >= 0 && column < GRID.columns && row >= 0 && row < GRID.rows;
  return inside ? row * GRID.columns + column : null;
}

const OPEN_ZONES = ZONES.filter(({ open }) => open);

const inZone = ({ x, z }: Point, zone: Zone) => x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ;

/** True on ground players may walk and build on. */
export function isOpen(point: Point): boolean {
  return OPEN_ZONES.some((zone) => inZone(point, zone));
}

/** The closest point on open ground. Players never leave it. */
export function clampToOpen(point: Point): Point {
  const spots = OPEN_ZONES.map((zone) => ({
    x: Math.min(zone.maxX, Math.max(zone.minX, point.x)),
    z: Math.min(zone.maxZ, Math.max(zone.minZ, point.z)),
  }));
  return spots.reduce((best, spot) =>
    Math.hypot(spot.x - point.x, spot.z - point.z) < Math.hypot(best.x - point.x, best.z - point.z) ? spot : best,
  );
}

// --- The fence ---
/** How far outside the home farm the fence stands, in meters. */
const FENCE_OFFSET = 0.7;
/** Half the fence's thickness, in meters. */
const FENCE_HALF = 0.1;
/** Width of each way in, in meters. */
const ENTRANCE_WIDTH = 3.2;
/** How far outside its way in a ground enemy starts, in meters. */
const SPAWN_OUT = 7;

export const FENCE_LINE = {
  west: HOME.minX - FENCE_OFFSET,
  east: HOME.maxX + FENCE_OFFSET,
  north: HOME.minZ - FENCE_OFFSET,
  south: HOME.maxZ + FENCE_OFFSET,
} as const;

export type Side = keyof typeof FENCE_LINE;
export type EntranceId = "west" | "southWest" | "south" | "gateway" | "east" | "north";
export interface Entrance extends Point {
  readonly id: EntranceId;
  readonly side: Side;
  /** Meters from jamb to jamb. */
  readonly width: number;
  /** Where ground enemies coming this way start, out in the trees. */
  readonly spawn: Point;
}

const OUTWARD: Readonly<Record<Side, Point>> = { west: { x: -1, z: 0 }, east: { x: 1, z: 0 }, north: { x: 0, z: -1 }, south: { x: 0, z: 1 } };

/** `along` is z on the west and east sides, x on the north and south. */
function entrance(id: EntranceId, side: Side, along: number): Entrance {
  const across = FENCE_LINE[side];
  const point = side === "west" || side === "east" ? { x: across, z: along } : { x: along, z: across };
  const out = OUTWARD[side];
  return { id, side, ...point, width: ENTRANCE_WIDTH, spawn: { x: point.x + out.x * SPAWN_OUT, z: point.z + out.z * SPAWN_OUT } };
}

/** Six ways in. The gateway is the van's. */
export const ENTRANCES: readonly Entrance[] = [
  entrance("west", "west", 2),
  entrance("southWest", "south", -10),
  entrance("south", "south", 4),
  entrance("gateway", "east", -9.6),
  entrance("east", "east", 7),
  entrance("north", "north", -4),
];

export function entranceById(id: EntranceId): Entrance {
  const found = ENTRANCES.find((each) => each.id === id);
  if (!found) throw new Error(`No way in called ${id}`);
  return found;
}

/** The pieces of one side between its ways in. */
function fenceSide(side: Side): readonly Box[] {
  const isUpright = side === "west" || side === "east";
  // Each side reaches past the corner by the fence's thickness, so corners are closed.
  const [from, to] = isUpright
    ? [FENCE_LINE.north - FENCE_HALF, FENCE_LINE.south + FENCE_HALF]
    : [FENCE_LINE.west - FENCE_HALF, FENCE_LINE.east + FENCE_HALF];
  const gaps = ENTRANCES.filter((each) => each.side === side)
    .map((each) => (isUpright ? each.z : each.x))
    .sort((a, b) => a - b);
  const edges = [from, ...gaps.flatMap((middle) => [middle - ENTRANCE_WIDTH / 2, middle + ENTRANCE_WIDTH / 2]), to];
  return gaps.concat(0).map((_, index) => {
    const start = edges[index * 2] ?? from;
    const end = edges[index * 2 + 1] ?? to;
    const middle = (start + end) / 2;
    const half = (end - start) / 2;
    const across = FENCE_LINE[side];
    return isUpright
      ? { x: across, z: middle, halfWidth: FENCE_HALF, halfDepth: half }
      : { x: middle, z: across, halfWidth: half, halfDepth: FENCE_HALF };
  });
}

/** The fence as boxes. It stops everything on the ground, except at its ways in. */
export const FENCE: readonly Box[] = (["north", "south", "west", "east"] as const).flatMap(fenceSide);

// --- Building ---
/** The van drives through the gateway to the crate. Nothing may be built there. */
export const VAN_LANE: Box = { x: 17.6, z: -9.6, halfWidth: 1.2, halfDepth: 1.6 };

const KEEP_CLEAR: ReadonlySet<ObstacleKind> = new Set(["kitchen", "crate", "well", "workbench"]);

/** Gap between two boxes, in meters along the axis where they are furthest apart. Below 0 when they overlap. */
export function gapBetween(a: Box, b: Box): number {
  return Math.max(Math.abs(a.x - b.x) - a.halfWidth - b.halfWidth, Math.abs(a.z - b.z) - a.halfDepth - b.halfDepth);
}

/** The square as a box. */
export function squareBox(square: number): Box {
  return { ...squareCenter(square), halfWidth: TILE_SIZE / 2, halfDepth: TILE_SIZE / 2 };
}

/** Whether the ground allows building here, before asking who stands there or what is built already. Sprinklers go on soil, the rest off it. */
export function isBuildableGround(square: number, onSoil: boolean, clearance: number): boolean {
  if (!Number.isInteger(square) || square < 0 || square >= SQUARE_COUNT) return false;
  const center = squareCenter(square);
  if (!isOpen(center) || (tileAt(center) !== null) !== onSoil) return false;
  const box = squareBox(square);
  if (gapBetween(box, VAN_LANE) < 0) return false;
  return OBSTACLES.every((each) => gapBetween(box, each) >= (KEEP_CLEAR.has(each.kind) ? clearance : 0));
}
