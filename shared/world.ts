// The fixed world: zones, plots, the fence and its ways in, and what stands where. x runs east, z runs south, in meters.
import type { Box } from "./movement";
import type { LandId, Point } from "./state";
import { CONTACT_GAP, GRID, LAND_OBSTACLES, type Obstacle, OBSTACLES, type ObstacleKind, PLAYER_RADIUS, PLOT_COLUMNS, PLOT_ROWS, TILE_COUNT, TILE_SIZE } from "./tuning";

export { OBSTACLES, type ObstacleKind } from "./tuning";

export type ZoneId = "home" | LandId;
export interface Zone {
  readonly id: ZoneId;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}
/** Which land is bought. The home farm is always open. */
export type Owned = Readonly<Record<LandId, boolean>>;
/** Only the home farm: what everything defaults to. */
export const HOME_ONLY: Owned = { south: false, east: false, west: false, north: false };
/** Every piece of land. */
export const EVERY_LAND: Owned = { south: true, east: true, west: true, north: true };
export const LAND_IDS: readonly LandId[] = ["south", "east", "west", "north"];

/** Everything that stands in the world, on the home farm and beyond. Land beyond has its things whether it is bought or not. */
export const WORLD_OBSTACLES: readonly Obstacle[] = [...OBSTACLES, ...LAND_IDS.flatMap((land): readonly Obstacle[] => LAND_OBSTACLES[land])];

const HOME: Zone = { id: "home", minX: -18, maxX: 18, minZ: -15, maxZ: 15 };

/** The home farm and the land around it. The outer edges stay a few meters inside the world, so ways in there have trees beyond. */
export const ZONES: readonly Zone[] = [
  HOME,
  { id: "east", minX: 18, maxX: 28, minZ: -15, maxZ: 15 },
  { id: "south", minX: -18, maxX: 18, minZ: 15, maxZ: 24 },
  { id: "west", minX: -28, maxX: -18, minZ: -15, maxZ: 15 },
  { id: "north", minX: -28, maxX: 28, minZ: -24, maxZ: -15 },
];

/** The whole world, closed zones included. Enemies walk all of it. */
export const WORLD_BOUNDS = { minX: -32, maxX: 32, minZ: -28, maxZ: 28 } as const;

export type PlotId = "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H" | "I" | "J";
export interface Plot extends Point {
  readonly id: PlotId;
  /** Index of its first tile. */
  readonly first: number;
  readonly zone: ZoneId;
}

/**
 * Plots of 4 by 3 tiles. A and B hold the 24 tiles old farms had, in the same order. The paddock has two, the east field
 * three (the brief's two of 18 tiles, as three ordinary plots), the woodland one of mushroom beds.
 */
const FIRST_PLOT: Plot = { id: "A", x: -5.6, z: -0.7, first: 0, zone: "home" };
export const PLOTS: readonly [Plot, ...Plot[]] = [
  FIRST_PLOT,
  { id: "B", x: 5.6, z: -0.7, first: 12, zone: "home" },
  { id: "C", x: -5.6, z: 7.7, first: 24, zone: "home" },
  { id: "D", x: 5.6, z: 7.7, first: 36, zone: "home" },
  { id: "E", x: -5.6, z: 20.3, first: 48, zone: "south" },
  { id: "F", x: 5.6, z: 20.3, first: 60, zone: "south" },
  { id: "G", x: 23.8, z: -6.3, first: 72, zone: "east" },
  { id: "H", x: 23.8, z: 0.7, first: 84, zone: "east" },
  { id: "I", x: 23.8, z: 7.7, first: 96, zone: "east" },
  { id: "J", x: -23.8, z: 0.7, first: 108, zone: "west" },
];

const PER_PLOT = PLOT_COLUMNS * PLOT_ROWS;

/** The land a tile lies on. */
export function zoneOfTile(tile: number): ZoneId {
  return plotOf(tile)?.zone ?? "home";
}

const isOwned = (zone: ZoneId, land: Owned) => zone === "home" || land[zone];

/** True for tiles that can be farmed: on the home farm or on land that was bought. */
export function isTileOpen(tile: number, land: Owned): boolean {
  return isOwned(zoneOfTile(tile), land);
}

export function plotOf(tile: number): Plot | undefined {
  return Number.isInteger(tile) && tile >= 0 && tile < TILE_COUNT ? PLOTS[Math.floor(tile / PER_PLOT)] : undefined;
}

/** Tiles go row by row from the back left of their plot. */
export function tileCenter(tile: number): Point {
  const plot = plotOf(tile) ?? FIRST_PLOT;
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

const inZone = ({ x, z }: Point, zone: Zone) => x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ;
const openZones = (land: Owned) => ZONES.filter(({ id }) => isOwned(id, land));

/** True on ground players may walk and build on. */
export function isOpen(point: Point, land: Owned = HOME_ONLY): boolean {
  return openZones(land).some((zone) => inZone(point, zone));
}

/** The closest point on open ground. Players never leave it. */
export function clampToOpen(point: Point, land: Owned = HOME_ONLY): Point {
  const spots = openZones(land).map((zone) => ({
    x: Math.min(zone.maxX, Math.max(zone.minX, point.x)),
    z: Math.min(zone.maxZ, Math.max(zone.minZ, point.z)),
  }));
  return spots.reduce((best, spot) =>
    Math.hypot(spot.x - point.x, spot.z - point.z) < Math.hypot(best.x - point.x, best.z - point.z) ? spot : best,
  );
}

/**
 * Land not bought, as boxes players cannot walk into. Each starts a player's width beyond the edge of what is theirs,
 * so they stop at that edge, as they did when only the home farm was open.
 */
export function closedLand(land: Owned): readonly Box[] {
  // It reaches half a contact gap over the edge, or a push into a corner of the farm would slip out along the line between two pieces.
  const inset = PLAYER_RADIUS - CONTACT_GAP / 2;
  return ZONES.filter(({ id }) => !isOwned(id, land)).map(({ minX, maxX, minZ, maxZ }) => ({
    x: (minX + maxX) / 2,
    z: (minZ + maxZ) / 2,
    halfWidth: (maxX - minX) / 2 - inset,
    halfDepth: (maxZ - minZ) / 2 - inset,
  }));
}

/** What a player on the home farm alone cannot walk through, before anything is built. */
export const HOME_SOLIDS: readonly Box[] = [...WORLD_OBSTACLES, ...closedLand(HOME_ONLY)];

// --- The fence ---
/** How far outside open ground the fence stands, in meters. */
const FENCE_OFFSET = 0.7;
/** Half the fence's thickness, in meters. */
const FENCE_HALF = 0.1;
/** Width of each way in, in meters. */
const ENTRANCE_WIDTH = 3.2;
/** How far outside its way in a ground enemy starts, in meters, if the world reaches that far. */
const SPAWN_OUT = 7;
/** A spawn keeps this far inside the world's edge, in meters. */
const SPAWN_EDGE = 0.5;

/** Where the home farm's fence stands on each side. */
export const FENCE_LINE = {
  west: HOME.minX - FENCE_OFFSET,
  east: HOME.maxX + FENCE_OFFSET,
  north: HOME.minZ - FENCE_OFFSET,
  south: HOME.maxZ + FENCE_OFFSET,
} as const;

export type Side = keyof typeof FENCE_LINE;
export type EntranceId =
  | "west"
  | "southWest"
  | "south"
  | "gate"
  | "east"
  | "north"
  | "paddockWest"
  | "paddockEast"
  | "road"
  | "plough"
  | "fieldEast"
  | "woods"
  | "woodsNorth"
  | "barn"
  | "mill";
export interface Entrance extends Point {
  readonly id: EntranceId;
  readonly side: Side;
  /** The land whose fence it is in. */
  readonly zone: ZoneId;
  /** Meters from jamb to jamb. */
  readonly width: number;
  /** Where ground enemies coming this way start, out in the trees. */
  readonly spawn: Point;
}

const OUTWARD: Readonly<Record<Side, Point>> = { west: { x: -1, z: 0 }, east: { x: 1, z: 0 }, north: { x: 0, z: -1 }, south: { x: 0, z: 1 } };

function fenceAt(zone: Zone, side: Side): number {
  const edge = { west: zone.minX, east: zone.maxX, north: zone.minZ, south: zone.maxZ }[side];
  return edge + (side === "west" || side === "north" ? -FENCE_OFFSET : FENCE_OFFSET);
}

/** `along` is z on the west and east sides, x on the north and south. */
function entrance(id: EntranceId, zoneId: ZoneId, side: Side, along: number): Entrance {
  const zone = ZONES.find((each) => each.id === zoneId) ?? HOME;
  const across = fenceAt(zone, side);
  const point = side === "west" || side === "east" ? { x: across, z: along } : { x: along, z: across };
  const out = OUTWARD[side];
  const room = side === "west" || side === "east" ? WORLD_BOUNDS.maxX - Math.abs(point.x) : WORLD_BOUNDS.maxZ - Math.abs(point.z);
  const reach = Math.max(0, Math.min(SPAWN_OUT, room - SPAWN_EDGE));
  return { id, zone: zoneId, side, ...point, width: ENTRANCE_WIDTH, spawn: { x: point.x + out.x * reach, z: point.z + out.z * reach } };
}

/** Every way in on every piece of land. The gateway is the van's. Only those on the outer fence of what is owned are open. */
export const ALL_ENTRANCES: readonly Entrance[] = [
  entrance("west", "home", "west", 2),
  entrance("southWest", "home", "south", -10),
  entrance("south", "home", "south", 4),
  entrance("gate", "home", "east", -9.6),
  entrance("east", "home", "east", 7),
  entrance("north", "home", "north", -4),
  entrance("paddockWest", "south", "south", -10),
  entrance("paddockEast", "south", "south", 4),
  entrance("road", "east", "east", -9.6),
  entrance("plough", "east", "east", 0),
  entrance("fieldEast", "east", "east", 10),
  entrance("woods", "west", "west", -6),
  entrance("woodsNorth", "west", "west", 8),
  entrance("barn", "north", "north", -10),
  entrance("mill", "north", "north", 12),
];

/** A stretch of fence along one side: `from` to `to` along it, at `across`. */
interface Stretch {
  readonly side: Side;
  readonly across: number;
  readonly from: number;
  readonly to: number;
}

/** The sides of a zone as stretches, reaching past the corners by the fence's thickness so corners are closed. */
function sidesOf(zone: Zone): readonly Stretch[] {
  const upright = (side: Side) => ({ side, across: fenceAt(zone, side), from: zone.minZ - FENCE_OFFSET - FENCE_HALF, to: zone.maxZ + FENCE_OFFSET + FENCE_HALF });
  const level = (side: Side) => ({ side, across: fenceAt(zone, side), from: zone.minX - FENCE_OFFSET - FENCE_HALF, to: zone.maxX + FENCE_OFFSET + FENCE_HALF });
  return [upright("west"), upright("east"), level("north"), level("south")];
}

/** Cuts the open intervals out of a stretch. */
function cut(stretch: Stretch, holes: readonly (readonly [number, number])[]): readonly Stretch[] {
  return [...holes]
    .sort((a, b) => a[0] - b[0])
    .reduce<readonly Stretch[]>((pieces, [start, end]) => {
      const last = pieces.at(-1);
      if (!last || end <= last.from || start >= last.to) return pieces;
      const before = start > last.from ? [{ ...last, to: start }] : [];
      const after = end < last.to ? [{ ...last, from: end }] : [];
      return [...pieces.slice(0, -1), ...before, ...after];
    }, [stretch]);
}

/** Where another open zone lies against this side: the fence there would be between two open pieces of land. */
function sharedWith(zone: Zone, side: Side, others: readonly Zone[]): readonly (readonly [number, number])[] {
  const isUpright = side === "west" || side === "east";
  return others.flatMap((other) => {
    const touches = { west: other.maxX === zone.minX, east: other.minX === zone.maxX, north: other.maxZ === zone.minZ, south: other.minZ === zone.maxZ }[side];
    if (!touches || other === zone) return [];
    const [a, b] = isUpright ? [other.minZ, other.maxZ] : [other.minX, other.maxX];
    return [[a + FENCE_OFFSET + FENCE_HALF, b - FENCE_OFFSET - FENCE_HALF] as const].filter(([start, end]) => end > start);
  });
}

/** The ways in that are open with this land owned: those on the outer fence. */
export function entrancesFor(land: Owned = HOME_ONLY): readonly Entrance[] {
  const open = openZones(land);
  return ALL_ENTRANCES.filter((each) => {
    const zone = open.find(({ id }) => id === each.zone);
    if (!zone) return false;
    const along = each.side === "west" || each.side === "east" ? each.z : each.x;
    return !sharedWith(zone, each.side, open).some(([start, end]) => along > start - FENCE_OFFSET && along < end + FENCE_OFFSET);
  });
}

function fenceStretches(land: Owned): readonly Stretch[] {
  const open = openZones(land);
  const ways = entrancesFor(land);
  return open.flatMap((zone) =>
    sidesOf(zone).flatMap((side) => {
      const gaps = ways
        .filter((each) => each.zone === zone.id && each.side === side.side)
        .map((each) => {
          const middle = side.side === "west" || side.side === "east" ? each.z : each.x;
          return [middle - ENTRANCE_WIDTH / 2, middle + ENTRANCE_WIDTH / 2] as const;
        });
      // Where open land lies beyond, the fence is gone, but its posts past the corners stay so corners are closed.
      const shared = sharedWith(zone, side.side, open).map(([start, end]) => [start - FENCE_OFFSET, end + FENCE_OFFSET] as const);
      return cut(side, [...gaps, ...shared]);
    }),
  );
}

const asBox = ({ side, across, from, to }: Stretch): Box =>
  side === "west" || side === "east"
    ? { x: across, z: (from + to) / 2, halfWidth: FENCE_HALF, halfDepth: (to - from) / 2 }
    : { x: (from + to) / 2, z: across, halfWidth: (to - from) / 2, halfDepth: FENCE_HALF };

const fences = new Map<string, readonly Box[]>();
/** Which land is owned, as a short key. */
export const landKey = (land: Owned): string => (["south", "east", "west", "north"] as const).map((id) => (land[id] ? 1 : 0)).join("");

/** The fence around everything owned, as boxes. It stops everything on the ground, except at its ways in. */
export function fenceFor(land: Owned = HOME_ONLY): readonly Box[] {
  const key = landKey(land);
  const known = fences.get(key);
  if (known) return known;
  const boxes = fenceStretches(land).map(asBox);
  fences.set(key, boxes);
  return boxes;
}

/** The home farm's ways in. */
export const ENTRANCES: readonly Entrance[] = entrancesFor(HOME_ONLY);

/** The open way in most nearly across the farm from this one, seen from the farm's middle: where a pincer's second half comes from. */
export function farthestWay(id: EntranceId, land: Owned = HOME_ONLY): EntranceId {
  const from = entranceById(id);
  const facing = (way: Point) => (way.x * from.x + way.z * from.z) / (Math.hypot(way.x, way.z) * Math.hypot(from.x, from.z));
  const others = entrancesFor(land).filter((each) => each.id !== id);
  return others.reduce((best, each) => (facing(each) < facing(best) ? each : best), others[0] ?? from).id;
}

export function entranceById(id: EntranceId): Entrance {
  const found = ALL_ENTRANCES.find((each) => each.id === id);
  if (!found) throw new Error(`No way in called ${id}`);
  return found;
}

/** The home farm's fence. */
export const FENCE: readonly Box[] = fenceFor(HOME_ONLY);

// --- Building ---
/** The van drives through the gateway to the crate. Nothing may be built there. */
export const VAN_LANE: Box = { x: 17.6, z: -9.6, halfWidth: 1.2, halfDepth: 1.6 };

const KEEP_CLEAR: ReadonlySet<ObstacleKind> = new Set(["kitchen", "crate", "well", "workbench", "barn"]);

/** Gap between two boxes, in meters along the axis where they are furthest apart. Below 0 when they overlap. */
export function gapBetween(a: Box, b: Box): number {
  return Math.max(Math.abs(a.x - b.x) - a.halfWidth - b.halfWidth, Math.abs(a.z - b.z) - a.halfDepth - b.halfDepth);
}

/** The square as a box. */
export function squareBox(square: number): Box {
  return { ...squareCenter(square), halfWidth: TILE_SIZE / 2, halfDepth: TILE_SIZE / 2 };
}

/** Whether the ground allows building here, before asking who stands there or what is built already. Sprinklers go on soil, the rest off it. */
export function isBuildableGround(square: number, onSoil: boolean, clearance: number, land: Owned = HOME_ONLY): boolean {
  if (!Number.isInteger(square) || square < 0 || square >= SQUARE_COUNT) return false;
  const center = squareCenter(square);
  if (!isOpen(center, land) || (tileAt(center) !== null) !== onSoil) return false;
  const box = squareBox(square);
  if (gapBetween(box, VAN_LANE) < 0) return false;
  return WORLD_OBSTACLES.every((each) => gapBetween(box, each) >= (KEEP_CLEAR.has(each.kind) ? clearance : 0));
}
