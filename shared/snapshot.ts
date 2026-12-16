import type { Farm, GameEvent, Player, Slot, Slug, Tile, World } from "./state";

/** The parts of a farm that change rarely, plus the clock, which is sent once a second. Clients count down in between. */
type Header = Pick<
  Farm,
  | "day"
  | "phase"
  | "secondsLeft"
  | "money"
  | "raises"
  | "streak"
  | "seeds"
  | "crops"
  | "byproducts"
  | "order"
  | "crate"
  | "stoves"
  | "report"
>;

/** What a client knows about the farm. */
export interface View extends Header {
  /** Server tick this describes. */
  readonly tick: number;
  readonly tiles: readonly Tile[];
  readonly slugs: readonly Slug[];
  readonly players: readonly Player[];
}

/** The difference between two ticks. A missing field did not change. */
export interface Snapshot {
  readonly tick: number;
  readonly header?: Header;
  readonly tiles?: readonly (readonly [index: number, tile: Tile])[];
  readonly slugs?: readonly Slug[];
  readonly slugsGone?: readonly number[];
  readonly players?: readonly Player[];
  readonly playersGone?: readonly Slot[];
  readonly events?: readonly GameEvent[];
}

function header(farm: Farm): Header {
  const { day, phase, secondsLeft, money, raises, streak, seeds, crops, byproducts, order, crate, stoves, report } = farm;
  return { day, phase, secondsLeft, money, raises, streak, seeds, crops, byproducts, order, crate, stoves, report };
}

/** A pot that only got hotter is no news, because clients count that themselves. */
function stovesChanged(before: Farm["stoves"], after: Farm["stoves"]): boolean {
  return after.some((pot, index) => {
    const old = before[index] ?? null;
    return pot?.dish !== old?.dish || (pot?.seconds ?? 0) < (old?.seconds ?? 0);
  });
}

export function viewOf(world: World, tick: number): View {
  return { ...header(world.farm), tick, tiles: world.farm.tiles, slugs: world.farm.slugs, players: world.players };
}

function headerChanged(before: Farm, after: Farm): boolean {
  const keys = [
    ...(["day", "phase", "money", "raises", "streak", "seeds", "crops"] as const),
    ...(["byproducts", "order", "crate", "report"] as const),
  ];
  const newSecond = Math.ceil(before.secondsLeft) !== Math.ceil(after.secondsLeft);
  return newSecond || stovesChanged(before.stoves, after.stoves) || keys.some((key) => before[key] !== after[key]);
}

/** Compares by identity, which works because the rules never change an object in place. */
function changes<T, K>(before: readonly T[], after: readonly T[], key: (item: T) => K) {
  if (before === after) return { changed: [], gone: [] };
  const old = new Map(before.map((item) => [key(item), item]));
  const kept = new Set(after.map(key));
  return {
    changed: after.filter((item) => old.get(key(item)) !== item),
    gone: [...old.keys()].filter((each) => !kept.has(each)),
  };
}

/** What to send so a client at `before` catches up to `after`, or null if nothing changed. */
export function diff(before: World, after: World, tick: number): Snapshot | null {
  const tiles = after.farm.tiles.flatMap((tile, index) =>
    tile === before.farm.tiles[index] ? [] : [[index, tile] as const],
  );
  const slugs = changes(before.farm.slugs, after.farm.slugs, (slug) => slug.id);
  const players = changes(before.players, after.players, (player) => player.slot);
  const parts = {
    // The clock stops and starts with the partner's arrival, so clients need the exact time left then.
    ...((headerChanged(before.farm, after.farm) || before.players.length !== after.players.length) && { header: header(after.farm) }),
    ...(tiles.length > 0 && { tiles }),
    ...(slugs.changed.length > 0 && { slugs: slugs.changed }),
    ...(slugs.gone.length > 0 && { slugsGone: slugs.gone }),
    ...(players.changed.length > 0 && { players: players.changed }),
    ...(players.gone.length > 0 && { playersGone: players.gone }),
    ...(after.events.length > 0 && { events: after.events }),
  };
  return Object.keys(parts).length > 0 ? { tick, ...parts } : null;
}

function merge<T, K>(
  items: readonly T[],
  changed: readonly T[] | undefined,
  gone: readonly K[] | undefined,
  key: (item: T) => K,
): readonly T[] {
  if (!changed && !gone) return items;
  const next = new Map(items.map((item) => [key(item), item]));
  for (const each of gone ?? []) next.delete(each);
  for (const item of changed ?? []) next.set(key(item), item);
  return [...next.values()];
}

export function applySnapshot(view: View, snapshot: Snapshot): View {
  const changedTiles = new Map(snapshot.tiles);
  return {
    ...view,
    ...snapshot.header,
    tick: snapshot.tick,
    tiles: snapshot.tiles ? view.tiles.map((tile, index) => changedTiles.get(index) ?? tile) : view.tiles,
    slugs: merge(view.slugs, snapshot.slugs, snapshot.slugsGone, (slug) => slug.id),
    players: merge(view.players, snapshot.players, snapshot.playersGone, (player) => player.slot),
  };
}
