import type { CropId, DishId } from "../../shared/state";
import { DISHES } from "../../shared/tuning";

export const CROP_NAMES: Readonly<Record<CropId, { readonly one: string; readonly many: string }>> = {
  carrot: { one: "carrot", many: "carrots" },
  tomato: { one: "tomato", many: "tomatoes" },
  pumpkin: { one: "pumpkin", many: "pumpkins" },
};

export const DISH_NAMES: Readonly<Record<DishId, string>> = {
  soup: "Carrot Soup",
  sauce: "Tomato Sauce",
  pie: "Pumpkin Pie",
};

export function countCrops(crop: CropId, count: number): string {
  return `${count} ${CROP_NAMES[crop][count === 1 ? "one" : "many"]}`;
}

/** For example "1 pumpkin and 1 carrot". */
export function ingredients(dish: DishId): string {
  return (Object.entries(DISHES[dish].needs) as [CropId, number][])
    .map(([crop, count]) => countCrops(crop, count))
    .join(" and ");
}
