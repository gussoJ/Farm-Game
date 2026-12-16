import { DISH_IDS } from "../../../shared/economy";
import type { View } from "../../../shared/snapshot";
import type { CropId, DishId, GameEvent, Slot } from "../../../shared/state";
import { CROPS, DISHES } from "../../../shared/tuning";
import { CROP_IDS } from "../controls";
import { CROP_NAMES, DISH_NAMES } from "../names";
import { copyOf, icon, iconOf, play } from "./draw";
import { element, setText } from "./elements";

const BUNDLES = [1, 5] as const;
/** Lines of the purchase list that stay readable. */
const PURCHASES_SHOWN = 3;

export type Purchase = Pick<Extract<GameEvent, { type: "bought" }>, "slot" | "crop" | "count">;

/** Adds a purchase, newest first. Buying the same seeds again only makes that line's number grow. */
export function addPurchase(list: readonly Purchase[], { slot, crop, count }: Purchase): readonly Purchase[] {
  const [latest, ...older] = list;
  if (latest?.slot === slot && latest.crop === crop) return [{ ...latest, count: latest.count + count }, ...older];
  return [{ slot, crop, count }, ...list].slice(0, PURCHASES_SHOWN);
}

export function seedFacts(crop: CropId): { readonly grows: string; readonly dishes: readonly DishId[] } {
  return { grows: `Ripe in ${CROPS[crop].days} days`, dishes: DISH_IDS.filter((dish) => crop in DISHES[dish].needs) };
}

function createPacket(list: HTMLElement, crop: CropId, onBuy: (crop: CropId, count: number) => void) {
  const row = copyOf("#packet");
  const { grows, dishes } = seedFacts(crop);
  const owned = element(".owned", HTMLElement, row);
  element("img", HTMLImageElement, row).src = iconOf(`seeds-${crop}`);
  setText(element(".crop-name", HTMLElement, row), CROP_NAMES[crop].many);
  setText(element(".grows", HTMLElement, row), grows);
  element(".uses", HTMLElement, row).append(...dishes.map((dish) => icon(dish, `For ${DISH_NAMES[dish]}`)));
  const buttons = BUNDLES.map((count) => {
    const price = CROPS[crop].seedPrice * count;
    const button = document.createElement("button");
    const cost = document.createElement("span");
    cost.className = "price";
    cost.append(icon("coin"), String(price));
    button.append(`Buy ${count}`, cost);
    button.addEventListener("click", () => {
      onBuy(crop, count);
    });
    element(".buy", HTMLElement, row).append(button);
    return { button, count, price };
  });
  list.append(row);

  return (view: View): void => {
    setText(owned, String(view.seeds[crop]));
    for (const { button, count, price } of buttons) {
      const tooDear = price > view.money;
      if (button.disabled !== tooDear) button.disabled = tooDear;
      const label = `Buy ${count} ${CROP_NAMES[crop].one} ${count === 1 ? "seed" : "seeds"} for ${price}${tooDear ? ". Not enough money" : ""}`;
      if (button.ariaLabel !== label) button.ariaLabel = label;
    }
  };
}

/** Seeds for sale, paid from the shared purse, and who just bought what. */
export function createShop(onBuy: (crop: CropId, count: number) => void) {
  const money = element("#shop-money", HTMLElement);
  const log = element("#purchases", HTMLElement);
  const packets = CROP_IDS.map((crop) => createPacket(element("#packets", HTMLElement), crop, onBuy));
  let purchases: readonly Purchase[] = [];
  let day = 0;

  return {
    bought(event: Purchase, players: View["players"]): void {
      purchases = addPurchase(purchases, event);
      log.replaceChildren(...purchases.map((purchase) => purchaseLine(purchase, players.find(({ slot }) => slot === purchase.slot)?.name ?? "Your partner")));
      if (log.firstElementChild) play(log.firstElementChild, [{ opacity: 0, transform: "translateY(-8px)" }, { opacity: 1, transform: "none" }], 240);
    },
    update(view: View): void {
      if (view.day !== day) {
        day = view.day;
        purchases = [];
        log.replaceChildren();
      }
      setText(money, String(view.money));
      for (const draw of packets) draw(view);
    },
  };
}

function purchaseLine({ slot, crop, count }: Purchase, name: string): HTMLElement {
  const line = document.createElement("li");
  line.append(shirt(slot), `${name} bought ${count} ${CROP_NAMES[crop].one} ${count === 1 ? "seed" : "seeds"}`);
  return line;
}

/** A dot in the color of a player's shirt. */
export function shirt(slot: Slot): HTMLElement {
  const dot = document.createElement("span");
  dot.className = "shirt";
  dot.dataset["slot"] = String(slot);
  return dot;
}
