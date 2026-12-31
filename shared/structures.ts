import { squareCenter } from "./field";
import { isUp } from "./moles";
import { type Box, isCutOff, isInside } from "./movement";
import { bodyIn, type Turned } from "./skills";
import {
  type Buildable,
  distance,
  type Farm,
  type GameEvent,
  mapChanged,
  nearest,
  type Player,
  type Point,
  fullHp,
  type Structure,
  type World,
  seatFarm,
} from "./state";
import { wears } from "./workshop";
import { BUILD_CLEARANCE, BUILD_REACH, GLUE_TRAP, PLAYER_RADIUS, SLUG, TILE_SIZE, TURRET } from "./tuning";
import { makeOf, makeOfItem, TURRET_ITEMS, type TurretItem } from "./turrets";
import { closedLand, isBuildableGround, SQUARE_COUNT, squareBox, WORLD_OBSTACLES } from "./world";

/** How much of its square each thing fills, from the middle out. Nobody can bump into a sprinkler. */
const HALF_WIDTH: Readonly<Record<Buildable, number>> = {
  ...{ wall: TILE_SIZE / 2, shellWall: TILE_SIZE / 2, sprinkler: 0, glueTrap: 0 },
  ...{ turret: TURRET.halfWidth, mortarTurret: TURRET.halfWidth, boltThrower: TURRET.halfWidth, crowRattle: TURRET.halfWidth },
};

/** What a standing thing is held, bought and counted as: a shell wall and each make of turret as itself, not as what it stands as. */
export function itemOf({ kind, shell, make }: Pick<Structure, "kind" | "shell" | "make">): Buildable {
  if (shell) return "shellWall";
  return kind === "turret" ? TURRET_ITEMS[makeOf({ make })] : kind;
}

/** How a thing stands once set down: a shell wall as a wall, a make of turret as a turret, so whatever deals with those deals with it. */
function shapeOf(item: Buildable): Pick<Structure, "kind" | "shell" | "make"> {
  if (item === "shellWall") return { kind: "wall", shell: true };
  const make = makeOfItem(item);
  if (make === null) return { kind: item };
  return make === "scarecrow" ? { kind: "turret" } : { kind: "turret", make };
}

type Built = Pick<Farm, "structures">;

export const boxOf = ({ kind, square }: Pick<Structure, "kind" | "square">): Box => ({
  ...squareCenter(square),
  halfWidth: HALF_WIDTH[kind],
  halfDepth: HALF_WIDTH[kind],
  wall: kind === "wall",
});

/** Everything a player cannot walk through. */
export function solidsOf({ structures, land }: Built & Partial<Pick<Farm, "land">>): readonly Box[] {
  const stands = structures.filter(({ kind }) => kind !== "sprinkler" && kind !== "glueTrap").map(boxOf);
  return [...WORLD_OBSTACLES, ...(land ? closedLand(land) : []), ...stands];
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
export function inStock({ walls, tech, gadgets, structures }: Pick<Farm, "walls" | "tech" | "gadgets" | "structures">, item: Buildable): number {
  if (item === "wall") return walls;
  if (item === "glueTrap" || item === "shellWall") return gadgets[item];
  // Each make of turret has a stock of its own.
  const owned: "sprinkler" | TurretItem = item;
  return tech[owned] - structures.filter((each) => itemOf(each) === item).length;
}

/**
 * Walls can be moved at any time, because a wall in the wrong place can lock someone in. The rest waits for daylight, but for
 * a Trapper's glue traps. The farm is the player's seat's.
 */
export function canBuildNow(farm: Pick<Farm, "phase"> & Turned, item: Buildable): boolean {
  if (farm.phase !== "night") return farm.phase !== "morning";
  return item === "wall" || item === "shellWall" || (item === "glueTrap" && bodyIn(farm).knacks.trapper);
}

/** Sprinklers go on soil, everything else on open ground that is free, clear of the kitchen, crate, well and bench, and out of the van's way. */
export function canPlace({ farm, players }: World, player: Player, item: Buildable, square: number): boolean {
  if (!canBuildNow(farm, item) || inStock(farm, item) <= 0) return false;
  if (!isBuildableGround(square, item === "sprinkler", BUILD_CLEARANCE, farm.land)) return false;
  if (distance(player, squareCenter(square)) > BUILD_REACH || farm.structures.some((each) => each.square === square)) return false;
  // A thornbush holds its square, as a wall would hold it against the thornbush.
  if (farm.thorns.some((each) => each.square === square)) return false;
  if (item === "sprinkler") return true;
  const space = squareBox(square);
  const solids = item === "glueTrap" ? [] : [...solidsOf(farm), { ...space, wall: shapeOf(item).kind === "wall" }];
  // The farm is this player's seat's, so the partner's body is the other seat's.
  const cutsOff = (each: Player) => isCutOff(each, solids, bodyIn(each.slot === player.slot ? farm : seatFarm(farm, 1)));
  return !players.some((each) => isInside(each, space, PLAYER_RADIUS) || cutsOff(each));
}

/** Most health of this in the hands of the player the farm is turned to: their build makes walls stronger and glue traps last longer. */
function builtHp(farm: Turned, shape: Pick<Structure, "kind" | "shell">): number {
  const { wallHp, wallMore, trapUses } = bodyIn(farm);
  if (shape.kind === "glueTrap") return trapUses;
  return shape.kind === "wall" ? Math.round(fullHp(shape) * wallHp) + wallMore : fullHp(shape);
}

export function place(world: World, player: Player, item: Buildable, square: number): World {
  if (!canPlace(world, player, item, square)) return world;
  const { farm } = world;
  const shape = shapeOf(item);
  const most = builtHp(farm, shape);
  // A damaged wall picked up last goes down first, no better than it was and never whole: in weaker hands it would lose its mark, and a Mason could move it again as new.
  const chipped = farm.chipped.findLast((each) => each.item === item);
  const built: Structure = { id: farm.nextId, ...shape, square, hp: chipped ? Math.min(most - 1, chipped.hp) : most, cooldown: 0, ...(most !== fullHp(shape) && { most }) };
  const gadgets = item === "glueTrap" || item === "shellWall" ? { ...farm.gadgets, [item]: farm.gadgets[item] - 1 } : farm.gadgets;
  return {
    ...world,
    farm: {
      ...farm,
      nextId: farm.nextId + 1,
      gadgets,
      walls: item === "wall" ? farm.walls - 1 : farm.walls,
      chipped: chipped ? farm.chipped.filter((each) => each !== chipped) : farm.chipped,
      structures: [...farm.structures, built],
    },
    events: [...world.events, { type: "placed", slot: player.slot, item, square }],
  };
}

export function canPickUp({ farm }: World, player: Player, square: number): boolean {
  const built = farm.structures.find((each) => each.square === square);
  return built !== undefined && canBuildNow(farm, built.kind) && distance(player, squareCenter(square)) <= BUILD_REACH;
}

/** Whether this can be moved by the player the farm is turned to, and not only torn down: anything whole, and in a Mason's hands a damaged wall. */
export function canMove(farm: Turned, built: Structure): boolean {
  return built.hp === fullHp(built) || (built.kind === "wall" && bodyIn(farm).build.hybrids.includes("mason"));
}

/** Puts something back in stock. A damaged wall falls apart, or moving it would be a free repair; a Mason's stays as damaged as it is. */
export function pickUp(world: World, player: Player, square: number): World {
  const { farm } = world;
  const built = farm.structures.find((each) => each.square === square);
  if (!built || !canPickUp(world, player, square)) return world;
  const isKept = canMove(farm, built);
  const wall = built.kind === "wall" ? (built.shell ? "shellWall" : "wall") : null;
  // An unused trap or a whole shell wall goes back in stock; a used one is spent, as a damaged wall is.
  const back = built.shell ? "shellWall" : built.kind === "glueTrap" ? "glueTrap" : null;
  return {
    ...world,
    farm: {
      ...farm,
      gadgets: back && isKept ? { ...farm.gadgets, [back]: farm.gadgets[back] + 1 } : farm.gadgets,
      walls: wall === "wall" && isKept ? farm.walls + 1 : farm.walls,
      chipped: wall && isKept && built.hp < fullHp(built) ? [...farm.chipped, { item: wall, hp: built.hp }] : farm.chipped,
      structures: farm.structures.filter((each) => each !== built),
    },
    events: [...world.events, { type: "pickedUp", slot: player.slot, item: itemOf(built), square }],
  };
}

const canRepair = (built: Structure, player: Player) =>
  built.kind === "wall" && built.hp < fullHp(built) && distance(player, squareCenter(built.square)) <= BUILD_REACH;

/** The closest damaged wall in reach, if there is a pumpkin seed to mend it with. The farm is the player's seat's. */
export function wallToRepair({ structures, byproducts, outfit }: Pick<Farm, "structures" | "byproducts" | "outfit">, player: Player): Structure | null {
  if (byproducts.pumpkin === 0 && !wears({ outfit }, "builder")) return null;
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
    // The seed that mends is the mender's own; the builder's belt mends for nothing.
    const own = seatFarm(farm, player.slot);
    const cost = wears(own, "builder") ? 0 : 1;
    if (!wall || player.hp === 0 || own.byproducts.pumpkin < cost || !canRepair(wall, player)) return { ...player, repairing: null };
    const progress = before + seconds;
    const { mend, repairSeconds } = bodyIn(own);
    if (progress < repairSeconds) return { ...player, repairing: { wall: id, seconds: progress } };
    const mended = { ...wall, hp: Math.min(fullHp(wall), wall.hp + mend) };
    const spent = { ...own, byproducts: { ...own.byproducts, pumpkin: own.byproducts.pumpkin - cost } };
    farm = { ...seatFarm(spent, player.slot), structures: farm.structures.map((each) => (each === wall ? mended : each)) };
    events.push({ type: "repaired", slot: player.slot, square: wall.square });
    return { ...player, repairing: { wall: id, seconds: 0 } };
  });
  return players === world.players ? world : { ...world, farm, players, events: [...world.events, ...events] };
}

/** Something on the ground that a glue trap can hold. */
type Stuck = Point & { readonly id: number; readonly slowed: number };

/** Glue traps slow whatever crawls onto them and is not slowed already, one use each time. A trap with no uses left is gone. */
export function stepGlue(world: World): World {
  const traps = world.farm.structures.filter(({ kind }) => kind === "glueTrap");
  if (traps.length === 0) return world;
  return traps.reduce((now, trap) => {
    const at = squareCenter(trap.square);
    const onIt = (each: Stuck) => each.slowed === 0 && distance(each, at) <= GLUE_TRAP.reach;
    const { slugs, beetles, spitters, moles, harvesters } = now.farm;
    const caught = [...slugs, ...beetles, ...spitters, ...moles.filter(isUp), ...harvesters].filter(onIt).slice(0, trap.hp).map(({ id }) => id);
    if (caught.length === 0) return now;
    const glue = <T extends Stuck>(list: readonly T[]): readonly T[] => list.map((each) => (caught.includes(each.id) ? { ...each, slowed: GLUE_TRAP.slowSeconds } : each));
    const hp = trap.hp - caught.length;
    const structures = now.farm.structures.flatMap((each) => (each !== trap ? [each] : hp > 0 ? [{ ...each, hp }] : []));
    const events = caught.map((id): GameEvent => ({ type: "glued", id, ...at }));
    return { ...now, farm: { ...now.farm, structures, slugs: glue(slugs), beetles: glue(beetles), spitters: glue(spitters), moles: glue(moles), harvesters: glue(harvesters) }, events: [...now.events, ...events] };
  }, world);
}
