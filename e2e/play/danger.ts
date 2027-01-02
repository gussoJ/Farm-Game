// Where to step to get out of what is about to hurt: the bot's dives, plus lunges, leaps, charges, slams and globs.
import { wayOut } from "../../client/src/bot/danger";
import { strikeOf } from "../../shared/slugs";
import type { View } from "../../shared/snapshot";
import { type Axis, distance, type MoveInput, type Point } from "../../shared/state";
import { BEETLE, BLOATED, SLUG, SPITTER, TICK_HZ } from "../../shared/tuning";
import type { Skill } from "./options";

/** Extra room kept from what is coming, in meters: about a player's width. */
const MARGIN = 0.6;

const axis = (value: number): Axis => (Math.abs(value) < 0.38 ? 0 : value > 0 ? 1 : -1);

/** One step straight away from `from`. */
function awayFrom(from: Point, self: Point): MoveInput {
  const dx = self.x - from.x;
  const dz = self.z - from.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.05) return { x: 1, z: 0 };
  const way = { x: axis(dx / length), z: axis(dz / length) };
  return way.x === 0 && way.z === 0 ? { x: 1, z: 0 } : way;
}

/** Sideways out of a straight lane from `from` along `angle`, or null when not in it. */
function outOfLane(from: Point, angle: number, length: number, halfWidth: number, self: Point): MoveInput | null {
  const along = (self.x - from.x) * Math.cos(angle) + (self.z - from.z) * Math.sin(angle);
  const across = -(self.x - from.x) * Math.sin(angle) + (self.z - from.z) * Math.cos(angle);
  if (along < -halfWidth || along > length || Math.abs(across) > halfWidth) return null;
  const side = across >= 0 ? 1 : -1;
  const way = { x: axis(-Math.sin(angle) * side), z: axis(Math.cos(angle) * side) };
  return way.x === 0 && way.z === 0 ? { x: 1, z: 0 } : way;
}

/** An attack under way: a name that stays the same while it lasts, and the step out of it from a spot it would hit. */
export interface Attack {
  readonly key: string;
  readonly wayOut: (self: Point) => MoveInput | null;
}

function attacksOf(view: View): readonly Attack[] {
  const globs = view.lobs.map(({ id, to }) => ({ key: `lob ${id}`, wayOut: (self: Point) => (distance(to, self) < SPITTER.globRadius + MARGIN ? awayFrom(to, self) : null) }));
  const slams = view.beetles
    .filter(({ act }) => act === "raise")
    .map((beetle) => ({ key: `beetle ${beetle.id}`, wayOut: (self: Point) => (distance(beetle, self) < BEETLE.slamRadius + MARGIN ? awayFrom(beetle, self) : null) }));
  const charges = view.beetles
    .filter(({ act }) => act === "scrape" || act === "charge")
    .map((beetle) => ({ key: `beetle ${beetle.id}`, wayOut: (self: Point) => outOfLane(beetle, beetle.angle, BEETLE.chargeMeters, BEETLE.chargeRadius + MARGIN, self) }));
  // The bot's own eyes take every lunge for 3 m, and a leap goes nearly twice as far.
  const lunges = view.slugs
    .filter(({ act, bloated }) => !bloated && (act === "windup" || act === "lunge"))
    .map((slug) => ({ key: `slug ${slug.id} ${slug.again}`, wayOut: (self: Point) => outOfLane(slug, slug.angle, strikeOf(slug).meters + MARGIN, SLUG.lungeRadius + MARGIN, self) }));
  const swells = view.slugs
    .filter(({ act, bloated }) => bloated && act === "windup")
    .map((slug) => ({ key: `bloated ${slug.id}`, wayOut: (self: Point) => (distance(slug, self) < BLOATED.radius + MARGIN ? awayFrom(slug, self) : null) }));
  const dives = view.crows
    .filter(({ act }) => act === "mark" || act === "dive")
    .map((crow) => ({ key: `crow ${crow.id}`, wayOut: (self: Point) => wayOut({ ...view, slugs: [], crows: [crow] }, self) }));
  return [...globs, ...slams, ...charges, ...lunges, ...swells, ...dives];
}

/** The way out of the first of these attacks that would hit `self`, or null when none would. */
export const wayOutOf = (attacks: readonly Attack[], self: Point): MoveInput | null =>
  attacks.reduce<MoveInput | null>((way, attack) => way ?? attack.wayOut(self), null);

/** The way out of the first danger, or null when nothing threatens `self`. */
export const escape = (view: View, self: Point): MoveInput | null => wayOutOf(attacksOf(view), self);

/** An enemy not seen attacking for this many ticks makes a new attack when it does again: less than any rests between two. */
const NEW_ATTACK_TICKS = 0.6 * TICK_HZ;

/**
 * A player's eye for danger: the attacks they know of now. Each is noticed or missed once, however often they look, and
 * known a reaction after it was first seen, whoever it is meant for, so nobody walks into one they have watched begin.
 */
export function createWatch({ notices, reaction: [quickest, slowest] }: Skill, dice: () => number) {
  const seen = new Map<string, { readonly noticed: boolean; readonly from: number; readonly last: number }>();
  const isKnown = (key: string, tick: number): boolean => {
    const before = seen.get(key);
    const isSame = before && tick - before.last <= NEW_ATTACK_TICKS;
    const now = isSame ? { ...before, last: tick } : { noticed: dice() < notices, from: tick + (quickest + dice() * (slowest - quickest)) * TICK_HZ, last: tick };
    seen.set(key, now);
    return now.noticed && tick >= now.from;
  };
  return (view: View): readonly Attack[] => attacksOf(view).filter(({ key }) => isKnown(key, view.tick));
}
