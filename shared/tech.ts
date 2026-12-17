import { squareCenter, tileAt } from "./field";
import type { Farm, GameEvent, Pot, Slot, TechId, World } from "./state";
import { BIG_CAN_FACTOR, CAN_USES, COOK_SECONDS, FIELD_COLUMNS, QUICK_STOVE_SPEED, SPRINKLER_REACH, TECH } from "./tuning";

type Owned = Pick<Farm, "tech">;

/** How far the farm has come: 0 with hand tools only, 1 from the first tech on. */
export function techTier({ tech }: Owned): number {
  return Object.values(tech).some((count) => count > 0) ? 1 : 0;
}

export function canBuyTech({ phase, money, tech }: Pick<Farm, "phase" | "money" | "tech">, id: TechId): boolean {
  return phase === "morning" && tech[id] < TECH[id].limit && money >= TECH[id].price;
}

export function buyTech(world: World, slot: Slot, id: TechId): World {
  const { farm } = world;
  if (!canBuyTech(farm, id)) return world;
  const next = { ...farm, money: farm.money - TECH[id].price, tech: { ...farm.tech, [id]: farm.tech[id] + 1 } };
  return {
    ...world,
    farm: next,
    // The bigger can comes full, or it would look like the old one until the next trip to the well.
    players: id === "bigCan" ? world.players.map((player) => ({ ...player, water: canSize(next) })) : world.players,
    events: [...world.events, { type: "boughtTech", slot, tech: id }],
  };
}

/** Waterings in a full can. */
export function canSize({ tech }: Owned): number {
  return tech.bigCan > 0 ? CAN_USES * BIG_CAN_FACTOR : CAN_USES;
}

/**
 * A pot after more time on the stove. The Quick Stove makes the time until done pass faster, and nothing after it,
 * so COOK_SECONDS means "done" on every stove.
 */
export function heatPot(pot: Pot, seconds: number, { tech }: Owned): Pot {
  const speed = tech.quickStove > 0 ? QUICK_STOVE_SPEED : 1;
  const untilDone = Math.max(0, COOK_SECONDS - pot.seconds) / speed;
  const cooked = seconds <= untilDone ? seconds * speed : untilDone * speed + seconds - untilDone;
  return { ...pot, seconds: pot.seconds + cooked };
}

/** The tiles a sprinkler on this square waters. */
export function sprinkledTiles(square: number, tileCount: number): readonly number[] {
  const middle = tileAt(squareCenter(square));
  if (middle === null) return [];
  const column = middle % FIELD_COLUMNS;
  const row = Math.floor(middle / FIELD_COLUMNS);
  return Array.from({ length: tileCount }, (_, tile) => tile).filter(
    (tile) =>
      Math.abs((tile % FIELD_COLUMNS) - column) <= SPRINKLER_REACH &&
      Math.abs(Math.floor(tile / FIELD_COLUMNS) - row) <= SPRINKLER_REACH,
  );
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
