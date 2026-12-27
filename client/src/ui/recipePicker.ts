import { DISH_IDS, fullPrice } from "../../../shared/economy";
import { hasCropsFor } from "../../../shared/kitchen";
import { type Spent, spend } from "../../../shared/quality";
import type { View } from "../../../shared/snapshot";
import type { CropId, DishId } from "../../../shared/state";
import { DISHES } from "../../../shared/tuning";
import { CROP_NAMES, DISH_NAMES, ingredients } from "../names";
import { dishesOnOffer, underWay } from "../recipe";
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
  /** Coins at the van if made now from the crops at hand, their quality included. */
  readonly worth: number;
  /** Good or golden crops would go in, so it is worth more than plain. */
  readonly isFine: boolean;
}

const needsOf = (dish: DishId) => Object.entries(DISHES[dish].needs) as [CropId, number][];

/**
 * What a dish made now would fetch at the van. Takes the crops as the kitchen does: the best while the order wants the dish.
 * shortcut: mirrors spendCrops in shared/kitchen.ts, which is not exported; use it once it is.
 */
export function dishWorth(view: View, dish: DishId): number {
  const best = view.crate[dish] < view.order[dish];
  const needs = needsOf(dish);
  const { bonus } = needs.reduce<Spent>((left, [crop, count]) => {
    const taken = spend(left, crop, count, best);
    return { ...taken, bonus: left.bonus + taken.bonus };
  }, { crops: view.crops, fine: view.fine, bonus: 0 });
  const crops = needs.reduce((sum, [, count]) => sum + count, 0);
  return Math.round(fullPrice(view, dish) * (1 + bonus / crops));
}

export function recipeCards(view: View): readonly RecipeCard[] {
  return DISH_IDS.map((dish) => ({
    dish,
    possible: hasCropsFor(view.crops, dish),
    wanted: Math.max(0, view.order[dish] - underWay(view, dish)),
    needs: needsOf(dish).map(([crop, count]) => ({ crop, count, have: view.crops[crop] })),
    worth: dishWorth(view, dish),
    isFine: dishWorth(view, dish) > Math.round(fullPrice(view, dish)),
  }));
}

function createRecipe(list: HTMLElement, dish: DishId, onPick: (dish: DishId) => void) {
  const card = copyOf("#recipe");
  const button = element("button", HTMLButtonElement, card);
  const needs = element(".needs", HTMLElement, card);
  const tag = element(".tag", HTMLElement, card);
  const worth = element(".worth", HTMLElement, card);
  element("img", HTMLImageElement, card).src = iconOf(dish);
  setText(element(".dish-name", HTMLElement, card), DISH_NAMES[dish]);
  onGameClick(button, () => {
    onPick(dish);
  });
  list.append(card);

  const draw = onChange<string>((json) => {
    const { possible, wanted, needs: crops, worth: coins, isFine } = JSON.parse(json) as RecipeCard;
    setText(element("output", HTMLElement, worth), String(coins));
    worth.classList.toggle("fine", isFine);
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
    button.ariaLabel = `${DISH_NAMES[dish]}, ${ingredients(dish)}. ${wanted > 0 ? `The order needs ${wanted}. ` : ""}${possible ? `Can be made now, worth ${coins}` : `Not enough ${missing.join(" or ")}`}`;
  });
  const drawChosen = onChange<boolean>((chosen) => (button.ariaPressed = String(chosen)));
  const drawShown = onChange<boolean>((shown) => (card.hidden = !shown));
  return (recipe: RecipeCard, chosen: boolean, shown: boolean): void => {
    drawShown(shown);
    draw(JSON.stringify(recipe));
    drawChosen(chosen);
  };
}

/** The recipes on offer, while standing at a cutting board. A new dish gets its card when it joins the menu. */
export function createRecipePicker(onPick: (dish: DishId) => void) {
  const list = element("#recipe-list", HTMLElement);
  const recipes = DISH_IDS.map((dish) => ({ dish, draw: createRecipe(list, dish, onPick) }));
  return (view: View, chosen: DishId): void => {
    const cards = recipeCards(view);
    const offered = dishesOnOffer(view);
    for (const [index, { dish, draw }] of recipes.entries()) {
      const card = cards[index];
      if (card) draw(card, dish === chosen, dish === chosen || offered.includes(dish));
    }
  };
}
