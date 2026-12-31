// What the farm remembers: counters, firsts and bests. Every name in here stays in every save for good.
import type { RareId } from "./looks";
import type { BlueprintId, Buildable, CraftedWeapon, CropId, DishId, EliteId, EnemyKind, FlaggedKind, GearId, LandId, Quality, TechId } from "./state";
import { BEST_NEWS, BOOK_PAGE, STARS } from "./tuning";

/** A count for each kind met so far. A kind not met yet has no key, so a new kind adds a key and never a save field. */
export type Counts<Kind extends string> = Readonly<Partial<Record<Kind, number>>>;

/** The nineteen counters of docs/PHASE5.md section 1. Frozen: a feature that needs another adds it when it ships. */
export interface Counters {
  /** Every pest that died, whoever or whatever did it. */
  readonly beaten: Counts<EnemyKind>;
  /** Of those, the ones finished with the boot. */
  readonly finished: Counts<EnemyKind>;
  /** Of those, the ones a player killed through a weak point. */
  readonly weakHits: Counts<EnemyKind>;
  readonly picked: Readonly<Partial<Record<CropId, Counts<Quality>>>>;
  /** Dishes the van took. */
  readonly served: Counts<DishId>;
  readonly elites: Counts<EliteId>;
  /** Structures placed, and structures broken. A shell wall counts as itself, not as a wall. */
  readonly built: Counts<Buildable>;
  readonly wrecked: Counts<Buildable>;
  readonly nights: number;
  /** Nights with the Field star. */
  readonly cleanNights: number;
  /** Nights nobody went down. */
  readonly standingNights: number;
  /** Full orders. */
  readonly orders: number;
  /** Money the van paid, tips included. */
  readonly earned: number;
  /** Crops eaten, carried off or trampled. */
  readonly lost: number;
  readonly revives: number;
  readonly perfectDodges: number;
  /** Beetles turned over. */
  readonly flipped: number;
  /** Full orders that stood ready when the van came. */
  readonly tipped: number;
  readonly threeStarNights: number;
}

export const COUNTERS = [
  ...(["beaten", "finished", "weakHits", "picked", "served", "elites", "built", "wrecked", "nights", "cleanNights"] as const),
  ...(["standingNights", "orders", "earned", "lost", "revives", "perfectDodges", "flipped", "tipped", "threeStarNights"] as const),
] satisfies readonly (keyof Counters)[];

/** Something that happened for the first time. Later phases add names, never fields. */
export type FirstName =
  /** A gold sack and a bloated slug are counted as what they are, a harvester pest and a slug, and have a first of their own. */
  | `beaten.${EnemyKind | FlaggedKind}`
  | `elite.${EliteId}`
  | `served.${DishId}`
  | `picked.${Quality}`
  | `land.${LandId}`
  | `blueprint.${BlueprintId}`
  | `built.${Buildable}`
  /** The Pink Wobbler's is the day either player first had one. */
  | `weapon.${CraftedWeapon | "wobbler"}`
  | `tech.${TechId}`
  | `gear.${GearId}`
  /** The day either player first found this rare thing to wear. For its page only: it pays no skill point. */
  | `found.${RareId}`;
/** The farm day each first happened. */
export type Firsts = Readonly<Partial<Record<FirstName, number>>>;

export type BestName = "van" | "orderStreak" | "pests" | "cleanRun" | "threeStarRun" | "crop" | "dish";
/** In the order the morning names them when more than one fell. */
export const BESTS: readonly BestName[] = ["van", "orderStreak", "pests", "cleanRun", "threeStarRun", "dish", "crop"];

/** The bests that are runs, each with the run that is still going. */
export const RUN_OF: Readonly<Partial<Record<BestName, keyof Book["runs"]>>> = { orderStreak: "orders", cleanRun: "clean", threeStarRun: "threeStar" };

export interface Best {
  readonly value: number;
  /** The farm day it was set. A night's best has the day that night began. */
  readonly day: number;
  /** The best that stood before that day; 0 the first time, which is no best fallen. */
  readonly was: number;
  /** The crop and its quality, or the dish. */
  readonly what?: string;
}

/** One night, counted while it lasts. The stars and the morning read it. */
export interface NightTally {
  /** Crops standing at nightfall. */
  readonly crops: number;
  readonly lost: number;
  /** Times a player went down. */
  readonly downs: number;
  /** Every pest that died, by kind: what the night's pests leave most of follows from it. */
  readonly beaten: Counts<EnemyKind>;
  /** Pests the players killed themselves. A swarm's slugs are left out: they die before they can stagger. */
  readonly byPlayers: number;
  /** Of those, the ones that fell to the boot or a weak-point hit. */
  readonly skilled: number;
  /** A swarm night: the morning says that its slugs were left out. Not there on any other night. */
  readonly swarm?: true;
}

export interface Book extends Counters {
  readonly firsts: Firsts;
  readonly bests: Readonly<Partial<Record<BestName, Best>>>;
  /** Runs still going: full orders, clean nights and three-star nights in a row. */
  readonly runs: { readonly orders: number; readonly clean: number; readonly threeStar: number };
  /** Tonight so far, or the last night until the next one falls. */
  readonly night: NightTally;
  /** The night that ended this morning. Null until one has. */
  readonly lastNight: NightTally | null;
}

export const NEW_NIGHT: NightTally = { crops: 0, lost: 0, downs: 0, beaten: {}, byPlayers: 0, skilled: 0 };

export const NEW_BOOK: Book = {
  ...{ beaten: {}, finished: {}, weakHits: {}, picked: {}, served: {}, elites: {}, built: {}, wrecked: {} },
  ...{ nights: 0, cleanNights: 0, standingNights: 0, orders: 0, earned: 0, lost: 0 },
  ...{ revives: 0, perfectDodges: 0, flipped: 0, tipped: 0, threeStarNights: 0 },
  firsts: {},
  bests: {},
  runs: { orders: 0, clean: 0, threeStar: 0 },
  night: NEW_NIGHT,
  lastNight: null,
};

export function sum(counts: Counts<string>): number {
  return Object.values(counts).reduce<number>((all, count) => all + (count ?? 0), 0);
}

/** Whether each star was earned, with the numbers its line in the morning says why. */
export interface Stars {
  readonly field: { readonly earned: boolean; readonly lost: number; readonly allowed: number };
  readonly standing: { readonly earned: boolean; readonly downs: number };
  readonly craft: { readonly earned: boolean; readonly skilled: number; readonly needed: number };
}

/** A night's three stars. No star is about walls. */
export function starsOf({ crops, lost, downs, byPlayers, skilled }: NightTally): Stars {
  const allowed = Math.floor(crops * STARS.fieldLost);
  // A hair off, so that 3 of 9 is a third whatever the division makes of it. Never below 0, which the hair makes of no kills.
  const needed = Math.max(0, Math.ceil(byPlayers * STARS.craftShare - 1e-9));
  return {
    // An empty field loses nothing, and that is no night kept: it would be a star for planting nothing.
    field: { earned: crops > 0 && lost <= allowed, lost, allowed },
    standing: { earned: downs === 0, downs },
    craft: { earned: byPlayers > 0 && skilled >= needed, skilled, needed },
  };
}

export function isThreeStars({ field, standing, craft }: Stars): boolean {
  return field.earned && standing.earned && craft.earned;
}

/** Pests beaten with skill: finished with the boot or killed through a weak point. Of one kind, or of all. */
export function withSkill({ finished, weakHits }: Pick<Book, "finished" | "weakHits">, kind?: EnemyKind): number {
  return kind ? (finished[kind] ?? 0) + (weakHits[kind] ?? 0) : sum(finished) + sum(weakHits);
}

export function isPageFinished(book: Pick<Book, "beaten" | "finished" | "weakHits">, kind: EnemyKind): boolean {
  return (book.beaten[kind] ?? 0) >= BOOK_PAGE.beaten && withSkill(book, kind) >= BOOK_PAGE.skilled;
}

/**
 * The bests that fell yesterday, for this morning's line. A best set for the first time beat nothing, and a short run is no
 * news: it would fall every other morning. The book shows them all the same.
 */
export function fallen({ bests }: Pick<Book, "bests">, today: number): readonly BestName[] {
  return BESTS.filter((name) => {
    const best = bests[name];
    if (best === undefined || best.day !== today - 1 || best.was <= 0) return false;
    return !(name in RUN_OF) || best.value >= BEST_NEWS.runFrom;
  });
}
