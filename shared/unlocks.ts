// The unlock table: every thing the game can show for the first time, and the earliest farm day it can be met.
// The book lists its entries from here, and the tests keep the days from running dry or flooding.
import type { Book, FirstName } from "./book";
import { DISH_IDS } from "./economy";
import { FIRST_KINDS, KINDS } from "./nights";
import { OPENED_BY } from "./loners";
import type { EnemyKind, FlaggedKind } from "./state";
import { soldFrom } from "./tech";
import { BEETLE, BLUEPRINTS, CROWS_FROM_DAY, DEFENSES, DIG_NIGHT, DISH_FROM_DAY, DISH_NEEDS_LAND, ELITE_EVERY, GEAR, LAND, LONERS, SPECIAL, SPITTER, SQUADS_FROM_DAY, TECH, UNLOCK_PACE } from "./tuning";

export type UnlockKind =
  | ("pest" | "elite" | "night" | "squad" | "order" | "dish" | "find" | "skill")
  | ("crop" | "plant" | "weapon" | "tech" | "land" | "blueprint" | "gear" | "gadget");

export interface Unlock {
  /** Its kind, a dot, and its own name in the rules. */
  readonly id: `${UnlockKind}.${string}`;
  readonly kind: UnlockKind;
  /** The earliest farm day it can be met. */
  readonly day: number;
  /** The phase that added it. */
  readonly phase: number;
  /** Sold or made on the farm whenever a pair can pay: not counted when checking for too much at once. */
  readonly stock?: boolean;
  /** The first that says the pair has met it. Without one, it is met from its day on. */
  readonly first?: FirstName;
  /** What the pair must have done before it can be met at all. Left out: nothing. */
  readonly openedBy?: FirstName;
}

const keys = <Id extends string>(table: Readonly<Record<Id, unknown>>): readonly Id[] => Object.keys(table) as Id[];

/** Rows for what the shop, the signs and the workbench offer from the first day. */
function stock<Id extends string>(kind: UnlockKind, ids: readonly Id[], phase: number, first?: (id: Id) => FirstName): readonly Unlock[] {
  return ids.map((id) => ({ id: `${kind}.${id}`, kind, day: 1, phase, stock: true, ...(first && { first: first(id) }) }));
}

const PEST_DAYS: Readonly<Record<EnemyKind | FlaggedKind, readonly [day: number, phase: number]>> = {
  slug: [1, 1],
  crow: [CROWS_FROM_DAY, 1],
  spitter: [SPITTER.fromDay, 2],
  beetle: [BEETLE.fromDay, 2],
  mole: [LONERS.mole.fromDay, 8],
  harvester: [LONERS.harvester.fromDay, 8],
  loaded: [LONERS.loaded.fromDay, 8],
  bloated: [LONERS.bloated.fromDay, 8],
};
/** Stew, skillet and feast came with the six dishes of phase 4. */
const DISH_PHASE = { soup: 1, sauce: 1, pie: 1, stew: 4, skillet: 4, feast: 4 } as const;

export const UNLOCKS: readonly Unlock[] = [
  ...keys(PEST_DAYS).map((pest): Unlock => ({ id: `pest.${pest}`, kind: "pest", day: PEST_DAYS[pest][0], phase: PEST_DAYS[pest][1], first: `beaten.${pest}`, ...(pest === "loaded" && { openedBy: OPENED_BY.loaded }) })),
  // The first three nights are one kind each; the other two can come from the night after.
  ...KINDS.map((night): Unlock => ({ id: `night.${night}`, kind: "night", day: FIRST_KINDS.includes(night) ? FIRST_KINDS.indexOf(night) + 1 : FIRST_KINDS.length + 1, phase: 1 })),
  { id: "night.dig", kind: "night", day: DIG_NIGHT.fromDay, phase: 8, openedBy: OPENED_BY.dig },
  // Things that arrive together under one name are one entry.
  { id: "squad.squads", kind: "squad", day: SQUADS_FROM_DAY, phase: 2 },
  { id: "order.special", kind: "order", day: SPECIAL.fromDay, phase: 4 },
  { id: "elite.ironback", kind: "elite", day: ELITE_EVERY, phase: 2, first: "elite.ironback" },
  { id: "elite.queen", kind: "elite", day: ELITE_EVERY * 2, phase: 2, first: "elite.queen" },
  ...DISH_IDS.map((dish): Unlock => ({ id: `dish.${dish}`, kind: "dish", day: DISH_FROM_DAY[dish], phase: DISH_PHASE[dish], first: `served.${dish}` })),
  ...(["branch", "mushrooms", "crate"] as const).map((find): Unlock => ({ id: `find.${find}`, kind: "find", day: 1, phase: 3 })),
  // The first night pays the first point. What the points buy is chosen like shop stock, and has no rows.
  { id: "skill.tree", kind: "skill", day: 2, phase: 16 },
  ...stock("crop", ["carrot", "tomato", "pumpkin"] as const, 1),
  // Mushrooms are not sold: they grow in the woodland's beds, so buying that land is what meets them.
  ...stock("crop", ["mushroom"] as const, 4, () => `land.${DISH_NEEDS_LAND.skillet}`),
  ...stock("plant", keys(DEFENSES), 3),
  ...stock("weapon", ["crossbow", "mortar"] as const, 1, (id) => `weapon.${id}`),
  ...stock("weapon", ["blunderbuss"] as const, 2, (id) => `weapon.${id}`),
  // A kind of turret that is sold from a later round is met then at the earliest: phase 17 brought those.
  ...keys(TECH).map((id): Unlock => ({ id: `tech.${id}`, kind: "tech", day: soldFrom(id), phase: soldFrom(id) > 1 ? 17 : 1, stock: true, first: `tech.${id}` })),
  ...stock("land", keys(LAND), 4, (id) => `land.${id}`),
  ...stock("blueprint", keys(BLUEPRINTS), 4, (id) => `blueprint.${id}`),
  ...stock("gear", keys(GEAR), 4, (id) => `gear.${id}`),
  ...stock("gadget", ["wall"] as const, 1, (id) => `built.${id}`),
  ...stock("gadget", ["glueTrap", "shellWall"] as const, 4, (id) => `built.${id}`),
];

const { quietDays, floodDays, floodMost, floodFromPhase } = UNLOCK_PACE;

/** The first of `quietDays` farm days in a row that bring nothing new, up to `lastDay`. Null: there are none. */
export function quietFrom(rows: readonly Unlock[], lastDay: number = UNLOCK_PACE.lastDay): number | null {
  const days = new Set(rows.map(({ day }) => day));
  const starts = Array.from({ length: Math.max(0, lastDay - quietDays + 1) }, (_, index) => index + 1);
  const isQuiet = (start: number) => !Array.from({ length: quietDays }, (_, index) => start + index).some((day) => days.has(day));
  return starts.find(isQuiet) ?? null;
}

/** The first of `floodDays` farm days in a row that bring more than `floodMost` new things. Shop stock and what phases 1 to 4 brought are not counted. */
export function floodFrom(rows: readonly Unlock[]): number | null {
  const days = rows.filter(({ stock: sold, phase }) => !sold && phase >= floodFromPhase).map(({ day }) => day);
  const isFlood = (start: number) => days.filter((day) => day >= start && day < start + floodDays).length > floodMost;
  return days.toSorted((a, b) => a - b).find(isFlood) ?? null;
}

/** Whether the pair has met it: by its first if it has one, else by the day and by what opens it. */
export function isMet({ first, day, openedBy }: Unlock, { firsts }: Pick<Book, "firsts">, today: number): boolean {
  return first ? first in firsts : today >= day && (!openedBy || openedBy in firsts);
}
