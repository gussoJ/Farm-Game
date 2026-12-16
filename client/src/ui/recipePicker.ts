import { DISH_IDS } from "../../../shared/economy";
import { hasCropsFor } from "../../../shared/kitchen";
import type { View } from "../../../shared/snapshot";
import type { CropId, DishId } from "../../../shared/state";
import { DISHES } from "../../../shared/tuning";
import { CROP_NAMES, DISH_NAMES, ingredients } from "../names";
import { underWay } from "../recipe";
import { copyOf, icon, iconOf, onChange } from "./draw";
import { element, setText } from "./elements";
import { onGameClick } from "./hotbar";

export interface RecipeCard {
  readonly dish: DishId;
  /** Everything it takes is in store. */
  readonly possible: boolean;
  /** How many the order still needs, not counting any already on the way. */
  readonly wanted: number;
  readonly needs: readonly { readonly crop: CropId; readonly count: number; readonly have: number }[];
}

export function recipeCards(view: View): readonly RecipeCard[] {
  return DISH_IDS.map((dish) => ({
    dish,
    possible: hasCropsFor(view.crops, dish),
    wanted: Math.max(0, view.order[dish] - underWay(view, dish)),
    needs: (Object.entries(DISHES[dish].needs) as [CropId, number][]).map(([crop, count]) => ({ crop, count, have: view.crops[crop] })),
  }));
}

function createRecipe(list: HTMLElement, dish: DishId, onPick: (dish: DishId) => void) {
  const card = copyOf("#recipe");
  const button = element("button", HTMLButtonElement, card);
  const needs = element(".needs", HTMLElement, card);
  const tag = element(".tag", HTMLElement, card);
  element("img", HTMLImageElement, card).src = iconOf(dish);
  setText(element(".dish-name", HTMLElement, card), DISH_NAMES[dish]);
  onGameClick(button, () => {
    onPick(dish);
  });
  list.append(card);

  const draw = onChange<string>((json) => {
    const { possible, wanted, needs: crops } = JSON.parse(json) as RecipeCard;
    button.classList.toggle("impossible", !possible);
    card.classList.toggle("wanted", wanted > 0);
    needs.replaceChildren(
      ...crops.map(({ crop, count, have }) => {
        const need = document.createElement("span");
        need.className = have >= count ? "need" : "need short";
        need.append(icon(crop), `${Math.min(have, count)}/${count}`);
        return need;
      }),
    );
    setText(tag, wanted > 0 ? `Order needs ${wanted}` : "");
    const missing = crops.filter(({ count, have }) => have < count).map(({ crop }) => CROP_NAMES[crop].many);
    button.ariaLabel = `${DISH_NAMES[dish]}, ${ingredients(dish)}. ${wanted > 0 ? `The order needs ${wanted}. ` : ""}${possible ? "Can be made now" : `Not enough ${missing.join(" or ")}`}`;
  });
  const drawChosen = onChange<boolean>((chosen) => (button.ariaPressed = String(chosen)));
  return (recipe: RecipeCard, chosen: boolean): void => {
    draw(JSON.stringify(recipe));
    drawChosen(chosen);
  };
}

/** The three recipes, while standing at the cutting board. */
export function createRecipePicker(onPick: (dish: DishId) => void) {
  const list = element("#recipe-list", HTMLElement);
  const recipes = DISH_IDS.map((dish) => ({ dish, draw: createRecipe(list, dish, onPick) }));
  return (view: View, chosen: DishId): void => {
    const cards = recipeCards(view);
    for (const [index, { dish, draw }] of recipes.entries()) {
      const card = cards[index];
      if (card) draw(card, dish === chosen);
    }
  };
}
