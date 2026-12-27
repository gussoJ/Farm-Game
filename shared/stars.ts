// What a night's stars pay at dawn. The stars themselves are `starsOf` in the book.
import { type Counts, type NightTally, type Stars, starsOf } from "./book";
import { count } from "./counting";
import { oneMoreFind } from "./finds";
import type { EnemyKind, Farm, GameEvent, Material } from "./state";
import { STAR_PAY } from "./tuning";
import { MATERIAL_OF } from "./workshop";

/** In the order the morning shows them. */
export const STAR_NAMES = ["field", "standing", "craft"] as const;
export type StarName = (typeof STAR_NAMES)[number];

export function starCount(stars: Stars): number {
  return STAR_NAMES.filter((name) => stars[name].earned).length;
}

/** On a tie the first of these wins. */
const MATERIALS: readonly Material[] = ["slime", "feathers", "shell"];

/** The material the night's pests leave most of, or null on a night no pest died. */
function mostLeft(beaten: Counts<EnemyKind>): Material | null {
  const left = (material: Material): number => (Object.keys(beaten) as EnemyKind[]).reduce((all, kind) => all + (MATERIAL_OF[kind] === material ? (beaten[kind] ?? 0) : 0), 0);
  const most = MATERIALS.reduce((best, material) => (left(material) > left(best) ? material : best));
  return left(most) > 0 ? most : null;
}

export interface StarPay {
  /** One more find on the farm this morning. */
  readonly find: boolean;
  /** One piece of this, on top of the find. */
  readonly material: Material | null;
}

/** Two stars pay a find, three also one material. Never money, so materials still come from skill. */
export function payOf(tally: NightTally): StarPay {
  const stars = starCount(starsOf(tally));
  return { find: stars >= STAR_PAY.findFrom, material: stars >= STAR_PAY.materialFrom ? mostLeft(tally.beaten) : null };
}

/**
 * The farm with last night's stars paid out, on the tick the night ended. Any other tick gives the same farm back.
 * Called after `count`, which is what knows how the night went.
 */
export function payNight(before: Farm, after: Farm): Farm {
  const tally = after.book.lastNight;
  if (before.phase !== "night" || after.phase === "night" || !tally) return after;
  const { find, material } = payOf(tally);
  const found = find ? { ...after, ...oneMoreFind(after) } : after;
  return material ? { ...found, materials: { ...found.materials, [material]: found.materials[material] + STAR_PAY.materials } } : found;
}

/** `after` with its book counting what `events` say happened since `before`, and at dawn with the night's stars paid. The same farm back on a quiet tick. */
export function countTick(before: Farm, events: readonly GameEvent[], after: Farm): Farm {
  const book = count(after.book, events, before, after);
  return payNight(before, book === after.book ? after : { ...after, book });
}
