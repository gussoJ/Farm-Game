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

/** "The Miller" at the start of a line, for "the Miller". */
export const named = (customer: string): string => `${customer[0]?.toUpperCase() ?? ""}${customer.slice(1)}`;

/** The customer's part of the order being cooked: whose it is, the wish and the gift. Null for the regular order. */
export interface CustomerOrder {
  readonly title: string;
  readonly face: string;
  readonly wish: string;
  readonly wishPicture: string;
  readonly gift: string;
  readonly giftPicture: string;
  /** The wish cannot come true any more: no gift and the usual pay. */
  readonly spoiled: boolean;
}

export function customerOrder({ special, takingSpecial }: Pick<View, "special" | "takingSpecial">): CustomerOrder | null {
  if (!special || !takingSpecial) return null;
  const { customer, wish, gift, spoiled } = special;
  return {
    title: `${named(customer)}'s order`,
    face: iconOf(customerPicture(customer)),
    wish: spoiled ? `${WISH_WORDS[wish]}: missed, so the usual pay` : WISH_WORDS[wish],
    wishPicture: WISH_PICTURES[wish],
    gift: `Half again the pay, and ${giftWords(gift)}`,
    giftPicture: giftPicture(gift),
    spoiled,
  };
}

/** "customer-mrs-pennywhistle" for Mrs Pennywhistle. */
export const customerPicture = (customer: string): string => `customer-${customer.toLowerCase().replaceAll(" ", "-")}`;

const VAN_PICTURE = "/assets/icons/van.svg";

/** Pictures by path. "By noon" has no clock of its own yet, so it shows the van it must be ready for. */
export const WISH_PICTURES: Readonly<Record<Wish, string>> = { fine: iconOf("quality-good"), early: VAN_PICTURE, feast: iconOf("feast") };

export const giftPicture = (gift: Gift): string => iconOf(gift.kind === "blueprint" ? "gift-blueprint" : `seeds-${gift.seed}`);

/** What a card says to a screen reader. */
export function choiceLabel({ dishes, pays, customer, wish, gift }: OrderChoice): string {
  const counts = [...new Set(dishes)].map((dish) => `${dishes.filter((each) => each === dish).length} ${DISH_NAMES[dish]}`).join(", ");
  const whose = customer ? `${named(customer)}'s order` : "The regular order";
  return `${whose}: ${counts}. ${wish ? `${WISH_WORDS[wish]}. ` : ""}Pays ${pays}${gift ? `, and ${giftWords(gift)}` : ""}.`;
}

function card(choice: OrderChoice, alone: boolean, onChoose: (special: boolean) => void): HTMLElement {
  const item = copyOf("#order-choice");
  const button = element("button", HTMLButtonElement, item);
  const { customer, wish, gift } = choice;
  // The regular order comes with the van, so the van is its face.
  element(".face", HTMLImageElement, item).src = customer ? iconOf(customerPicture(customer)) : VAN_PICTURE;
  setText(element(".whose", HTMLElement, item), customer ? named(customer) : alone ? "Today's order" : "Regular order");
  setText(element(".pays output", HTMLElement, item), String(choice.pays));
  element(".dishes", HTMLElement, item).append(...choice.dishes.map((dish) => Object.assign(icon(dish), { title: DISH_NAMES[dish] })));
  const extras = element(".extras", HTMLElement, item);
  if (wish) extras.append(Object.assign(line(WISH_PICTURES[wish], WISH_WORDS[wish]), { className: "wish" }));
  if (gift) extras.append(line(giftPicture(gift), `Gift: ${giftWords(gift)}`));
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
    // The cards are rebuilt, so the focused one is found again by its place (the order of the two never changes).
    const focused = Array.from(list.children).findIndex((item) => item.contains(document.activeElement));
    list.replaceChildren(...choices.map((choice) => card(choice, choices.length === 1, onChoose)));
    if (focused >= 0) list.children[focused]?.querySelector("button")?.focus();
  });
  return (view: View): void => {
    draw(JSON.stringify(orderChoices(view)));
  };
}
