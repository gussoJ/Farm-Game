import { tileAt } from "./field";
import type { Crow, Point, Slug } from "./state";
import { CROW, SLUG } from "./tuning";

/** A crop a thief is at, and how far gone it is, from 0 to 1. At 1 it is lost. */
export interface Taking {
  readonly tile: number;
  readonly share: number;
}

/** What a ring needs of the thieves: the farm has it, and so has what a client draws from. */
interface Thieves {
  readonly slugs: readonly (Point & Pick<Slug, "act" | "since"> & { readonly meal?: number })[];
  readonly crows: readonly Pick<Crow, "act" | "since" | "target">[];
}

/**
 * The crops being taken right now, in tile order, each as far gone as its furthest thief. For a ring over each crop.
 * A slug's `meal` reaches a client only when the slug changes act, so the time it has been eating since counts too.
 */
export function takings({ slugs, crows }: Thieves): readonly Taking[] {
  const eaten = slugs.flatMap((slug) => {
    const tile = slug.act === "eat" ? tileAt(slug) : null;
    return tile === null ? [] : [{ tile, share: Math.max(slug.meal ?? 0, slug.since) / SLUG.eatSeconds }];
  });
  const pecked = crows.flatMap(({ act, target, since }) => (act === "peck" && target !== null ? [{ tile: target, share: since / CROW.peckSeconds }] : []));
  const furthest = new Map<number, number>();
  for (const { tile, share } of [...eaten, ...pecked]) furthest.set(tile, Math.min(1, Math.max(furthest.get(tile) ?? 0, share)));
  return [...furthest].map(([tile, share]) => ({ tile, share })).sort((a, b) => a.tile - b.tile);
}
