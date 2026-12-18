import type { Buildable, CropCounts, CropId, DishId, Recipe, DefenseId, SeedId, TechId, Weapon } from "../../shared/state";
import { DISHES } from "../../shared/tuning";

export const CROP_NAMES: Readonly<Record<CropId, { readonly one: string; readonly many: string }>> = {
  carrot: { one: "carrot", many: "carrots" },
  tomato: { one: "tomato", many: "tomatoes" },
  pumpkin: { one: "pumpkin", many: "pumpkins" },
  mushroom: { one: "mushroom", many: "mushrooms" },
};

/** Names of what the shop sells seeds of, as on a packet. */
export const SEED_NAMES: Readonly<Record<SeedId, string>> = {
  carrot: "Carrot",
  tomato: "Tomato",
  pumpkin: "Pumpkin",
  mushroom: "Mushroom",
  marigold: "Marigold",
  thornbush: "Thornbush",
  puffball: "Puffball",
};

export const GUARD_NAMES: Readonly<Record<DefenseId, string>> = { marigold: "marigolds", thornbush: "thornbushes", puffball: "puffballs" };

export const DISH_NAMES: Readonly<Record<DishId, string>> = {
  soup: "Carrot Soup",
  sauce: "Tomato Sauce",
  pie: "Pumpkin Pie",
  stew: "Garden Stew",
  skillet: "Mushroom Skillet",
  feast: "Harvest Feast",
};

export function countCrops(crop: CropId, count: number): string {
  return `${count} ${CROP_NAMES[crop][count === 1 ? "one" : "many"]}`;
}

/** What every harvest leaves over. It is ammo, and pumpkin seeds also mend walls. */
export const BYPRODUCT_NAMES: Readonly<Record<CropId, string>> = {
  carrot: "carrot tops",
  tomato: "tomato vines",
  pumpkin: "pumpkin seeds",
  mushroom: "spores",
};

export const WEAPON_NAMES: Readonly<Record<Weapon, string>> = {
  shooter: "Seed Shooter",
  crossbow: "Carrot Crossbow",
  mortar: "Tomato Mortar",
  blunderbuss: "Pumpkin Blunderbuss",
};

export const BUILD_NAMES: Readonly<Record<Buildable, string>> = {
  wall: "Pumpkin Wall",
  turret: "Scarecrow Turret",
  sprinkler: "Sprinkler",
  glueTrap: "Glue Trap",
  shellWall: "Shell Wall",
};

export const RECIPE_NAMES: Readonly<Record<Recipe, string>> = { ...WEAPON_NAMES, wall: BUILD_NAMES.wall };

export const TECH_NAMES: Readonly<Record<TechId, string>> = {
  bigCan: "Big Watering Can",
  quickStove: "Quick Stove",
  sprinkler: BUILD_NAMES.sprinkler,
  turret: BUILD_NAMES.turret,
};

/** For example "1 pumpkin and 1 carrot". */
export function listCrops(counts: Partial<CropCounts>): string {
  return (Object.entries(counts) as [CropId, number][])
    .filter(([, count]) => count > 0)
    .map(([crop, count]) => countCrops(crop, count))
    .join(" and ");
}

export function ingredients(dish: DishId): string {
  return listCrops(DISHES[dish].needs);
}
