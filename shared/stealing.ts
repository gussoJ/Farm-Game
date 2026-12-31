import { tileAt } from "./field";
import type { Crow, Mole, Point, Slug } from "./state";
import { CROW, MOLE, SLUG } from "./tuning";

/** A crop a thief is at, and how far gone it is, from 0 to 1. At 1 it is lost. */
export interface Taking {
  readonly tile: number;
  readonly share: number;
}

/** What a ring needs of the thieves: the farm has it, and so has what a client draws from. */
interface Thieves {
  readonly slugs: readonly (Point & Pick<Slug, "act" | "since"> & { readonly meal?: number })[];
  readonly crows: readonly Pick<Crow, "act" | "since" | "target">[];
  readonly moles?: readonly { readonly act: Mole["act"] | "staggered"; readonly since: number; readonly goal: Mole["goal"] }[];
}

/**
 * The crops being taken right now, in tile order, each as far gone as its furthest thief. For a ring over each crop.
 * An eating slug is sent whole every tick, so its `meal` is exact on a client; `since` stands in for a slug drawn without one.
 */
export function takings({ slugs, crows, moles = [] }: Thieves): readonly Taking[] {
  const eaten = slugs.flatMap((slug) => {
    const tile = slug.act === "eat" ? tileAt(slug) : null;
    return tile === null ? [] : [{ tile, share: Math.max(slug.meal ?? 0, slug.since) / SLUG.eatSeconds }];
  });
  const pecked = crows.flatMap(({ act, target, since }) => (act === "peck" && target !== null ? [{ tile: target, share: since / CROW.peckSeconds }] : []));
  // A mole bites at the end of its blinking.
  const bitten = moles.flatMap(({ act, since, goal }) => (act === "blink" && goal && "tile" in goal ? [{ tile: goal.tile, share: since / MOLE.blinkSeconds }] : []));
  const furthest = new Map<number, number>();
  for (const { tile, share } of [...eaten, ...pecked, ...bitten]) furthest.set(tile, Math.min(1, Math.max(furthest.get(tile) ?? 0, share)));
  return [...furthest].map(([tile, share]) => ({ tile, share })).sort((a, b) => a.tile - b.tile);
}
