// The farm docs/PHASE17.md, section 5, measures a watched night on: what its pair owns by each round, and where the two put it at dusk.
import { nextPrice, soldFrom } from "./tech";
import { type CropId, distance, EMPTY_TILE, type Farm, newFarm, NO_TECH, type Point, type Structure, type TechId } from "./state";
import { waysOf } from "./nights";
import { BUILD_CLEARANCE, CROW_RATTLE, TILE_SIZE, WALL } from "./tuning";
import { TURRET_ITEMS, type TurretMake } from "./turrets";
import { entranceById, type EntranceId, isBuildableGround, plotOf, type Side, SQUARE_COUNT, squareAt, squareCenter, tileCenter } from "./world";

/** Crops in the field: the home farm's four plots and one of the paddock's. */
const CROPS = 60;
/** What an average pair grows, in the order it sows. */
const MIX: readonly CropId[] = ["carrot", "tomato", "carrot", "pumpkin"];
/** Scarecrow turrets a pair has by round 10. */
const FIRST_TURRETS = 2;
/** Money for defenses by these rounds: what the plan's average pair earns from round 11 on. Between and after them, `A_ROUND` more each round. */
const MONEY: readonly (readonly [round: number, money: number])[] = [[17, 3124], [19, 4068], [21, 5009]];
const A_ROUND = 470;
/** What it buys, in this order, each as soon as it is sold and paid for. The material the first of a kind costs is taken to be there. */
const ORDER: readonly TechId[] = ["mortarTurret", "turret", "boltThrower", "turret", "boltThrower", "turret", "crowRattle", "crowRattle", "crowRattle", "mortarTurret", "mortarTurret", "turret"];
/** Walls across each way in: the three squares that close the gap, on the first row inside it that can be built on. */
const WALLS_A_WAY = 3;
const WALL_ROWS = [TILE_SIZE, 2 * TILE_SIZE];
const GAP = [0, -TILE_SIZE, TILE_SIZE];
/** Turrets stand this far inside a way in, in meters, and up to this many squares to either side of its middle. */
const POSTS = { nearest: 3, farthest: 6, aside: 4 } as const;

/** Money the pair has put into defenses by `round`. */
export function moneyBy(round: number): number {
  const [from, money] = MONEY.findLast(([known]) => known <= round) ?? MONEY[0] ?? [round, 0];
  return Math.max(0, money + (round - from) * A_ROUND);
}

/** What a farm that owns this much buys next in the plan's order, its first scarecrow turrets before the rest. Null while the next is not sold yet by `round`, and once it has them all. */
export function nextInOrder(tech: Farm["tech"], round: number): TechId | null {
  const order = [...Array.from({ length: FIRST_TURRETS }, (): TechId => "turret"), ...ORDER];
  const next = order.find((id, index) => tech[id] <= order.slice(0, index).filter((each) => each === id).length);
  return next && soldFrom(next) <= round ? next : null;
}

/** What the farm owns by `round`: the two scarecrow turrets it had, and what its money bought in the plan's order. */
export function ownedBy(round: number): Farm["tech"] {
  let money = moneyBy(round);
  let tech: Farm["tech"] = { ...NO_TECH, turret: FIRST_TURRETS };
  for (let id = nextInOrder(tech, round); id && nextPrice(id, tech[id]) <= money; id = nextInOrder(tech, round)) {
    money -= nextPrice(id, tech[id]);
    tech = { ...tech, [id]: tech[id] + 1 };
  }
  return tech;
}

/** The farm at `round`: home, the south paddock and the west woodland, 60 crops, its turrets in stock and walls for two ways in. */
export function watchedFarm(round: number): Farm {
  const farm = newFarm(1);
  const tiles = farm.tiles.map((_, index) => (index < CROPS ? { ...EMPTY_TILE, crop: MIX[index % MIX.length] ?? "carrot", grown: 1 } : EMPTY_TILE));
  return { ...farm, day: round, land: { ...farm.land, south: true, west: true }, tiles, finds: [], tech: ownedBy(round), walls: 2 * WALLS_A_WAY };
}

const INWARD: Readonly<Record<Side, Point>> = { west: { x: 1, z: 0 }, east: { x: -1, z: 0 }, north: { x: 0, z: 1 }, south: { x: 0, z: -1 } };

/** A spot `inside` meters in from a way in and `across` meters along the fence. */
function insideOf(id: EntranceId, inside: number, across = 0): Point {
  const way = entranceById(id);
  const step = INWARD[way.side];
  return { x: way.x + step.x * inside + step.z * across, z: way.z + step.z * inside + step.x * across };
}

/** How far inside a way in a square lies, straight in from the fence, in meters. */
function depthOf(id: EntranceId, square: number): number {
  const way = entranceById(id);
  const at = squareCenter(square);
  return Math.abs(way.side === "west" || way.side === "east" ? at.x - way.x : at.z - way.z);
}

/** The squares under these spots that can be built on and are not in `taken`, each once, in the spots' order. */
function freeSquares(farm: Pick<Farm, "land">, spots: readonly Point[], taken: ReadonlySet<number>): readonly number[] {
  const squares = spots.map(squareAt).filter((square): square is number => square !== null);
  return [...new Set(squares)].filter((square) => !taken.has(square) && isBuildableGround(square, false, BUILD_CLEARANCE, farm.land));
}

/** Where turrets can stand by a way in: every free square 3 to 6 m inside it, nearest the gap first and the middle before the sides. */
export function postsBy(farm: Pick<Farm, "land">, id: EntranceId, taken: ReadonlySet<number>): readonly number[] {
  const aside = Array.from({ length: 2 * POSTS.aside + 1 }, (_, index) => Math.ceil(index / 2) * (index % 2 === 0 ? 1 : -1) * TILE_SIZE);
  const rows = Array.from({ length: Math.ceil((POSTS.farthest - POSTS.nearest) / (TILE_SIZE / 2)) + 1 }, (_, row) => POSTS.nearest + (row * TILE_SIZE) / 2);
  const free = freeSquares(farm, rows.flatMap((inside) => aside.map((across) => insideOf(id, inside, across))), taken);
  return free.filter((square) => depthOf(id, square) >= POSTS.nearest && depthOf(id, square) <= POSTS.farthest).toSorted((a, b) => depthOf(id, a) - depthOf(id, b));
}

/** The makes that shoot, as many of each as the farm owns. Those that reach furthest come first and stand furthest in. */
function shooters({ tech }: Farm): readonly TurretMake[] {
  const many = (make: TurretMake) => Array.from({ length: tech[TURRET_ITEMS[make]] }, () => make);
  return [...many("mortar"), ...many("bolt"), ...many("scarecrow")];
}

/** Where each shooting turret goes: each make dealt in turn to tonight's ways in, the scarecrows nearest the gap and the others furthest in. */
function posts(farm: Farm, ways: readonly EntranceId[], taken: ReadonlySet<number>): readonly (readonly [TurretMake, number])[] {
  const placed: (readonly [TurretMake, number])[] = [];
  shooters(farm).forEach((make, index, all) => {
    // Its turn among its own make, so each way in gets its share of every make.
    const way = ways[all.slice(0, index).filter((each) => each === make).length % ways.length];
    if (!way) return;
    const free = postsBy(farm, way, new Set([...taken, ...placed.map(([, square]) => square)]));
    const square = make === "scarecrow" ? free[0] : free.at(-1);
    if (square !== undefined) placed.push([make, square]);
  });
  return placed;
}

/** What a rattle on this square is worth: the planted plots it reaches all of, then the crops, among those no rattle reaches yet. */
function reachOf(square: number, crops: readonly (Point & { readonly plot: string })[]): number {
  const at = squareCenter(square);
  const isReached = (crop: Point) => distance(crop, at) <= CROW_RATTLE.range;
  const plots = [...new Set(crops.map(({ plot }) => plot))];
  const whole = plots.filter((plot) => crops.every((crop) => crop.plot !== plot || isReached(crop))).length;
  // A whole plot counts for more than any number of crops, or the first rattle would stand in the middle and reach a part of each.
  return whole * crops.length + crops.filter(isReached).length;
}

/** Squares for this many rattles, each where it reaches most that no rattle before it reaches: whole plots first, then crops. */
export function rattleSquares(farm: Pick<Farm, "land" | "tiles">, count: number, taken: ReadonlySet<number>): readonly number[] {
  const free = Array.from({ length: SQUARE_COUNT }, (_, square) => square).filter((square) => !taken.has(square) && isBuildableGround(square, false, BUILD_CLEARANCE, farm.land));
  let crops = farm.tiles.flatMap(({ crop }, tile) => (crop ? [{ ...tileCenter(tile), plot: plotOf(tile)?.id ?? "" }] : []));
  const chosen: number[] = [];
  for (let rattle = 0; rattle < count && crops.length > 0; rattle += 1) {
    const left = crops;
    const scored = free.filter((square) => !chosen.includes(square)).map((square) => ({ square, reach: reachOf(square, left) }));
    const best = scored.reduce<(typeof scored)[number] | null>((most, each) => (most === null || each.reach > most.reach ? each : most), null);
    if (!best || best.reach === 0) break;
    const at = squareCenter(best.square);
    chosen.push(best.square);
    crops = left.filter((crop) => distance(crop, at) > CROW_RATTLE.range);
  }
  return chosen;
}

/**
 * What the pair does at dusk, when the forecast names the ways in: three walls across each, every shooting turret 3 to 6 m
 * inside one, and the rattles among the plots where they reach most crops. `wallHp`: 155 is the most a build gives a wall.
 */
export const settledAtDusk = (wallHp: number = WALL.hp) => (dusk: Farm): Farm => {
  const ways = dusk.tonight ? waysOf(dusk.tonight) : [];
  const standing = dusk.structures.map(({ square }) => square);
  const walls = ways.reduce<readonly number[]>((placed, way) => {
    const gap = WALL_ROWS.flatMap((inside) => GAP.map((across) => insideOf(way, inside, across)));
    return [...placed, ...freeSquares(dusk, gap, new Set([...standing, ...placed])).slice(0, WALLS_A_WAY)];
  }, []).slice(0, dusk.walls);
  const turrets = posts(dusk, ways, new Set([...standing, ...walls]));
  const rattles = rattleSquares(dusk, dusk.tech.crowRattle, new Set([...standing, ...walls, ...turrets.map(([, square]) => square)]));
  const built: readonly Omit<Structure, "id">[] = [
    ...walls.map((square) => ({ kind: "wall" as const, square, hp: wallHp, cooldown: 0, ...(wallHp !== WALL.hp && { most: wallHp }) })),
    ...turrets.map(([make, square]) => ({ kind: "turret" as const, square, hp: 0, cooldown: 0, ...(make !== "scarecrow" && { make }) })),
    ...rattles.map((square) => ({ kind: "turret" as const, square, hp: 0, cooldown: 0, make: "rattle" as const })),
  ];
  const structures = [...dusk.structures, ...built.map((each, index) => ({ ...each, id: dusk.nextId + index }))];
  return { ...dusk, structures, walls: dusk.walls - walls.length, nextId: dusk.nextId + built.length };
};
