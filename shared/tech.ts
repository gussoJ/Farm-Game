import { isShopOpen } from "./economy";
import { squareCenter, tileAt, tileCenter } from "./field";
import type { Farm, GameEvent, Material, Pot, Slot, TechId, World } from "./state";
import { BIG_CAN_FACTOR, CAN_USES, COOK_SECONDS, PRICE_RISE, PRICE_STEP, QUICK_STOVE_SPEED, SPRINKLER_REACH, TECH, TILE_SIZE, WALL } from "./tuning";

type Owned = Pick<Farm, "tech">;

/** Everything a row of TECH can say. */
interface TechRow {
  readonly price: number;
  readonly limit?: number;
  readonly free?: number;
  readonly fromDay?: number;
  readonly material?: Material;
  readonly count?: number;
}
const ROWS: Readonly<Record<TechId, TechRow>> = TECH;

/** Tech as a server one release behind may send it: without the kinds it does not know. */
type Counted = Readonly<Partial<Farm["tech"]>>;

/** How far the farm has come: 0 with hand tools only, 1 from the first tech on, whichever seat bought it. */
export function techTier({ tech, second }: Pick<Farm, "tech" | "second">): number {
  return Object.values(tech).some((count) => count > 0) || second.bigCan > 0 ? 1 : 0;
}

/** How many of it the farm has, standing or in stock. */
export const ownedOf = (tech: Counted, id: TechId): number => tech[id] ?? 0;

/** The most a farm can own: one can for each seat and one stove. Null for what is built, which is never refused for its number. */
export const limitOf = (id: TechId): number | null => ROWS[id].limit ?? null;

/** Whether more can be bought, whatever it costs: false only for the can and the stove a farm already has. */
export const hasRoomFor = (tech: Counted, id: TechId): boolean => ownedOf(tech, id) < (limitOf(id) ?? Infinity);

/** The round it is first sold. */
export const soldFrom = (id: TechId): number => ROWS[id].fromDay ?? 1;

/** What the next one costs a farm that owns this many already, standing or in stock. */
export function nextPrice(id: TechId, owned: number): number {
  const { price, limit, free = 0 } = ROWS[id];
  // What a farm can own only so many of has one price, whichever seat's count is asked.
  if (limit !== undefined) return price;
  return Math.round((price * PRICE_RISE ** Math.max(0, owned - free)) / PRICE_STEP) * PRICE_STEP;
}

/** The material the next one also costs: only the first of a kind costs any. */
export function nextMaterial(id: TechId, owned: number): { readonly material: Material; readonly count: number } | null {
  const { material, count = 0 } = ROWS[id];
  return material && owned === 0 ? { material, count } : null;
}

/**
 * Whether the shop sells it yet. A server one release behind does not count the new kinds and would not understand an order
 * for one, so a kind it leaves out is not sold either.
 */
export function isSold({ day, tech }: { readonly day: number; readonly tech: Counted }, id: TechId): boolean {
  return tech[id] !== undefined && day >= soldFrom(id);
}

type Buyer = Pick<Farm, "phase" | "day" | "money" | "materials"> & { readonly tech: Counted };

export function canBuyTech(farm: Buyer, id: TechId): boolean {
  const owned = ownedOf(farm.tech, id);
  const also = nextMaterial(id, owned);
  const isPaid = farm.money >= nextPrice(id, owned) && (!also || farm.materials[also.material] >= also.count);
  return isShopOpen(farm.phase) && isSold(farm, id) && hasRoomFor(farm.tech, id) && isPaid;
}

export function buyTech(world: World, slot: Slot, id: TechId): World {
  const { farm } = world;
  if (!canBuyTech(farm, id)) return world;
  const also = nextMaterial(id, farm.tech[id]);
  const next = {
    ...farm,
    money: farm.money - nextPrice(id, farm.tech[id]),
    materials: also ? { ...farm.materials, [also.material]: farm.materials[also.material] - also.count } : farm.materials,
    tech: { ...farm.tech, [id]: farm.tech[id] + 1 },
  };
  return {
    ...world,
    farm: next,
    // The buyer's bigger can comes full, or it would look like the old one until the next trip to the well.
    players: id === "bigCan" ? world.players.map((player) => (player.slot === slot ? { ...player, water: canSize(next) } : player)) : world.players,
    events: [...world.events, { type: "boughtTech", slot, tech: id }],
  };
}

/** What one go at the workbench takes and makes for a farm with this many pumpkin walls. Never refused: only dearer. */
export function wallsFor(owned: number): { readonly pumpkins: number; readonly walls: number } {
  const { pumpkins, walls } = WALL.batches.findLast((batch) => owned >= batch.owned) ?? WALL.batches[0];
  return { pumpkins, walls };
}

/**
 * The pumpkin walls a farm has now, standing or in stock, which is what the next ones are priced by: one lost in the night
 * makes them cheaper again. Shell walls are paid in shell and do not count.
 */
export function pumpkinWalls({ walls, structures }: Pick<Farm, "walls" | "structures">): number {
  return walls + structures.filter(({ kind, shell }) => kind === "wall" && !shell).length;
}

/** Waterings in a full can. */
export function canSize({ tech }: Owned): number {
  return tech.bigCan > 0 ? CAN_USES * BIG_CAN_FACTOR : CAN_USES;
}

/**
 * A pot after more time on the stove. The Quick Stove and a Homesteader's hand make the time until done pass faster, and
 * nothing after it, so COOK_SECONDS means "done" on every stove.
 */
export function heatPot(pot: Pot, seconds: number, { tech }: Owned): Pot {
  const speed = (tech.quickStove > 0 ? QUICK_STOVE_SPEED : 1) * (pot.speed ?? 1);
  const untilDone = Math.max(0, COOK_SECONDS - pot.seconds) / speed;
  const cooked = seconds <= untilDone ? seconds * speed : untilDone * speed + seconds - untilDone;
  return { ...pot, seconds: pot.seconds + cooked };
}

/** The tiles a sprinkler on this square waters: its own and those around it in the same plot. */
export function sprinkledTiles(square: number, tileCount: number): readonly number[] {
  const middle = squareCenter(square);
  if (tileAt(middle) === null) return [];
  const reach = (SPRINKLER_REACH + 0.5) * TILE_SIZE;
  return Array.from({ length: tileCount }, (_, tile) => tile).filter((tile) => {
    const { x, z } = tileCenter(tile);
    return Math.abs(x - middle.x) < reach && Math.abs(z - middle.z) < reach;
  });
}

/** Wets the soil around every sprinkler, planted or not, so whatever is planted there later that day is watered too. */
export function sprinkle(farm: Farm): { readonly farm: Farm; readonly events: readonly GameEvent[] } {
  const sprinklers = farm.structures.filter(({ kind }) => kind === "sprinkler");
  if (sprinklers.length === 0) return { farm, events: [] };
  const wet = new Set(sprinklers.flatMap(({ square }) => sprinkledTiles(square, farm.tiles.length)));
  return {
    farm: { ...farm, tiles: farm.tiles.map((tile, index) => (wet.has(index) && !tile.watered ? { ...tile, watered: true } : tile)) },
    events: sprinklers.map(({ square }) => ({ type: "sprinkled", square })),
  };
}
