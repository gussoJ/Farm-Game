// Crops in store by quality. `crops` counts all of them; `fine` says how many of those are good or golden.
import type { CropId, Farm, Quality } from "./state";
import { QUALITY } from "./tuning";

export type Store = Pick<Farm, "crops" | "fine">;

export interface Spent extends Store {
  /** The bonus shares of the crops taken, added up. */
  readonly bonus: number;
}

const BEST_FIRST: readonly Quality[] = ["golden", "good", "normal"];
const PLAINEST_FIRST: readonly Quality[] = ["normal", "good", "golden"];

/** How many of a crop there are of each quality. */
export function qualities({ crops, fine }: Store, crop: CropId): Readonly<Record<Quality, number>> {
  const { good, golden } = fine[crop];
  return { normal: crops[crop] - good - golden, good, golden };
}

/** Puts `count` crops of one quality in store. */
export function store(farm: Store, crop: CropId, quality: Quality, count: number): Store {
  const fine = farm.fine[crop];
  return {
    crops: { ...farm.crops, [crop]: farm.crops[crop] + count },
    fine: quality === "normal" ? farm.fine : { ...farm.fine, [crop]: { ...fine, [quality]: fine[quality] + count } },
  };
}

/** Takes up to `count` crops, the best first or the plainest first. */
export function spend(farm: Store, crop: CropId, count: number, best: boolean): Spent {
  const have = qualities(farm, crop);
  const start = { left: count, taken: { normal: 0, good: 0, golden: 0 } as Readonly<Record<Quality, number>> };
  const { taken } = (best ? BEST_FIRST : PLAINEST_FIRST).reduce((acc, quality) => {
    const took = Math.min(acc.left, have[quality]);
    return { left: acc.left - took, taken: { ...acc.taken, [quality]: took } };
  }, start);
  const used = taken.normal + taken.good + taken.golden;
  const fine = { good: have.good - taken.good, golden: have.golden - taken.golden };
  return {
    crops: { ...farm.crops, [crop]: farm.crops[crop] - used },
    fine: { ...farm.fine, [crop]: fine },
    bonus: taken.good * QUALITY.bonus.good + taken.golden * QUALITY.bonus.golden,
  };
}

/** One step down, as a ripe crop waits a day in the field. */
export function staler(quality: Quality): Quality {
  return quality === "golden" ? "good" : "normal";
}
