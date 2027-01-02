import type { Beetle, Crow, EliteId, EntranceId, Farm, Find, GameEvent, Harvester, Lob, Mole, Night, NightKind, Patch, Player, Slot, Slug, Spitter, Structure, TechId, Thorn, Tile, World } from "./state";
import { PHASE_4_START } from "./state";
import { TICK_HZ, WAVE_WARNING_SECONDS } from "./tuning";

/** What a client needs of tonight's plan: what kind it is, which wave comes next and where, and whether it is about to. */
export interface NightView {
  readonly kind: NightKind;
  /** Tonight's elite, named at dusk. */
  readonly elite: EliteId | null;
  readonly waves: number;
  readonly next: number;
  /** Where the next wave comes in. Empty once every wave has come. */
  readonly from: readonly EntranceId[];
  /** Every way in of the whole night, each once, for dusk to name. */
  readonly ways: readonly EntranceId[];
  /** The next wave comes within WAVE_WARNING_SECONDS. */
  readonly warning: boolean;
  /** Whoever comes tonight besides slugs and crows, for dusk to name. */
  readonly brings: readonly Named[];
  /** Who comes by none of `ways`, for dusk to say. "something": a gold sack alone, still a surprise. Left out: nobody. */
  readonly elsewhere?: "harvesters" | "something";
}

/** The words themselves, so a client from before a kind came can say it too. */
export type Named = "beetles" | "spitters" | "moles" | "harvesters" | "bloated slugs";

/** A gold sack is left out: it stays a surprise. */
function namedIn({ waves }: Night): readonly Named[] {
  const squads = waves.flatMap((wave) => wave.squads ?? []);
  const loners = [...waves, ...squads].flatMap((each) => each.loners ?? []);
  const comes: Readonly<Record<Named, boolean>> = {
    beetles: squads.some((squad) => squad.beetles > 0) || waves.some((wave) => wave.elite === "ironback"),
    spitters: squads.some((squad) => squad.spitters > 0),
    moles: loners.includes("mole"),
    harvesters: loners.includes("harvester"),
    "bloated slugs": loners.includes("bloated"),
  };
  return (Object.keys(comes) as Named[]).filter((name) => comes[name]);
}

function nightView(night: Night | null): NightView | null {
  if (!night) return null;
  const coming = night.waves[night.next];
  const { kind, next } = night;
  const ways = [...new Set(night.waves.flatMap((wave) => wave.from))];
  const brings = namedIn(night);
  const elsewhere = !night.waves.some(({ aside }) => aside) ? undefined : brings.includes("harvesters") ? "harvesters" : "something";
  return { kind, elite: night.elite ?? null, waves: night.waves.length, next, from: coming?.from ?? [], ways, warning: coming !== undefined && night.countdown <= WAVE_WARNING_SECONDS, brings, ...(elsewhere && { elsewhere }) };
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
  | "goldenSeeds"
  | "crops"
  | "byproducts"
  | "order"
  | "crate"
  | "crateBonus"
  | "stoves"
  | "report"
  | "weapons"
  | "second"
  | "tech"
  | "walls"
  | "slugsToCome"
  | "crowsToCome"
  | "bell"
  | "fine"
  | "compost"
  | "branches"
  | "chipped"
  | "found"
  | "stood"
  | "pocket"
  | keyof typeof PHASE_4_START
> & {
  /** Tonight's plan, as much as the screen shows. Named apart from Farm.tonight, which clients never get whole. */
  readonly night: NightView | null;
};

/**
 * The slow part: named parts that are never in the header, each sent alone. `book` and `skills` now; later phases add `goals`,
 * `projects`, `cards`, `decor` and `stock` to this type and to SLOW_PARTS, and nowhere else.
 */
export type Slow = Pick<Farm, "book" | "skills">;
const SLOW_PARTS = ["book", "skills"] as const satisfies readonly (keyof Slow)[];
/** Parts that change with every kill and harvest. They are not sent when they change, only when the phase does. */
const AT_PHASE_CHANGE: ReadonlySet<keyof Slow> = new Set(["book"]);

/** What a client knows about the farm. */
export interface View extends Header, Slow {
  /** Server tick this describes. */
  readonly tick: number;
  readonly tiles: readonly Tile[];
  readonly structures: readonly Structure[];
  readonly thorns: readonly Thorn[];
  readonly finds: readonly Find[];
  readonly slugs: readonly Slug[];
  readonly crows: readonly Crow[];
  readonly beetles: readonly Beetle[];
  readonly spitters: readonly Spitter[];
  readonly moles: readonly Mole[];
  readonly harvesters: readonly Harvester[];
  /** Globs and clods in the air. Each grows older on the client by itself. */
  readonly lobs: readonly Lob[];
  readonly patches: readonly Patch[];
  readonly players: readonly Player[];
}

/** An enemy that only moved and grew older: its id, where it is, which way it faces, and for a crow how high it flies. */
export type Motion = readonly [id: number, x: number, z: number, angle: number, height?: number];

/** What changed about a player: every field for one who just joined, else only those that changed. */
export type PlayerChange = Partial<Player> & Pick<Player, "slot">;

/** The difference between two ticks. A missing field did not change. */
export interface Snapshot {
  readonly tick: number;
  readonly header?: Header;
  readonly tiles?: readonly (readonly [index: number, tile: Tile])[];
  readonly structures?: readonly Structure[];
  readonly structuresGone?: readonly number[];
  /** Thornbushes and finds are sent like structures: the ones that changed, and the ids of those that went. */
  readonly thorns?: readonly Thorn[];
  readonly thornsGone?: readonly number[];
  readonly finds?: readonly Find[];
  readonly findsGone?: readonly number[];
  /** The slow parts that are due, each whole. */
  readonly slow?: Partial<Slow>;
  readonly slugs?: readonly Slug[];
  readonly slugsGone?: readonly number[];
  readonly crows?: readonly Crow[];
  readonly crowsGone?: readonly number[];
  readonly beetles?: readonly Beetle[];
  readonly beetlesGone?: readonly number[];
  readonly spitters?: readonly Spitter[];
  readonly spittersGone?: readonly number[];
  readonly moles?: readonly Mole[];
  readonly molesGone?: readonly number[];
  readonly harvesters?: readonly Harvester[];
  readonly harvestersGone?: readonly number[];
  /** Lobs are sent once, when they come; they age by the ticks between snapshots. */
  readonly lobs?: readonly Lob[];
  readonly lobsGone?: readonly number[];
  /** All of them, whenever one lands or dries. */
  readonly patches?: readonly Patch[];
  /** Enemies that only moved. Each is `aged` seconds further into its act, and its slowing that much nearer its end. */
  readonly moved?: readonly Motion[];
  readonly aged?: number;
  readonly players?: readonly PlayerChange[];
  readonly playersGone?: readonly Slot[];
  readonly events?: readonly GameEvent[];
}

function header(farm: Farm): Header {
  const { day, phase, secondsLeft, money, raises, streak, seeds, goldenSeeds, crops, byproducts, order, crate, crateBonus, stoves, report } = farm;
  const { weapons, second, tech, walls, slugsToCome, crowsToCome, bell, fine, compost, branches, chipped } = farm;
  return {
    ...{ day, phase, secondsLeft, money, raises, streak, seeds, goldenSeeds, crops, byproducts, order, crate, crateBonus, stoves, report },
    ...{ weapons, second, tech, walls, slugsToCome, crowsToCome, bell, night: nightView(farm.tonight) },
    ...{ fine, compost, branches, chipped, found: farm.found, stood: farm.stood, pocket: farm.pocket },
    ...{ land: farm.land, clearing: farm.clearing, materials: farm.materials, blueprints: farm.blueprints, fitted: farm.fitted },
    ...{ outfit: farm.outfit, gadgets: farm.gadgets, special: farm.special, takingSpecial: farm.takingSpecial, rewards: farm.rewards },
  };
}

/** A pot that only got hotter is no news, because clients count that themselves. */
function stovesChanged(before: Farm["stoves"], after: Farm["stoves"]): boolean {
  return after.some((pot, index) => {
    const old = before[index] ?? null;
    return pot?.dish !== old?.dish || (pot?.seconds ?? 0) < (old?.seconds ?? 0);
  });
}

/** Everything, as a player who joins gets it: every slow part is in here, and none is ever in the header. */
export function viewOf(world: World, tick: number): View {
  const { tiles, structures, thorns, finds, slugs, crows, beetles, spitters, moles, harvesters, lobs, patches, book, skills } = world.farm;
  return { ...header(world.farm), book, skills, tick, tiles, structures, thorns, finds, slugs, crows, beetles, spitters, moles, harvesters, lobs, patches, players: world.players };
}

/** The slow parts to send now: one that waits for the phase goes whole when it changes, any other when its own object changed. */
function slowChanges(before: Farm, after: Farm): Partial<Slow> {
  const turned = before.phase !== after.phase;
  // The pair of trees is put together again whenever the second seat acts, so only the trees in it count.
  const isNew = (part: keyof Slow): boolean => (part === "skills" ? before.skills.some((tree, slot) => tree !== after.skills[slot]) : before[part] !== after[part]);
  const due = SLOW_PARTS.filter((part) => (AT_PHASE_CHANGE.has(part) ? turned : isNew(part)));
  return Object.fromEntries(due.map((part) => [part, after[part]]));
}

function headerChanged(before: Farm, after: Farm): boolean {
  const keys = [
    ...(["day", "phase", "money", "raises", "streak", "seeds", "goldenSeeds", "crops"] as const),
    ...(["byproducts", "order", "crate", "crateBonus", "report", "weapons", "walls"] as const),
    ...(["slugsToCome", "crowsToCome", "bell", "fine", "compost", "branches", "chipped", "found", "stood", "pocket"] as const),
    ...(Object.keys(PHASE_4_START) as (keyof typeof PHASE_4_START)[]),
  ];
  const newSecond = Math.ceil(before.secondsLeft) !== Math.ceil(after.secondsLeft);
  const changed = stovesChanged(before.stoves, after.stoves) || nightChanged(before.tonight, after.tonight);
  // The second seat's kit and the tech it changes places with are put together again whenever that seat acts, so only what is inside counts.
  const { second: was } = before;
  const { second: now } = after;
  const kit = was.weapons !== now.weapons || was.byproducts !== now.byproducts || was.bigCan !== now.bigCan || was.outfit !== now.outfit || was.found !== now.found || was.pocket !== now.pocket;
  const tech = (Object.keys(after.tech) as TechId[]).some((id) => before.tech[id] !== after.tech[id]);
  return newSecond || changed || kit || tech || keys.some((key) => before[key] !== after[key]);
}

/** Compares by identity, which works because the rules never change an object in place. `isNews` can say that a new object is still no news. */
function changes<T, K>(before: readonly T[], after: readonly T[], key: (item: T) => K, isNews: (old: T, now: T) => boolean = () => true) {
  if (before === after) return { changed: [], gone: [] };
  const old = new Map(before.map((item) => [key(item), item]));
  const kept = new Set(after.map(key));
  return {
    changed: after.filter((item) => {
      const was = old.get(key(item));
      return was === undefined || (was !== item && isNews(was, item));
    }),
    gone: [...old.keys()].filter((each) => !kept.has(each)),
  };
}

/** A turret that only waits for its next shot is no news: clients draw its shots from `turretShot` and never read the wait. */
function builtChanged(old: Structure, now: Structure): boolean {
  const keys = Object.keys({ ...old, ...now }) as (keyof Structure)[];
  return keys.some((key) => key !== "cooldown" && old[key] !== now[key]);
}

const byId = ({ id }: { readonly id: number }): number => id;

type Enemy = Slug | Crow | Beetle | Spitter | Mole | Harvester;
const MOTION_KEYS: ReadonlySet<string> = new Set(["x", "z", "angle", "height", "since", "slowed"]);

/** What an enemy that only moved becomes, `aged` seconds on. The same sum on server and client, so they agree exactly. */
function aged<T extends Enemy>(old: T, [, x, z, angle, height]: Motion, seconds: number): T {
  const slowed = Math.max(0, old.slowed - seconds);
  return { ...old, x, z, angle, since: old.since + seconds, slowed, ...(height !== undefined && { height }) };
}

function motionOf(enemy: Enemy): Motion {
  const { id, x, z, angle } = enemy;
  return "height" in enemy ? [id, x, z, angle, enemy.height] : [id, x, z, angle];
}

/** Seconds that enemies still in the same act grew older between two ticks. Ids are shared by slugs and crows. */
function agedBy(before: readonly Enemy[], changed: readonly Enemy[]): number {
  const old = new Map(before.map((each) => [each.id, each]));
  const first = changed.find((each) => old.get(each.id)?.act === each.act);
  return first ? first.since - (old.get(first.id)?.since ?? 0) : 0;
}

/** Splits changed enemies into those that only moved `seconds` on, sent as motions, and the rest, sent whole. */
function motions<T extends Enemy>(before: readonly T[], changed: readonly T[], seconds: number) {
  const old = new Map(before.map((each) => [each.id, each]));
  const onlyMoved = (now: T): boolean => {
    const was = old.get(now.id);
    if (!was || was.act !== now.act) return false;
    const keys = Object.keys(now) as (keyof T & string)[];
    const isSame = keys.every((key) => MOTION_KEYS.has(key) || was[key] === now[key]);
    const redone = aged(was, motionOf(now), seconds);
    return isSame && keys.every((key) => redone[key] === now[key]);
  };
  return { moved: changed.filter(onlyMoved), whole: changed.filter((each) => !onlyMoved(each)) };
}

/** Things that only grow older are news when they come and when they go. */
function arrivals<T extends { readonly id: number }>(before: readonly T[], after: readonly T[]) {
  if (before === after) return { changed: [], gone: [] };
  const old = new Set(before.map(byId));
  const kept = new Set(after.map(byId));
  return { changed: after.filter(({ id }) => !old.has(id)), gone: [...old].filter((id) => !kept.has(id)) };
}

/** Only the fields of `player` that are not the very same as before. */
function changeOf(before: readonly Player[], player: Player): PlayerChange {
  const was = before.find(({ slot }) => slot === player.slot);
  if (!was) return player;
  // Small parts like `knock` are often rebuilt with the same numbers, so those are compared by value.
  const isSame = (a: unknown, b: unknown) => a === b || (typeof a === "object" && JSON.stringify(a) === JSON.stringify(b));
  const keys = (Object.keys(player) as (keyof Player)[]).filter((key) => !isSame(player[key], was[key]));
  return Object.fromEntries([["slot", player.slot], ...keys.map((key) => [key, player[key]])]) as PlayerChange;
}

/** What to send so a client at `before` catches up to `after`, or null if nothing changed. */
export function diff(before: World, after: World, tick: number): Snapshot | null {
  const tiles = after.farm.tiles.flatMap((tile, index) =>
    tile === before.farm.tiles[index] ? [] : [[index, tile] as const],
  );
  const structures = changes(before.farm.structures, after.farm.structures, byId, builtChanged);
  const thorns = changes(before.farm.thorns, after.farm.thorns, byId);
  const finds = changes(before.farm.finds, after.farm.finds, byId);
  const slow = slowChanges(before.farm, after.farm);
  const slugs = changes(before.farm.slugs, after.farm.slugs, byId);
  const crows = changes(before.farm.crows, after.farm.crows, byId);
  const beetles = changes(before.farm.beetles, after.farm.beetles, byId);
  const spitters = changes(before.farm.spitters, after.farm.spitters, byId);
  const moles = changes(before.farm.moles, after.farm.moles, byId);
  const harvesters = changes(before.farm.harvesters, after.farm.harvesters, byId);
  const { farm: was } = before;
  const allBefore = [...was.slugs, ...was.crows, ...was.beetles, ...was.spitters, ...was.moles, ...was.harvesters];
  const seconds = agedBy(allBefore, [...slugs.changed, ...crows.changed, ...beetles.changed, ...spitters.changed, ...moles.changed, ...harvesters.changed]);
  const slugMoves = motions(before.farm.slugs, slugs.changed, seconds);
  const crowMoves = motions(before.farm.crows, crows.changed, seconds);
  const beetleMoves = motions(before.farm.beetles, beetles.changed, seconds);
  const spitterMoves = motions(before.farm.spitters, spitters.changed, seconds);
  const moleMoves = motions(before.farm.moles, moles.changed, seconds);
  const harvesterMoves = motions(before.farm.harvesters, harvesters.changed, seconds);
  const moved = [...slugMoves.moved, ...crowMoves.moved, ...beetleMoves.moved, ...spitterMoves.moved, ...moleMoves.moved, ...harvesterMoves.moved].map(motionOf);
  const lobs = arrivals(before.farm.lobs, after.farm.lobs);
  const players = changes(before.players, after.players, (player) => player.slot);
  const parts = {
    // The clock stops and starts with the partner's arrival, so clients need the exact time left then.
    ...((headerChanged(before.farm, after.farm) || before.players.length !== after.players.length) && { header: header(after.farm) }),
    ...(tiles.length > 0 && { tiles }),
    ...(structures.changed.length > 0 && { structures: structures.changed }),
    ...(structures.gone.length > 0 && { structuresGone: structures.gone }),
    ...(thorns.changed.length > 0 && { thorns: thorns.changed }),
    ...(thorns.gone.length > 0 && { thornsGone: thorns.gone }),
    ...(finds.changed.length > 0 && { finds: finds.changed }),
    ...(finds.gone.length > 0 && { findsGone: finds.gone }),
    ...(Object.keys(slow).length > 0 && { slow }),
    ...(slugMoves.whole.length > 0 && { slugs: slugMoves.whole }),
    ...(slugs.gone.length > 0 && { slugsGone: slugs.gone }),
    ...(crowMoves.whole.length > 0 && { crows: crowMoves.whole }),
    ...(moved.length > 0 && { moved, aged: seconds }),
    ...(crows.gone.length > 0 && { crowsGone: crows.gone }),
    ...(beetleMoves.whole.length > 0 && { beetles: beetleMoves.whole }),
    ...(beetles.gone.length > 0 && { beetlesGone: beetles.gone }),
    ...(spitterMoves.whole.length > 0 && { spitters: spitterMoves.whole }),
    ...(spitters.gone.length > 0 && { spittersGone: spitters.gone }),
    ...(moleMoves.whole.length > 0 && { moles: moleMoves.whole }),
    ...(moles.gone.length > 0 && { molesGone: moles.gone }),
    ...(harvesterMoves.whole.length > 0 && { harvesters: harvesterMoves.whole }),
    ...(harvesters.gone.length > 0 && { harvestersGone: harvesters.gone }),
    ...(lobs.changed.length > 0 && { lobs: lobs.changed }),
    ...(lobs.gone.length > 0 && { lobsGone: lobs.gone }),
    ...(after.farm.patches !== before.farm.patches && { patches: after.farm.patches }),
    ...(players.changed.length > 0 && { players: players.changed.map((player) => changeOf(before.players, player)) }),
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

/** Moves the enemies that only moved. */
function move<T extends Enemy>(items: readonly T[], { moved, aged: seconds }: Snapshot): readonly T[] {
  if (!moved || seconds === undefined) return items;
  const motion = new Map(moved.map((each) => [each[0], each]));
  return items.map((item) => {
    const found = motion.get(item.id);
    return found ? aged(item, found, seconds) : item;
  });
}

/** A player as they are after `change`. A player the view does not know yet comes whole. */
function withChange(players: readonly Player[], change: PlayerChange): Player {
  const was = players.find(({ slot }) => slot === change.slot);
  return was ? { ...was, ...change } : (change as Player);
}

/** Lobs the client already knows, `seconds` older. */
function older<T extends { readonly since: number }>(items: readonly T[], seconds: number): readonly T[] {
  return seconds > 0 && items.length > 0 ? items.map((item) => ({ ...item, since: item.since + seconds })) : items;
}

export function applySnapshot(view: View, snapshot: Snapshot): View {
  const changedTiles = new Map(snapshot.tiles);
  const passed = Math.max(0, snapshot.tick - view.tick) / TICK_HZ;
  return {
    ...view,
    ...snapshot.header,
    ...snapshot.slow,
    tick: snapshot.tick,
    tiles: snapshot.tiles ? view.tiles.map((tile, index) => changedTiles.get(index) ?? tile) : view.tiles,
    structures: merge(view.structures, snapshot.structures, snapshot.structuresGone, byId),
    thorns: merge(view.thorns, snapshot.thorns, snapshot.thornsGone, byId),
    finds: merge(view.finds, snapshot.finds, snapshot.findsGone, byId),
    slugs: merge(move(view.slugs, snapshot), snapshot.slugs, snapshot.slugsGone, byId),
    crows: merge(move(view.crows, snapshot), snapshot.crows, snapshot.crowsGone, byId),
    beetles: merge(move(view.beetles, snapshot), snapshot.beetles, snapshot.beetlesGone, byId),
    spitters: merge(move(view.spitters, snapshot), snapshot.spitters, snapshot.spittersGone, byId),
    moles: merge(move(view.moles, snapshot), snapshot.moles, snapshot.molesGone, byId),
    harvesters: merge(move(view.harvesters, snapshot), snapshot.harvesters, snapshot.harvestersGone, byId),
    lobs: merge(older(view.lobs, passed), snapshot.lobs, snapshot.lobsGone, byId),
    patches: snapshot.patches ?? view.patches,
    players: merge(view.players, snapshot.players?.map((change) => withChange(view.players, change)), snapshot.playersGone, (player) => player.slot),
  };
}
