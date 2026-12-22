// What grows and stands around the farm, model by model, for whatever land is owned: wild while it can be bought, tended after.
// Pure data, so a test can check it never blocks the way.
import type { LandId, Point } from "../../../shared/state";
import { BARN as BARN_CORNER } from "../../../shared/tuning";
import { ALL_ENTRANCES, type Entrance, entrancesFor, EVERY_LAND, FENCE_LINE, HOME_ONLY, LAND_IDS, landKey, type Owned, WORLD_BOUNDS, WORLD_OBSTACLES, type Zone, ZONES } from "../../../shared/world";
import { hash, noise } from "../art/noise";
import { BARN, distanceToPath, isOnField, type Placement } from "./layout";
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
/** The players' side of the home farm's fence. */
const HOME: Area = { minX: FENCE_LINE.west, maxX: FENCE_LINE.east, minZ: FENCE_LINE.north, maxZ: FENCE_LINE.south };
/** How far outside its ground a fence stands, in meters. */
const FENCE_OUT = FENCE_LINE.east - 18;
const ROAD_CLEARANCE = { tall: 3.4, low: 2.4 } as const;
/** Room kept between a fence and anything solid-looking outside it, in meters. */
const FENCE_ROOM = 0.6;

/** Meters a solid-looking model takes around its middle at scale 1. Trees count their trunk and lowest leaves. */
export const SOLID_RADIUS: Readonly<Record<string, number>> = {
  CommonTree_1: 0.5, CommonTree_2: 0.5, CommonTree_3: 0.45, CommonTree_4: 0.5, CommonTree_5: 0.5,
  PineTree_1: 0.55, PineTree_2: 0.55, PineTree_3: 0.55, BirchTree_1: 0.4, BirchTree_2: 0.4, Willow_1: 0.5,
  Bush_1: 0.75, Bush_2: 0.7, Rock_1: 0.3, Rock_2: 0.3, Rock_3: 0.45, Rock_5: 0.45, Rock_Moss_1: 0.3, Rock_Moss_2: 0.35,
  TreeStump_Moss: 0.6, WoodLog_Moss: 1.4, Haystack: 1.25, HayBales: 1, Plough: 1.4,
  Silo: 1.9, WaterTower: 1.4, ChickenCoop: 1.3,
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

/** A zone out to its fence. */
const groundsOf = ({ minX, maxX, minZ, maxZ }: Zone): Area => ({ minX: minX - FENCE_OUT, maxX: maxX + FENCE_OUT, minZ: minZ - FENCE_OUT, maxZ: maxZ + FENCE_OUT });
const zone = (id: LandId): Area => groundsOf(ZONES.find((each) => each.id === id) ?? { id, minX: 0, maxX: 0, minZ: 0, maxZ: 0 });
export const GROUNDS: Readonly<Record<LandId, Area>> = { south: zone("south"), east: zone("east"), west: zone("west"), north: zone("north") };

type Corridor = Point & { readonly halfWidth: number; readonly halfDepth: number };

/** Where pests walk from the trees to a way in. Nothing solid stands there. */
function corridorOf({ x, z, spawn, width }: Entrance): Corridor {
  const reach = { x: spawn.x + Math.sign(spawn.x - x) * 2.5, z: spawn.z + Math.sign(spawn.z - z) * 2.5 };
  const isUpright = reach.x === x;
  return {
    x: (x + reach.x) / 2,
    z: (z + reach.z) / 2,
    halfWidth: isUpright ? width / 2 + 0.9 : Math.abs(reach.x - x) / 2,
    halfDepth: isUpright ? Math.abs(reach.z - z) / 2 : width / 2 + 0.9,
  };
}

interface Open {
  readonly grounds: readonly Area[];
  readonly corridors: readonly Corridor[];
}
const opened = new Map<string, Open>();

/** The ground players have and the ways pests take to it, worked out once for each combination of land. */
function openFor(land: Owned): Open {
  const known = opened.get(landKey(land));
  if (known) return known;
  const made = { grounds: [HOME, ...LAND_IDS.filter((id) => land[id]).map((id) => GROUNDS[id])], corridors: entrancesFor(land).map(corridorOf) };
  opened.set(landKey(land), made);
  return made;
}

/** The corridors of the ways in that are open with this land owned. */
export const corridorsFor = (land: Owned = HOME_ONLY): readonly Corridor[] => openFor(land).corridors;

/** Whether something of this radius would stand where players or pests must be able to go, with this land owned. */
export function blocksTheWay(point: Point, radius: number, land: Owned = HOME_ONLY): boolean {
  const { grounds, corridors } = openFor(land);
  if (grounds.some((each) => inside(each, point, radius + FENCE_ROOM))) return true;
  return corridors.some((each) => Math.abs(point.x - each.x) < each.halfWidth + radius && Math.abs(point.z - each.z) < each.halfDepth + radius);
}

/** The barn and what the rules have standing on the land: nothing else may be planted into them. */
const inSomething = ({ x, z }: Point, radius: number) =>
  (Math.abs(x - BARN.x) < BARN.halfWidth + radius && z < BARN.front + radius) ||
  WORLD_OBSTACLES.some((each) => Math.abs(x - each.x) < each.halfWidth + radius && Math.abs(z - each.z) < each.halfDepth + radius);

const without = (id: LandId): Owned => ({ ...EVERY_LAND, [id]: false });
/** Which land lies beyond the home fence from here, if any. Corners north of the farm are the north grounds'. */
function sideOf(point: Point): LandId | null {
  return LAND_IDS.find((id) => inside(GROUNDS[id], point) && !inside(HOME, point) && (id === "north" || !inside(GROUNDS.north, point))) ?? null;
}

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

/** What stands for good, beyond every fence there can be, and what stands on a piece of land only while it is wild. */
interface Growth {
  readonly ring: readonly Placement[];
  readonly wild: readonly Placement[];
}

/** The most room any of these models takes at the largest size it is given. */
const girth = (models: readonly string[], high: number): number => Math.max(...models.map((model) => SOLID_RADIUS[model] ?? 0)) * high;

/** Solid-looking things: for good where no land's fence or way in will ever be, on `land` while it is wild where its neighbors leave room. */
function settle(spots: readonly Placement[], radius: number, road: number, land: LandId): Growth {
  const clear = (owned: Owned) => (spot: Placement) => !blocksTheWay(spot, radius, owned) && distanceToRoad(spot) > road + radius && !inSomething(spot, radius);
  const ring = spots.filter(clear(EVERY_LAND));
  return { ring, wild: spots.filter((spot) => !ring.includes(spot) && clear(without(land))(spot)) };
}

/** Plants nobody takes for solid: on `land` they go when it is bought, beyond it they stay. */
function sprout(spots: readonly Placement[], land: LandId): Growth {
  const free = spots.filter((spot) => !inside(HOME, spot) && !inSomething(spot, 0.3));
  return { ring: free.filter((spot) => sideOf(spot) === null), wild: free.filter((spot) => sideOf(spot) === land) };
}

const TREES = ["CommonTree_1", "CommonTree_2", "CommonTree_3", "CommonTree_4", "PineTree_1", "PineTree_2", "PineTree_3", "BirchTree_2"];
const WOOD_TREES = ["CommonTree_1", "CommonTree_2", "CommonTree_5", "PineTree_1", "PineTree_3", "Willow_1", "BirchTree_1"];
const LITTER = ["TreeStump_Moss", "Rock_Moss_1", "Rock_Moss_2", "WoodLog_Moss"];
const BUILDINGS: Plan = {
  Silo: [{ x: -15.2, z: -27.5, turn: 0.4 }],
  WaterTower: [{ x: 17, z: -27.3, turn: 0.2 }],
  ChickenCoop: [{ x: -19.6, z: -26.9, turn: -0.3 }],
  // The plough that last worked the east field lies outside its fence, by the way in named after it.
  Plough: [{ x: 31, z: 4.4, turn: 0.5, scale: 1.1 }],
};
const nearBuilding = (spot: Point, radius: number) =>
  Object.entries(BUILDINGS).some(([model, spots]) => spots.some((each) => Math.hypot(spot.x - each.x, spot.z - each.z) < (SOLID_RADIUS[model] ?? 0) * (each.scale ?? 1) + radius));

/** Where the old east field's rows are, in meters: the ground paints a furrow under each. */
export const EAST_FIELD = { minX: FENCE_LINE.east + 1.9, maxX: FENCE_LINE.east + 14.4, firstRow: FENCE_LINE.north + 3, row: 2.2, rows: 12 } as const;
/** Tufts of grass: meters between them near the farm and beyond, and how far past the fence counts as near. */
const LAWN = { spacing: 0.75, farSpacing: 4, near: 3, clump: 4, gaps: 0.52, tall: 0.8 } as const;
const clump = ({ x, z }: Point) => noise(x / LAWN.clump, z / LAWN.clump);

interface Wilds {
  readonly ring: Plan;
  readonly wild: Readonly<Record<LandId, Plan>>;
}

/** The woods beyond the world's edge, thick in the west, and the woodland's floor: ferns, mushrooms, mossy stumps, logs and stones. */
function west(): { readonly ring: Plan; readonly wild: Plan } {
  const area = { ...GROUNDS.west, minX: WORLD_BOUNDS.minX };
  const floor = { ...area, minX: ALL.minX };
  const trees = settle(spread(area, 2.6, 12).filter((spot) => spot.x < FENCE_LINE.west - 3.2), girth(WOOD_TREES, 2.5), ROAD_CLEARANCE.tall, "west");
  const ferns = sprout(spread(floor, 2.8, 21).filter((spot) => spot.x < FENCE_LINE.west - 1.2 && !blocksTheWay(spot, 0.4, without("west"))), "west");
  const isPatch = (spot: Point) => hash(Math.floor(spot.x / 5), Math.floor(spot.z / 5)) > 0.86;
  const mushrooms = sprout(spread(floor, 2.4, 22).filter((spot) => isPatch(spot) && spot.x < FENCE_LINE.west - 1.5 && !blocksTheWay(spot, 0.2, without("west"))), "west");
  const litter = settle(spread(floor, 5.5, 23).filter((spot) => spot.x < FENCE_LINE.west - 2.5), girth(LITTER, 1.4), ROAD_CLEARANCE.low, "west");
  const of = (part: "ring" | "wild") =>
    join(sorted(trees[part], WOOD_TREES, 1.6, 2.5, 2), sorted(ferns[part], ["Plant_1", "Plant_3"], 0.8, 1.4, 3), sorted(mushrooms[part], ["Mushroom_4"], 0.9, 1.6, 4), sorted(litter[part], LITTER, 0.9, 1.4, 5));
  return { ring: of("ring"), wild: of("wild") };
}

/** The east field gone wild: rows of old wheat and corn under the weeds. */
function east(): Plan {
  const rows = Array.from({ length: EAST_FIELD.rows }, (_, row) => EAST_FIELD.firstRow + row * EAST_FIELD.row);
  const plants = rows
    .flatMap((z, row) =>
      Array.from({ length: 24 }, (_, step): Placement => ({ x: EAST_FIELD.minX + 0.3 + step * 0.5 + hash(row, step) * 0.2, z: z + (hash(step, row) - 0.5) * 0.3, turn: hash(step + 3, row) * 6, scale: hash(row + 7, step) })),
    )
    .filter((spot) => hash(Math.floor(spot.x / 4), Math.floor(spot.z / 4)) > 0.12 && inside(GROUNDS.east, spot) && !blocksTheWay(spot, 0.3) && distanceToRoad(spot) > ROAD_CLEARANCE.low + 0.3);
  return sorted(plants, ["Grass", "Grass", "Wheat_4", "Corn_4"], 1.2, 1.6, 6);
}

/** The paddock and the land south of it: long grass and a few bushes, all low, because the camera looks across it. */
function south(): { readonly ring: Plan; readonly wild: Plan } {
  const area = { ...GROUNDS.south, maxZ: ALL.maxZ };
  const tall = sprout(spread(area, 1.4, 31).filter((spot) => spot.z > FENCE_LINE.south + 1 && distanceToPath(spot) > 0.3), "south");
  const bushes = settle(spread(area, 6.5, 32).filter((spot) => spot.z > FENCE_LINE.south + 3), 0.9, ROAD_CLEARANCE.low, "south");
  const of = (part: "ring" | "wild") => join(sorted(tall[part], ["Grass", "Grass", "Wheat_4"], 0.9, 1.5, 7), sorted(bushes[part], ["Bush_1", "Bush_2", "Rock_3"], 0.8, 1.2, 8));
  return { ring: of("ring"), wild: of("wild") };
}

/** The north grounds left to themselves: long grass in the yard and haystacks. */
function north(): Plan {
  const grass = sprout(spread(GROUNDS.north, 1.5, 61).filter((spot) => clump(spot) > 0.45 && distanceToPath(spot) > 0.4 && !blocksTheWay(spot, 0.4, without("north"))), "north").wild;
  const stacks = settle([{ x: -17.6, z: -18.6, turn: 0.4 }, { x: 18.6, z: -19.4, turn: 2.1, scale: 0.85 }, { x: 3.6, z: -18.6, turn: 1.2, scale: 0.8 }], 1.25, ROAD_CLEARANCE.low, "north").wild;
  return join(sorted(grass, ["Grass", "Grass", "Wheat_4"], 0.9, 1.4, 13), { Haystack: stacks });
}

/** Bales over the rules' barn counter while the north is wild; once it is bought the kitchen draws the counter itself. */
const COUNTER_BALES: Plan = { HayBales: [BARN_CORNER.board, BARN_CORNER.stove].map(({ x, z }, index) => ({ x, z, turn: index * 0.12 - 0.05, size: [1.9, 1.5, 0.94] })) };

/** A hedge and the odd rock outside the home fence, with gaps at the ways in. Each stretch goes when the land it stands on is bought. */
function hedge(land: LandId): Plan {
  const line = spread({ minX: HOME.minX - 2.6, maxX: HOME.maxX + 2.6, minZ: HOME.minZ - 2.6, maxZ: HOME.maxZ + 2.6 }, 1.5, 51).filter(
    (spot) => !inside(HOME, spot, 1.4) && !(spot.z > HOME.maxZ) && sideOf(spot) === land,
  );
  const models = ["Bush_1", "Bush_2", "Bush_2", "Rock_2"];
  return sorted(settle(line, girth(models, 1.15), ROAD_CLEARANCE.low, land).wild, models, 0.75, 1.15, 11);
}

/** The trees all around, beyond every fence. Tall, so kept off the near (south) side. */
function trees(): Plan {
  const isBeyond = (point: Point) => !inside(WORLD_BOUNDS, point) && point.z < WORLD_BOUNDS.maxZ;
  // Deep in the ring only every other tree: the fog hides the gaps, and the triangles are better spent near the farm.
  const isDeep = (point: Point) => !inside({ minX: WORLD_BOUNDS.minX - 8, maxX: WORLD_BOUNDS.maxX + 8, minZ: WORLD_BOUNDS.minZ - 8, maxZ: ALL.maxZ }, point);
  const around = spread(ALL, 3.3, 11).filter((spot) => isBeyond(spot) && !(isDeep(spot) && hash(spot.x, spot.z + 5) < 0.5));
  const northEdge = spread({ ...GROUNDS.north, minX: WORLD_BOUNDS.minX, maxX: WORLD_BOUNDS.maxX, minZ: WORLD_BOUNDS.minZ, maxZ: WORLD_BOUNDS.minZ + 3 }, 3, 13);
  const eastEdge = spread({ ...GROUNDS.east, minX: WORLD_BOUNDS.maxX - 3.5, maxX: WORLD_BOUNDS.maxX }, 3, 14);
  const standing = [...around, ...northEdge, ...eastEdge].filter((spot) => distanceToRoad(spot) > ROAD_CLEARANCE.tall + 1 && !inSomething(spot, 1) && !nearBuilding(spot, 1.2));
  // Kept off every piece of land by the girth each tree has once it is picked and sized.
  return Object.fromEntries(Object.entries(sorted(standing, TREES, 1.5, 2.3, 1)).map(([model, spots]) => [model, spots.filter((spot) => !blocksTheWay(spot, (SOLID_RADIUS[model] ?? 1) * (spot.scale ?? 1), EVERY_LAND))]));
}

/** Low plants everywhere that is not trodden: tufts in the farm, more and taller outside it, and the odd flower beyond the fence. */
function lawn(): Plan {
  // Dense where the camera spends its time, sparse beyond: the ground is painted grass anyway.
  const near = { minX: HOME.minX - LAWN.near, maxX: HOME.maxX + LAWN.near, minZ: HOME.minZ - LAWN.near, maxZ: HOME.maxZ + LAWN.near };
  const far = spread(ALL, LAWN.farSpacing, 43).filter((spot) => !inside(near, spot));
  // Clumps and gaps, not an even sprinkle: tufts only where soft noise is high, taller grass where it is highest.
  const spots = [...spread(near, LAWN.spacing, 41).filter((spot) => clump(spot) > LAWN.gaps), ...far].filter((spot) => distanceToPath(spot, EVERY_LAND) > 0.25 && !isOnField(spot, 0.45) && !inSomething(spot, 0.3));
  const tall = spots.filter((spot) => inside(HOME, spot) && clump(spot) > LAWN.tall);
  const short = spots.filter((spot) => !tall.includes(spot));
  // Inside the fence, flowers grow in patches (see dressing.ts); out here, the odd one.
  const flowers = spread({ ...HOME, minX: HOME.minX - 6, maxX: HOME.maxX + 4 }, 3.4, 42).filter((spot) => !inside(HOME, spot) && distanceToPath(spot, EVERY_LAND) > 0.6 && !isOnField(spot, 0.3));
  return join(sorted(short, ["Grass_Short"], 0.9, 1.45, 9), sorted(tall, ["Grass"], 0.8, 1.2, 12), sorted(flowers, ["Flowers"], 0.5, 0.75, 10));
}

/** How thick the tufts and ferns stand on land that is tended, in meters between them, and above which noise they grow. */
const TENDED: Readonly<Record<LandId, { readonly spacing: number; readonly gaps: number; readonly models: readonly string[] }>> = {
  south: { spacing: 1.5, gaps: 0.5, models: ["Grass_Short"] },
  east: { spacing: 1.6, gaps: 0.5, models: ["Grass_Short"] },
  west: { spacing: 1.9, gaps: 0.42, models: ["Plant_1", "Plant_1", "Grass_Short"] },
  north: { spacing: 1.7, gaps: 0.5, models: ["Grass_Short"] },
};
/** Tufts stay this far off the van's road through the east field, in meters. */
const OFF_THE_ROAD = 2.2;

/** What grows on a piece of land once it is bought: low plants only, off its lanes, its plots and whatever stands there. */
function tended(land: LandId): Plan {
  const { spacing, gaps, models } = TENDED[land];
  const spots = spread(GROUNDS[land], spacing, 80 + LAND_IDS.indexOf(land)).filter(
    (spot) => sideOf(spot) === land && clump(spot) > gaps && distanceToPath(spot, EVERY_LAND) > 0.3 && !isOnField(spot, 0.45) && !inSomething(spot, 0.4) && distanceToRoad(spot) > OFF_THE_ROAD,
  );
  return sorted(spots, models, 0.9, 1.4, 14);
}

let wilds: Wilds | null = null;
function grown(): Wilds {
  if (wilds) return wilds;
  const [woods, paddock] = [west(), south()];
  wilds = {
    ring: join(trees(), woods.ring, paddock.ring, BUILDINGS, lawn()),
    wild: { west: join(woods.wild, hedge("west")), east: join(east(), hedge("east")), south: paddock.wild, north: join(north(), hedge("north"), COUNTER_BALES) },
  };
  return wilds;
}
const tendedPlans = new Map<LandId, Plan>();

/** What stands for good: the woods, the lawn, and everything beyond the outermost fence. */
export const ringPlan = (): Plan => grown().ring;

/** What stands on one piece of land: wild until it is bought, tended after. */
export function zonePlan(land: LandId, isOwned: boolean): Plan {
  if (!isOwned) return grown().wild[land];
  const known = tendedPlans.get(land) ?? tended(land);
  tendedPlans.set(land, known);
  return known;
}

/** Everything decorative outside the home fence, and the low plants inside it, with this land owned. */
export function landPlan(land: Owned = HOME_ONLY): Plan {
  return join(ringPlan(), ...LAND_IDS.map((id) => zonePlan(id, land[id])));
}

/** Models that rustle when pests gather behind them. */
const RUSTLING = /Tree|Willow|Bush|Corn|^Grass$/;
/** How far from where pests gather a plant still rustles, in meters. */
const RUSTLE_REACH = 8;
/** Ways in of different land whose pests gather this close together share their plants: only one of them is ever open. */
const SHARED_REACH = 9;

/** The way in whose pests gather nearest to this plant, as its place in ALL_ENTRANCES, or -1 for plants that never rustle. */
export function wayNear(model: string, spot: Point): number {
  if (!RUSTLING.test(model)) return -1;
  const far = ALL_ENTRANCES.map(({ spawn }) => Math.hypot(spot.x - spawn.x, spot.z - spawn.z));
  const nearest = far.indexOf(Math.min(...far));
  return (far[nearest] ?? Infinity) < RUSTLE_REACH ? nearest : -1;
}

/** For each way in, the ways whose plants shake with it: its own, and those of other land that gather at the same trees. */
export const RUSTLES_WITH: readonly (readonly number[])[] = ALL_ENTRANCES.map((way, index) =>
  ALL_ENTRANCES.flatMap((other, at) => (at === index || (other.zone !== way.zone && Math.hypot(other.spawn.x - way.spawn.x, other.spawn.z - way.spawn.z) < SHARED_REACH) ? [at] : [])),
);
