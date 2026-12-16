import { DISH_IDS } from "../../shared/economy";
import { hasCropsFor } from "../../shared/kitchen";
import type { View } from "../../shared/snapshot";
import type { CropCounts, CropId, DishId } from "../../shared/state";
import { CROPS, DISHES } from "../../shared/tuning";

export const CROP_IDS = Object.keys(CROPS) as readonly CropId[];

/** Dishes of one kind that are delivered, cooking, or in someone's hands. */
export function underWay({ crate, stoves, players }: View, dish: DishId): number {
  const onStoves = stoves.filter((pot) => pot?.dish === dish).length;
  const inHands = players.filter(({ carrying, chopping }) => (carrying ?? chopping)?.dish === dish).length;
  return crate[dish] + onStoves + inHands;
}

/**
 * The recipe the cutting board offers by default, so nobody has to pick one while hurrying:
 * something the order still needs, then whatever pays best, always preferring what can be made now.
 */
export function suggestDish(view: View): DishId {
  const missing = DISH_IDS.filter((dish) => underWay(view, dish) < view.order[dish]);
  const byPrice = [...DISH_IDS].sort((a, b) => DISHES[b].price - DISHES[a].price);
  const possible = (dish: DishId) => hasCropsFor(view.crops, dish);
  return missing.find(possible) ?? byPrice.find(possible) ?? missing[0] ?? "soup";
}

/** The next kind of seed the farm has any of. Stays on the current one if there is no other. */
export function nextCrop(crop: CropId, seeds: CropCounts): CropId {
  const at = CROP_IDS.indexOf(crop);
  const others = [...CROP_IDS.slice(at + 1), ...CROP_IDS.slice(0, at)];
  return others.find((other) => seeds[other] > 0) ?? crop;
}

export function nextDish(dish: DishId): DishId {
  return DISH_IDS[(DISH_IDS.indexOf(dish) + 1) % DISH_IDS.length] ?? dish;
}
