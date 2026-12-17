// What grows and stands around the home farm, model by model. Pure data, so a test can check it never blocks the way.
import type { Point } from "../../../shared/state";
import { ENTRANCES, FENCE_LINE, OBSTACLES, WORLD_BOUNDS } from "../../../shared/world";
import { hash, noise } from "../art/noise";
import { distanceToPath, isOnField, type Placement } from "./layout";
import { distanceToRoad } from "./road";

export type Plan = Readonly<Record<string, readonly Placement[]>>;

interface Area {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/** How far beyond the world the woods go on, in meters, so the land never ends on screen. */
const MARGIN = 18;
const ALL: Area = { minX: WORLD_BOUNDS.minX - MARGIN, maxX: WORLD_BOUNDS.maxX + MARGIN, minZ: WORLD_BOUNDS.minZ - MARGIN, maxZ: WORLD_BOUNDS.maxZ + 8 };
/** The players' side of the fence, and a strip outside it kept free of anything tall. */
const HOME = { minX: FENCE_LINE.west, maxX: FENCE_LINE.east, minZ: FENCE_LINE.north, maxZ: FENCE_LINE.south } as const;
const ROAD_CLEARANCE = { tall: 3.4, low: 2.4 } as const;

/** Meters a solid-looking model takes around its middle at scale 1. Trees count their trunk and lowest leaves. */
export const SOLID_RADIUS: Readonly<Record<string, number>> = {
  CommonTree_1: 0.5, CommonTree_2: 0.5, CommonTree_3: 0.45, CommonTree_4: 0.5, CommonTree_5: 0.5,
  PineTree_1: 0.55, PineTree_2: 0.55, PineTree_3: 0.55, BirchTree_1: 0.4, BirchTree_2: 0.4, Willow_1: 0.5,
  Bush_1: 0.75, Bush_2: 0.7, Rock_1: 0.3, Rock_2: 0.3, Rock_3: 0.45, Rock_5: 0.45, Rock_Moss_1: 0.3, Rock_Moss_2: 0.35,
  TreeStump_Moss: 0.6, WoodLog_Moss: 1.4, Haystack: 1.25, Cart: 2.6, Plough: 1.4,
  Barn: 4.2, BigBarn: 4.3, Silo: 1.9, Windmill: 2.6, WaterTower: 1.4, ChickenCoop: 1.3, Fence2: 3,
};

/** Points spread evenly with a little jitter, `spacing` meters apart. */
function spread(area: Area, spacing: number, seed: number): Placement[] {
  const found: Placement[] = [];
  for (let z = area.minZ; z < area.maxZ; z += spacing) {
    for (let x = area.minX; x < area.maxX; x += spacing) {
      const jx = x + hash(x * 3.1 + seed, z) * spacing;
      const jz = z + hash(z * 2.7 - seed, x + seed) * spacing;
      found.push({ x: jx, z: jz, turn: hash(jx + seed, jz) * Math.PI * 2, scale: hash(jz, jx - seed) });
    }
  }
  return found;
}

const inside = (area: Area, { x, z }: Point, margin = 0) =>
  x > area.minX - margin && x < area.maxX + margin && z > area.minZ - margin && z < area.maxZ + margin;

/** Where pests walk from the trees to each way in, and the track to the barn. Nothing solid stands there. */
export const CORRIDORS: readonly (Point & { readonly halfWidth: number; readonly halfDepth: number })[] = [
  ...ENTRANCES.map(({ x, z, spawn, width }) => {
    const reach = { x: spawn.x + Math.sign(spawn.x - x) * 2.5, z: spawn.z + Math.sign(spawn.z - z) * 2.5 };
    const isUpright = reach.x === x;
    return {
      x: (x + reach.x) / 2,
      z: (z + reach.z) / 2,
      halfWidth: isUpright ? width / 2 + 0.9 : Math.abs(reach.x - x) / 2,
      halfDepth: isUpright ? Math.abs(reach.z - z) / 2 : width / 2 + 0.9,
    };
  }),
];

/** Whether something of this radius would stand where players or pests must be able to go. */
export function blocksTheWay(point: Point, radius: number): boolean {
  if (inside(HOME, point, radius + 0.6)) return true;
  return CORRIDORS.some((each) => Math.abs(point.x - each.x) < each.halfWidth + radius && Math.abs(point.z - each.z) < each.halfDepth + radius);
}

const keepsClear = (point: Point, radius: number, road: number) => !blocksTheWay(point, radius) && distanceToRoad(point) > road + radius;

/** Picks one of several models for each spot, and gives each a size between `low` and `high`. */
function sorted(spots: readonly Placement[], models: readonly string[], low: number, high: number, seed: number): Record<string, Placement[]> {
  const plan: Record<string, Placement[]> = {};
  for (const spot of spots) {
    const model = models[Math.floor(hash(spot.x + seed, spot.z - seed) * models.length)] ?? models[0] ?? "";
    (plan[model] ??= []).push({ ...spot, scale: low + (spot.scale ?? 0) * (high - low) });
  }
  return plan;
}

/** Merges plans model by model. */
export function join(...plans: readonly Plan[]): Plan {
  const all: Record<string, Placement[]> = {};
  for (const plan of plans) for (const [model, spots] of Object.entries(plan)) (all[model] ??= []).push(...spots);
  return all;
}

export const ZONE_AREAS = {
  east: { minX: FENCE_LINE.east, maxX: WORLD_BOUNDS.maxX, minZ: FENCE_LINE.north, maxZ: FENCE_LINE.south },
  south: { minX: FENCE_LINE.west, maxX: FENCE_LINE.east, minZ: FENCE_LINE.south, maxZ: WORLD_BOUNDS.maxZ },
  west: { minX: WORLD_BOUNDS.minX, maxX: FENCE_LINE.west, minZ: FENCE_LINE.north, maxZ: FENCE_LINE.south },
  north: { minX: WORLD_BOUNDS.minX, maxX: WORLD_BOUNDS.maxX, minZ: WORLD_BOUNDS.minZ, maxZ: FENCE_LINE.north },
} as const satisfies Readonly<Record<string, Area>>;

const TREES = ["CommonTree_1", "CommonTree_2", "CommonTree_3", "CommonTree_4", "PineTree_1", "PineTree_2", "PineTree_3", "BirchTree_2"];
const WOOD_TREES = ["CommonTree_1", "CommonTree_2", "CommonTree_5", "PineTree_1", "PineTree_3", "Willow_1", "BirchTree_1"];

/** The woods all around, beyond the world's edge, and thick in the west. Tall, so kept off the near (south) side. */
function woods(): Plan {
  const isBeyond = (point: Point) => !inside(WORLD_BOUNDS, point) && point.z < WORLD_BOUNDS.maxZ;
  // Deep in the ring only every other tree: the fog hides the gaps, and the triangles are better spent near the farm.
  const isDeep = (point: Point) => !inside({ minX: WORLD_BOUNDS.minX - 8, maxX: WORLD_BOUNDS.maxX + 8, minZ: WORLD_BOUNDS.minZ - 8, maxZ: ALL.maxZ }, point);
  const ring = spread(ALL, 3.3, 11).filter((spot) => isBeyond(spot) && keepsClear(spot, 1, ROAD_CLEARANCE.tall) && !(isDeep(spot) && hash(spot.x, spot.z + 5) < 0.5));
  const west = spread(ZONE_AREAS.west, 2.6, 12).filter((spot) => spot.x < FENCE_LINE.west - 3.2 && keepsClear(spot, 1, ROAD_CLEARANCE.tall));
  const north = spread({ ...ZONE_AREAS.north, maxZ: WORLD_BOUNDS.minZ + 3 }, 3, 13).filter((spot) => keepsClear(spot, 1, ROAD_CLEARANCE.tall));
  const eastEdge = spread({ ...ZONE_AREAS.east, minX: WORLD_BOUNDS.maxX - 3.5 }, 3, 14).filter((spot) => keepsClear(spot, 1, ROAD_CLEARANCE.tall));
  return join(sorted([...ring, ...north, ...eastEdge], TREES, 1.5, 2.3, 1), sorted(west, WOOD_TREES, 1.6, 2.5, 2));
}

/** The woodland floor: ferns, mushrooms, mossy stumps, logs and stones between the trees. */
function woodlandFloor(): Plan {
  const area = { ...ZONE_AREAS.west, minX: ALL.minX };
  const ferns = spread(area, 2.8, 21).filter((spot) => spot.x < FENCE_LINE.west - 1.2 && !blocksTheWay(spot, 0.4));
  const mushrooms = spread(area, 2.4, 22).filter((spot) => hash(Math.floor(spot.x / 5), Math.floor(spot.z / 5)) > 0.86 && spot.x < FENCE_LINE.west - 1.5 && !blocksTheWay(spot, 0.2));
  const litter = spread(area, 5.5, 23).filter((spot) => spot.x < FENCE_LINE.west - 2.5 && keepsClear(spot, 1.4, ROAD_CLEARANCE.low));
  return join(sorted(ferns, ["Plant_1", "Plant_3"], 0.8, 1.4, 3), sorted(mushrooms, ["Mushroom_4"], 0.9, 1.6, 4), sorted(litter, ["TreeStump_Moss", "Rock_Moss_1", "Rock_Moss_2", "WoodLog_Moss"], 0.9, 1.4, 5));
}

/** Where the old east field's rows are, in meters: the ground paints a furrow under each. */
export const EAST_FIELD = { minX: FENCE_LINE.east + 1.9, maxX: FENCE_LINE.east + 14.4, firstRow: FENCE_LINE.north + 3, row: 2.2, rows: 12 } as const;

/** The east field gone wild: rows of old wheat and corn under the weeds, and the plough that last worked it. */
function eastField(): Plan {
  const rows = Array.from({ length: EAST_FIELD.rows }, (_, row) => EAST_FIELD.firstRow + row * EAST_FIELD.row);
  const plants = rows.flatMap((z, row) =>
    Array.from({ length: 24 }, (_, step): Placement => ({ x: EAST_FIELD.minX + 0.3 + step * 0.5 + hash(row, step) * 0.2, z: z + (hash(step, row) - 0.5) * 0.3, turn: hash(step + 3, row) * 6, scale: hash(row + 7, step) })),
  ).filter((spot) => hash(Math.floor(spot.x / 4), Math.floor(spot.z / 4)) > 0.12 && keepsClear(spot, 0.3, ROAD_CLEARANCE.low));
  return join(sorted(plants, ["Grass", "Grass", "Wheat_4", "Corn_4"], 1.2, 1.6, 6), { Plough: [{ x: 26.2, z: -1.4, turn: 0.5, scale: 1.1 }] });
}

/** The paddock: long grass, flowers, a broken cart and a few bushes, all low, because the camera looks across it. */
function southPaddock(): Plan {
  const area = { ...ZONE_AREAS.south, maxZ: ALL.maxZ };
  const tall = spread(area, 1.4, 31).filter((spot) => spot.z > FENCE_LINE.south + 1 && distanceToPath(spot) > 0.3);
  const bushes = spread(area, 6.5, 32).filter((spot) => spot.z > FENCE_LINE.south + 3 && keepsClear(spot, 0.9, ROAD_CLEARANCE.low));
  return join(sorted(tall, ["Grass", "Grass", "Wheat_4"], 0.9, 1.5, 7), sorted(bushes, ["Bush_1", "Bush_2", "Rock_3"], 0.8, 1.2, 8), { Cart: [{ x: -4.5, z: 21.5, turn: 2.6 }] });
}

/** The north grounds: barn at the end of the track, silo, windmill, water tower, coop and haystacks. */
function northGrounds(): Plan {
  return {
    Barn: [{ x: -12.6, z: -22.8, turn: Math.PI / 2 }],
    Silo: [{ x: 3.2, z: -24, turn: 0.4 }],
    Windmill: [{ x: -22.5, z: -21.5, turn: 0.35 }],
    WaterTower: [{ x: 13, z: -22.8, turn: 0.2 }],
    ChickenCoop: [{ x: 8.4, z: -19.4, turn: -0.3 }],
    Haystack: [{ x: -17.6, z: -18.6, turn: 0.4 }, { x: 18.6, z: -19.4, turn: 2.1, scale: 0.85 }, { x: 4.2, z: -19, turn: 1.2, scale: 0.8 }],
    Fence2: [-29, -23, 23, 29].map((x) => ({ x, z: -19.8, turn: (hash(x, 1) - 0.5) * 0.1 })),
  };
}

/** Low plants everywhere that is not trodden: tufts in the farm, more and taller outside it. */
/** Tufts of grass: meters between them near the farm and beyond, and how far past the fence counts as near. */
const LAWN = { spacing: 0.75, farSpacing: 4, near: 3, clump: 4, gaps: 0.52, tall: 0.8 } as const;

function lawn(): Plan {
  // Dense where the camera spends its time, sparse beyond: the ground is painted grass anyway.
  const near = { minX: HOME.minX - LAWN.near, maxX: HOME.maxX + LAWN.near, minZ: HOME.minZ - LAWN.near, maxZ: HOME.maxZ + LAWN.near };
  const far = spread(ALL, LAWN.farSpacing, 43).filter((spot) => !inside(near, spot));
  // Clumps and gaps, not an even sprinkle: tufts only where soft noise is high, taller grass where it is highest.
  const clump = ({ x, z }: Point) => noise(x / LAWN.clump, z / LAWN.clump);
  const spots = [...spread(near, LAWN.spacing, 41).filter((spot) => clump(spot) > LAWN.gaps), ...far].filter(
    (spot) => distanceToPath(spot) > 0.25 && !isOnField(spot, 0.45) && !OBSTACLES.some((each) => Math.abs(spot.x - each.x) < each.halfWidth + 0.3 && Math.abs(spot.z - each.z) < each.halfDepth + 0.3),
  );
  const tall = spots.filter((spot) => inside(HOME, spot) && clump(spot) > LAWN.tall);
  const short = spots.filter((spot) => !tall.includes(spot));
  // Inside the fence, flowers grow in patches (see dressing.ts); out here, the odd one.
  const flowers = spread({ ...HOME, minX: HOME.minX - 6, maxX: HOME.maxX + 4 }, 3.4, 42).filter((spot) => !inside(HOME, spot) && distanceToPath(spot) > 0.6);
  return join(sorted(short, ["Grass_Short"], 0.9, 1.45, 9), sorted(tall, ["Grass"], 0.8, 1.2, 12), sorted(flowers, ["Flowers"], 0.5, 0.75, 10));
}

/** A hedge and the odd rock outside the fence, with gaps at the ways in. */
function hedge(): Plan {
  const line = spread({ minX: HOME.minX - 2.6, maxX: HOME.maxX + 2.6, minZ: HOME.minZ - 2.6, maxZ: HOME.maxZ + 2.6 }, 1.5, 51).filter(
    (spot) => !inside(HOME, spot, 1.4) && !(spot.z > HOME.maxZ) && keepsClear(spot, 0.8, ROAD_CLEARANCE.low),
  );
  return sorted(line, ["Bush_1", "Bush_2", "Bush_2", "Rock_2"], 0.75, 1.15, 11);
}

/** Everything decorative outside the fence, and the low plants inside it. */
export function landPlan(): Plan {
  return join(woods(), woodlandFloor(), eastField(), southPaddock(), northGrounds(), lawn(), hedge());
}

/** Models that rustle when pests gather behind them. */
const RUSTLING = /Tree|Willow|Bush|Corn|^Grass$/;
/** How far from where pests gather a plant still rustles, in meters. */
const RUSTLE_REACH = 8;

/** Splits off the plants around where pests gather for each way in, in the order of ENTRANCES. */
export function splitRustlers(plan: Plan): { readonly rest: Plan; readonly byWay: readonly Plan[] } {
  const rest: Record<string, Placement[]> = {};
  const byWay: Record<string, Placement[]>[] = ENTRANCES.map(() => ({}));
  for (const [model, spots] of Object.entries(plan)) {
    for (const spot of spots) {
      const way = RUSTLING.test(model) ? ENTRANCES.findIndex(({ spawn }) => Math.hypot(spot.x - spawn.x, spot.z - spawn.z) < RUSTLE_REACH) : -1;
      const into = byWay[way] ?? rest;
      (into[model] ??= []).push(spot);
    }
  }
  return { rest, byWay };
}
