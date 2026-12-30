import type { CraftedWeapon } from "../../../shared/state";
import { BLUNDERBUSS, CROSSBOW, MORTAR, WOBBLER } from "../../../shared/tuning";

export type Level = { readonly damage: number; readonly cooldown: number } & Partial<Record<"splash" | "slowSeconds" | "seeds" | "ricochet" | "pulp" | "staggersWithin", number>>;

export const LEVELS: Readonly<Record<CraftedWeapon, readonly Level[]>> = { crossbow: CROSSBOW.levels, mortar: MORTAR.levels, blunderbuss: BLUNDERBUSS.levels };

/** More than this is a list, not something read at a glance. */
const MOST = 3;

/** "a", "a and b", "a, b and c". */
export const listed = (parts: readonly string[]): string => [parts.slice(0, -1).join(", "), parts.at(-1)].filter(Boolean).join(" and ");

/** What a weapon's `level` does better than the one before, in a few words and straight from the numbers. Empty when there is nothing to compare. */
export function betterWith(weapon: CraftedWeapon | "wobbler", level: number): string {
  const isSwung = weapon === "wobbler";
  const levels: readonly Level[] = isSwung ? WOBBLER.levels : LEVELS[weapon];
  const [now, next] = [levels[level - 2], levels[level - 1]];
  if (!now || !next) return "";
  const more = (key: Exclude<keyof Level, "cooldown">) => (next[key] ?? 0) > (now[key] ?? 0);
  const gains = [
    next.cooldown < now.cooldown && (isSwung ? "swings faster" : "reloads faster"),
    more("damage") && "hits harder",
    more("seeds") && "fires more seeds",
    more("ricochet") && "flies on after a kill",
    more("pulp") && "leaves slowing pulp",
    more("staggersWithin") && "staggers up close",
    more("splash") && "bursts wider",
    more("slowSeconds") && "slows for longer",
  ];
  return listed(gains.filter((gain) => gain !== false).slice(0, MOST));
}
