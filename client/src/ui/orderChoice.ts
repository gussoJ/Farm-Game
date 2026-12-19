import { DISH_IDS, fullPrice } from "../../../shared/economy";
import type { View } from "../../../shared/snapshot";
import type { DishCounts, DishId, Gift, Wish } from "../../../shared/state";
import { SPECIAL } from "../../../shared/tuning";
import { DISH_NAMES } from "../names";
import { copyOf, icon, iconOf, onChange } from "./draw";
import { giftWords, WISH_WORDS } from "./does";
import { element, setText } from "./elements";

/** One of the morning's orders: the regular one, or a customer's. */
export interface OrderChoice {
  readonly special: boolean;
  /** The one the farm is cooking for. */
  readonly chosen: boolean;
  /** One entry per dish, so two soups are there twice. */
  readonly dishes: readonly DishId[];
  /** Coins for all of it at the full rate, a customer's half again included. */
  readonly pays: number;
  readonly customer?: string;
  readonly wish?: Wish;
  readonly gift?: Gift;
}

const listed = (order: DishCounts): readonly DishId[] => DISH_IDS.flatMap((dish) => Array.from({ length: order[dish] }, () => dish));

/** The regular order first, then the customer's if there is one today. The rules swap the two when the customer's is taken. */
export function orderChoices(view: Pick<View, "order" | "special" | "takingSpecial" | "raises">): readonly OrderChoice[] {
  const { special, takingSpecial } = view;
  const worth = (order: DishCounts) => DISH_IDS.reduce((sum, dish) => sum + order[dish] * fullPrice(view, dish), 0);
  const regular = special && takingSpecial ? special.order : view.order;
  const usual = { special: false, chosen: !takingSpecial, dishes: listed(regular), pays: Math.round(worth(regular)) };
  if (!special) return [usual];
  const theirs = takingSpecial ? view.order : special.order;
  const { customer, wish, gift } = special;
  return [usual, { special: true, chosen: takingSpecial, dishes: listed(theirs), pays: Math.round(worth(theirs) * SPECIAL.pay), customer, wish, gift }];
}

/** "customer-mrs-pennywhistle" for Mrs Pennywhistle. */
export const customerPicture = (customer: string): string => `customer-${customer.toLowerCase().replaceAll(" ", "-")}`;

export const WISH_PICTURES: Readonly<Record<Wish, string>> = { fine: "quality-good", early: "van", feast: "feast" };

const giftPicture = (gift: Gift): string => (gift.kind === "blueprint" ? "gift-blueprint" : `seeds-${gift.seed}`);

/** What a card says to a screen reader. */
export function choiceLabel({ dishes, pays, customer, wish, gift }: OrderChoice): string {
  const counts = [...new Set(dishes)].map((dish) => `${dishes.filter((each) => each === dish).length} ${DISH_NAMES[dish]}`).join(", ");
  const whose = customer ? `${customer}'s order` : "The regular order";
  return `${whose}: ${counts}. ${wish ? `${WISH_WORDS[wish]}. ` : ""}Pays ${pays}${gift ? `, and ${giftWords(gift)}` : ""}.`;
}

function card(choice: OrderChoice, alone: boolean, onChoose: (special: boolean) => void): HTMLElement {
  const item = copyOf("#order-choice");
  const button = element("button", HTMLButtonElement, item);
  const { customer, wish, gift } = choice;
  const face = element(".face", HTMLImageElement, item);
  if (customer) face.src = iconOf(customerPicture(customer));
  else face.remove();
  setText(element(".whose", HTMLElement, item), customer ?? (alone ? "Today's order" : "Regular order"));
  setText(element(".pays output", HTMLElement, item), String(choice.pays));
  element(".dishes", HTMLElement, item).append(...choice.dishes.map((dish) => Object.assign(icon(dish), { title: DISH_NAMES[dish] })));
  const extras = element(".extras", HTMLElement, item);
  if (wish) extras.append(line(iconOf(WISH_PICTURES[wish]), WISH_WORDS[wish]));
  if (gift) extras.append(line(iconOf(giftPicture(gift)), `Gift: ${giftWords(gift)}`));
  button.ariaChecked = String(choice.chosen);
  button.ariaLabel = choiceLabel(choice);
  // With one order there is nothing to choose, and with two the chosen one cannot be un-chosen.
  button.disabled = alone;
  if (!choice.chosen) button.addEventListener("click", () => { onChoose(choice.special); });
  return item;
}

function line(picture: string, words: string): HTMLElement {
  const row = document.createElement("span");
  row.append(Object.assign(new Image(), { src: picture, alt: "" }), words);
  return row;
}

/** The morning's choice: the regular order, or a named customer's with a wish, more pay and a gift. */
export function createOrderChoice(onChoose: (special: boolean) => void) {
  const list = element("#order-choices", HTMLElement);
  const title = element("#today-title", HTMLElement);
  const draw = onChange<string>((json) => {
    const choices = JSON.parse(json) as readonly OrderChoice[];
    setText(title, choices.length > 1 ? "Choose today's order" : "Today's order");
    list.replaceChildren(...choices.map((choice) => card(choice, choices.length === 1, onChoose)));
  });
  return (view: View): void => {
    draw(JSON.stringify(orderChoices(view)));
  };
}
