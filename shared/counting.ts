// Adds up what the rules already say happened. The server calls `count` once for every tick it publishes.
import { type BestName, type Book, type Counts, type FirstName, isThreeStars, NEW_NIGHT, type NightTally, starsOf, sum } from "./book";
import { twistOf } from "./enemies";
import type { Buildable, EliteId, Farm, FlaggedKind, GameEvent } from "./state";
import { itemOf } from "./structures";
import { CROPS, QUALITY } from "./tuning";

/** The events of one type. Some share their shape with another type, so `Extract` alone finds nothing. */
type Of<Type extends GameEvent["type"]> = GameEvent extends infer Each ? (Each extends { readonly type: infer Named } ? (Type extends Named ? Each : never) : never) : never;

/** The farm as players were last told about it, and as it is now. */
interface Tick {
  readonly before: Farm;
  readonly after: Farm;
}

const bump = <Kind extends string>(counts: Counts<Kind>, kind: Kind, by = 1): Counts<Kind> => ({ ...counts, [kind]: (counts[kind] ?? 0) + by });

/** Writes a first down on the day it happened. One already written stays. */
function first(book: Book, name: FirstName, day: number): Book {
  return name in book.firsts ? book : { ...book, firsts: { ...book.firsts, [name]: day } };
}

/** A best falls only to something higher. Beaten again the same day, it still remembers what stood before that day. */
function beat(book: Book, name: BestName, value: number, day: number, what?: string): Book {
  const old = book.bests[name];
  if (value <= (old?.value ?? 0)) return book;
  const was = old?.day === day ? old.was : (old?.value ?? 0);
  return { ...book, bests: { ...book.bests, [name]: { value, day, was, ...(what !== undefined && { what }) } } };
}

function eliteAt({ beetles, crows }: Farm, id: number): EliteId | null {
  if (beetles.some((each) => each.id === id && each.elite)) return "ironback";
  return crows.some((each) => each.id === id && each.queen) ? "queen" : null;
}

function flaggedAt({ slugs, harvesters }: Farm, id: number): FlaggedKind | null {
  if (slugs.some((each) => each.id === id && each.bloated)) return "bloated";
  return harvesters.some((each) => each.id === id && each.loaded) ? "loaded" : null;
}

/** The night's own count, kept only while it is night. */
function tonight(book: Book, { before }: Tick, change: (night: NightTally) => NightTally): Book {
  return before.phase === "night" ? { ...book, night: change(book.night) } : book;
}

/** A swarm's slugs die before they can stagger, so they say nothing about skill. */
const isSwarmSlug = ({ before }: Tick, enemy: Of<"killed">["enemy"]): boolean => enemy === "slug" && twistOf(before) === "swarm";

function countKill(book: Book, { enemy, id, slot, weak }: Of<"killed">, tick: Tick): Book {
  const { day } = tick.before;
  const elite = eliteAt(tick.before, id);
  const flagged = flaggedAt(tick.before, id);
  const counted: Book = {
    ...book,
    beaten: bump(book.beaten, enemy),
    // A turret that hits a weak point has no skill.
    weakHits: weak && slot !== null ? bump(book.weakHits, enemy) : book.weakHits,
    elites: elite ? bump(book.elites, elite) : book.elites,
  };
  const special = elite ? (`elite.${elite}` as const) : flagged && (`beaten.${flagged}` as const);
  const named = first(special ? first(counted, special, day) : counted, `beaten.${enemy}`, day);
  const own = slot !== null && !isSwarmSlug(tick, enemy);
  return tonight(named, tick, (night) => ({
    ...night,
    beaten: bump(night.beaten, enemy),
    byPlayers: night.byPlayers + (own ? 1 : 0),
    skilled: night.skilled + (own && weak ? 1 : 0),
  }));
}

/** `blow` is the event after the boot's, its own blow: "hit" when a beetle got up again. */
function countFinish(book: Book, { enemy, id }: Of<"finish">, tick: Tick, blow: GameEvent | undefined): Book {
  if (blow?.type !== "killed" || blow.id !== id) return book;
  const counted = { ...book, finished: bump(book.finished, enemy) };
  return isSwarmSlug(tick, enemy) ? counted : tonight(counted, tick, (night) => ({ ...night, skilled: night.skilled + 1 }));
}

function countHarvest(book: Book, { crop, quality, count: crops }: Of<"harvested">, { before }: Tick): Book {
  const picked = { ...book.picked, [crop]: bump(book.picked[crop] ?? {}, quality, crops) };
  // A crop is never sold, so it is worth its seed and what its quality adds to a dish.
  const worth = CROPS[crop].seedPrice * (1 + QUALITY.bonus[quality]);
  return beat(first({ ...book, picked }, `picked.${quality}`, before.day), "crop", worth, before.day, `${crop}.${quality}`);
}

function countDelivery(book: Book, { dish, paid, worth }: Of<"delivered">, { before }: Tick): Book {
  // Worth nothing: the van has gone, and nobody took it.
  if (worth <= 0) return book;
  const served = { ...book, served: bump(book.served, dish), earned: book.earned + paid };
  return beat(first(served, `served.${dish}`, before.day), "dish", worth, before.day, dish);
}

function countVanLeft(book: Book, { orderMet }: Of<"vanLeft">, { before, after }: Tick): Book {
  const orders = orderMet ? book.runs.orders + 1 : 0;
  const counted = { ...book, orders: book.orders + (orderMet ? 1 : 0), runs: { ...book.runs, orders } };
  return beat(beat(counted, "orderStreak", orders, before.day), "van", after.report.earned + after.report.tips, before.day);
}

function countBroken(book: Book, { square }: Of<"broken">, { before }: Tick): Book {
  const stood = before.structures.find((each) => each.square === square);
  const kind: Buildable = stood ? itemOf(stood) : "wall";
  return { ...book, wrecked: bump(book.wrecked, kind) };
}

function countEvent(book: Book, event: GameEvent, tick: Tick, next: GameEvent | undefined): Book {
  switch (event.type) {
    case "killed":
      return countKill(book, event, tick);
    case "finish":
      return countFinish(book, event, tick, next);
    case "harvested":
      return countHarvest(book, event, tick);
    case "delivered":
      return countDelivery(book, event, tick);
    case "vanArrived":
      return { ...book, earned: book.earned + event.paid + event.tip, tipped: book.tipped + (event.tip > 0 ? 1 : 0) };
    case "gifted":
      return { ...book, earned: book.earned + event.paid };
    case "vanLeft":
      return countVanLeft(book, event, tick);
    case "placed":
      return first({ ...book, built: bump(book.built, event.item) }, `built.${event.item}`, tick.before.day);
    case "broken":
      return countBroken(book, event, tick);
    case "revived":
      return { ...book, revives: book.revives + 1 };
    case "perfectDodge":
      return { ...book, perfectDodges: book.perfectDodges + 1 };
    case "crashed":
      return event.flipped ? { ...book, flipped: book.flipped + 1 } : book;
    case "downed":
      return tonight(book, tick, (night) => ({ ...night, downs: night.downs + 1 }));
    default:
      return book;
  }
}

/** Crops eaten, carried off or trampled since the day began, as the report has them. */
export const gone = ({ report }: Pick<Farm, "report">): number => report.eaten + report.trampled;

/** Crops eaten, carried off or trampled, read off the day's report so the book and the morning agree. A new day's empty report is no loss. */
function countLost(book: Book, tick: Tick): Book {
  const lost = gone(tick.after) - gone(tick.before);
  if (lost <= 0) return book;
  return tonight({ ...book, lost: book.lost + lost }, tick, (night) => ({ ...night, lost: night.lost + lost }));
}

type Owns = Pick<Farm, "weapons" | "second" | "tech" | "land" | "blueprints" | "outfit" | "structures" | "found">;
const named = <Prefix extends string, Id extends string>(prefix: Prefix, ids: readonly Id[]) => ids.map((id) => `${prefix}.${id}` as const);
const held = <Id extends string>(counts: Readonly<Partial<Record<Id, number | boolean>>>): readonly Id[] => (Object.keys(counts) as Id[]).filter((id) => Number(counts[id] ?? 0) > 0);

/** A first for everything the farm owns or has standing, either seat's: all a save can prove. */
export function ownedFirsts({ weapons, second, tech, land, blueprints, outfit, structures, found = [] }: Owns): readonly FirstName[] {
  return [
    ...named("weapon", [...held(weapons), ...held(second.weapons)]),
    ...named("tech", [...held(tech), ...held({ bigCan: second.bigCan })]),
    ...named("land", held(land)),
    ...named("blueprint", [...blueprints, ...outfit.blueprints, ...second.outfit.blueprints]),
    ...named("gear", [...outfit.gear, ...second.outfit.gear]),
    ...named("found", [...found, ...(second.found ?? [])]),
    ...named("built", structures.map(itemOf)),
  ];
}

const planted = ({ tiles }: Farm): number => tiles.filter((tile) => tile.crop).length;

/** Dawn: the night is counted, its stars and its bests with it, and its tally kept for the morning. */
function endNight(book: Book, day: number): Book {
  const stars = starsOf(book.night);
  const clean = stars.field.earned ? book.runs.clean + 1 : 0;
  const threeStar = isThreeStars(stars) ? book.runs.threeStar + 1 : 0;
  const counted: Book = {
    ...book,
    nights: book.nights + 1,
    cleanNights: book.cleanNights + (stars.field.earned ? 1 : 0),
    standingNights: book.standingNights + (stars.standing.earned ? 1 : 0),
    threeStarNights: book.threeStarNights + (isThreeStars(stars) ? 1 : 0),
    runs: { ...book.runs, clean, threeStar },
    lastNight: book.night,
  };
  return beat(beat(beat(counted, "pests", sum(book.night.beaten), day), "cleanRun", clean, day), "threeStarRun", threeStar, day);
}

function turnNight(book: Book, { before, after }: Tick): Book {
  if (before.phase !== "night" && after.phase === "night") return { ...book, night: { ...NEW_NIGHT, crops: planted(after), ...(twistOf(after) === "swarm" && { swarm: true }) } };
  return before.phase === "night" && after.phase !== "night" ? endNight(book, before.day) : book;
}

/**
 * The book after one tick: `events` are what the rules said since `before`, the farm players were last told about.
 * Gives the same book back when nothing worth counting happened.
 */
export function count(book: Book, events: readonly GameEvent[], before: Farm, after: Farm): Book {
  const tick = { before, after };
  const counted = countLost(events.reduce((now, event, index) => countEvent(now, event, tick, events[index + 1]), book), tick);
  // Whatever is bought, made or given says so in an event, so a quiet tick owns nothing new.
  const owned = events.length > 0 ? ownedFirsts(after).reduce((now, name) => first(now, name, before.day), counted) : counted;
  return turnNight(owned, tick);
}
