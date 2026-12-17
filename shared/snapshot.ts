import type { Crow, EntranceId, Farm, GameEvent, Night, NightKind, Player, Slot, Slug, Structure, Tile, World } from "./state";
import { WAVE_WARNING_SECONDS } from "./tuning";

/** What a client needs of tonight's plan: what kind it is, which wave comes next and where, and whether it is about to. */
export interface NightView {
  readonly kind: NightKind;
  readonly waves: number;
  readonly next: number;
  /** Where the next wave comes in. Empty once every wave has come. */
  readonly from: readonly EntranceId[];
  /** The next wave comes within WAVE_WARNING_SECONDS. */
  readonly warning: boolean;
}

function nightView(night: Night | null): NightView | null {
  if (!night) return null;
  const coming = night.waves[night.next];
  const { kind, next } = night;
  return { kind, waves: night.waves.length, next, from: coming?.from ?? [], warning: coming !== undefined && night.countdown <= WAVE_WARNING_SECONDS };
}

/** The countdown changes every tick, but the screen only changes with these. */
function nightChanged(before: Night | null, after: Night | null): boolean {
  if (before === after) return false;
  const [old, now] = [nightView(before), nightView(after)];
  return old?.kind !== now?.kind || old?.waves !== now?.waves || old?.next !== now?.next || old?.warning !== now?.warning;
}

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
  | "weapons"
  | "tech"
  | "walls"
  | "slugsToCome"
  | "crowsToCome"
  | "bell"
> & {
  /** Tonight's plan, as much as the screen shows. Named apart from Farm.tonight, which clients never get whole. */
  readonly night: NightView | null;
};

/** What a client knows about the farm. */
export interface View extends Header {
  /** Server tick this describes. */
  readonly tick: number;
  readonly tiles: readonly Tile[];
  readonly structures: readonly Structure[];
  readonly slugs: readonly Slug[];
  readonly crows: readonly Crow[];
  readonly players: readonly Player[];
}

/** The difference between two ticks. A missing field did not change. */
export interface Snapshot {
  readonly tick: number;
  readonly header?: Header;
  readonly tiles?: readonly (readonly [index: number, tile: Tile])[];
  readonly structures?: readonly Structure[];
  readonly structuresGone?: readonly number[];
  readonly slugs?: readonly Slug[];
  readonly slugsGone?: readonly number[];
  readonly crows?: readonly Crow[];
  readonly crowsGone?: readonly number[];
  readonly players?: readonly Player[];
  readonly playersGone?: readonly Slot[];
  readonly events?: readonly GameEvent[];
}

function header(farm: Farm): Header {
  const { day, phase, secondsLeft, money, raises, streak, seeds, crops, byproducts, order, crate, stoves, report } = farm;
  const { weapons, tech, walls, slugsToCome, crowsToCome, bell } = farm;
  return {
    ...{ day, phase, secondsLeft, money, raises, streak, seeds, crops, byproducts, order, crate, stoves, report },
    ...{ weapons, tech, walls, slugsToCome, crowsToCome, bell, night: nightView(farm.tonight) },
  };
}

/** A pot that only got hotter is no news, because clients count that themselves. */
function stovesChanged(before: Farm["stoves"], after: Farm["stoves"]): boolean {
  return after.some((pot, index) => {
    const old = before[index] ?? null;
    return pot?.dish !== old?.dish || (pot?.seconds ?? 0) < (old?.seconds ?? 0);
  });
}

export function viewOf(world: World, tick: number): View {
  const { tiles, structures, slugs, crows } = world.farm;
  return { ...header(world.farm), tick, tiles, structures, slugs, crows, players: world.players };
}

function headerChanged(before: Farm, after: Farm): boolean {
  const keys = [
    ...(["day", "phase", "money", "raises", "streak", "seeds", "crops"] as const),
    ...(["byproducts", "order", "crate", "report", "weapons", "tech", "walls"] as const),
    ...(["slugsToCome", "crowsToCome", "bell"] as const),
  ];
  const newSecond = Math.ceil(before.secondsLeft) !== Math.ceil(after.secondsLeft);
  const changed = stovesChanged(before.stoves, after.stoves) || nightChanged(before.tonight, after.tonight);
  return newSecond || changed || keys.some((key) => before[key] !== after[key]);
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

const byId = ({ id }: { readonly id: number }): number => id;

/** What to send so a client at `before` catches up to `after`, or null if nothing changed. */
export function diff(before: World, after: World, tick: number): Snapshot | null {
  const tiles = after.farm.tiles.flatMap((tile, index) =>
    tile === before.farm.tiles[index] ? [] : [[index, tile] as const],
  );
  const structures = changes(before.farm.structures, after.farm.structures, byId);
  const slugs = changes(before.farm.slugs, after.farm.slugs, byId);
  const crows = changes(before.farm.crows, after.farm.crows, byId);
  const players = changes(before.players, after.players, (player) => player.slot);
  const parts = {
    // The clock stops and starts with the partner's arrival, so clients need the exact time left then.
    ...((headerChanged(before.farm, after.farm) || before.players.length !== after.players.length) && { header: header(after.farm) }),
    ...(tiles.length > 0 && { tiles }),
    ...(structures.changed.length > 0 && { structures: structures.changed }),
    ...(structures.gone.length > 0 && { structuresGone: structures.gone }),
    ...(slugs.changed.length > 0 && { slugs: slugs.changed }),
    ...(slugs.gone.length > 0 && { slugsGone: slugs.gone }),
    ...(crows.changed.length > 0 && { crows: crows.changed }),
    ...(crows.gone.length > 0 && { crowsGone: crows.gone }),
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
    structures: merge(view.structures, snapshot.structures, snapshot.structuresGone, byId),
    slugs: merge(view.slugs, snapshot.slugs, snapshot.slugsGone, byId),
    crows: merge(view.crows, snapshot.crows, snapshot.crowsGone, byId),
    players: merge(view.players, snapshot.players, snapshot.playersGone, (player) => player.slot),
  };
}
