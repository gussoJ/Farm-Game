import { squareCenter } from "./field";
import { type Box, isInside } from "./movement";
import {
  type Buildable,
  distance,
  type Farm,
  type GameEvent,
  mapChanged,
  nearest,
  type Phase,
  type Player,
  type Point,
  type Structure,
  type World,
  seatFarm,
} from "./state";
import { BUILD_CLEARANCE, BUILD_REACH, MAX_WALLS, OBSTACLES, PLAYER_RADIUS, SLUG, TILE_SIZE, TURRET, WALL } from "./tuning";
import { isBuildableGround, SQUARE_COUNT, squareBox } from "./world";

/** How much of its square each thing fills, from the middle out. Nobody can bump into a sprinkler. */
const HALF_WIDTH = { wall: TILE_SIZE / 2, turret: TURRET.halfWidth, sprinkler: 0 } as const;

type Built = Pick<Farm, "structures">;

export const boxOf = ({ kind, square }: Pick<Structure, "kind" | "square">): Box => ({
  ...squareCenter(square),
  halfWidth: HALF_WIDTH[kind],
  halfDepth: HALF_WIDTH[kind],
});

/** Everything a player cannot walk through. */
export function solidsOf({ structures }: Built): readonly Box[] {
  return [...OBSTACLES, ...structures.filter(({ kind }) => kind !== "sprinkler").map(boxOf)];
}

/** The closest place to `from` where someone can stand, clear of `others`. Someone may have built there while they were away. */
export function freeSpot(farm: Built, from: Point, others: readonly Point[] = []): Point {
  const solids = solidsOf(farm);
  const isFree = (spot: Point) => !solids.some((box) => isInside(spot, box, PLAYER_RADIUS)) && others.every((other) => distance(spot, other) >= PLAYER_RADIUS * 2);
  if (isFree(from)) return from;
  const squares = Array.from({ length: SQUARE_COUNT }, (_, square) => squareCenter(square));
  return nearest(from, squares.filter(isFree)) ?? from;
}

/** How close slugs come to the middle of a turret, in meters. */
const TURRET_GAP = TURRET.halfWidth + SLUG.clearance;

/**
 * Where a slug's step ends if a turret stands in its way: further around it, on the side closer to its goal.
 * Where there is no room for that, between two turrets or beside a wall, it squeezes through.
 */
export function aroundTurret(farm: Built, from: Point, to: Point, goal: Point): Point {
  const turrets = farm.structures.filter(({ kind }) => kind === "turret").map(({ square }) => squareCenter(square));
  const turret = turrets.find((each) => distance(to, each) < TURRET_GAP && distance(to, each) < distance(from, each));
  if (!turret || distance(goal, turret) <= TURRET_GAP) return to;
  const gap = Math.min(TURRET_GAP, distance(from, turret));
  if (gap < TURRET_GAP / 2) return to;
  const angle = Math.atan2(from.z - turret.z, from.x - turret.x);
  const turn = Math.sin(Math.atan2(goal.z - turret.z, goal.x - turret.x) - angle) < 0 ? -1 : 1;
  const ahead = angle + (turn * distance(from, to)) / gap;
  const spot = { x: turret.x + Math.cos(ahead) * gap, z: turret.z + Math.sin(ahead) * gap };
  const isCramped = turrets.some((each) => each !== turret && distance(spot, each) < TURRET_GAP) || wallInTheWay(farm, from, spot);
  return isCramped ? to : spot;
}

/** The wall a slug runs into on this step. One that it is already leaving does not stop it. */
export function wallInTheWay({ structures }: Built, from: Point, to: Point): Structure | undefined {
  return structures.find((each) => {
    if (each.kind !== "wall") return false;
    const box = boxOf(each);
    return isInside(to, box, SLUG.clearance) && distance(to, box) < distance(from, box);
  });
}

/** How many the farm has that are not standing anywhere. */
export function inStock({ walls, tech, structures }: Pick<Farm, "walls" | "tech" | "structures">, item: Buildable): number {
  return item === "wall" ? walls : tech[item] - structures.filter(({ kind }) => kind === item).length;
}

/** Walls can be moved at any time, because a wall in the wrong place can lock someone in. The rest waits for daylight. */
function canBuildDuring(phase: Phase, item: Buildable): boolean {
  return phase !== "morning" && (phase !== "night" || item === "wall");
}

/** Sprinklers go on soil, everything else on open ground that is free, clear of the kitchen, crate, well and bench, and out of the van's way. */
export function canPlace({ farm, players }: World, player: Player, item: Buildable, square: number): boolean {
  if (!canBuildDuring(farm.phase, item) || inStock(farm, item) <= 0) return false;
  if (item === "wall" && farm.structures.filter(({ kind }) => kind === "wall").length >= MAX_WALLS) return false;
  if (!isBuildableGround(square, item === "sprinkler", BUILD_CLEARANCE)) return false;
  if (distance(player, squareCenter(square)) > BUILD_REACH || farm.structures.some((each) => each.square === square)) return false;
  // A thornbush holds its square, as a wall would hold it against the thornbush.
  if (farm.thorns.some((each) => each.square === square)) return false;
  const space = squareBox(square);
  return item === "sprinkler" || !players.some((each) => isInside(each, space, PLAYER_RADIUS));
}

export function place(world: World, player: Player, item: Buildable, square: number): World {
  if (!canPlace(world, player, item, square)) return world;
  const { farm } = world;
  const built: Structure = { id: farm.nextId, kind: item, square, hp: item === "wall" ? WALL.hp : 0, cooldown: 0 };
  return {
    ...world,
    farm: {
      ...farm,
      nextId: farm.nextId + 1,
      walls: item === "wall" ? farm.walls - 1 : farm.walls,
      structures: [...farm.structures, built],
    },
    events: [...world.events, { type: "placed", slot: player.slot, item, square }],
  };
}

export function canPickUp({ farm }: World, player: Player, square: number): boolean {
  const built = farm.structures.find((each) => each.square === square);
  return built !== undefined && canBuildDuring(farm.phase, built.kind) && distance(player, squareCenter(square)) <= BUILD_REACH;
}

/** Puts something back in stock. A damaged wall falls apart, or moving it would be a free repair. */
export function pickUp(world: World, player: Player, square: number): World {
  const { farm } = world;
  const built = farm.structures.find((each) => each.square === square);
  if (!built || !canPickUp(world, player, square)) return world;
  const isWholeWall = built.kind === "wall" && built.hp === WALL.hp;
  return {
    ...world,
    farm: {
      ...farm,
      walls: isWholeWall ? farm.walls + 1 : farm.walls,
      structures: farm.structures.filter((each) => each !== built),
    },
    events: [...world.events, { type: "pickedUp", slot: player.slot, item: built.kind, square }],
  };
}

const canRepair = ({ kind, hp, square }: Structure, player: Player) =>
  kind === "wall" && hp < WALL.hp && distance(player, squareCenter(square)) <= BUILD_REACH;

/** The closest damaged wall in reach, if there is a pumpkin seed to mend it with. */
export function wallToRepair({ structures, byproducts }: Pick<Farm, "structures" | "byproducts">, player: Player): Structure | null {
  if (byproducts.pumpkin === 0) return null;
  const damaged = structures.filter((each) => canRepair(each, player));
  return nearest(player, damaged.map((wall) => ({ ...squareCenter(wall.square), wall })))?.wall ?? null;
}

/** Keeps mending for whoever still holds interact, one pumpkin seed at a time. */
export function stepRepairs(world: World, seconds: number): World {
  let { farm } = world;
  const events: GameEvent[] = [];
  const players = mapChanged(world.players, (player) => {
    if (!player.repairing) return player;
    const { wall: id, seconds: before } = player.repairing;
    const wall = farm.structures.find((each) => each.id === id);
    // The seed that mends is the mender's own.
    const own = seatFarm(farm, player.slot);
    if (!wall || player.hp === 0 || own.byproducts.pumpkin === 0 || !canRepair(wall, player)) return { ...player, repairing: null };
    const progress = before + seconds;
    if (progress < WALL.repairSeconds) return { ...player, repairing: { wall: id, seconds: progress } };
    const mended = { ...wall, hp: Math.min(WALL.hp, wall.hp + WALL.repairHp) };
    const spent = { ...own, byproducts: { ...own.byproducts, pumpkin: own.byproducts.pumpkin - 1 } };
    farm = { ...seatFarm(spent, player.slot), structures: farm.structures.map((each) => (each === wall ? mended : each)) };
    events.push({ type: "repaired", slot: player.slot, square: wall.square });
    return { ...player, repairing: { wall: id, seconds: 0 } };
  });
  return players === world.players ? world : { ...world, farm, players, events: [...world.events, ...events] };
}
