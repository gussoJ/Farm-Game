import { DISH_IDS } from "../../shared/economy";
import { canAfford, craftCost } from "../../shared/crafting";
import { hasCropsFor } from "../../shared/kitchen";
import type { View } from "../../shared/snapshot";
import { type CropCounts, type CropId, type DefenseId, type DishId, type Gadget, type LandId, NO_CROPS, type Recipe, type Sowable } from "../../shared/state";
import { CROPS, DEFENSES, DISH_FROM_DAY, DISH_NEEDS_LAND, DISHES } from "../../shared/tuning";

export const CROP_IDS = Object.keys(CROPS) as readonly CropId[];
/** Crops whose seeds the shop sells. Mushrooms grow only in the woodland, so their seeds cost nothing and are not for sale. */
export const SOLD_CROPS = CROP_IDS.filter((crop) => CROPS[crop].seedPrice > 0);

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

/** Everything key 1 holds: seeds of crops, then of defensive plants, then compost. */
export const SOWABLES: readonly Sowable[] = [...SOLD_CROPS, ...(Object.keys(DEFENSES) as DefenseId[]), "compost"];

/** What key 1 draws on. Golden seeds are left out by who has none to tell of. */
type SeedStock = Pick<View, "seeds" | "compost"> & Partial<Pick<View, "goldenSeeds">>;

/** How many golden seeds of this the farm has. They are planted before the plain ones. */
export const goldenOf = (sowable: Sowable, { goldenSeeds }: Pick<SeedStock, "goldenSeeds">): number => CROP_IDS.reduce((count, crop) => (crop === sowable ? (goldenSeeds?.[crop] ?? 0) : count), 0);

/** How many of a seed, golden ones too, or baskets of compost, the farm has. */
export const stockOf = (sowable: Sowable, stock: SeedStock): number => (sowable === "compost" ? stock.compost : stock.seeds[sowable] + goldenOf(sowable, stock));

/** The next thing key 1 can put down, going `by` steps (-1 goes back). Stays on the current one if there is no other. */
export function nextCrop(crop: Sowable, stock: SeedStock, by: 1 | -1 = 1): Sowable {
  const at = SOWABLES.indexOf(crop);
  const order = Array.from({ length: SOWABLES.length - 1 }, (_, step) => SOWABLES[(at + by * (step + 1) + SOWABLES.length * 2) % SOWABLES.length]);
  return order.find((other): other is Sowable => other !== undefined && stockOf(other, stock) > 0) ?? crop;
}

export const RECIPES: readonly Recipe[] = ["crossbow", "mortar", "blunderbuss", "wall"];

/** Whole crops that today's order still needs. A dish someone has started already has its own, and after the day the van is gone. */
export function orderStillNeeds(view: View): CropCounts {
  if (view.phase !== "day") return NO_CROPS;
  const needs = DISH_IDS.flatMap((dish) => {
    const missing = Math.max(0, view.order[dish] - underWay(view, dish));
    return (Object.entries(DISHES[dish].needs) as [CropId, number][]).map(([crop, count]) => [crop, count * missing] as const);
  });
  const sum = (crop: CropId) => needs.reduce((total, [each, count]) => (each === crop ? total + count : total), 0);
  return { carrot: sum("carrot"), tomato: sum("tomato"), pumpkin: sum("pumpkin"), mushroom: sum("mushroom") };
}

/** Crops that would be too few for today's order if this were made now. Nothing for what cannot be made anyway. */
export function takenFromOrder(view: View, recipe: Recipe): readonly { readonly crop: CropId; readonly needed: number; readonly left: number }[] {
  const cost = craftCost(view, recipe);
  if (!cost || !canAfford(view, recipe)) return [];
  const needs = orderStillNeeds(view);
  return CROP_IDS.map((crop) => ({ crop, needed: needs[crop], left: view.crops[crop] - cost[crop] })).filter(
    ({ crop, needed, left }) => cost[crop] > 0 && left < needed,
  );
}

/** What the workbench offers by default: a weapon the farm can pay for, then a wall, then whatever to save up for. */
export function suggestRecipe(view: View): Recipe {
  return RECIPES.find((recipe) => canAfford(view, recipe)) ?? RECIPES.find((recipe) => craftCost(view, recipe)) ?? "wall";
}

/** The next thing the workbench can make, leaving out weapons that are as good as they get. */
export function nextRecipe(recipe: Recipe, view: View): Recipe {
  const at = RECIPES.indexOf(recipe);
  const others = [...RECIPES.slice(at + 1), ...RECIPES.slice(0, at)];
  return others.find((other) => craftCost(view, other)) ?? recipe;
}

const LAND_FOR: Partial<Record<DishId, LandId>> = DISH_NEEDS_LAND;

/** False for a dish whose crops grow only on land the farm has not bought. */
export function growsOnLandOwned(dish: DishId, land: View["land"]): boolean {
  const needed = LAND_FOR[dish];
  return needed === undefined || land[needed];
}

/** Dishes worth a card at the board: on the menu by now, wanted today, or possible with what is in store. */
export function dishesOnOffer({ day, land, order, crops }: Pick<View, "day" | "land" | "order" | "crops">): readonly DishId[] {
  const isOnMenu = (dish: DishId) => day >= DISH_FROM_DAY[dish] && growsOnLandOwned(dish, land);
  return DISH_IDS.filter((dish) => isOnMenu(dish) || order[dish] > 0 || hasCropsFor(crops, dish));
}

/** The next dish Q offers. Without a farm to ask, every dish there is. */
export function nextDish(dish: DishId, view?: Pick<View, "day" | "land" | "order" | "crops">): DishId {
  const dishes = view ? dishesOnOffer(view) : DISH_IDS;
  return dishes[(dishes.indexOf(dish) + 1) % dishes.length] ?? dish;
}

/** What the workbench builds from what enemies leave. */
export const GADGETS: readonly Gadget[] = ["glueTrap", "shellWall"];
